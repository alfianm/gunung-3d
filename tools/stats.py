# Statistik warna per wilayah (tanpa referensi): saturasi dan kecerahan rata-rata per sel grid 4x4.
# usage: .venv/bin/python tools/stats.py image.png [ref.png]
import sys
import numpy as np
from PIL import Image

def cells(path, grid=4):
    img = Image.open(path).convert("RGB").resize((256, 144)).convert("HSV")
    hsv = np.asarray(img).astype(float) / 255.0
    h, w = hsv.shape[:2]
    out = []
    for y in range(grid):
        for x in range(grid):
            c = hsv[y * h // grid:(y + 1) * h // grid, x * w // grid:(x + 1) * w // grid]
            out.append((c[..., 1].mean(), c[..., 2].mean()))
    return np.array(out)

a = cells(sys.argv[1])
if len(sys.argv) > 2:
    d = a - cells(sys.argv[2])
    for name, col in (("saturation", 0), ("brightness", 1)):
        worst = d[np.abs(d[:, col]).argmax(), col]
        print(f"{name}: mean delta {d[:, col].mean():+.3f}, worst cell {worst:+.3f}")
else:
    print("saturation per baris (atas ke bawah):", " ".join(f"{a[r*4:(r+1)*4,0].mean():.2f}" for r in range(4)))
    print("kecerahan per baris (atas ke bawah):", " ".join(f"{a[r*4:(r+1)*4,1].mean():.2f}" for r in range(4)))
