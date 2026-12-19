"""Bake display and lighting maps from Poly Haven CC0 panorama. Run from project root.
Requires numpy and Pillow. Source:
https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/kloofendal_48d_partly_cloudy_puresky_4k.hdr
"""
from io import BytesIO
from pathlib import Path
import sys
import numpy as np
from PIL import Image


def radiance(path):
    source = BytesIO(Path(path).read_bytes())
    while not (line := source.readline()).startswith(b"-Y"):
        if not line:
            raise ValueError("Missing Radiance dimensions")
    _, h, _, w = line.split()
    h, w = int(h), int(w)
    rows = np.empty((h, 4, w), dtype=np.uint8)
    for row in rows:
        assert source.read(4) == b"\x02\x02" + w.to_bytes(2, "big")
        for channel in row:
            i = 0
            while i < w:
                n = source.read(1)[0]
                if n > 128:
                    n -= 128
                    channel[i:i+n] = source.read(1)[0]
                else:
                    channel[i:i+n] = np.frombuffer(source.read(n), np.uint8)
                i += n
    return np.ldexp(rows[:, :3, :].astype('f'), rows[:, 3:, :].astype(int) - 136).transpose(0, 2, 1)


def save(rgb, basename):
    image = Image.fromarray(np.rint(np.clip(rgb, 0., 1.)**(1/2.2)*255).astype(np.uint8))
    image.save("assets/" + basename + ".jpg", quality=93, subsampling=0)


if __name__ == "__main__":
    sky = radiance(sys.argv[1])
    height, width = sky.shape[:2]
    y, x = np.unravel_index(np.argmax(sky[:, :, 1]), (height, width))
    print("Sun UV", x/width, 1-y/height)
    print(np.quantile(sky[:height//2], [.01, .05, .2, .5, .7, .98, 1], axis=(0, 1)))

    # Broad olive bounce beneath the horizon; the direct source is handled by
    # the shadow-casting sun in the renderer and must not be counted twice.
    env = sky.reshape(height//8, 8, width//8, 8, 3).mean((1,3))
    env[height//16:] = [.111, .125, .064]
    save(1-np.exp(-env*.58), "daylight")
    # Keep the photographed cloud geometry. Compress highlights by luminance,
    # retaining the Rayleigh blue of the zenith through ACES tone mapping.
    y = sky[:,:,0]*.2126 + sky[:,:,1]*.7152 + sky[:,:,2]*.0722
    blue = np.clip((sky[:,:,2] - sky[:,:,0]) / np.maximum(y, .01), 0., 1.)[:,:,None]
    sky *= (1/(1+y*.51))[:,:,None]
    sky *= 1 + blue * np.array([-.23,.083,.29],dtype='f')
    # The mirrored lower half of the pure-sky source would show upside-down
    # clouds in aerial views. Fade it to atmospheric horizon light.
    horizon = np.clip((np.arange(height) - height*.476)/(height*.052), 0, 1)
    horizon = (horizon*horizon*(3-2*horizon))[:,None,None]
    sky *= 1 - horizon
    sky += horizon * np.array([.326,.413,.483],dtype='f')
    save(sky*.63, "cirrus")
