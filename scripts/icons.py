import struct, zlib
from pathlib import Path

def chunk(name, payload):
    return struct.pack('>I', len(payload)) + name + payload + struct.pack('>I', zlib.crc32(name+payload))

for size in (192, 512):
    pixels = bytearray()
    for y in range(size):
        pixels.append(0)
        for x in range(size):
            u, v = x / size, y / size
            frame = .24 < u < .76 and .27 < v < .75 and not (.28 < u < .72 and .40 < v < .71)
            tabs = (.36 < u < .40 or .61 < u < .65) and .22 < v < .32
            dates = (.36 < u < .44 or .53 < u < .61) and (.46 < v < .52 or .57 < v < .63)
            pixels.extend((242,246,232) if frame or tabs or dates else (23,78,59))
    header = struct.pack('>IIBBBBB',size,size,8,2,0,0,0)
    Path(f'public/icon-{size}.png').write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',header)+chunk(b'IDAT',zlib.compress(pixels))+chunk(b'IEND',b''))
