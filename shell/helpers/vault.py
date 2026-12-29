#!/usr/bin/env python3
import glob
import json
import os
import re
import stat
import subprocess
import sys
import time

BLOCKS = "/sys/class/block"
MOUNTS = "/proc/self/mountinfo"
FREE_MOUNTS = ("/run/media/", "/media/", "/mnt/")
NAME = "org.freedesktop.UDisks2"
NO_KEY = "No key available to unlock"
NOT_READY = ("is not an encrypted device", "Error looking up object")
ENV = dict(os.environ, LC_ALL="C.UTF-8")


class Failed(Exception):
    pass


def udisks(*args, secret=None):
    try:
        done = subprocess.run(["udisksctl", *args], input=secret, capture_output=True, text=True, env=ENV)
    except FileNotFoundError:
        raise Failed("Error connecting to the udisks daemon") from None
    if done.returncode != 0:
        raise Failed(done.stderr.strip() or "udisksctl stopped")
    return done.stdout


def patiently(*args, secret=None, tries=20, pause=0.25):
    for left in range(tries - 1, -1, -1):
        try:
            return udisks(*args, secret=secret)
        except Failed as e:
            if left == 0 or not any(t in str(e) for t in NOT_READY):
                raise
            time.sleep(pause)


def device_in(text):
    found = re.search(r" as (/dev/[^\s]+?)\.?\s*$", text)
    if found is None:
        raise Failed("udisks did not name the device")
    return found.group(1)


def loop_of(path):
    for link in glob.glob(BLOCKS + "/loop*/loop/backing_file"):
        try:
            with open(link) as f:
                if f.read().rstrip("\n") == path:
                    return "/dev/" + link.split("/")[-3]
        except OSError:
            continue
    return ""


def cleartext_of(device):
    held = sorted(glob.glob(BLOCKS + "/" + os.path.basename(device) + "/holders/*"))
    return "/dev/" + os.path.basename(held[0]) if held else ""


def mount_of(device):
    try:
        with open(BLOCKS + "/" + os.path.basename(device) + "/dev") as f:
            number = f.read().strip()
        with open(MOUNTS) as f:
            rows = [line.split(" ") for line in f]
    except OSError:
        return ""
    for row in rows:
        if len(row) > 4 and row[2] == number:
            return re.sub(r"\\([0-7]{3})", lambda m: chr(int(m.group(1), 8)), row[4])
    return ""


def mounted(device):
    there = mount_of(device)
    if there != "":
        return there
    try:
        out = patiently("mount", "-b", device)
    except Failed as e:
        taken = re.search(r"already mounted at [`'](.+?)'", str(e))
        if taken is None:
            raise
        return taken.group(1)
    found = re.search(r" at (/.+?)\.?\s*$", out)
    if found is None:
        raise Failed("udisks did not say where it is mounted")
    return found.group(1)


def quietly(*args):
    try:
        udisks(*args)
    except Failed:
        return False
    return True


def undo(loop, opened):
    if opened:
        quietly("lock", "-b", loop)
    quietly("loop-delete", "-b", loop)


def unlock(loop, secret):
    try:
        return device_in(patiently("unlock", "-b", loop, "--key-file", "/dev/stdin", secret=secret))
    except Failed as e:
        if NO_KEY not in str(e):
            raise
    bus = Bus()
    bus.call(bus.object_of(loop), ".Encrypted", "Unlock", "(sa{sv})", secret, {})
    return cleartext_of(loop)


def open_vault(path, secret):
    path = os.path.realpath(path)
    if not os.path.isfile(path):
        raise Failed("The vault file is gone")
    loop = loop_of(path)
    clear = cleartext_of(loop) if loop != "" else ""
    if clear != "":
        return mounted(clear)
    if loop == "":
        loop = device_in(udisks("loop-setup", "-f", path))
    opened = False
    try:
        clear = unlock(loop, secret)
        opened = True
        return mounted(clear)
    except Failed:
        undo(loop, opened)
        raise


class Bus:
    def __init__(self):
        from gi.repository import Gio, GLib

        self.glib = GLib
        self.none = Gio.DBusCallFlags.NONE
        self.link = Gio.bus_get_sync(Gio.BusType.SYSTEM, None)

    def call(self, path, face, method, signature, *args):
        try:
            return self.link.call_sync(NAME, path, NAME + face, method, self.glib.Variant(signature, args), None, self.none, 2147483647, None).unpack()
        except self.glib.Error as e:
            raise Failed(e.message) from None

    def options(self, **values):
        kinds = {bool: "b", str: "s"}
        return {k.replace("__", ".").replace("_", "-"): self.glib.Variant(kinds[type(v)], v) for k, v in values.items()}

    def object_of(self, device, tries=20, pause=0.25):
        for left in range(tries - 1, -1, -1):
            found = self.call("/org/freedesktop/UDisks2/Manager", ".Manager", "ResolveDevice", "(a{sv}a{sv})", {"path": self.glib.Variant("s", device)}, {})[0]
            if found:
                return found[0]
            if left > 0:
                time.sleep(pause)
        raise Failed("Error looking up object for device " + device)

    def sealed(self, label, secret):
        return self.options(label=label, take_ownership=True, encrypt__passphrase=secret, encrypt__type="luks2")


def create_vault(path, mib, label, secret):
    size = int(mib) * 1024 * 1024
    if size < 32 * 1024 * 1024:
        raise Failed("A vault needs at least 32 MB")
    folder = os.path.dirname(os.path.abspath(path))
    room = os.statvfs(folder)
    if room.f_bavail * room.f_frsize < size:
        raise Failed("There is not enough free space here")
    bus = Bus()
    try:
        fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_RDWR, 0o600)
    except FileExistsError:
        raise Failed("That name is already taken") from None
    except OSError as e:
        raise Failed(e.strerror) from None
    loop = ""
    try:
        try:
            os.posix_fallocate(fd, 0, size)
        except OSError as e:
            raise Failed("This drive cannot hold a file that big" if e.errno == 27 else e.strerror) from None
        finally:
            os.close(fd)
        loop = device_in(udisks("loop-setup", "-f", os.path.realpath(path)))
        bus.call(bus.object_of(loop), ".Block", "Format", "(sa{sv})", "ext4", bus.sealed(label, secret))
        clear = cleartext_of(loop)
        if clear == "":
            raise Failed("udisks did not open the new vault")
        return mounted(clear)
    except BaseException:
        if loop != "":
            undo(loop, cleartext_of(loop) != "")
        os.unlink(path)
        raise


def change_passphrase(device, old, new):
    bus = Bus()
    bus.call(bus.object_of(device), ".Encrypted", "ChangePassphrase", "(ssa{sv})", old, new, {})


def flat(node):
    yield node
    for kid in node.get("children") or []:
        yield from flat(kid)


def listed(device):
    done = subprocess.run(["lsblk", "-J", "-b", "-o", "PATH,TYPE,SIZE,MODEL,TRAN,RM,FSTYPE,MOUNTPOINTS", device], capture_output=True, text=True, env=ENV)
    try:
        return json.loads(done.stdout)["blockdevices"][0]
    except (ValueError, KeyError, IndexError):
        raise Failed("The drive is gone") from None


def is_sd(device):
    try:
        with open(BLOCKS + "/" + os.path.basename(device) + "/device/type") as f:
            return f.read().strip() == "SD"
    except OSError:
        return False


def wipeable(disk, size, model):
    if disk.get("type") != "disk" or not (disk.get("tran") == "usb" or is_sd(disk["path"])):
        raise Failed("Only USB drives and SD cards can be erased here")
    if str(disk.get("size")) != str(size) or (disk.get("model") or "").strip() != model.strip():
        raise Failed("Another drive is plugged in now, so nothing was erased")
    for node in flat(disk):
        for mount in node.get("mountpoints") or []:
            if mount and not mount.startswith(FREE_MOUNTS):
                raise Failed("The system uses this drive, so nothing was erased")


def release(node):
    for kid in node.get("children") or []:
        release(kid)
    if any(node.get("mountpoints") or []):
        udisks("unmount", "-b", node["path"])
    if any(k.get("type") == "crypt" for k in node.get("children") or []):
        udisks("lock", "-b", node["path"])


def encrypt_drive(device, size, model, label, secret):
    if not stat.S_ISBLK(os.stat(device).st_mode):
        raise Failed("The drive is gone")
    disk = listed(device)
    wipeable(disk, size, model)
    bus = Bus()
    release(disk)
    wipeable(listed(device), size, model)
    whole = bus.object_of(device)
    bus.call(whole, ".Block", "Format", "(sa{sv})", "gpt", {})
    part = bus.call(whole, ".PartitionTable", "CreatePartitionAndFormat", "(ttssa{sv}sa{sv})", 0, 0, "", label, {}, "ext4", bus.sealed(label, secret))[0]
    clear = cleartext_of(os.path.basename(part))
    return mounted(clear) if clear != "" else ""


def main(argv, given):
    verb, args = argv[1], argv[2:]
    if verb == "open":
        where = open_vault(args[0], given)
    elif verb == "create":
        where = create_vault(args[0], args[1], args[2], given)
    elif verb == "encrypt":
        where = encrypt_drive(args[0], args[1], args[2], args[3], given)
    elif verb == "passphrase":
        old, new = json.loads(given)
        change_passphrase(args[0], old, new)
        where = ""
    else:
        raise Failed("Unknown command " + verb)
    if where != "":
        print("local path: " + where)


if __name__ == "__main__":
    try:
        main(sys.argv, sys.stdin.read())
    except Failed as e:
        sys.stderr.write(str(e) + "\n")
        sys.exit(1)
    except OSError as e:
        sys.stderr.write((e.strerror or "It did not work") + "\n")
        sys.exit(1)
