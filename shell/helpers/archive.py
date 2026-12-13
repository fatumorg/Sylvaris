#!/usr/bin/env python3
import calendar
import json
import os
import re
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
import threading
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from files import Cancelled, Clashes, Job, Outcome, bin_into, free_path, put, size_of

ENV = dict(os.environ, LC_ALL="C.UTF-8")
TARRED = (".tar.gz", ".tar.bz2", ".tar.xz", ".tar.zst", ".tar.lz", ".tar.lzma", ".tar.lz4", ".tar.z", ".tgz", ".tbz", ".tbz2", ".txz", ".tzst", ".tlz", ".taz")
SINGLE = (".gz", ".bz2", ".xz", ".zst", ".lz", ".lzma", ".lz4", ".z")
OTHER = (".zip", ".jar", ".war", ".apk", ".xpi", ".7z", ".rar", ".tar", ".cpio", ".iso", ".cab", ".deb", ".rpm", ".ar", ".xar", ".pkg", ".lha", ".lzh", ".warc")
MONTHS = {m: i for i, m in enumerate(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], 1)}
LINE = re.compile(rb"^([-dlbcpsh?][rwxsStT-]{9})[+.@]?\s+\d+\s+\S+\s+\S+\s+(\d+)\s+([A-Z][a-z]{2})\s+(\d{1,2})\s+(\d{1,2}:\d{2}|\d{4})\s(.*)$")
PROMPT = b"Enter passphrase:"
ESCAPES = {"a": 7, "b": 8, "f": 12, "n": 10, "r": 13, "t": 9, "v": 11, "\\": 92}
QUIET = ("Error exit delayed from previous errors", "Enter passphrase:")


class Work(Job):
    def __init__(self, out):
        Job.__init__(self, out)
        self.child = None
        self.reader = None
        self.temps = []
        self.secret = None

    def clean(self):
        if self.child is not None and self.child.poll() is None:
            try:
                os.killpg(self.child.pid, signal.SIGTERM)
            except OSError:
                pass
            self.child.wait()
        if self.reader is not None:
            self.reader.join(1)
        if self.child is not None:
            for pipe in (self.child.stdin, self.child.stdout, self.child.stderr):
                if pipe is not None and not pipe.closed:
                    pipe.close()
        for t in self.temps:
            if os.path.isdir(t) and not os.path.islink(t):
                shutil.rmtree(t, ignore_errors=True)
            elif os.path.lexists(t):
                os.unlink(t)
        self.temps = []


def stem_of(name):
    low = name.lower()
    for ext in TARRED + OTHER + SINGLE:
        if low.endswith(ext) and len(name) > len(ext):
            return name[: -len(ext)]
    return name


def single(path):
    low = path.lower()
    return low.endswith(SINGLE) and not low.endswith(TARRED)


def unescape(raw):
    out = bytearray()
    i = 0
    while i < len(raw):
        c = raw[i]
        if c == 92 and i + 1 < len(raw):
            n = chr(raw[i + 1])
            octal = raw[i + 1: i + 4]
            if len(octal) == 3 and all(48 <= b <= 55 for b in octal):
                out.append(int(octal.decode(), 8) & 255)
                i += 4
                continue
            if n in ESCAPES:
                out.append(ESCAPES[n])
                i += 2
                continue
        out.append(c)
        i += 1
    return out.decode("utf-8", "replace")


def when(month, day, clock, now):
    year = time.gmtime(now).tm_year
    hour, minute = 0, 0
    if ":" in clock:
        hour, minute = int(clock.split(":")[0]), int(clock.split(":")[1])
    else:
        year = int(clock)
    stamp = calendar.timegm((year, MONTHS.get(month, 1), int(day), hour, minute, 0))
    if ":" in clock and stamp > now + 86400:
        stamp = calendar.timegm((year - 1, MONTHS.get(month, 1), int(day), hour, minute, 0))
    return stamp * 1000 - time.localtime(stamp).tm_gmtoff * 1000


def parse(line, now):
    m = LINE.match(line)
    if m is None:
        return None
    mode, size, month, day, clock = (g.decode("ascii") for g in m.groups()[:5])
    name = unescape(m.group(6))
    link = ""
    if mode[0] == "l" and " -> " in name:
        name, link = name.split(" -> ", 1)
    elif mode[0] != "d" and " link to " in name:
        name, link = name.split(" link to ", 1)
    return {"path": name, "dir": mode[0] == "d" or name.endswith("/"), "size": int(size), "mtime": when(month, day, clock, now), "link": link}


def pattern(path):
    return re.sub(r"([\\*?\[])", r"\\\1", path)


def position(pid, target):
    folder = "/proc/%d/fd" % pid
    try:
        fds = os.listdir(folder)
    except OSError:
        return -1
    for fd in fds:
        try:
            if os.readlink(os.path.join(folder, fd)) != target:
                continue
            with open("/proc/%d/fdinfo/%s" % (pid, fd)) as f:
                for line in f:
                    if line.startswith("pos:"):
                        return int(line.split()[1])
        except (OSError, ValueError):
            continue
    return -1


def run(job, args, watch=None, on_line=None, out=None):
    p = subprocess.Popen(args, stdin=subprocess.PIPE if job.secret is not None else subprocess.DEVNULL, stdout=subprocess.PIPE if out is not None else subprocess.DEVNULL, stderr=subprocess.PIPE, env=ENV, start_new_session=True)
    job.child = p
    if job.secret is not None:
        try:
            p.stdin.write((job.secret + "\n").encode("utf-8"))
            p.stdin.close()
        except OSError:
            pass
    tail = []

    def handle(line):
        if on_line is not None and line.startswith(b"a "):
            on_line(unescape(line[2:]))
            return
        text = line.decode("utf-8", "replace").strip()
        if text and text not in QUIET:
            tail.append(text)
            del tail[:-40]

    def drain():
        buf = b""
        prompts = 0
        while True:
            chunk = p.stderr.read1(65536)
            if not chunk:
                break
            buf += chunk
            if PROMPT in buf:
                prompts += buf.count(PROMPT)
                buf = buf.replace(PROMPT, b"")
                if prompts > (0 if job.secret is None else 1) and p.poll() is None:
                    tail.append("passphrase needed")
                    try:
                        os.killpg(p.pid, signal.SIGTERM)
                    except OSError:
                        pass
            *lines, buf = buf.split(b"\n")
            for line in lines:
                handle(line)
        if buf:
            handle(buf)

    reader = threading.Thread(target=drain, daemon=True)
    job.reader = reader
    reader.start()
    if out is not None:
        for line in iter(p.stdout.readline, b""):
            out(line.rstrip(b"\n"))
    while p.poll() is None:
        if watch is not None:
            watch(p.pid)
        time.sleep(0.1)
    reader.join()
    p.stderr.close()
    if p.stdout is not None:
        p.stdout.close()
    job.child = None
    job.reader = None
    return p.returncode, tail


def problem(lines, fallback):
    for line in reversed(lines):
        text = re.sub(r"^bsdtar: ", "", line.strip())
        if text and text not in QUIET:
            return text.rstrip(".")
    return fallback


def locked(lines):
    return any("passphrase" in line.lower() or "encrypted" in line.lower() for line in lines)


def password_state(job, lines):
    if not locked(lines) and not any("Wrong password" in line for line in lines):
        return ""
    return "wrong" if job.secret else "needed"


def unsupported(lines):
    return any("encrypted, but currently not supported" in line for line in lines)


def seven_missing(archive):
    if shutil.which("7zz"):
        return None
    return result(failed=[{"path": archive, "error": "This archive uses encryption that needs 7-Zip (7zz) to open"}])


def seven_entries(job, archive):
    entries = []
    item = {}

    def take(raw):
        line = raw.decode("utf-8", "replace")
        if line.strip() == "":
            if "path" in item:
                entries.append(dict(item))
            item.clear()
            return
        key, sep, value = line.partition(" = ")
        if not sep:
            return
        if key == "Path":
            item.update(path=value, dir=False, size=0, mtime=0, link="")
        elif key == "Size" and value.isdigit():
            item["size"] = int(value)
        elif key == "Folder":
            item["dir"] = item.get("dir") or value == "+"
        elif key == "Attributes":
            item["dir"] = item.get("dir") or value.split(" ")[0].startswith("D")
        elif key == "Modified" and len(value) >= 19:
            try:
                item["mtime"] = int(time.mktime(time.strptime(value[:19], "%Y-%m-%d %H:%M:%S")) * 1000)
            except ValueError:
                pass

    code, lines = run(job, ["7zz", "l", "-slt", "-ba", "-sccUTF-8", archive], out=take)
    if "path" in item:
        entries.append(dict(item))
    return code, lines, entries


def strip_levels(job, tmp, strip):
    if strip <= 0:
        return
    holder = tempfile.mkdtemp(prefix=".sylfiles-", dir=os.path.dirname(tmp))
    job.temps.append(holder)
    for name in os.listdir(tmp):
        os.rename(os.path.join(tmp, name), os.path.join(holder, name))
    level = [holder]
    for _ in range(strip):
        level = [os.path.join(d, n) for d in level for n in sorted(os.listdir(d)) if os.path.isdir(os.path.join(d, n)) and not os.path.islink(os.path.join(d, n))]
    for d in level:
        for name in os.listdir(d):
            os.rename(os.path.join(d, name), free_path(os.path.join(tmp, name), os.path.isdir(os.path.join(d, name))))


def result(**extra):
    out = {"ok": [], "failed": [], "cancelled": False, "password": "", "skipped": [], "made": [], "moved": [], "trashed": [], "binned": []}
    out.update(extra)
    return out


def unrecognized(lines):
    return any("Unrecognized archive format" in line for line in lines)


def listing(job, archive):
    now = time.time()
    entries = []
    code, lines = run(job, ["bsdtar", "-tvf", archive], out=lambda b: entries.append(parse(b, now)))
    entries = [e for e in entries if e is not None]
    if code != 0 and single(archive) and unrecognized(lines):
        name = stem_of(os.path.basename(archive))
        return result(entries=[{"path": name, "dir": False, "size": 0, "mtime": int(os.stat(archive).st_mtime * 1000), "link": ""}])
    if code != 0 and unsupported(lines):
        if job.secret is None:
            return result(entries=[], password="needed")
        missing = seven_missing(archive)
        if missing is not None:
            return missing
        code, lines, entries = seven_entries(job, archive)
    pw = password_state(job, lines)
    if code != 0 and (pw or not entries):
        return result(entries=[], password=pw, failed=[] if pw else [{"path": archive, "error": problem(lines, "This archive cannot be read")}])
    return result(entries=entries)


def umask():
    mask = os.umask(0)
    os.umask(mask)
    return mask


def place(job, clashes, tmp, dest, mode, stem, archive, out):
    tops = sorted(os.listdir(tmp))
    if mode == "into" or (mode == "smart" and len(tops) == 1):
        for top in tops:
            final = put(job, clashes, "move", os.path.join(tmp, top), os.path.join(dest, top), out, archive)
            if final is not None:
                out.ok.append([archive, final])
        shutil.rmtree(tmp, ignore_errors=True)
    else:
        target = os.path.join(dest, stem or "Extracted")
        os.chmod(tmp, 0o777 & ~umask())
        final = put(job, clashes, "move", tmp, target, out, archive)
        if final is not None:
            out.ok.append([archive, final])
        if os.path.isdir(tmp):
            shutil.rmtree(tmp, ignore_errors=True)


def extract(job, archive, dest, mode, strip, names, answers=None):
    archive = os.path.abspath(archive)
    stem = stem_of(os.path.basename(archive))
    try:
        os.makedirs(dest, exist_ok=True)
    except OSError as e:
        return result(failed=[{"path": archive, "error": e.strerror or str(e)}])
    tmp = tempfile.mkdtemp(prefix=".sylfiles-", dir=dest)
    job.temps.append(tmp)
    job.total = os.path.getsize(archive)
    target = os.path.realpath(archive)
    job.say({"done": 0, "total": job.total, "name": os.path.basename(archive)})

    def watch(pid):
        pos = position(pid, target)
        if pos > job.done:
            job.done = min(pos, job.total)
            job.tick(os.path.basename(archive))

    args = ["bsdtar", "-x", "-f", archive, "-C", tmp]
    if strip > 0:
        args += ["--strip-components", str(strip)]
    code, lines = run(job, args + ["--"] + [pattern(n) for n in names], watch=watch)
    if code != 0 and unsupported(lines):
        if job.secret is None:
            return result(password="needed")
        missing = seven_missing(archive)
        if missing is not None:
            return missing
        shutil.rmtree(tmp, ignore_errors=True)
        os.makedirs(tmp, mode=0o700)
        code, lines = run(job, ["7zz", "x", "-y", "-bso0", "-bsp0", "-sccUTF-8", "-spd", "-o" + tmp, archive, "--"] + list(names), watch=watch)
        if code == 0:
            strip_levels(job, tmp, strip)
    if code != 0 and single(archive) and unrecognized(lines) and not os.listdir(tmp):
        with open(os.path.join(tmp, stem or "data"), "wb") as f:
            p = subprocess.Popen(["bsdcat", archive], stdin=subprocess.DEVNULL, stdout=f, stderr=subprocess.PIPE, env=ENV, start_new_session=True)
            job.child = p
            while p.poll() is None:
                watch(p.pid)
                time.sleep(0.1)
            lines = p.stderr.read().decode("utf-8", "replace").splitlines()
            p.stderr.close()
            code = p.returncode
            job.child = None
        if code != 0:
            return result(failed=[{"path": archive, "error": problem(lines, "This file cannot be unpacked")}])
    pw = password_state(job, lines)
    if code != 0 and (pw or not os.listdir(tmp)):
        return result(password=pw, failed=[] if pw else [{"path": archive, "error": problem(lines, "This archive cannot be read")}])
    if not os.listdir(tmp):
        return result(failed=[{"path": archive, "error": "Nothing to extract"}])
    out = Outcome()
    if code != 0:
        out.fail(archive, problem(lines, "Some files could not be extracted"))
    job.done = job.total
    job.tick("", True)
    try:
        place(job, Clashes(job, answers, "extract"), tmp, dest, mode, stem, archive, out)
    except Cancelled:
        out.cancelled = True
    return result(**out.result())


def level_option(name, level):
    low = name.lower()
    if level == "normal" or low.endswith(".tar"):
        return []
    if level == "fast":
        return ["--options", "compression-level=1"]
    return ["--options", "compression-level=" + ("19" if low.endswith((".zst", ".tzst")) else "9")]


def sizes(base, names):
    found = {}
    for name in names:
        top = os.path.join(base, name)
        if os.path.isdir(top) and not os.path.islink(top):
            for root, dirs, files in os.walk(top):
                for f in files:
                    p = os.path.join(root, f)
                    try:
                        found[os.path.relpath(p, base)] = 0 if os.path.islink(p) else os.lstat(p).st_size
                    except OSError:
                        pass
        else:
            found[name] = size_of(top)
    return found


def compress(job, out, level, base, names, answers=None):
    final = os.path.abspath(out)
    replacing = False
    clashes = Clashes(job, answers, "compress")
    while os.path.lexists(final):
        answer = clashes.decide("", final, base, {"dir": False, "size": -1, "time": 0, "count": 0}, ["replace", "skip", "both", "rename"])
        if answer["do"] == "skip":
            return result(skipped=[final])
        if answer["do"] == "both":
            final = free_path(final, False)
        elif answer["do"] == "rename":
            final = os.path.join(os.path.dirname(final), answer["name"])
            continue
        else:
            replacing = True
        break
    folder, name = os.path.split(final)
    tmp = os.path.join(folder, ".syl-%d-%s" % (os.getpid(), name))
    job.temps.append(tmp)
    known = sizes(base, names)
    job.total = sum(known.values())
    job.say({"done": 0, "total": job.total, "name": name})

    def added(path):
        job.done += known.get(path.rstrip("/"), 0)
        job.tick(os.path.basename(path))

    code, lines = run(job, ["bsdtar", "-a", "-c", "-v", "-f", tmp] + level_option(name, level) + ["-C", base, "--"] + names, on_line=added)
    if code != 0:
        return result(failed=[{"path": final, "error": problem(lines, "The archive could not be made")}])
    out = Outcome()
    if replacing:
        bin_into(out, final)
    os.rename(tmp, final)
    job.temps.remove(tmp)
    job.done = job.total
    job.tick("", True)
    return result(ok=[["", final]], made=[final], trashed=out.trashed, binned=out.binned)


def clean_path(path):
    return re.sub(r"^(\./|/)+", "", path).rstrip("/")


def rebuild(job, archive, extra):
    folder, name = os.path.split(archive)
    tmp = os.path.join(folder, ".syl-%d-%s" % (os.getpid(), name))
    job.temps.append(tmp)
    job.total = os.path.getsize(archive)
    target = os.path.realpath(archive)

    def watch(pid):
        pos = position(pid, target)
        if pos > job.done:
            job.done = min(pos, job.total)
            job.tick(name)

    code, lines = run(job, ["bsdtar", "-a", "-c", "-f", tmp] + extra(archive), watch=watch)
    if code != 0:
        return False, lines
    os.chmod(tmp, stat.S_IMODE(os.stat(archive).st_mode))
    os.replace(tmp, archive)
    job.temps.remove(tmp)
    return True, lines


def bre(text):
    return re.sub(r"([\\.\[\]*^$])", r"\\\1", text)


class Inside:
    def __init__(self, entries):
        self.items = {}
        self.raw = {}
        for e in entries:
            path = clean_path(e["path"])
            if not path:
                continue
            self.raw.setdefault(path, []).append(e["path"])
            self.items[path] = {"dir": e["dir"], "size": -1 if e["dir"] else e["size"], "time": e["mtime"]}
            parts = path.split("/")
            for i in range(1, len(parts)):
                self.items.setdefault("/".join(parts[:i]), {"dir": True, "size": -1, "time": 0})

    def has(self, path):
        return path in self.items

    def facts(self, path):
        item = self.items[path]
        prefix = path + "/"
        count = sum(1 for p in self.items if p.startswith(prefix) and "/" not in p[len(prefix):]) if item["dir"] else 0
        return {"dir": item["dir"], "size": item["size"], "time": item["time"], "count": count}

    def drop(self, path):
        prefix = path + "/"
        gone = [p for p in self.items if p == path or p.startswith(prefix)]
        raws = []
        for p in gone:
            del self.items[p]
            raws += self.raw.pop(p, [])
        return raws or [path]

    def take(self, path, folder):
        self.items[path] = {"dir": folder, "size": -1, "time": int(time.time() * 1000)}
        parts = path.split("/")
        for i in range(1, len(parts)):
            self.items.setdefault("/".join(parts[:i]), {"dir": True, "size": -1, "time": 0})

    def free(self, path, folder):
        return clean_path(free_path("/" + path, folder, exists=lambda p: clean_path(p) in self.items))


def add(job, archive, inner, sources, answers=None):
    archive = os.path.abspath(archive)
    found = listing(job, archive)
    if found["password"] or found["failed"]:
        return result(failed=[{"path": archive, "error": "Archives with a password cannot be changed" if found["password"] else found["failed"][0]["error"]}])
    inside = Inside(found["entries"])
    clashes = Clashes(job, answers, "add")
    out = Outcome()
    plan = []
    drops = []

    def place(src, dest):
        folder = os.path.isdir(src) and not os.path.islink(src)
        while inside.has(dest):
            mine = inside.facts(dest)
            theirs = {"dir": folder, "size": -1 if folder else os.lstat(src).st_size, "time": int(os.lstat(src).st_mtime * 1000), "count": len(os.listdir(src)) if folder else 0}
            answer = clashes.decide(src, archive + "/" + dest, os.path.dirname(src), theirs, None, mine, os.path.basename(inside.free(dest, folder)))
            do = answer["do"]
            if do == "skip":
                out.skipped.append(src)
                return None
            if do == "both":
                dest = inside.free(dest, folder)
            elif do == "rename":
                dest = (dest.rsplit("/", 1)[0] + "/" if "/" in dest else "") + answer["name"]
            elif do == "merge" and folder and mine["dir"]:
                for name in sorted(os.listdir(src)):
                    place(os.path.join(src, name), dest + "/" + name)
                return dest
            else:
                drops.extend(inside.drop(dest))
                break
        inside.take(dest, folder)
        plan.append((src, dest))
        return dest

    try:
        for src in sources:
            src = os.path.abspath(src)
            if not os.path.lexists(src):
                continue
            final = place(src, (inner + "/" if inner else "") + os.path.basename(src.rstrip("/")))
            if final is not None:
                out.ok.append([src, archive + "/" + final])
    except Cancelled:
        return result(cancelled=True, skipped=out.skipped)
    if not plan:
        if out.skipped:
            return result(skipped=out.skipped)
        return result(failed=[{"path": archive, "error": "Nothing to add"}])
    part = os.path.join(os.path.dirname(archive), ".syl-%d-part.tar" % os.getpid())
    job.temps.append(part)
    for src, dest in plan:
        parent, base = os.path.split(src.rstrip("/"))
        rule = "\x01^%s\x01%s\x01" % (bre(base), dest.replace("\\", "\\\\").replace("&", "\\&"))
        code, lines = run(job, ["bsdtar", "-c" if not os.path.exists(part) else "-r", "-f", part, "-C", parent, "-s", rule, "--", base])
        if code != 0:
            return result(failed=[{"path": src, "error": problem(lines, "It could not be added")}])
    sources_of = lambda a: ["@" + a, "@" + part]
    if drops:
        kept = os.path.join(os.path.dirname(archive), ".syl-%d-kept.tar" % os.getpid())
        job.temps.append(kept)
        rules = []
        for d in drops:
            rules += ["--exclude", pattern(d.rstrip("/"))]
        code, lines = run(job, ["bsdtar", "-c", "-f", kept] + rules + ["@" + archive])
        if code != 0:
            return result(failed=[{"path": archive, "error": problem(lines, "The archive could not be changed")}])
        sources_of = lambda a: ["@" + kept, "@" + part]
    done, lines = rebuild(job, archive, sources_of)
    if not done:
        return result(failed=[{"path": archive, "error": problem(lines, "The archive could not be changed")}])
    job.tick("", True)
    out.made = [archive + "/" + d for _, d in plan]
    return result(**out.result())


def remove(job, archive, paths):
    archive = os.path.abspath(archive)
    rules = []
    for p in paths:
        rules += ["--exclude", pattern(p)]
    done, lines = rebuild(job, archive, lambda a: rules + ["@" + a])
    if not done:
        if locked(lines):
            return result(failed=[{"path": archive, "error": "Archives with a password cannot be changed"}])
        return result(failed=[{"path": archive, "error": problem(lines, "The archive could not be changed")}])
    job.tick("", True)
    return result(ok=[[archive + "/" + p, ""] for p in paths])


USAGE = "usage: archive.py [--ask] [--clashes] list ARCHIVE | extract ARCHIVE DEST smart|folder|into STRIP [NAME...] | compress OUT fast|normal|best BASE NAME... | add ARCHIVE INNER SRC... | remove ARCHIVE PATH...\n"


def main(argv, out, stdin=sys.stdin):
    args = argv[1:]
    job = Work(out)
    if args[:1] == ["--ask"]:
        job.secret = stdin.readline().rstrip("\n")
        args = args[1:]
    answers = None
    if args[:1] == ["--clashes"]:
        answers = stdin
        args = args[1:]
    if not args:
        out.write(USAGE)
        return 2
    verb, rest = args[0], args[1:]

    def stop(signum, frame):
        raise Cancelled()

    signal.signal(signal.SIGTERM, stop)
    try:
        if verb == "list" and len(rest) == 1:
            outcome = listing(job, rest[0])
        elif verb == "extract" and len(rest) >= 4 and rest[2] in ("smart", "folder", "into") and rest[3].isdigit():
            outcome = extract(job, rest[0], rest[1], rest[2], int(rest[3]), rest[4:], answers)
        elif verb == "compress" and len(rest) >= 4 and rest[1] in ("fast", "normal", "best"):
            outcome = compress(job, rest[0], rest[1], rest[2], rest[3:], answers)
        elif verb == "add" and len(rest) >= 3:
            outcome = add(job, rest[0], rest[1].strip("/"), rest[2:], answers)
        elif verb == "remove" and len(rest) >= 2:
            outcome = remove(job, rest[0], rest[1:])
        else:
            out.write(USAGE)
            return 2
    except Cancelled:
        outcome = result(cancelled=True)
    except OSError as e:
        outcome = result(failed=[{"path": rest[0] if rest else "", "error": e.strerror or str(e)}])
    finally:
        job.secret = None
        job.clean()
    job.say(outcome)
    return 0 if not outcome["failed"] and not outcome["cancelled"] and not outcome["password"] else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv, sys.stdout))
