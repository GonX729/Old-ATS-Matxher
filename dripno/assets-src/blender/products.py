"""Cycles product photography for the shop. usage: products.py <shot> <out.png> <tex-dir> <cache-dir> [samples]"""
import sys, bpy, numpy as np, math
import bl, shoe_geometry as SG, figure_build as F
from meshkit import *
shot, out, T, C = sys.argv[1:5]
n = int(sys.argv[5]) if len(sys.argv) > 5 else 72
hx = lambda h: tuple(((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 if int(h[i:i + 2], 16) > 10 else int(h[i:i + 2], 16) / 3294.6 for i in (1, 3, 5))
WAYS = dict(red=dict(p='#a30f14', a='#121213', l='#d9d6cf', m='#d8d4ca', o='#141414', c='#141414', t='#6d0a0e', i='#1a1a1a', d='#121213', dt='#e8e4da', f='#a30f14', li='#1b1b1c'),
            mono=dict(p='#131314', a='#131314', l='#e4e2dd', m='#e2e0db', o='#141414', c='#121212', t='#3a3a3a', i='#c9c6bf', d='#131314', dt='#e8e4da', f='#8d8d8d', li='#d8d5ce'),
            butter=dict(p='#5a3018', a='#dfc05c', l='#ebe6da', m='#d9ccb0', o='#4a2816', c='#4a2715', t='#4a2816', i='#d9ccb0', d='#4a2816', dt='#4a2816', f='#dfc05c', li='#e6e0d2'))
bl.reset(); M = bl.material


def shoe(way, loc=(0, 0, 0), rot=(0, 0, 0), scale=1., mirror=False, parts=[None]):
    w = {k: hx(v) for k, v in WAYS[way].items()}
    mm = dict(leather=M('l', w['l'], .48, bump=T + '/leather_n.png', scale=1.5, strength=.55), suede_primary=M('sp', w['p'], .92, bump=T + '/suede_n.png', scale=2.2, strength=.9, sheen=.12),
              suede_accent=M('sa', w['a'], .92, bump=T + '/suede_n.png', scale=2.2, strength=.9, sheen=.12), lining=M('li', w['li'], .95, bump=T + '/weave_n.png', scale=4, strength=.5),
              stitch=M('st', w['t'], .7), metal=M('me', (.55, .55, .55), .3, 1), hole=M('ho', (.004,) * 3, 1), decal_side=M('ds', w['d'], .5, image=T + '/decal_side.png'),
              decal_tongue=M('dt', w['dt'], .6, image=T + '/decal_tongue.png'), lace=M('la', w['c'], .85, bump=T + '/weave_n.png', scale=6, strength=.8), insole=M('in', w['i'], .9),
              decal_insole=M('di', (.6, .6, .6), .6, image=T + '/decal_mark.png'), midsole=M('mi', w['m'], .6, bump=T + '/rubber_n.png', scale=2, strength=.10), foam=M('fo', w['f'], .6),
              rubber=M('ru', w['o'], .7, bump=T + '/rubber_n.png', scale=2.5, strength=.25))
    e = bpy.data.objects.new('shoe', None); bpy.context.collection.objects.link(e)
    if parts[0] is None:
        parts[0] = SG.build()
    for k, p in parts[0].items():
        bl.obj(k, p, mm, parent=e)
    e.location, e.rotation_euler = loc, [math.radians(a) for a in rot]
    e.scale = (scale, -scale if mirror else scale, scale)
    return e


def outfit(jacket=True, pants=True, head=True):
    mm = dict(shell=M('g', (.017, .017, .018), .55, bump=T + '/twill_n.png', scale=1.1, strength=.35), trim=M('t', (.010, .010, .010), .8), thread=M('th', (.09, .09, .09), .7), zip=M('z', (.45, .45, .45), .3, 1),
              metal=M('me2', (.6, .6, .6), .25, 1), red=M('r', hx('#a30f14'), .75, bump=T + '/twill_n.png', scale=1.5, strength=.4), patch=M('p', (.8, .78, .74), .6, image=T + '/decal_mark.png'),
              cargo=M('c', (.030, .029, .028), .85, bump=T + '/ripstop_n.png', scale=.7, strength=.35), strap=M('s', (.012,) * 3, .8), knit=M('k', (.008,) * 3, .95), visor=M('v', (.004, .004, .005), .08, coat=1.))
    j, d = F.jacket(C + '/jacket.npz')
    if jacket: bl.obj('jacket', j, mm, 60)
    if pants: bl.obj('pants', F.pants(C + '/pants.npz'), mm, 60)
    if head:
        bl.obj('head', F.head(d), mm, 60); bl.obj('gl', F.gloves(C + '/jacket.npz.glove.npz'), mm, 180)


def stage(k=1.):
    """Seamless charcoal sweep."""
    f = M('floor', (.018, .018, .019), .42)
    p = np.array([[y, 0] for y in np.linspace(-30, 14, 20)] + [[14 + 12 * math.sin(a), 12 - 12 * math.cos(a)] for a in np.linspace(.1, math.pi / 2, 16)] + [[26, 60]]) * k
    xs = np.array([-160, 160]) * k
    v = np.array([[x, q[0], q[1]] for q in p for x in xs])
    fc = np.array([[[2 * i, 2 * i + 1, 2 * i + 3], [2 * i, 2 * i + 3, 2 * i + 2]] for i in range(len(p) - 1)]).reshape(-1, 3)
    return bl.obj('stage', {'f': Mesh(v, fc, uv=v[:, :2])}, {'f': f}, 180)


bl.world((.05, .05, .055), .35); cam = bl.camera()
kind, _, var = shot.partition('-')
if kind in ('red', 'mono', 'butter'):
    stage(.6)
    if var == 'a':
        shoe(kind, rot=(0, 0, 14)); bl.look(cam, (2.2, -10.5, 2.6), (.02, 0, .66), 92, 5.6)
    else:
        shoe(kind, loc=(.1, .2, 1.05), rot=(0, 36, -28)); bl.look(cam, (-1.2, -10.5, 3.0), (-.05, 0, 1.32), 84, 5.6)
    bl.area((-3.5, -2.5, 5.5), (0, 0, .5), (2.2, 2.2), 300, (1, .96, .9)); bl.area((3.4, 2.8, 1.9), (0, 0, 1.2), (.5, 3), 120, (.86, .92, 1)); bl.area((-3.6, 2.4, 1.8), (0, 0, 1.2), (.4, 2.4), 80)
    bl.area((0, -7, 1.2), (0, 0, .4), (5, 1), 22)
    size = (1200, 1200)
else:
    stage(3.)
    if kind == 'shell':
        outfit(True, False, False)
        bl.look(cam, *(((46, -20, 14.5), (0, 0, 13.5), 128, 8) if var == 'a' else ((17, -14, 14.2), (.4, -.1, 13.2), 85, 4)))
    else:
        outfit(True, True, False)
        shoe('red', (.58, -1.52, 0), (0, 0, -8)); shoe('red', (1.28, 1.74, 0), (0, 0, 14), mirror=True)
        bl.look(cam, *(((36, -30, 6.5), (.4, 0, 5.0), 104, 8) if var == 'a' else ((9, -20, 5.2), (.3, -1.2, 4.6), 70, 4)))
    bl.area((14, -14, 24), (0, 0, 11), (8, 8), 13000, (1, .96, .9)); bl.area((-9, 10, 16), (0, 0, 14), (2, 12), 7000, (.86, .92, 1)); bl.area((2, -22, 10), (0, 0, 9), (2, 12), 3600)
    size = (1200, 1200)
bl.render(out, *size, n)
