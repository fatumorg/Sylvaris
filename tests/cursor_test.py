import importlib.util
import io
import json
import os
import struct
import subprocess
import sys
import tarfile
import tempfile
import unittest
import zipfile
from array import array
from pathlib import Path
from unittest import mock

HELPER = Path(__file__).resolve().parent.parent / "shell" / "helpers" / "cursor.py"
spec = importlib.util.spec_from_file_location("cursor_helper", HELPER)
C = importlib.util.module_from_spec(spec)
spec.loader.exec_module(C)

BLACK, WHITE, RED = 0xFF000000, 0xFFFFFFFF, 0xFFFF0000


def square(size, delay=0):
    edge = max(1, size // 8)
    px = array("I")
    for y in range(size):
        for x in range(size):
            px.append(WHITE if min(x, y, size - 1 - x, size - 1 - y) < edge else BLACK)
    return (size, size, size, 2, 3, delay, px)


def theme(root, name, sizes=(24, 48), files=("left_ptr",)):
    folder = Path(root) / name / "cursors"
    folder.mkdir(parents=True)
    for f in files:
        C.write_cursor(folder / f, [square(s) for s in sizes])
    os.symlink("left_ptr", folder / "default")
    (folder.parent / "index.theme").write_text("[Icon Theme]\nName=" + name + " Pretty\n")
    return folder.parent


def bmp_cursor(size=32, spot=(4, 5), color=(0, 0, 255)):
    row = bytes(color) + b"\xff"
    body = struct.pack("<IiiHHIIiiII", 40, size, size * 2, 1, 32, 0, 0, 0, 0, 0, 0) + row * size * size + bytes((size + 31) // 32 * 4 * size)
    return struct.pack("<HHH", 0, 2, 1) + struct.pack("<BBBBHHII", size, size, 0, 0, spot[0], spot[1], len(body), 22) + body


def ani(frames, rates):
    chunk = lambda k, d: k + struct.pack("<I", len(d)) + d + b"\0" * (len(d) % 2)
    body = chunk(b"anih", struct.pack("<9I", 36, len(frames), len(frames), 0, 0, 0, 0, 6, 1))
    body += chunk(b"rate", struct.pack("<%dI" % len(rates), *rates))
    body += chunk(b"LIST", b"fram" + b"".join(chunk(b"icon", f) for f in frames))
    return b"RIFF" + struct.pack("<I", len(body) + 4) + b"ACON" + body


class Resources(unittest.TestCase):
    def test_cursor_lines_are_replaced_and_the_rest_kept(self):
        old = "XTerm*font:\tfixed\nXcursor.theme:\tOld\nXcursor*size: 40\nXcursor.theme_core:\ttrue\n"
        self.assertEqual(C.resources(old, "New", 12), "XTerm*font:\tfixed\nXcursor.theme_core:\ttrue\nXcursor.theme:\tNew\nXcursor.size:\t12\n")
        self.assertEqual(C.resources(old, "", 0), "XTerm*font:\tfixed\nXcursor.theme_core:\ttrue\n")


class CursorTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.system = self.root / "system"
        self.system.mkdir()
        env = {"HOME": str(self.root), "XDG_DATA_HOME": str(self.root / "data"), "XDG_CACHE_HOME": str(self.root / "cache"), "XCURSOR_PATH": str(self.system), "XDG_DATA_DIRS": str(self.root / "none")}
        patch = mock.patch.dict(os.environ, env)
        patch.start()
        self.addCleanup(patch.stop)
        told = mock.patch.object(C, "tell_toolkits")
        self.told = told.start()
        self.addCleanup(told.stop)
        self.icons = self.root / "data" / "icons"

    def test_files_survive_a_round_trip(self):
        path = self.root / "a"
        C.write_cursor(path, [square(24, 50), square(48)])
        self.assertEqual(C.read_cursor(path), [square(24, 50), square(48)])

    def test_damaged_files_are_refused(self):
        path = self.root / "a"
        C.write_cursor(path, [square(24)])
        raw = path.read_bytes()
        for bad in (b"", b"Xcur", raw[:200], b"nope" + raw[4:]):
            path.write_bytes(bad)
            with self.assertRaises(C.Problem):
                C.read_cursor(path)

    def test_recolor_moves_fill_and_outline_and_keeps_other_colors(self):
        image = square(24)
        source = C.main_colors([image])
        self.assertEqual(source, ((0, 0, 0), (255, 255, 255)))
        paint = C.Paint(source, ((255, 0, 0), (0, 0, 255)))
        self.assertEqual(paint[BLACK], 0xFFFF0000)
        self.assertEqual(paint[WHITE], 0xFF0000FF)
        self.assertEqual(paint[0], 0)
        self.assertEqual(paint[0xFF00FF00], 0xFF00FF00)
        self.assertLessEqual(max(paint[0x80808080] >> s & 255 for s in (16, 8, 0)), 0x80)

    def test_scaling_keeps_the_hotspot_and_colors(self):
        big = C.at_size([square(24), square(48)], 96)[0]
        self.assertEqual(big[:5], (96, 96, 96, 5, 7))
        self.assertEqual(big[6][96 * 48 + 48], BLACK)
        self.assertTrue(all(p >> 24 == 255 for p in big[6]))
        small = C.at_size([square(48)], 16)[0]
        self.assertEqual(small[:3], (16, 16, 16))
        self.assertEqual(small[6][16 * 8 + 8], BLACK)

    def test_an_untouched_theme_is_used_as_it_is(self):
        theme(self.system, "Plain")
        self.assertEqual(C.use(["Plain", "24", "0"])["theme"], "Plain")
        self.assertIn("Inherits=Plain", (self.icons / "default" / "index.theme").read_text())
        self.told.assert_called_with("Plain", 24)

    def test_colors_and_sizes_make_a_copy_and_leave_the_original(self):
        path = theme(self.system, "Plain")
        before = (path / "cursors" / "left_ptr").read_bytes()
        out = C.use(["Plain", "30", "1", "#ff0000", "#0000ff"])
        made = self.icons / out["theme"] / "cursors"
        images = C.read_cursor(made / "left_ptr")
        self.assertEqual([i[0] for i in images], [30, 48, 90])
        self.assertEqual(images[1][6][48 * 24 + 24], RED)
        self.assertEqual(os.readlink(made / "left_ptr") if (made / "left_ptr").is_symlink() else os.readlink(made / "default"), "default" if (made / "left_ptr").is_symlink() else "left_ptr")
        self.assertEqual((path / "cursors" / "left_ptr").read_bytes(), before)
        self.assertEqual(C.use(["Plain", "30", "1", "#ff0000", "#0000ff"])["theme"], out["theme"])
        self.assertEqual([t["name"] for t in C.listing([])["themes"]], ["Plain"])

    def test_old_copies_are_cleared(self):
        theme(self.system, "Plain")
        for size in (30, 31, 32, 33, 34):
            C.use(["Plain", str(size), "0"])
        self.assertEqual(len([d for d in os.listdir(self.icons) if d.startswith(C.PREFIX)]), 3)

    def test_someone_elses_default_is_left_alone(self):
        theme(self.system, "Plain")
        mine = self.icons / "default"
        mine.mkdir(parents=True)
        (mine / "index.theme").write_text("[Icon Theme]\nInherits=Other\n")
        C.use(["Plain", "24", "0"])
        self.assertIn("Inherits=Other", (mine / "index.theme").read_text())

    def test_reset_removes_our_default(self):
        theme(self.system, "Plain")
        C.use(["Plain", "24", "0"])
        C.reset([])
        self.assertFalse((self.icons / "default" / "index.theme").exists())

    def test_the_system_theme_is_the_base_when_none_is_picked(self):
        theme(self.system, "Alpha")
        theme(self.system, "Beta")
        with mock.patch.dict(os.environ, {"XCURSOR_THEME": "Beta"}):
            self.assertEqual(C.use(["", "24", "0"])["theme"], "Beta")
        with mock.patch.dict(os.environ, {"XCURSOR_THEME": ""}):
            self.assertEqual(C.listing([])["system"], "Alpha")
            (self.system / "default").mkdir()
            (self.system / "default" / "index.theme").write_text("[Icon Theme]\nInherits=Beta\n")
            self.assertEqual(C.listing([])["system"], "Beta")

    def test_bad_names_and_colors_are_refused(self):
        for args in (["../x", "24", "0"], ["Missing", "24", "0"], ["a'b", "24", "0"], ["Plain", "4000", "0"], ["Plain", "24", "0", "red", "blue"]):
            with self.assertRaises(C.Problem):
                C.use(args)

    def test_listing_previews_every_shape_found(self):
        theme(self.system, "Plain", files=("left_ptr", "xterm"))
        found = C.listing([])["themes"][0]
        self.assertEqual((found["label"], found["sizes"], found["fill"], found["outline"]), ("Plain Pretty", [24, 48], "#000000", "#ffffff"))
        self.assertEqual([s["shape"] for s in found["shapes"]], ["arrow", "text"])
        self.assertTrue(Path(found["shapes"][0]["file"]).read_bytes().startswith(b"\x89PNG"))
        w, h, pixels = C.unpng(Path(found["shapes"][0]["file"]).read_bytes())
        self.assertEqual((w, h, pixels), (48, 48, square(48)[6]))

    def test_import_from_archives_and_remove(self):
        source = theme(self.root / "src", "Packed")
        tar = self.root / "packed.tar.gz"
        with tarfile.open(tar, "w:gz") as t:
            t.add(source, "Packed")
        self.assertEqual(C.bring([str(tar)])["added"], ["Packed"])
        self.assertTrue((self.icons / "Packed" / "cursors" / "default").is_symlink())
        self.assertTrue(C.listing([])["themes"][0]["imported"])
        with self.assertRaisesRegex(C.Problem, "already installed"):
            C.bring([str(tar)])
        C.remove(["Packed"])
        self.assertFalse((self.icons / "Packed").exists())
        packed = self.root / "packed.zip"
        with zipfile.ZipFile(packed, "w") as z:
            z.write(source / "cursors" / "left_ptr", "Packed/cursors/left_ptr")
            link = zipfile.ZipInfo("Packed/cursors/default")
            link.external_attr = 0o120777 << 16
            z.writestr(link, "left_ptr")
        C.bring([str(packed)])
        self.assertTrue((self.icons / "Packed" / "cursors" / "default").exists())

    def test_only_imported_themes_can_be_removed(self):
        theme(self.system, "Plain")
        with self.assertRaises(C.Problem):
            C.remove(["Plain"])

    def test_archives_cannot_escape_or_carry_foreign_files(self):
        bad = self.root / "bad.tar"
        with tarfile.open(bad, "w") as t:
            info = tarfile.TarInfo("../../evil")
            info.size = 1
            t.addfile(info, io.BytesIO(b"x"))
        with self.assertRaises(C.Problem):
            C.bring([str(bad)])
        source = theme(self.root / "src", "Leaky")
        (self.root / "secret").write_text("secret")
        os.symlink(self.root / "secret", source / "cursors" / "wait")
        (source / "cursors" / "help").write_text("#!/bin/sh")
        C.bring([str(source)])
        self.assertEqual(sorted(os.listdir(self.icons / "Leaky" / "cursors")), ["default", "left_ptr"])

    def test_windows_cursors_with_an_inf(self):
        pack = self.root / "win"
        pack.mkdir()
        (pack / "a1.cur").write_bytes(bmp_cursor())
        (pack / "a2.ani").write_bytes(ani([bmp_cursor(), bmp_cursor(color=(0, 255, 0))], [3, 6]))
        (pack / "install.inf").write_text('[Scheme.Reg]\nHKCU,"Control Panel\\Cursors\\Schemes","%SCHEME%",,"%10%\\%DIR%\\%one%,,,%10%\\%DIR%\\%two%"\n[Strings]\nDIR = "Cursors\\x"\nSCHEME = "Neon Night"\none = "a1.cur"\ntwo = "a2.ani"\n')
        self.assertEqual(C.bring([str(pack)])["added"], ["Neon Night"])
        folder = self.icons / "Neon Night" / "cursors"
        arrow = C.read_cursor(folder / "left_ptr")[0]
        self.assertEqual(arrow[:5], (32, 32, 32, 4, 5))
        self.assertEqual(arrow[6][0], RED)
        self.assertEqual([i[5] for i in C.read_cursor(folder / "watch")], [50, 100])

    def test_windows_cursors_by_name_and_single_files(self):
        pack = self.root / "Soft Pack"
        pack.mkdir()
        for name in ("Normal Select.cur", "Link Select.cur", "Busy.cur", "Diagonal Resize 1.cur", "Vertical Resize.cur", "Text Select.cur", "Unavailable.cur", "Working in Background.cur"):
            (pack / name).write_bytes(bmp_cursor())
        self.assertEqual(sorted(C.guess({n: n for n in os.listdir(pack)})), ["arrow", "diagonal1", "link", "no", "starting", "text", "vertical", "wait"])
        self.assertEqual(C.bring([str(pack)])["added"], ["Soft Pack"])
        self.assertEqual(C.bring([str(pack / "Busy.cur")])["added"], ["Busy"])

    def test_damaged_windows_cursors_are_refused(self):
        for i, bad in enumerate((b"", b"\0\0\2\0\1\0", bmp_cursor()[:80], b"RIFF\4\0\0\0ACON")):
            path = self.root / ("b%d.cur" % i)
            path.write_bytes(bad)
            with self.assertRaises(C.Problem):
                C.bring([str(path)])
        self.assertEqual([d for d in os.listdir(self.icons)] if self.icons.exists() else [], [])

    def test_shaking_is_told_from_moving(self):
        calm = C.Shake()
        self.assertFalse(any(calm.feed(i * 0.03, i * 60, i * 10) for i in range(40)))
        jitter = C.Shake()
        self.assertFalse(any(jitter.feed(i * 0.03, 100 + i % 2 * 4, 100) for i in range(40)))
        wild = C.Shake()
        spots = [0, 150, 300, 150, 0, 150, 300, 150, 0, 150, 300, 150, 0]
        self.assertTrue(any(wild.feed(i * 0.03, x, 0) for i, x in enumerate(spots)))
        self.assertFalse(any([wild.feed(1.5 + i * 0.03, 0, 0) for i in range(5)]))

    def test_command_line_reports_problems_as_json(self):
        r = subprocess.run([sys.executable, "-I", HELPER, "import", "/nope"], capture_output=True, text=True)
        self.assertEqual((r.returncode, json.loads(r.stdout)["ok"]), (1, False))


if __name__ == "__main__":
    unittest.main()
