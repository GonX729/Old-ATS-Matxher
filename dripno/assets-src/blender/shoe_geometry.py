"""Parametric DRIPNO court low-top. Units: 1 = 10 cm. +X toe, +Z up, -Y lateral.

The silhouette follows the brand's launch posters. Internal parts (cushioning,
insole) are illustrative: no factory drawings were supplied.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator, CubicSpline
from scipy.spatial import cKDTree
import shapely
from shapely.geometry import Polygon, LineString, Point, box
from meshkit import *

P = lambda *xy: PchipInterpolator(*np.array(sorted(xy)).T, extrapolate=True)
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# ---------------------------------------------------------------- outline
OUT = np.array([[-1.46, 0], [-1.41, -.19], [-1.24, -.345], [-.9, -.415], [-.45, -.425], [0, -.45], [.45, -.51],
                [.8, -.525], [1.08, -.455], [1.3, -.29], [1.43, -.06], [1.445, .13], [1.36, .3], [1.15, .405],
                [.85, .42], [.45, .375], [0, .315], [-.45, .315], [-.9, .355], [-1.24, .315], [-1.41, .18], [-1.46, 0]])


def outline(n=320):
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(OUT, axis=0), axis=1))]
    c = CubicSpline(s, OUT, bc_type='periodic')
    d = c(np.linspace(0, s[-1], 4001))
    a = np.r_[0, np.cumsum(np.linalg.norm(np.diff(d, axis=0), axis=1))]
    q = np.linspace(0, a[-1], n + 1)[:-1]
    return np.stack([np.interp(q, a, d[:, 0]), np.interp(q, a, d[:, 1])], 1)


def offset(o, d):
    t = np.roll(o, -1, 0) - np.roll(o, 1, 0)
    n = np.stack([t[:, 1], -t[:, 0]], 1)
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    d = np.broadcast_to(d, (len(o),))[:, None]
    return o + n * d


def spring(v):
    """Toe spring and a touch of heel rocker, applied to every part."""
    v = v.copy()
    v[:, 0] *= 1.07
    v[:, 2] += .15 * np.clip((v[:, 0] - .55) / .95, 0, 1.2) ** 2 + .03 * np.clip((-v[:, 0] - 1.0) / .5, 0, 1.2) ** 2
    return v


# ---------------------------------------------------------------- upper body
cy = P((-1.5, 0), (-.9, -.03), (-.3, -.05), (.3, -.06), (.7, -.045), (1., -.01), (1.2, .03), (1.5, .06))
crest = P((-1.6, 1.75), (-.6, 1.62), (-.25, 1.46), (.1, 1.25), (.4, 1.065), (.65, .90), (.85, .82), (1.0, .775), (1.1, .755))
Z0 = .24
NS, NV = 420, 84


def build_last():
    o = outline(NS)
    x = o[:, 0]
    sx = 1.02 - np.log1p(np.exp((1.02 - x) * 14)) / 14           # soft clamp toe
    sx = -.95 + np.log1p(np.exp((sx + .95) * 14)) / 14           # soft clamp heel
    spine = np.stack([sx, cy(sx)], 1)
    toe, heel = ss(x, .5, 1.25), ss(-x, .75, 1.3)
    p = 1.95 + .85 * toe + 2.6 * heel
    H = crest(sx) - Z0
    u = np.linspace(0, 1, NV) ** .92
    phi = u[None] * np.pi / 2
    a = np.cos(phi) ** (2 / p[:, None])
    h = np.sin(phi) ** (2 / p[:, None])
    z = Z0 + H[:, None] * h
    # Heel leans in toward the Achilles and flares above the counter.
    lean = heel[:, None] * (.10 * ss(z, .55, 1.15) - .055 * ss(z, 1.15, 1.42) - .025 * np.exp(-((z - .55) / .18) ** 2))
    a = a * (1 - lean)
    xy = spine[:, None] + a[..., None] * (o - spine)[:, None]
    v = np.dstack([xy, z])
    arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(o, axis=0), axis=1))]
    tot = arc[-1] + np.linalg.norm(o[0] - o[-1])
    toe_s = arc[np.argmax(o[:, 0] - .2 * np.abs(o[:, 1] - .05))]
    sig = np.abs((arc - toe_s + tot / 2) % tot - tot / 2)
    v = np.concatenate([v, v[:1]], 0)
    sig = np.r_[sig, sig[0]]
    vlen = np.concatenate([np.zeros((NS + 1, 1)), np.cumsum(np.linalg.norm(np.diff(v, axis=1), axis=2), 1)], 1)
    ulen = np.r_[arc, tot] * round(tot) / tot            # whole tiles, so grain meets itself at the heel
    I, J = np.meshgrid(np.arange(NS), np.arange(NV - 1), indexing='ij')
    q = (I * NV + J).ravel()
    f = np.vstack([np.c_[q, q + NV, q + NV + 1], np.c_[q, q + NV + 1, q + 1]])
    V = v.reshape(-1, 3)
    side = np.sign(V[:, 1] - cy(np.clip(V[:, 0], -1.5, 1.4)))
    return Mesh(V, f, sig=np.repeat(sig, NV), uv=np.stack([np.repeat(ulen, NV), vlen.ravel()], 1), side=side)


collar = P((-1.6, 1.44), (-1.42, 1.42), (-1.25, 1.33), (-1.0, 1.165), (-.8, 1.12), (-.6, 1.165), (-.42, 1.27), (-.3, 1.36), (-.1, 1.6), (0, 2))
THROAT = Polygon([(.60, 0), (.585, -.085), (.53, -.14), (.3, -.165), (0, -.185), (-.4, -.21), (-.9, -.22),
                  (-.9, .22), (-.4, .21), (0, .185), (.3, .165), (.53, .14), (.585, .085)]).buffer(.03).buffer(-.03)


def sdf(poly, xy):
    pts = shapely.points(xy)
    d = shapely.distance(poly.exterior if poly.geom_type == 'Polygon' else poly, pts)
    return np.where(shapely.contains(poly, pts), d, -d) if poly.geom_type == 'Polygon' else -d


def fields(m):
    x, y, z = m.v.T
    s = m.a['sig']
    yy = y - cy(np.clip(x, -1.5, 1.4))
    thr = -sdf(THROAT, np.c_[x, yy])
    thr = np.where(z < .6, np.abs(thr) + .3, thr)
    # Slope-correct the throat distance so eyestay width is even on the wall.
    col = (collar(np.clip(x, -1.6, -.05)) - z) * .85
    col = np.where(x > -.12, 9, col)
    a = m.a
    a['thr'], a['col'] = thr, col
    a['keep'] = np.minimum(thr, col)
    k = 34.                                                   # smooth-min rounds the top eyelet corner
    a['keep'] = -np.log(np.exp(-np.clip(thr, -1, 9) * k) + np.exp(-np.clip(col, -1, 9) * k)) / k
    front = x > .60
    mud = P((0, .69), (.3, .655), (.6, .60), (.8, .585), (.95, .63), (1.08, .72), (1.2, .775), (1.32, .755), (1.48, .67),
            (1.66, .53), (1.85, .43), (2.1, .33), (2.4, .2), (3.6, .0))
    a['mud'] = (mud(s) - z) * .84
    # Accent strap: lower eyelets -> midfoot -> up to the heel collar.
    strap = LineString(CubicSpline(np.linspace(0, 1, 9), [(.62, .93), (.47, .845), (.3, .745), (.08, .665), (-.2, .635),
                       (-.52, .70), (-.82, .87), (-1.03, 1.1), (-1.17, 1.4)])(np.linspace(0, 1, 80)))
    w = np.interp(x, [-1.2, -.6, -.1, .2, .42, .62], [.075, .078, .085, .12, .17, .19])
    a['strap'] = np.minimum(w + sdf(strap, np.c_[x, z]), .69 - x)
    stay = np.minimum(np.minimum((z - (crest(np.clip(x, -.6, 1)) - .41)) * .85, x + .56 + .25 * (z - 1.1)), .47 - x)
    band = np.minimum(np.minimum(.235 - col, .02 - x), x + 1.02)
    a['stay'] = -np.log(np.exp(-stay * 30) + 0) / 30
    a['stay'] = np.maximum(a['stay'], band)
    a['heel'] = np.minimum(-.86 - .30 * (z - .35) - .10 * np.sin((z - .3) * 3.2) - x, 1.13 - z)
    a['tab'] = np.minimum(-1.17 + .12 * (z - 1.2) - x, z - 1.10)
    a['tip'] = np.minimum(np.minimum(x - .40, .235 - thr), .74 - x)   # small patch under the laces (as on the posters)
    return m


def edge(d, t, r=.016):
    return t * np.sqrt(np.clip(1 - (1 - np.clip(d / r, 0, 1)) ** 2, .0, 1))


# (field, thickness, material, stitch rows)
PANELS = [('strap', .018, 'suede_accent', 2), ('heel', .020, 'suede_primary', 2), ('stay', .022, 'suede_primary', 1),
          ('tip', .018, 'suede_primary', 1), ('mud', .024, 'suede_primary', 2), ('tab', .020, 'suede_accent', 1)]


def build_upper():
    last = fields(build_last())
    base = split_iso(last, 'keep')
    n = base.normals()
    base.a['n0'], base.a['h'] = n, np.zeros(len(n))
    parts = {}
    # vamp/quarter leather
    skin = base.copy()
    parts['leather'] = [skin]
    H = base.a['h']
    thread = []
    for name, t, mat, rows in PANELS:
        if name == 'tip':
            base.a['tip'] = np.minimum(base.a['tip'], 9)
        b = base.copy()
        sh = split_iso(b, name)
        sh = split_iso(sh, name, .005, discard=False)
        sh = split_iso(sh, name, .016, discard=False)
        lift = sh.a['h'] + edge(sh.a[name], t) + .0008
        nn = sh.a['n0'] / np.linalg.norm(sh.a['n0'], axis=1, keepdims=True)
        surf = sh.copy()
        surf.v = sh.v + nn * lift[:, None]
        parts.setdefault(mat, []).append(surf)
        for r in range(rows):
            for pts, nr, at in isolines(surf, name, .034 + r * .028):
                ok = (at['keep'] > .02) & (pts[:, 2] > .36)
                for seg in np.split(np.arange(len(pts)), np.where(~ok)[0]):
                    seg = seg[ok[seg]]
                    if len(seg) > 8:
                        st = stitches(smooth_line(pts[seg], 4), nr[seg], .046, .034, .0052)
                        if st:
                            thread.append(st)
        base.a['h'] = base.a['h'] + np.where(base.a[name] > 0, .55 * edge(base.a[name], t, .09), 0)
    # collar roll and lining
    lin = base.copy()
    lin = split_iso(lin, 'keep', .012)
    nn = lin.a['n0']
    pad = .045 + .05 * ss(-lin.a['col'], -.42, -.05) * (lin.v[:, 0] < -.1)
    lin.v = lin.v - nn * pad[:, None]
    lin.flip()
    parts['lining'] = [lin]
    # Edge binding all the way round, fat over the collar, thin along the throat.
    for pts, nr, at in isolines(base, 'keep', .012):
        closed = np.allclose(pts[0], pts[-1])
        p2, n2, _ = resample(smooth_line(pts, 12, closed), .022, smooth_line(nr, 12, closed))
        fat = ss(-p2[:, 0], .22, .55)
        r = .019 + .036 * fat
        ctr = p2 - n2 * (r * .82 - .012 * (1 - fat))[:, None]
        parts['lining'].append(sweep(ctr, n2, ellipse(2, 2, 12), caps=False, scale=r, closed=closed))
    # surfaces for later projection
    return parts, thread, base


def surface_query(base):
    v = base.v + base.a['n0'] * base.a['h'][:, None]
    tree = cKDTree(v)
    return v, tree


def eyelets(base):
    """7 rows each side: positions sit a fixed distance from the throat edge."""
    v = base.v + base.a['n0'] * base.a['h'][:, None]
    res = {}
    for sgn in (-1, 1):
        rows = []
        for x in np.linspace(.50, -.40, 7):
            cost = np.abs(base.v[:, 0] - x) * 1.2 + np.abs(base.a['thr'] - .06) * .5 + np.abs(base.v[:, 2] - crest(x) + np.interp(x, [-.4, .3, .5], [.235, .16, .12])) + 9 * (base.a['side'] != sgn) + 9 * (base.a['col'] < .06)
            i = np.argsort(cost)[:6]
            nn = base.a['n0'][i].mean(0)
            rows.append((v[i].mean(0), nn / np.linalg.norm(nn)))
        res[sgn] = rows
    return res


def torus(c, n, R, r, a=18, b=8):
    n = n / np.linalg.norm(n)
    u = np.cross(n, [0, 0, 1.]); u /= np.linalg.norm(u)
    w = np.cross(n, u)
    t = np.linspace(0, 2 * np.pi, a + 1)
    path = c + R * (np.cos(t)[:, None] * u + np.sin(t)[:, None] * w)
    return sweep(path, np.repeat(n[None], len(t), 0), ellipse(2 * r, 2 * r, b), closed=True, caps=False)


def disc(c, n, r, k=10, lift=.001):
    n = n / np.linalg.norm(n)
    u = np.cross(n, [0, 1., .1]); u /= np.linalg.norm(u)
    w = np.cross(n, u)
    t = np.linspace(0, 2 * np.pi, k, endpoint=False)
    ring = c + n * lift + r * (np.cos(t)[:, None] * u + np.sin(t)[:, None] * w)
    return Mesh(np.vstack([ring, c + n * lift]), [[i, (i + 1) % k, k] for i in range(k)], uv=np.zeros((k + 1, 2)))


def tongue_line(t):
    """Centre line of the tongue, t 0 (toe end) .. 1 (top)."""
    x = np.interp(t, [0, .78, 1], [.70, -.42, -.60])
    z = crest(x) - .125 - .035 * ss(t, .1, .5) + .17 * ss(t, .82, 1)
    return np.stack([x, cy(x), z], -1)


def build_tongue():
    nt, nw = 60, 28
    t = np.linspace(0, 1, nt)
    c = tongue_line(t)
    T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    N = np.cross(T, [0, 1., 0]); N *= np.sign(N[:, 2:3])
    rings = []
    ang = np.linspace(0, 2 * np.pi, nw * 2, endpoint=False)
    for i in range(nt):
        endr = np.sqrt(np.clip(1 - np.clip((t[i] - .93) / .07, 0, 1) ** 2, 0.02, 1))
        w = np.interp(t[i], [0, .3, .8, 1], [.18, .215, .235, .265]) * (.72 + .28 * endr)
        th = np.interp(t[i], [0, .25, .8, 1], [.018, .034, .06, .058]) * max(endr, .15)
        cs, sn = np.cos(ang), np.sin(ang)
        a = w * np.sign(cs) * np.abs(cs) ** .75
        b = th * np.sign(sn) * np.abs(sn) ** .55
        # quilting channels
        b = b * (1 - .20 * np.exp(-((np.abs(a) - w * .72) / .02) ** 2))
        curl = np.interp(t[i], [0, .7, 1], [.8, 1.15, .7])
        drop = -curl * a ** 2 / .55
        rings.append(c[i] + np.outer(a, [0, 1, 0]) + np.outer(b + drop, N[i]))
    m = rings_loft(rings[::-1])
    caps = []
    for r, rev in ((rings[0], True), (rings[-1], False)):
        k = len(r)
        f = np.array([[q, (q + 1) % k, k] for q in range(k)])
        caps.append(Mesh(np.vstack([r, r.mean(0)]), f if rev else f[:, ::-1], uv=np.zeros((k + 1, 2))))
    return merge([m] + caps), c, N


def patch_on_tongue(t0, t1, hw, lift):
    nt, nw = 14, 14
    t = np.linspace(t0, t1, nt)
    c = tongue_line(t)
    T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    N = np.cross(T, [0, 1., 0]); N *= np.sign(N[:, 2:3])
    a = np.linspace(-hw, hw, nw)
    curl = np.interp(t, [0, .7, 1], [.8, 1.15, .7])
    v = c[:, None] + a[None, :, None] * np.array([0, 1., 0]) + (lift - curl[:, None] * a[None] ** 2 / .55)[..., None] * N[:, None]
    I, J = np.meshgrid(np.arange(nt - 1), np.arange(nw - 1), indexing='ij')
    q = (I * nw + J).ravel()
    f = np.vstack([np.c_[q, q + 1, q + nw + 1], np.c_[q, q + nw + 1, q + nw]])
    # Reads upright for the wearer's front view (top of the word toward the ankle).
    uv = np.stack(np.broadcast_arrays(1 - (a[None] + hw) / (2 * hw), np.linspace(0, 1, nt)[:, None]), -1).reshape(-1, 2)
    m = Mesh(v.reshape(-1, 3), f, uv=uv)
    if m.normals()[:, 2].mean() < 0:
        m.flip()
    return m


def build_laces(ey):
    out = []
    sec = ellipse(.108, .034, 14, 3.2)
    for i in range(7):
        # straight visible bar, then the crossing run up to the next row
        runs = [(-1, i, 1, i, 0.)] if i == 0 else []
        if i < 6:
            runs += [(-1, i, 1, i + 1, .0), (1, i, -1, i + 1, .036)]
        for sa, ia, sb, ib, over in runs:
            pa, na = ey[sa][ia]
            pb, nb = ey[sb][ib]
            mid = (pa + pb) / 2
            top = np.array([mid[0], mid[1], crest(np.clip(mid[0], -.42, .7)) - .062 + over])
            if i == 0 and ia == ib:
                top[2] -= .012
            under = i > 0 or ia != ib
            s0 = pa - na * .03 if True else pa
            qa, qb = pa + na * .03, pb + nb * .03
            up_ = np.array([0, 0, 1.])
            ctrl = np.array([pa - na * .035, qa, pa * .62 + top * .38 + up_ * .046, top, pb * .62 + top * .38 + up_ * .046, qb, pb - nb * .035])
            d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ctrl, axis=0), axis=1) ** .6)]
            t = np.linspace(0, d[-1], 40)
            path = CubicSpline(d, ctrl)(t)
            ups = np.stack([np.interp(t, d, k) for k in np.array([na, na, na * .5 + up_ * .5, up_, nb * .5 + up_ * .5, nb, nb]).T], 1)
            out.append(sweep(path, ups, sec))
    return merge(out)


def ring3(o, z):
    return np.c_[o, np.broadcast_to(z, (len(o),))]


def build_midsole():
    o = outline(NS)
    x = o[:, 0]
    top = P((-1.6, .44), (-1.2, .42), (-.5, .385), (.2, .375), (.8, .385), (1.2, .40), (1.6, .425))(x)
    prof = [(-.02, .105, 0), (.045, .10, 0), (.082, .115, 0), (.092, .15, 0), (.090, .24, 0), (.084, -.115, 1), (.078, -.098, 1),
            (.066, -.092, 1), (.064, -.086, 1), (.074, -.080, 1), (.0765, -.07, 1), (.0745, -.03, 1), (.066, -.010, 1), (.052, 0, 1), (.036, -.004, 1),
            (.018, -.02, 1), (.0, -.05, 1), (-.03, .235, 0), (-.06, .20, 0), (-.12, .19, 0)]
    tuck = ss(x, .7, 1.3)
    rings = [ring3(offset(o, d - (.045 * tuck if 15 <= i <= 17 else 0)), (top + z) if rel else z) for i, (d, z, rel) in enumerate(prof)]
    m = rings_loft(rings)
    parts = [m]
    for z, d, up in ((.105, -.02, False), (.19, -.12, True)):
        parts.append(fill(offset(o, d), z, up))
    st = ring3(offset(o, .078), top - .05)
    st = np.vstack([st, st[:1]])
    nn = np.c_[offset(o, 1) - o, np.zeros(len(o))]
    nn = np.vstack([nn, nn[:1]])
    return merge(parts), stitches(st, nn, .062, .046, .0085, lift=-.002)


def fill(o, z, up=True):
    pts = []
    for tri in shapely.constrained_delaunay_triangles(Polygon(o)).geoms:
        c = np.array(tri.exterior.coords)[:3]
        if tri.exterior.is_ccw != up:
            c = c[::-1]
        pts.append(c)
    c = np.array(pts).reshape(-1, 2)
    return Mesh(np.c_[c, np.full(len(c), z)], np.arange(len(c)).reshape(-1, 3), uv=c)


def build_outsole():
    o = outline(NS)
    parts = [rings_loft([ring3(offset(o, d), z) for d, z in ((.0, .055), (.07, .055), (.088, .065), (.094, .085), (.094, .10), (.085, .112), (.0, .112))])]
    parts += [fill(offset(o, 0), .055, False), fill(offset(o, 0), .112, True)]
    # Side teeth: rubber climbs the sidewall at heel and forefoot.
    oo = np.vstack([o, o[:1]])
    arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(oo, axis=0), axis=1))]
    nrm = offset(o, 1) - o
    nrm = np.vstack([nrm, nrm[:1]])
    n = 84
    for i in range(n):
        a, b = arc[-1] * (i + .045) / n, arc[-1] * (i + .955) / n
        q = np.linspace(a, b, 4)
        c = np.stack([np.interp(q, arc, oo[:, k]) for k in (0, 1)], 1)
        nn = np.stack([np.interp(q, arc, nrm[:, k]) for k in (0, 1)], 1)
        xm = c[1:3, 0].mean()
        climb = max(ss(-xm, .62, .74), ss(xm, .60, .72) * (1 - .0))
        toe = ss(xm, 1.15, 1.22)
        top = .116 + .062 * climb + .035 * toe
        lo, hi = c + nn * .08, c + nn * (.108 if climb > .3 else .099)
        P4 = Polygon(np.vstack([lo, hi[::-1]]))
        parts.append(extrude_poly(P4, .0, top, .007))
    # Underfoot tread: pivot rings under the ball, herringbone elsewhere.
    inner = Polygon(offset(o, .072))
    piv = Point(.62, -.03)
    zone = piv.buffer(.40)
    lugs = []
    for r in np.arange(.06, .40, .085):
        lugs.append(piv.buffer(r + .048).difference(piv.buffer(r)))
    herr = []
    for k in np.arange(-2.4, 2.4, .115):
        pts = [(k + (.11 if j % 2 else 0), -.7 + j * .175) for j in range(9)]
        herr.append(LineString(pts).buffer(.032, cap_style=2, join_style=2))
    h = shapely.union_all(herr).intersection(inner).difference(piv.buffer(.425))
    waist = box(-.42, -1, -.08, 1)
    h = h.difference(waist)
    parts.append(extrude_poly(h, .0, .058, .006))
    for L in lugs:
        parts.append(extrude_poly(L.intersection(inner), .0, .058, .006))
    return merge(parts)


def build_cushion():
    o = outline(NS)
    body = Polygon(offset(o, -.115)).simplify(.004)
    slab = body
    holes = []
    r = .062
    for i, x in enumerate(np.arange(-1.5, 1.5, r * 1.95)):
        for y in np.arange(-.7, .7, r * 2.25) + (r * 1.125 if i % 2 else 0):
            c = Point(x, y)
            if body.buffer(-.075).contains(c.buffer(r)) and not (-.36 < x < .12):
                a = np.linspace(0, 2 * np.pi, 7)[:-1]
                holes.append(Polygon(np.c_[x + r * .86 * np.cos(a), y + r * .86 * np.sin(a)]).buffer(.008))
    slab = body.difference(shapely.union_all(holes))
    m = extrude_poly(slab, .195, .275, .010)
    # pods seated in the slab at heel and forefoot
    return m


def build_insole():
    o = offset(outline(NS), -.045)
    x = o[:, 0]
    rings = []
    ctr = np.stack([np.clip(x, -1.0, 1.0), cy(np.clip(x, -1.0, 1.0))], 1)
    cup = .10 * ss(-x, .2, 1.0) + .035
    def r(s, z):
        return ring3(ctr + (o - ctr) * s, z)
    rings = [r(.02, .285), r(.8, .285), r(.95, .285 + cup * .25), r(1.0, .30 + cup * .8), r(1.0, .315 + cup), r(.98, .325 + cup * 1.02), r(.96, .322 + cup)]
    for s in np.linspace(.93, .02, 14):
        rings.append(r(s, .322 + cup * np.clip((s - .62) / .34, 0, 1) ** 2))
    m = rings_loft(rings)
    return m


def surface_decal(base, x0, x1, z0, z1, side, lift=.003, rot=0.):
    """Planar-projected label cut from the quarter panel."""
    b = base.copy()
    b.v = b.v + b.a['n0'] * (b.a['h'] + lift)[:, None]
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    dx, dz = b.v[:, 0] - cx, b.v[:, 2] - cz
    c, s = np.cos(rot), np.sin(rot)
    u, w = dx * c + dz * s, -dx * s + dz * c
    hu, hw = (x1 - x0) / 2, (z1 - z0) / 2
    f = np.minimum(hu - np.abs(u), hw - np.abs(w))
    f = np.where(b.a['side'] == side, f, -1)
    d = split_iso(b, f)
    dx, dz = d.v[:, 0] - cx, d.v[:, 2] - cz
    u, w = dx * c + dz * s, -dx * s + dz * c
    uu = (u / hu + 1) / 2
    d.a['uv'] = np.stack([uu if side < 0 else 1 - uu, (w / hw + 1) / 2], 1)
    return d


def build():
    """Returns {part: {material: Mesh}}."""
    up, thread, base = build_upper()
    ey = eyelets(base)
    clean = lambda m: Mesh(m.v, m.f, uv=m.a['uv'])
    upper = {k: merge([clean(q) for q in v]) for k, v in up.items()}
    upper['stitch'] = merge(thread)
    rings_, holes = [], []
    for sgn in ey:
        for p, n in ey[sgn]:
            rings_.append(torus(p + n * .004, n, .034, .0085))
            holes.append(disc(p, n, .034, 14, .004))
    # Toe-box perforations
    v = base.v
    for ix, x in enumerate(np.arange(.80, 1.13, .066)):
        for iy in np.arange(-3, 4):
            y = cy(x) + (iy + (.5 if ix % 2 else 0)) * .066
            if abs(y - cy(x)) > .235 - max(0, x - .95) * .3:
                continue
            i = np.argmin((v[:, 0] - x) ** 2 + (v[:, 1] - y) ** 2 + 9 * (v[:, 2] < .7) + 9 * (base.a['mud'] > -.02) + 9 * (base.a['tip'] > -.03))
            if (v[i, 0] - x) ** 2 + (v[i, 1] - y) ** 2 < .0006:
                holes.append(disc(v[i], base.a['n0'][i], .0105, 10, .0012))
    upper['metal'] = merge(rings_)
    upper['hole'] = merge(holes)
    upper['decal_side'] = merge([clean(surface_decal(base, -.60, .06, .775, .985, s, rot=-.10)) for s in (-1, 1)])
    ton, _, _ = build_tongue()
    lab = patch_on_tongue(.80, .955, .20, .0655)
    labedge = np.array([])
    tongue = {'lining': ton, 'decal_tongue': lab}
    mid, midst = build_midsole()
    ins = build_insole()
    o = Polygon(outline(NS))
    dec = Mesh([[-1.0, -.17, .334], [-.35, -.17, .334], [-.35, .12, .334], [-1.0, .12, .334]], [[0, 1, 2], [0, 2, 3]],
               uv=[[0, 0], [1, 0], [1, 1], [0, 1]])
    parts = {'upper': upper, 'laces': {'lace': build_laces(ey)}, 'tongue': tongue,
             'insole': {'insole': ins, 'decal_insole': dec}, 'midsole': {'midsole': mid, 'stitch': midst},
             'cushion': {'foam': build_cushion()}, 'outsole': {'rubber': build_outsole()}}
    for p in parts.values():
        for m in p.values():
            m.v = spring(m.v)
    return parts


if __name__ == '__main__':
    for k, p in build().items():
        print(k, {n: len(m.f) for n, m in p.items()})
