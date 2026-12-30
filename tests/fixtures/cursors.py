import importlib.util
import os
import sys
from array import array
from pathlib import Path

spec = importlib.util.spec_from_file_location("cursor_helper", Path(__file__).resolve().parents[2] / "shell" / "helpers" / "cursor.py")
cursor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cursor)


def arrow(size, fill, outline):
    edge = max(1, size // 16)
    px = array("I")
    for y in range(size):
        for x in range(size):
            inside = x <= y * 0.7 and y < size - x * 0.6 - 1
            deep = edge <= x <= y * 0.7 - edge * 1.6 and y < size - x * 0.6 - 1 - edge * 1.6
            px.append(fill if inside and deep else outline if inside else 0)
    return (size, size, size, 0, 0, 0, px)


for name, fill, outline in (("Paper", 0xFFFFFFFF, 0xFF101010), ("Ink", 0xFF101010, 0xFFFFFFFF), ("Amber", 0xFFFF8300, 0xFF101010)):
    folder = Path(sys.argv[1]) / name / "cursors"
    folder.mkdir(parents=True, exist_ok=True)
    for shape in ("left_ptr", "pointer", "text"):
        cursor.write_cursor(folder / shape, [arrow(s, fill, outline) for s in (24, 48)])
    (folder.parent / "index.theme").write_text("[Icon Theme]\nName=" + name + "\n")
