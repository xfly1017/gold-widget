#!/usr/bin/env python3
# 生成黄金浮窗托盘/窗口图标源图（512x512 透明底金色圆）。
# 仅用标准库，无需第三方依赖。随后由 `tauri icon` 生成各尺寸图标集。
import zlib
import struct
import os

OUT = os.path.join(os.path.dirname(__file__), "..", "src-tauri", "icons", "icon-source.png")
OUT = os.path.abspath(OUT)
os.makedirs(os.path.dirname(OUT), exist_ok=True)

SIZE = 512
GOLD = (232, 179, 57, 255)
BG = (0, 0, 0, 0)

cx = cy = SIZE // 2
r = SIZE * 0.40
rr = r * r

raw = bytearray()
for y in range(SIZE):
    raw.append(0)  # filter type 0 (None)
    for x in range(SIZE):
        dx = x - cx
        dy = y - cy
        if dx * dx + dy * dy <= rr:
            raw += bytes(GOLD)
        else:
            raw += bytes(BG)

compressed = zlib.compress(bytes(raw), 9)


def chunk(typ, data):
    body = typ + data
    return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)


png = b"\x89PNG\r\n\x1a\n"
png += chunk(b"IHDR", struct.pack(">IIBBBBB", SIZE, SIZE, 8, 6, 0, 0, 0))
png += chunk(b"IDAT", compressed)
png += chunk(b"IEND", b"")

with open(OUT, "wb") as f:
    f.write(png)

print("wrote", OUT, len(png), "bytes")
