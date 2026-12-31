#!/usr/bin/env python3
import hashlib
import json
import math
import os
import re
import shutil
import signal
import stat
import struct
import subprocess
import sys
import tarfile
import tempfile
import time
import zipfile
import zlib
from array import array
from collections import Counter

IMAGE = 0xFFFD0002
PREFIX = "Sylvaris-"
MARK = "X-Sylvaris=imported"
NOTE = "Comment=Set by Sylvaris"
LIMIT = 512 * 1024 * 1024
FILES = 20000
SHAPES = {
    "arrow": ["left_ptr", "default", "arrow"],
    "hand": ["pointer", "hand2", "hand1", "hand"],
    "text": ["text", "xterm", "ibeam"],
    "wait": ["wait", "watch"],
    "move": ["move", "fleur", "all-scroll"],
    "grab": ["grab", "openhand"],
    "cross": ["crosshair", "cross"],
    "blocked": ["not-allowed", "crossed_circle", "forbidden"],
    "resize": ["ew-resize", "sb_h_double_arrow", "col-resize"],
}
ROLES = [
    ("arrow", ["left_ptr", "default", "arrow", "top_left_arrow"]),
    ("help", ["help", "question_arrow", "whats_this", "left_ptr_help"]),
    ("starting", ["progress", "left_ptr_watch", "half-busy"]),
    ("wait", ["wait", "watch"]),
    ("cross", ["crosshair", "cross", "tcross", "cell"]),
    ("text", ["text", "xterm", "ibeam", "vertical-text"]),
    ("pen", ["pencil", "draft"]),
    ("no", ["not-allowed", "crossed_circle", "forbidden", "no-drop", "circle"]),
    ("vertical", ["ns-resize", "n-resize", "s-resize", "row-resize", "sb_v_double_arrow", "top_side", "bottom_side", "size_ver", "v_double_arrow", "split_v"]),
    ("horizontal", ["ew-resize", "e-resize", "w-resize", "col-resize", "sb_h_double_arrow", "left_side", "right_side", "size_hor", "h_double_arrow", "split_h"]),
    ("diagonal1", ["nwse-resize", "nw-resize", "se-resize", "top_left_corner", "bottom_right_corner", "size_fdiag"]),
    ("diagonal2", ["nesw-resize", "ne-resize", "sw-resize", "top_right_corner", "bottom_left_corner", "size_bdiag"]),
    ("move", ["move", "fleur", "all-scroll", "size_all", "grabbing", "closedhand", "dnd-move"]),
    ("up", ["up-arrow", "up_arrow", "center_ptr", "sb_up_arrow"]),
    ("link", ["pointer", "hand2", "hand1", "hand", "pointing_hand", "grab", "openhand"]),
]
GUESSES = [
    ("starting", r"appstart|starting|working|background|progress|\bwork"),
    ("help", r"help|question"),
    ("no", r"unavail|not.?allowed|forbid|\bno\b|block"),
    ("diagonal1", r"diag\D*1|dgn1|nwse|size.?nwse"),
    ("diagonal2", r"diag\D*2|dgn2|nesw|size.?nesw"),
    ("vertical", r"vert|\bns\b|size.?ns"),
    ("horizontal", r"hori?z|\bew\b|\bwe\b|size.?we"),
    ("move", r"move|size.?all"),
    ("text", r"text|beam"),
    ("pen", r"handwriting|\bpen\b|nwpen"),
    ("cross", r"cross|precision"),
    ("up", r"alternate|up.?arrow|\bup\b"),
    ("wait", r"wait|busy"),
    ("link", r"link|hand|pointer.?hand"),
    ("arrow", r"arrow|normal|pointer|default|select"),
]


class Problem(Exception):
    pass


def data_home():
    return os.environ.get("XDG_DATA_HOME") or os.path.expanduser("~/.local/share")


def icons_home():
    return os.path.join(data_home(), "icons")


def cache_home():
    return os.path.join(os.environ.get("XDG_CACHE_HOME") or os.path.expanduser("~/.cache"), "sylvaris", "cursors")


def roots():
    if os.environ.get("XCURSOR_PATH"):
        found = os.environ["XCURSOR_PATH"].split(":")
    else:
        found = [os.path.expanduser("~/.icons")]
    found += [icons_home()] + [os.path.join(d, "icons") for d in (os.environ.get("XDG_DATA_DIRS") or "/usr/local/share:/usr/share").split(":") if d]
    return list(dict.fromkeys(os.path.expanduser(d) for d in found if d))


def themes():
    out = {}
    for root in roots():
        try:
            names = sorted(os.listdir(root))
        except OSError:
            continue
        for name in names:
            path = os.path.join(root, name)
            if name not in out and name != "default" and not name.startswith(PREFIX) and shape_file(path, SHAPES["arrow"]):
                out[name] = path
    return out


def shape_file(theme, names):
    for name in names:
        path = os.path.join(theme, "cursors", name)
        if os.path.isfile(path):
            return path
    return None


def index_text(theme):
    try:
        with open(os.path.join(theme, "index.theme"), encoding="utf-8", errors="replace") as f:
            return f.read(65536)
    except OSError:
        return ""


def system_theme(found):
    name = os.environ.get("XCURSOR_THEME", "")
    if name in found:
        return name
    for root in roots():
        text = index_text(os.path.join(root, "default"))
        m = re.search(r"^Inherits\s*=\s*\"?([^\",;\n]+)", text, re.M)
        if m and NOTE not in text and m.group(1).strip() in found:
            return m.group(1).strip()
    return min(found, key=str.lower) if found else ""


def label_of(name, theme):
    m = re.search(r"^Name\s*=\s*(.+)$", index_text(theme), re.M)
    return m.group(1).strip()[:80] if m else name


def imported(theme):
    return os.path.dirname(theme) == icons_home() and not os.path.islink(theme) and MARK in index_text(theme)


def read_cursor(path):
    with open(path, "rb") as f:
        raw = f.read(LIMIT)
    if raw[:4] != b"Xcur" or len(raw) < 16:
        raise Problem("not a cursor file: " + os.path.basename(path))
    out = []
    try:
        head, _, count = struct.unpack_from("<III", raw, 4)
        for i in range(min(count, 65536)):
            kind, nominal, at = struct.unpack_from("<III", raw, head + 12 * i)
            if kind != IMAGE:
                continue
            w, h, x, y, delay = struct.unpack_from("<IIIII", raw, at + 16)
            if not 0 < w <= 1024 or not 0 < h <= 1024 or at + 36 + w * h * 4 > len(raw):
                raise Problem("damaged cursor file: " + os.path.basename(path))
            pixels = array("I")
            pixels.frombytes(raw[at + 36:at + 36 + w * h * 4])
            if sys.byteorder == "big":
                pixels.byteswap()
            out.append((nominal, w, h, x, y, delay, pixels))
    except struct.error:
        raise Problem("damaged cursor file: " + os.path.basename(path))
    if not out:
        raise Problem("empty cursor file: " + os.path.basename(path))
    return out


def write_cursor(path, images):
    toc = b""
    body = b""
    at = 16 + 12 * len(images)
    for nominal, w, h, x, y, delay, pixels in images:
        toc += struct.pack("<III", IMAGE, nominal, at + len(body))
        data = array("I", pixels)
        if sys.byteorder == "big":
            data.byteswap()
        body += struct.pack("<IIIIIIIII", 36, IMAGE, nominal, 1, w, h, min(x, w - 1), min(y, h - 1), delay) + data.tobytes()
    with open(path, "wb") as f:
        f.write(struct.pack("<4sIII", b"Xcur", 16, 0x10000, len(images)) + toc + body)


def parse_hex(text):
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", text):
        raise Problem("expected a color like #5fb3a1")
    return tuple(int(text[i:i + 2], 16) for i in (1, 3, 5))


def far(a, b):
    return math.dist(a, b)


def main_colors(images):
    _, w, h, _, _, _, pixels = max(images, key=lambda i: i[0])
    counts = Counter()
    edge = Counter()
    for r in range(h):
        solid = [(p >> 16 & 255, p >> 8 & 255, p & 255) for p in pixels[r * w:r * w + w] if p >> 24 >= 250]
        counts.update(solid)
        edge.update(solid[:1] + solid[-1:])
    if not counts:
        return (0, 0, 0), None
    outline = edge.most_common(1)[0][0]
    inner = Counter({c: n for c, n in counts.items() if far(c, outline) > 90})
    if sum(inner.values()) < sum(counts.values()) * 0.05:
        return counts.most_common(1)[0][0], None
    return inner.most_common(1)[0][0], outline


class Paint(dict):
    def __init__(self, source, target):
        super().__init__()
        self.fill, self.outline = source
        self.to_fill, self.to_outline = target
        self.axis = tuple(o - f for o, f in zip(self.outline, self.fill)) if self.outline else None
        self.span = sum(a * a for a in self.axis) if self.axis else 0

    def __missing__(self, p):
        a = p >> 24
        if a == 0:
            self[p] = p
            return p
        color = tuple(min(255, (p >> s & 255) * 255 // a) for s in (16, 8, 0))
        if self.axis:
            t = sum((c - f) * x for c, f, x in zip(color, self.fill, self.axis)) / self.span
            t = max(0.0, min(1.0, t))
            away = far(color, tuple(f + t * x for f, x in zip(self.fill, self.axis)))
        else:
            t = 0.0
            away = far(color, self.fill)
        keep = max(0.0, min(1.0, (away - 60) / 40)) if a > 60 else 0.0
        out = 0
        for c, f, o, s in zip(color, self.to_fill, self.to_outline, (16, 8, 0)):
            v = (f + (o - f) * t) * (1 - keep) + c * keep
            out |= int(v * a / 255 + 0.5) << s
        out |= a << 24
        self[p] = out
        return out


def recolor(image, paint):
    return image[:6] + (array("I", [paint[p] for p in image[6]]),)


def shares(size, new):
    step = size / new
    reach = max(1.0, step)
    out = []
    for i in range(new):
        mid = (i + 0.5) * step - 0.5
        part = Counter()
        for j in range(math.floor(mid - reach) + 1, math.ceil(mid + reach)):
            part[min(size - 1, max(0, j))] += 1 - abs(j - mid) / reach
        total = sum(part.values())
        whole = {j: round(v * 256 / total) for j, v in part.items()}
        whole[max(whole, key=whole.get)] += 256 - sum(whole.values())
        out.append([(j, v) for j, v in whole.items() if v > 0])
    return out


def blend(pixels, width, height, new):
    lanes = width * 8
    half = int.from_bytes(b"\x80\0" * (width * 4), "little")
    rows = []
    for r in range(height):
        spread = bytearray(lanes)
        spread[0::2] = pixels[r * width:r * width + width].tobytes()
        rows.append(int.from_bytes(spread, "little"))
    out = array("I")
    for part in shares(height, new):
        out.frombytes(sum((rows[j] * v for j, v in part), half).to_bytes(lanes, "little")[1::2])
    return out


def turn(pixels, width):
    out = array("I")
    for c in range(width):
        out += pixels[c::width]
    return out


def scale(image, nominal):
    old, w, h, x, y, delay, pixels = image
    k = nominal / old
    nw, nh = max(1, round(w * k)), max(1, round(h * k))
    if (nw, nh) != (w, h):
        pixels = turn(blend(turn(blend(pixels, w, h, nh), w), nh, w, nw), nh)
    return (nominal, nw, nh, min(nw - 1, int((x + 0.5) * k)), min(nh - 1, int((y + 0.5) * k)), delay, pixels)


def at_size(images, size):
    sizes = {i[0] for i in images}
    if size in sizes:
        return [i for i in images if i[0] == size]
    larger = [s for s in sizes if s > size]
    pick = min(larger) if larger else max(sizes)
    return [scale(i, size) for i in images if i[0] == pick]


def png(image):
    _, w, h, _, _, _, pixels = image
    rows = bytearray()
    for r in range(h):
        rows.append(0)
        for p in pixels[r * w:r * w + w]:
            a = p >> 24
            if a:
                rows += bytes((min(255, (p >> 16 & 255) * 255 // a), min(255, (p >> 8 & 255) * 255 // a), min(255, (p & 255) * 255 // a), a))
            else:
                rows += b"\0\0\0\0"

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(bytes(rows), 6)) + chunk(b"IEND", b"")


def keep(path, data):
    part = path + ".part"
    with open(part, "wb") as f:
        f.write(data)
    os.replace(part, path)


def colors_of(argv):
    if len(argv) < 2 or argv[0] == "":
        return None
    return parse_hex(argv[0]), parse_hex(argv[1])


def preview(name, theme, colors, shapes):
    folder = cache_home()
    os.makedirs(folder, exist_ok=True)
    arrow = shape_file(theme, SHAPES["arrow"])
    real = os.path.realpath(arrow)
    stamp = os.stat(real)
    key = hashlib.sha256(json.dumps([1, real, stamp.st_mtime_ns, stamp.st_size, colors, shapes]).encode()).hexdigest()[:20]
    saved = os.path.join(folder, key + ".json")
    try:
        with open(saved, encoding="utf-8") as f:
            info = json.load(f)
        if all(os.path.exists(s["file"]) for s in info["shapes"]):
            return info
    except (OSError, ValueError, KeyError, TypeError):
        pass
    first = read_cursor(arrow)
    source = main_colors(first)
    paint = Paint(source, colors) if colors else None
    out = []
    for shape in shapes:
        path = shape_file(theme, SHAPES[shape])
        if path is None:
            continue
        try:
            image = at_size(read_cursor(path), 96 if any(i[0] >= 96 for i in first) else max(i[0] for i in first))[0]
        except (OSError, Problem):
            continue
        if paint is not None:
            image = recolor(image, paint)
        file = os.path.join(folder, key + "-" + shape + ".png")
        keep(file, png(image))
        out.append({"shape": shape, "file": file, "width": image[1] / image[0], "height": image[2] / image[0]})
    to_hex = lambda c: "#%02x%02x%02x" % c if c else ""
    info = {"sizes": sorted({i[0] for i in first}), "fill": to_hex(source[0]), "outline": to_hex(source[1]), "shapes": out}
    keep(saved, json.dumps(info).encode())
    return info


def tidy_cache():
    folder = cache_home()
    old = time.time() - 30 * 86400
    try:
        for entry in os.scandir(folder):
            if entry.stat().st_mtime < old:
                os.unlink(entry.path)
    except OSError:
        pass


def listing(argv):
    colors = colors_of(argv)
    tidy_cache()
    out = []
    found = themes()
    for name, theme in sorted(found.items(), key=lambda t: t[0].lower()):
        try:
            info = preview(name, theme, colors, list(SHAPES))
        except (OSError, Problem):
            continue
        out.append(dict(info, name=name, label=label_of(name, theme), imported=imported(theme)))
    return {"ok": True, "system": system_theme(found), "themes": out}


def theme_path(name):
    found = themes().get(name)
    if found is None:
        raise Problem("no cursor theme called " + name)
    return found


def make_copy(name, theme, colors, sizes, reach):
    arrow = shape_file(theme, SHAPES["arrow"])
    stamp = os.stat(os.path.realpath(arrow))
    key = hashlib.sha256(json.dumps([1, name, os.path.realpath(arrow), stamp.st_mtime_ns, colors, sizes, reach]).encode()).hexdigest()[:10]
    dest = os.path.join(icons_home(), PREFIX + key)
    if os.path.isdir(dest):
        os.utime(dest)
        return PREFIX + key
    os.makedirs(icons_home(), exist_ok=True)
    paint = Paint(main_colors(read_cursor(arrow)), colors) if colors else None
    work = tempfile.mkdtemp(prefix=".sylvaris-", dir=icons_home())
    try:
        made = os.path.join(work, "cursors")
        os.mkdir(made)
        folder = os.path.join(theme, "cursors")
        links = {}
        for file in sorted(os.listdir(folder)):
            path = os.path.join(folder, file)
            real = os.path.realpath(path)
            if not os.path.isfile(real):
                continue
            if real in links:
                os.symlink(links[real], os.path.join(made, file))
                continue
            try:
                images = read_cursor(real)
            except Problem:
                continue
            have = {i[0] for i in images}
            wanted = sorted({s for s in have if reach[0] <= s <= reach[1]} | set(sizes))
            out = [i for s in wanted for i in at_size(images, s)]
            write_cursor(os.path.join(made, file), [recolor(i, paint) for i in out] if paint is not None else out)
            links[real] = file
        with open(os.path.join(work, "index.theme"), "w", encoding="utf-8") as f:
            f.write("[Icon Theme]\nName=" + PREFIX + key + "\n" + NOTE + "\nInherits=" + name + "\n")
        os.chmod(work, 0o755)
        os.rename(work, dest)
    except BaseException:
        shutil.rmtree(work, ignore_errors=True)
        raise
    mine = sorted((e for e in os.scandir(icons_home()) if e.name.startswith(PREFIX) and e.is_dir(follow_symlinks=False)), key=lambda e: e.stat().st_mtime, reverse=True)
    for entry in mine[3:]:
        if NOTE in index_text(entry.path):
            shutil.rmtree(entry.path, ignore_errors=True)
    return PREFIX + key


def set_default(name):
    folder = os.path.join(icons_home(), "default")
    path = os.path.join(folder, "index.theme")
    if os.path.lexists(path) and (os.path.islink(path) or NOTE not in index_text(folder)):
        return False
    if name == "":
        if os.path.lexists(path):
            os.unlink(path)
        return True
    os.makedirs(folder, exist_ok=True)
    keep(path, ("[Icon Theme]\nName=Default\n" + NOTE + "\nInherits=" + name + "\n").encode())
    return True


def resources(old, name, size):
    lines = [l for l in old.splitlines() if not re.match(r"\s*Xcursor[.*](theme|size)\s*:", l)]
    if name:
        lines += ["Xcursor.theme:\t" + name, "Xcursor.size:\t" + str(size)]
    return "".join(l + "\n" for l in lines)


def tell_x11(name, size):
    if not os.environ.get("DISPLAY") or shutil.which("xrdb") is None:
        return
    try:
        old = subprocess.run(["xrdb", "-query"], capture_output=True, text=True, timeout=5, check=True).stdout
        mine = os.path.expanduser("~/.Xdefaults")
        if old.strip() == "" and os.path.isfile(mine):
            with open(mine, encoding="utf-8", errors="replace") as f:
                old = f.read()
        subprocess.run(["xrdb", "-nocpp", "-load"], input=resources(old, name, size), text=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=5, check=False)
    except (OSError, subprocess.SubprocessError):
        pass


def tell_toolkits(name, size):
    tell_x11(name, size)
    if shutil.which("dconf") is None:
        return
    base = "/org/gnome/desktop/interface/"
    pairs = [("cursor-theme", "'" + name + "'"), ("cursor-size", str(size))] if name else [("cursor-theme", None), ("cursor-size", None)]
    for key, value in pairs:
        try:
            subprocess.run(["dconf", "write", base + key, value] if value else ["dconf", "reset", base + key], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=5, check=False)
        except (OSError, subprocess.TimeoutExpired):
            pass


def use(argv):
    name, size, big = argv[0], int(argv[1]), argv[2] == "1"
    colors = colors_of(argv[3:])
    if not 8 <= size <= 256:
        raise Problem("the size must be between 8 and 256")
    if name == "":
        name = system_theme(themes())
    if not re.fullmatch(r"[^/'\"\\\x00-\x1f]{1,120}", name):
        raise Problem("that theme name cannot be used")
    theme = theme_path(name)
    have = {i[0] for i in read_cursor(shape_file(theme, SHAPES["arrow"]))}
    ready = [n for n in have if size * 2 <= n <= size * 4]
    large = min(ready, key=lambda n: abs(n - size * 3)) if ready else max(size * 3 // 2, min(size * 3, 192))
    sizes = [size] + ([large] if big else [])
    applied = name
    if colors or any(s not in have for s in sizes):
        applied = make_copy(name, theme, colors, sizes, [size, size * 2])
    set_default(applied)
    tell_toolkits(applied, size)
    return {"ok": True, "theme": applied, "size": size, "large": large if big else 0}


def reset(argv):
    set_default("")
    tell_toolkits("", 0)
    return {"ok": True}


def safe_name(text):
    name = re.sub(r"[^A-Za-z0-9 ._+-]", "", text).strip(" .")[:80]
    return name if name and name != "default" and not name.startswith(PREFIX) else "Imported cursors"


def stem(path):
    name = os.path.basename(os.path.normpath(path))
    return re.sub(r"(\.tar)?\.(gz|xz|bz2|zst|tgz|txz|tbz2?|tar|zip|cur|ani|inf)$", "", name, flags=re.I)


def unpack(path, dest):
    if zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as z:
            infos = z.infolist()
            if len(infos) > FILES or sum(i.file_size for i in infos) > LIMIT:
                raise Problem("that archive is too big to be a cursor theme")
            links = []
            for info in infos:
                if stat.S_ISLNK(info.external_attr >> 16):
                    links.append((z.read(info).decode("utf-8", "replace"), info.filename))
                else:
                    z.extract(info, dest)
        for target, name in links:
            at = os.path.realpath(os.path.join(dest, name))
            if "/" not in target and at.startswith(os.path.realpath(dest) + os.sep) and not os.path.lexists(at):
                os.makedirs(os.path.dirname(at), exist_ok=True)
                os.symlink(target, at)
        return
    try:
        with tarfile.open(path) as t:
            members = []
            total = 0
            for m in t:
                total += m.size
                members.append(m)
                if len(members) > FILES or total > LIMIT:
                    raise Problem("that archive is too big to be a cursor theme")
            t.extractall(dest, members=members, filter="data")
    except tarfile.FilterError:
        raise Problem("that archive points outside its own folder")
    except (tarfile.TarError, EOFError, OSError, zlib.error):
        raise Problem("cannot open that archive; extract it first, then pick the folder")


def dib(data):
    size, w, h, _, bits, packed = struct.unpack_from("<IiiHHI", data, 0)
    h = abs(h) // 2
    if size < 40 or packed not in (0, 3) or not 0 < w <= 512 or not 0 < h <= 512 or bits not in (1, 4, 8, 24, 32):
        raise Problem("a cursor in that file uses an unknown format")
    at = size + (12 if packed == 3 and size == 40 else 0)
    palette = []
    if bits <= 8:
        used = struct.unpack_from("<I", data, 32)[0] or 1 << bits
        palette = [struct.unpack_from("<I", data, at + 4 * i)[0] & 0xFFFFFF for i in range(min(used, 256))]
        at += 4 * used
    row = (w * bits + 31) // 32 * 4
    mask_row = (w + 31) // 32 * 4
    mask_at = at + row * h
    if mask_at > len(data):
        raise Problem("a cursor in that file is damaged")
    masked = mask_at + mask_row * h <= len(data)
    pixels = array("I", bytes(4 * w * h))
    alpha = False
    for y in range(h):
        src = at + (h - 1 - y) * row
        for x in range(w):
            if bits == 32:
                p = struct.unpack_from("<I", data, src + 4 * x)[0]
                alpha = alpha or p >> 24 != 0
            elif bits == 24:
                b, g, r = data[src + 3 * x:src + 3 * x + 3]
                p = r << 16 | g << 8 | b
            else:
                v = data[src + x * bits // 8] >> (8 - bits - x * bits % 8) & (1 << bits) - 1
                p = palette[v] if v < len(palette) else 0
            pixels[y * w + x] = p
    if not alpha:
        for y in range(h):
            for x in range(w):
                off = masked and data[mask_at + (h - 1 - y) * mask_row + x // 8] >> 7 - x % 8 & 1
                p = pixels[y * w + x] & 0xFFFFFF
                pixels[y * w + x] = (0xFF000000 if p else 0) if off else 0xFF000000 | p
    return w, h, pixels


def unpng(data):
    at = 8
    body = b""
    palette = trans = b""
    head = None
    while at + 8 <= len(data):
        n, kind = struct.unpack_from(">I4s", data, at)
        part = data[at + 8:at + 8 + n]
        at += 12 + n
        if kind == b"IHDR":
            head = struct.unpack(">IIBBBBB", part)
        elif kind == b"PLTE":
            palette = part
        elif kind == b"tRNS":
            trans = part
        elif kind == b"IDAT":
            body += part
    if head is None:
        raise Problem("a cursor in that file is damaged")
    w, h, depth, kind, _, _, lace = head
    step = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}.get(kind)
    if depth != 8 or lace or step is None or not 0 < w <= 512 or not 0 < h <= 512:
        raise Problem("a cursor in that file uses an unknown format")
    width = w * step
    raw = zlib.decompressobj().decompress(body, (width + 1) * h)
    if len(raw) < (width + 1) * h:
        raise Problem("a cursor in that file is damaged")
    last = bytearray(width)
    pixels = array("I")
    for y in range(h):
        mode = raw[y * (width + 1)]
        row = bytearray(raw[y * (width + 1) + 1:(y + 1) * (width + 1)])
        for i in range(width):
            a = row[i - step] if i >= step else 0
            b = last[i]
            c = last[i - step] if i >= step else 0
            if mode == 1:
                add = a
            elif mode == 2:
                add = b
            elif mode == 3:
                add = (a + b) // 2
            elif mode == 4:
                q = a + b - c
                add = min((abs(q - a), 0, a), (abs(q - b), 1, b), (abs(q - c), 2, c))[2]
            else:
                add = 0
            row[i] = row[i] + add & 255
        for x in range(w):
            v = row[x * step:x * step + step]
            if kind == 3:
                i = v[0]
                r, g, b = (palette[3 * i:3 * i + 3] + b"\0\0\0")[:3]
                a = trans[i] if i < len(trans) else 255
            elif kind in (0, 4):
                r = g = b = v[0]
                a = v[1] if kind == 4 else 255
            else:
                r, g, b = v[:3]
                a = v[3] if kind == 6 else 255
            pixels.append(a << 24 | r << 16 | g << 8 | b)
        last = row
    return w, h, pixels


def premultiply(pixels):
    out = array("I")
    for p in pixels:
        a = p >> 24
        out.append(a << 24 | (p >> 16 & 255) * a // 255 << 16 | (p >> 8 & 255) * a // 255 << 8 | (p & 255) * a // 255)
    return out


def cur_images(data, delay=0):
    zero, kind, count = struct.unpack_from("<HHH", data, 0)
    if zero != 0 or kind not in (1, 2) or not 0 < count <= 64:
        raise Problem("not a Windows cursor")
    out = {}
    for i in range(count):
        _, _, _, _, x, y, size, at = struct.unpack_from("<BBBBHHII", data, 6 + 16 * i)
        part = data[at:at + size]
        w, h, pixels = unpng(part) if part[:8] == b"\x89PNG\r\n\x1a\n" else dib(part)
        nominal = max(w, h)
        if kind == 1:
            x = y = 0
        out[nominal] = (nominal, w, h, min(x, w - 1), min(y, h - 1), delay, premultiply(pixels))
    return [out[n] for n in sorted(out)]


def ani_images(data):
    if data[:4] != b"RIFF" or data[8:12] != b"ACON":
        raise Problem("not an animated Windows cursor")
    frames, rates, order, base = [], [], [], 6

    def walk(at, end):
        nonlocal rates, order, base
        while at + 8 <= end:
            kind, n = struct.unpack_from("<4sI", data, at)
            stop = min(end, at + 8 + n)
            part = data[at + 8:stop]
            if kind == b"anih" and len(part) >= 36:
                base = struct.unpack_from("<9I", part)[7] or 6
            elif kind == b"rate":
                rates = list(struct.unpack("<%dI" % (len(part) // 4), part[:len(part) // 4 * 4]))
            elif kind == b"seq ":
                order = list(struct.unpack("<%dI" % (len(part) // 4), part[:len(part) // 4 * 4]))
            elif kind == b"LIST" and part[:4] == b"fram":
                walk(at + 12, stop)
            elif kind == b"icon" and len(frames) < 512:
                frames.append(cur_images(part))
            at += 8 + n + n % 2

    walk(12, len(data))
    order = [i for i in (order or range(len(frames))) if i < len(frames)][:512]
    if not order:
        raise Problem("that animated cursor has no frames")
    out = []
    for step, i in enumerate(order):
        jiffies = rates[step] if step < len(rates) else base
        out += [image[:5] + (max(10, round(min(jiffies, 6000) * 1000 / 60)), image[6]) for image in frames[i]]
    return sorted(out, key=lambda i: i[0])


def windows_cursor(path):
    with open(path, "rb") as f:
        data = f.read(64 * 1024 * 1024)
    try:
        return ani_images(data) if data[:4] == b"RIFF" else cur_images(data)
    except (struct.error, IndexError, ValueError, zlib.error):
        raise Problem("damaged cursor file: " + os.path.basename(path))


def read_inf(path, files):
    with open(path, "rb") as f:
        raw = f.read(1024 * 1024)
    text = raw.decode("utf-16" if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8", "replace")
    strings = {m.group(1).strip().lower(): m.group(2).strip().strip('"') for m in re.finditer(r"^\s*([^;=\[\]\r\n]+?)\s*=\s*(.+?)\s*$", text, re.M)}
    expand = lambda s: re.sub(r"%([^%]+)%", lambda m: strings.get(m.group(1).lower(), ""), s)
    line = re.search(r"Control Panel\\Cursors\\Schemes\"?\s*,\s*\"?([^\",]+)\"?\s*,[^,]*,\s*\"?([^\"\r\n]+)", text, re.I)
    name = expand(line.group(1)).strip() if line else ""
    roles = {}
    if line:
        for (role, _), item in zip(ROLES[:15], expand(line.group(2)).split(",")):
            file = files.get(re.split(r"[\\/]", item.strip())[-1].lower())
            if file:
                roles[role] = file
    return name, roles


def guess(files):
    roles = {}
    for name in sorted(files):
        text = re.sub(r"[_\-.]+", " ", os.path.splitext(name)[0])
        for role, pattern in GUESSES:
            if role not in roles and re.search(pattern, text, re.I):
                roles[role] = files[name]
                break
    return roles


def find_windows(folder):
    found = []
    for base, dirs, names in os.walk(folder):
        files = {n.lower(): os.path.join(base, n) for n in names if n.lower().endswith((".cur", ".ani")) and os.path.isfile(os.path.join(base, n))}
        if files:
            infs = sorted(n for n in names if n.lower().endswith(".inf"))
            found.append((base, files, os.path.join(base, infs[0]) if infs else None))
    return found


def find_themes(folder):
    found = []
    for base, dirs, _ in os.walk(folder):
        if "cursors" in dirs and shape_file(base, SHAPES["arrow"]):
            found.append(base)
            dirs[:] = []
    return found


def install(name, fill):
    home = icons_home()
    os.makedirs(home, exist_ok=True)
    if name in themes() or os.path.lexists(os.path.join(home, name)):
        raise Problem(name + " is already installed")
    work = tempfile.mkdtemp(prefix=".sylvaris-", dir=home)
    try:
        os.mkdir(os.path.join(work, "cursors"))
        label = fill(os.path.join(work, "cursors"))
        with open(os.path.join(work, "index.theme"), "w", encoding="utf-8") as f:
            f.write("[Icon Theme]\nName=" + re.sub(r"[\r\n]", " ", label) + "\n" + MARK + "\nInherits=hicolor\n")
        os.chmod(work, 0o755)
        os.rename(work, os.path.join(home, name))
    except BaseException:
        shutil.rmtree(work, ignore_errors=True)
        raise
    return name


def install_theme(folder, fallback):
    base = os.path.realpath(folder)
    name = safe_name(fallback if os.path.basename(base).startswith("tmp") else os.path.basename(base))

    def fill(dest):
        source = os.path.join(base, "cursors")
        real = os.path.realpath(source)
        for file in sorted(os.listdir(source)):
            path = os.path.join(source, file)
            target = os.path.realpath(path)
            if not os.path.isfile(target) or not (target == path or target.startswith((base + os.sep, real + os.sep))):
                continue
            if os.path.islink(path) and os.path.dirname(target) == real:
                os.symlink(os.path.basename(target), os.path.join(dest, file))
                continue
            with open(target, "rb") as f:
                if f.read(4) != b"Xcur":
                    continue
            shutil.copyfile(target, os.path.join(dest, file))
        if not shape_file(os.path.dirname(dest), SHAPES["arrow"]):
            raise Problem("no arrow cursor found in " + name)
        read_cursor(shape_file(os.path.dirname(dest), SHAPES["arrow"]))
        return label_of(name, base)

    return install(name, fill)


def install_windows(folder, files, inf, fallback):
    name, roles = read_inf(inf, files) if inf else ("", {})
    for role, file in guess(files).items():
        roles.setdefault(role, file)
    if "arrow" not in roles:
        if len(files) != 1:
            raise Problem("cannot tell which of those cursors is the arrow")
        roles["arrow"] = next(iter(files.values()))
    title = name or (fallback if os.path.basename(folder).startswith("tmp") else os.path.basename(folder))

    def fill(dest):
        for role, names in ROLES:
            if role not in roles:
                continue
            write_cursor(os.path.join(dest, names[0]), windows_cursor(roles[role]))
            for other in names[1:]:
                os.symlink(names[0], os.path.join(dest, other))
        return title

    return install(safe_name(title), fill)


def bring(argv):
    path = os.path.realpath(os.path.expanduser(argv[0]))
    if not os.path.exists(path):
        raise Problem("no such file: " + argv[0])
    with tempfile.TemporaryDirectory() as tmp:
        folder = path
        if os.path.isfile(path):
            if path.lower().endswith((".cur", ".ani")):
                return {"ok": True, "added": [single(path)], "failed": []}
            if path.lower().endswith(".inf"):
                folder = os.path.dirname(path)
            else:
                unpack(path, tmp)
                folder = tmp
        jobs = [(install_theme, (t, stem(path))) for t in find_themes(folder)]
        if not jobs:
            jobs = [(install_windows, (base, files, inf, stem(path))) for base, files, inf in find_windows(folder)]
        if not jobs:
            raise Problem("no cursors found there")
        added, failed = [], []
        for run, args in jobs[:100]:
            try:
                added.append(run(*args))
            except Problem as e:
                failed.append(str(e))
        if not added:
            raise Problem(failed[0])
        return {"ok": True, "added": added, "failed": failed}


def single(path):
    def fill(dest):
        write_cursor(os.path.join(dest, "left_ptr"), windows_cursor(path))
        for other in ROLES[0][1][1:]:
            os.symlink("left_ptr", os.path.join(dest, other))
        return stem(path)

    return install(safe_name(stem(path)), fill)


def remove(argv):
    theme = theme_path(argv[0])
    if not imported(theme):
        raise Problem("only cursors added through Sylvaris can be removed here")
    shutil.rmtree(theme)
    return {"ok": True}


class Shake:
    def __init__(self):
        self.points = []
        self.until = 0.0

    def feed(self, now, x, y):
        self.points = [p for p in self.points if now - p[0] <= 0.7] + [(now, x, y)]
        turns = travel = 0
        for axis in (1, 2):
            way = 0
            run = 0.0
            count = 0
            for a, b in zip(self.points, self.points[1:]):
                d = b[axis] - a[axis]
                travel += abs(d)
                if d == 0:
                    continue
                if way and (d > 0) != (way > 0):
                    if run >= 60:
                        count += 1
                    run = 0.0
                way = d
                run += abs(d)
            turns = max(turns, count)
        moved = len(self.points) > 1 and self.points[-1][1:] != self.points[-2][1:]
        if turns >= 3 and travel >= 600:
            self.until = now + 0.6
        elif self.until > now and moved and turns >= 1:
            self.until = now + 0.4
        return now < self.until


def shake():
    sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
    from windows import hypr_ask, hypr_path
    signal.signal(signal.SIGPIPE, signal.SIG_DFL)
    path = hypr_path()
    if path is None:
        return 0
    seen = Shake()
    was = False
    last = None
    still = time.monotonic()
    misses = 0
    while misses < 20:
        now = time.monotonic()
        try:
            at = hypr_ask(path, b"cursorpos")
            spot = (at["x"], at["y"])
            misses = 0
        except (OSError, ValueError, KeyError, TypeError):
            misses += 1
            time.sleep(1)
            continue
        if spot != last:
            last = spot
            still = now
        on = seen.feed(now, *spot)
        if on != was:
            was = on
            print("on" if on else "off", flush=True)
        time.sleep(0.03 if now - still < 2 else 0.15)
    return 1


COMMANDS = {"list": (listing, 0), "use": (use, 3), "reset": (reset, 0), "import": (bring, 1), "remove": (remove, 1)}


def main(argv):
    if argv[:1] == ["shake"]:
        return shake()
    if not argv or argv[0] not in COMMANDS or len(argv) - 1 < COMMANDS[argv[0]][1]:
        print("usage: cursor.py list|use|reset|import|remove|shake", file=sys.stderr)
        return 2
    try:
        out = COMMANDS[argv[0]][0](argv[1:])
    except Problem as e:
        out = {"ok": False, "error": str(e)}
    except (OSError, ValueError) as e:
        out = {"ok": False, "error": getattr(e, "strerror", None) or str(e)}
    print(json.dumps(out))
    return 0 if out["ok"] else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
