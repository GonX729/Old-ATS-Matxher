"""Procedural, tileable material textures and brand decals (no third-party images)."""
import sys, numpy as np, io, subprocess, os
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter as gf, map_coordinates
from scipy.spatial import cKDTree
OUT, FONT = sys.argv[1], sys.argv[2]
rng = np.random.default_rng(27)
g = lambda a, s: gf(a, s, mode='wrap')


def noise(n, s):
    a = g(rng.standard_normal((n, n)), s); return (a - a.mean()) / a.std()


def fbm(n, s0, o=5):
    return sum(noise(n, s0 / 2 ** i) / 1.8 ** i for i in range(o))


def normal(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    v = np.dstack([-dx, dy, np.ones_like(h)]); v /= np.linalg.norm(v, axis=2, keepdims=True)
    return Image.fromarray(((v * .5 + .5) * 255).round().astype('u1'))


def save(im, name, q=90):
    im.save(f'{OUT}/{name}.webp', quality=q, method=6)
    im.save(f'{sys.argv[3]}/{name}.png')


def cells(n, k, jitter=.42):
    c = (np.stack(np.meshgrid(np.arange(k), np.arange(k)), -1).reshape(-1, 2) + .5 + rng.uniform(-jitter, jitter, (k * k, 2))) * n / k
    p = np.vstack([c + [i * n, j * n] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    q = np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1).reshape(-1, 2) + .5
    w = np.stack([noise(n, 9).ravel(), noise(n, 9).ravel()], 1) * n / k * .10
    d, _ = cKDTree(p).query(q + w, k=2)
    return (d[:, 1] - d[:, 0]).reshape(n, n) / (n / k)


n = 512
# tumbled leather: pebbles between creases
c = cells(n, 22)
h = np.clip(c / .35, 0, 1) ** .5 * 1.0 + .10 * noise(n, 1.2) + .25 * noise(n, 24)
save(normal(g(h, 1.1), 2.2), 'leather_n')
# suede nap
h = .7 * noise(n, 1.0) + .8 * noise(n, 2.2) + .7 * noise(n, 9)
save(normal(h, .42), 'suede_n')
a = .5 + .022 * fbm(n, 60, 4) + .04 * noise(n, 1.1)
save(Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).convert('RGB'), 'suede_c', 82)
# textile: twill for the shell
yy, xx = np.mgrid[0:n, 0:n]
u = (xx + yy) / n * 2 * np.pi * 32; w = (xx - yy) / n * 2 * np.pi * 32
h = np.sin(u) * .6 + .45 * np.sin(w * 2) * (np.sin(u) > -.2) + .18 * noise(n, 1.0) + .15 * noise(n, 14)
save(normal(g(h, .8), 1.5), 'twill_n')
# ripstop for cargos: fine plain weave + reinforcement grid
h = np.sin(xx / n * 2 * np.pi * 64) * np.sin(yy / n * 2 * np.pi * 64) * .4
gr = np.exp(-(((xx % 64) - 32) / 2.2) ** 2) + np.exp(-(((yy % 64) - 32) / 2.2) ** 2)
save(normal(g(h + 1.1 * gr + .12 * noise(n, 1), .7), 1.5), 'ripstop_n')
# lace / knit weave
m = 256
yy, xx = np.mgrid[0:m, 0:m]
h = np.abs(np.sin(xx / m * np.pi * 16 + np.pi * .5 * np.floor(yy / 16))) * np.sin((yy % 16) / 16 * np.pi)
save(normal(g(h, 1.2), 3.2), 'weave_n')
# pebbled rubber
c = cells(m, 26, .3)
save(normal(g(np.clip(c, 0, .5) + .06 * noise(m, 1), 1), 1.8), 'rubber_n')
# board-formed concrete, 1024 tile
n = 1024
yy, xx = np.mgrid[0:n, 0:n]
bw = 128
b = xx // bw
lvl = rng.standard_normal(8)[b]
grain = np.array([g(rng.standard_normal(n), 1.5) for _ in range(0)]) if 0 else None
gn = gf(rng.standard_normal((n, n)), (40, 1.2), mode='wrap'); gn /= gn.std()
seam = np.exp(-((((xx + bw / 2) % bw) - bw / 2) / 2.0) ** 2)
pores = np.clip(noise(n, 1.8) - 2.35, 0, 1) + 1.6 * np.clip(noise(n, 4) - 2.75, 0, 1)
stain = fbm(n, 120, 5)
drip = gf(rng.standard_normal((n, n)), (150, 7), mode='wrap'); drip /= drip.std()
h = .55 * lvl + .16 * gn - 1.4 * seam - 2.6 * pores + .12 * noise(n, 1.0) + .25 * stain
save(normal(g(h, .9), 1.1), 'concrete_n', 86)
al = .50 + .045 * stain + .035 * lvl + .022 * gn + .040 * drip - .16 * seam - .28 * pores + .012 * noise(n, .8)
save(Image.fromarray((np.clip(al, 0, 1) * 255).astype('u1')).convert('RGB'), 'concrete_c', 80)
# poured floor: smooth, with wet patches encoded as roughness (G)
st = fbm(n, 90, 5); scr = gf(rng.standard_normal((n, n)), (.7, 26), mode='wrap'); scr /= scr.std()
ro = np.clip(.44 + .17 * st + .02 * noise(n, 1) + .02 * scr, .12, .95)
save(Image.fromarray(np.dstack([np.zeros_like(ro), ro, np.zeros_like(ro)]).__mul__(255).astype('u1')), 'floor_r', 82)
al = np.clip(.42 + .05 * st + .02 * noise(n, 2) - .12 * np.clip(noise(n, 2) - 2.6, 0, 1), 0, 1)
save(Image.fromarray((al * 255).astype('u1')).convert('RGB'), 'floor_c', 80)
save(normal(g(.2 * noise(n, 5) + .12 * noise(n, 1) + .06 * scr, .8), .6), 'floor_n', 84)


# decals -------------------------------------------------------------
def text(txt, font, size, wh, shear=0., underline=False):
    im = Image.new('L', (wh[0] * 2, wh[1] * 2), 0); d = ImageDraw.Draw(im)
    f = ImageFont.truetype(font, size * 2); bb = d.textbbox((0, 0), txt, font=f)
    x, y = (wh[0] * 2 - bb[2] + bb[0]) / 2 - bb[0], (wh[1] * 2 - bb[3] + bb[1]) / 2 - bb[1]
    d.text((x, y), txt, 255, font=f, stroke_width=3)
    return im.resize(wh, Image.LANCZOS)


def rgba(a, name):
    w = Image.new('L', a.size, 255)
    save(Image.merge('RGBA', (w, w, w, a)), name, 92)


rgba(text('DripNo', FONT, 150, (640, 208)), 'decal_side')
def svg(path, wh):
    t = f'{sys.argv[3]}/_t.png'
    subprocess.run(['node', '-e', f"require('sharp')('{path}',{{density:300}}).resize({wh[0]},{wh[1]},{{fit:'contain',background:{{r:0,g:0,b:0,alpha:0}}}}).png().toFile('{t}').then(()=>0)"], check=True)
    return Image.open(t).split()[-1]
mk = svg('public/brand/mark.svg', (300, 230)); wd = svg('public/brand/word.svg', (300, 62))
lab = Image.new('L', (512, 512), 0); lab.paste(mk, (106, 90)); lab.paste(wd, (106, 350))
rgba(lab, 'decal_mark')
rgba(text('DripNo', FONT, 128, (512, 256)), 'decal_tongue')
