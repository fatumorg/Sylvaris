import importlib.util
import os
import tempfile
import unittest
from unittest import mock

spec = importlib.util.spec_from_file_location("vault", os.path.join(os.path.dirname(__file__), "..", "shell", "helpers", "vault.py"))
vault = importlib.util.module_from_spec(spec)
spec.loader.exec_module(vault)

WRONG = "Error unlocking /dev/loop7: Failed to activate device: Incorrect passphrase."


def stick(**extra):
    return dict({"path": "/dev/sdb", "type": "disk", "size": 32, "model": "Stick ", "tran": "usb", "mountpoints": [None]}, **extra)


class Open(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)
        self.path = os.path.join(os.path.realpath(self.dir.name), "a.hc")
        with open(self.path, "w") as f:
            f.write("x")
        for name, value in (("loop_of", ""), ("mount_of", "")):
            patcher = mock.patch.object(vault, name, return_value=value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def fake(self, fails=None):
        answers = {
            "loop-setup": "Mapped file %s as /dev/loop7.\n" % self.path,
            "unlock": "Unlocked /dev/loop7 as /dev/dm-3.\n",
            "mount": "Mounted /dev/dm-3 at /run/media/ada/My files\n",
        }

        def run(*args, secret=None):
            self.calls.append((args[0], secret))
            if fails and args[0] in fails:
                raise vault.Failed(fails[args[0]])
            return answers.get(args[0], "")

        return mock.patch.object(vault, "udisks", run)

    def test_opens_and_says_where(self):
        with self.fake():
            self.assertEqual(vault.open_vault(self.path, "pass"), "/run/media/ada/My files")
        self.assertEqual(self.calls, [("loop-setup", None), ("unlock", "pass"), ("mount", None)])

    def test_a_wrong_passphrase_leaves_no_loop_device(self):
        with self.fake({"unlock": WRONG}), self.assertRaises(vault.Failed):
            vault.open_vault(self.path, "nope")
        self.assertEqual([c[0] for c in self.calls], ["loop-setup", "unlock", "loop-delete"])

    def test_veracrypt_gets_its_passphrase_over_dbus(self):
        bus = mock.Mock()
        with self.fake({"unlock": "Error unlocking /dev/loop7: No key available to unlock device /dev/loop7"}), mock.patch.object(vault, "Bus", return_value=bus), mock.patch.object(vault, "cleartext_of", return_value="/dev/dm-3"):
            self.assertEqual(vault.open_vault(self.path, "pass"), "/run/media/ada/My files")
        self.assertEqual(bus.call.call_args.args[1:5], (".Encrypted", "Unlock", "(sa{sv})", "pass"))

    def test_a_failed_mount_locks_again(self):
        with self.fake({"mount": "wrong fs type"}), self.assertRaises(vault.Failed):
            vault.open_vault(self.path, "pass")
        self.assertEqual([c[0] for c in self.calls][-2:], ["lock", "loop-delete"])

    def test_a_vault_that_is_open_already_is_only_shown(self):
        with self.fake(), mock.patch.object(vault, "loop_of", return_value="/dev/loop7"), mock.patch.object(vault, "cleartext_of", return_value="/dev/dm-3"), mock.patch.object(vault, "mount_of", return_value="/run/media/ada/x"):
            self.assertEqual(vault.open_vault(self.path, ""), "/run/media/ada/x")
        self.assertEqual(self.calls, [])

    def test_an_automounter_that_was_faster_is_fine(self):
        with self.fake({"mount": "Device /dev/dm-3 is already mounted at `/run/media/ada/x'."}):
            self.assertEqual(vault.open_vault(self.path, "pass"), "/run/media/ada/x")


class Wipe(unittest.TestCase):
    def test_a_plain_stick_may_be_erased(self):
        vault.wipeable(stick(children=[stick(type="part", path="/dev/sdb1", mountpoints=["/run/media/ada/x"])]), "32", "Stick")

    def test_internal_disks_and_partitions_are_refused(self):
        for disk in (stick(tran="nvme"), stick(tran="sata"), stick(tran=None), stick(type="part"), stick(type="loop")):
            with self.assertRaises(vault.Failed):
                vault.wipeable(disk, "32", "Stick")

    def test_a_swapped_drive_is_refused(self):
        for size, model in (("33", "Stick"), ("32", "Other")):
            with self.assertRaises(vault.Failed):
                vault.wipeable(stick(), size, model)

    def test_a_usb_disk_the_system_runs_from_is_refused(self):
        for mount in ("/", "/boot", "/home", "/nix/store", "/data", "[SWAP]"):
            inner = stick(type="part", children=[stick(type="crypt", mountpoints=[mount])])
            with self.assertRaises(vault.Failed):
                vault.wipeable(stick(children=[inner]), "32", "Stick")


class Create(unittest.TestCase):
    def test_nothing_stays_behind_when_it_fails(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "v.luks")
            bus = mock.Mock()
            bus.call.side_effect = vault.Failed("no")
            with mock.patch.object(vault, "Bus", return_value=bus), mock.patch.object(vault, "udisks", return_value="Mapped file x as /dev/loop7."), self.assertRaises(vault.Failed):
                vault.create_vault(path, "32", "v", "secret")
            self.assertEqual(os.listdir(d), [])

    def test_an_existing_file_is_never_touched(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "v.luks")
            with open(path, "w") as f:
                f.write("mine")
            with mock.patch.object(vault, "Bus"), self.assertRaises(vault.Failed):
                vault.create_vault(path, "32", "v", "secret")
            with open(path) as f:
                self.assertEqual(f.read(), "mine")


if __name__ == "__main__":
    unittest.main()
