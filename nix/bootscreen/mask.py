import struct
import sys
import zlib

from PIL import Image


def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


source, target = sys.argv[1:]
alpha = Image.open(source).convert("RGBA").getchannel("A")
width, height = alpha.size
pixels = alpha.tobytes()
rows = b"".join(b"\0" + pixels[y * width : (y + 1) * width] for y in range(height))
with open(target + ".head", "wb") as file:
    file.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 3, 0, 0, 0)))
with open(target + ".tail", "wb") as file:
    file.write(chunk(b"tRNS", bytes(range(256))) + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b""))
