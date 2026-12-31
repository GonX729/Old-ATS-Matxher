"""Small geometry toolkit shared by the DRIPNO asset scripts.

Everything works on plain numpy arrays (verts Nx3, tris Mx3, plus per-vertex
attributes) and is only turned into Blender objects at the end.
"""
import numpy as np


class Mesh:
    def __init__(self, v, f, **attrs):
        self.v = np.asarray(v, float)
        self.f = np.asarray(f, int).reshape(-1, 3)
        self.a = {k: np.asarray(x, float) for k, x in attrs.items()}

    def copy(self):
        return Mesh(self.v.copy(), self.f.copy(), **{k: x.copy() for k, x in self.a.items()})

    def compact(self):
        used = np.unique(self.f)
        remap = -np.ones(len(self.v), int)
        remap[used] = np.arange(len(used))
        return Mesh(self.v[used], remap[self.f], **{k: x[used] for k, x in self.a.items()})

    def normals(self):
        t = self.v[self.f]
        n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
        out = np.zeros_like(self.v)
        for i in range(3):
            np.add.at(out, self.f[:, i], n)
        # share normals across coincident vertices (UV / wrap seams)
        _, inv = np.unique(np.round(self.v, 5), axis=0, return_inverse=True)
        inv = inv.ravel()
        acc = np.zeros((inv.max() + 1, 3))
        np.add.at(acc, inv, out)
        out = acc[inv]
        return out / (np.linalg.norm(out, axis=1, keepdims=True) + 1e-12)

    def flip(self):
        self.f = self.f[:, ::-1]
        return self


def merge(meshes):
    vs, fs, off = [], [], 0
    keys = set.intersection(*[set(m.a) for m in meshes])
    for m in meshes:
        vs.append(m.v)
        fs.append(m.f + off)
        off += len(m.v)
    return Mesh(np.vstack(vs), np.vstack(fs),
                **{k: np.concatenate([m.a[k] for m in meshes]) for k in keys})


def split_iso(m, field, iso=0.0, discard=True):
    """Insert vertices where `field == iso`; optionally drop the lower side."""
    d = (m.a[field] if isinstance(field, str) else np.asarray(field)) - iso
    d = np.where(np.abs(d) < 1e-7, 1e-7, d)
    pos = d > 0
    f = m.f
    cnt = pos[f].sum(1)
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    e = np.sort(e, 1)
    e = np.unique(e[pos[e[:, 0]] != pos[e[:, 1]]], axis=0)
    t = d[e[:, 0]] / (d[e[:, 0]] - d[e[:, 1]]) if len(e) else np.zeros(0)
    base = len(m.v)
    idx = {(a, b): base + i for i, (a, b) in enumerate(map(tuple, e))}

    def lerp(x):
        tt = t.reshape((-1,) + (1,) * (x.ndim - 1))
        return np.concatenate([x, x[e[:, 0]] * (1 - tt) + x[e[:, 1]] * tt])

    keep = [f[cnt == 3]]
    if not discard:
        keep.append(f[cnt == 0])
    new = []
    for tri in f[(cnt == 1) | (cnt == 2)]:
        p = pos[tri]
        k = int(np.where(p)[0][0]) if p.sum() == 1 else int(np.where(~p)[0][0])
        a, b, c = tri[k], tri[(k + 1) % 3], tri[(k + 2) % 3]
        ab, ac = idx[tuple(sorted((a, b)))], idx[tuple(sorted((a, c)))]
        tip, quad = [(a, ab, ac)], [(ab, b, c), (ab, c, ac)]
        if p.sum() == 1:
            new += tip + ([] if discard else quad)
        else:
            new += quad + ([] if discard else tip)
    if new:
        keep.append(np.array(new))
    r = Mesh(lerp(m.v), np.vstack(keep), **{k: lerp(x) for k, x in m.a.items()})
    return r.compact()


def isolines(m, field, iso=0.0):
    """Chained polylines along field == iso. Returns [(points, normals, attrs)]."""
    d = (m.a[field] if isinstance(field, str) else np.asarray(field)) - iso
    d = np.where(np.abs(d) < 1e-7, 1e-7, d)
    pos = d > 0
    n = m.normals()
    key, pts, nrm, link = {}, [], [], {}
    ats = {k: [] for k in m.a}

    def node(a, b):
        k = (min(a, b), max(a, b))
        if k not in key:
            t = d[k[0]] / (d[k[0]] - d[k[1]])
            key[k] = len(pts)
            pts.append(m.v[k[0]] * (1 - t) + m.v[k[1]] * t)
            nrm.append(n[k[0]] * (1 - t) + n[k[1]] * t)
            for q in m.a:
                ats[q].append(m.a[q][k[0]] * (1 - t) + m.a[q][k[1]] * t)
        return key[k]

    cnt = pos[m.f].sum(1)
    for tri in m.f[(cnt == 1) | (cnt == 2)]:
        c = [node(tri[i], tri[(i + 1) % 3]) for i in range(3) if pos[tri[i]] != pos[tri[(i + 1) % 3]]]
        link.setdefault(c[0], []).append(c[1])
        link.setdefault(c[1], []).append(c[0])
    pts, nrm = np.array(pts), np.array(nrm)
    ats = {k: np.array(x) for k, x in ats.items()}
    seen, out = set(), []
    for s in sorted(link, key=lambda q: len(link[q])):
        if s in seen:
            continue
        chain, cur = [s], s
        seen.add(s)
        while True:
            nx = [q for q in link[cur] if q not in seen]
            if not nx:
                break
            cur = nx[0]
            seen.add(cur)
            chain.append(cur)
        closed = len(chain) > 3 and s in link[cur]
        if closed:
            chain.append(s)
        if len(chain) > 3:
            nn = nrm[chain]
            out.append((pts[chain], nn / np.linalg.norm(nn, axis=1, keepdims=True),
                        {k: x[chain] for k, x in ats.items()}))
    return out


def resample(p, step, *others):
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    k = max(2, int(round(s[-1] / step)) + 1)
    q = np.linspace(0, s[-1], k)
    f = lambda x: np.stack([np.interp(q, s, x[:, i]) for i in range(x.shape[1])], 1)
    return [f(p)] + [f(o) for o in others] + [q]


def smooth_line(p, it=10, closed=False):
    p = p.copy()
    for _ in range(it):
        if closed:
            q = p[:-1]
            q = q * .5 + .25 * (np.roll(q, 1, 0) + np.roll(q, -1, 0))
            p = np.vstack([q, q[:1]])
        else:
            p[1:-1] = p[1:-1] * .5 + .25 * (p[:-2] + p[2:])
    return p


def sweep(path, up, section, caps=True, scale=None, closed=False):
    """Sweep a closed 2D section (side, up) along path. UV: length / around."""
    path, up = np.asarray(path, float), np.asarray(up, float)
    n, k = len(path), len(section)
    T = np.gradient(path, axis=0)
    if closed:
        T[0] = T[-1] = path[1] - path[-2]
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    U = up - (up * T).sum(1, keepdims=True) * T
    U /= np.linalg.norm(U, axis=1, keepdims=True) + 1e-12
    S = np.cross(T, U)
    sc = np.ones(n) if scale is None else scale
    sec = np.vstack([section, section[:1]])
    per = np.r_[0, np.cumsum(np.linalg.norm(np.diff(sec, axis=0), axis=1))]
    ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    v = (path[:, None] + S[:, None] * (sec[None, :, 0:1] * sc[:, None, None])
         + U[:, None] * (sec[None, :, 1:2] * sc[:, None, None])).reshape(-1, 3)
    uv = np.stack(np.broadcast_arrays(ln[:, None], per[None]), -1).reshape(-1, 2)
    i, j = np.meshgrid(np.arange(n - 1), np.arange(k), indexing='ij')
    a = (i * (k + 1) + j).ravel()
    f = np.vstack([np.c_[a, a + k + 2, a + 1], np.c_[a, a + k + 1, a + k + 2]])
    m = Mesh(v, f, uv=uv)
    parts = [m]
    if caps and not closed:
        for r, rev in ((0, False), (n - 1, True)):
            ring = v[r * (k + 1): r * (k + 1) + k]
            cv = np.vstack([ring, ring.mean(0)])
            cf = np.array([[q, k, (q + 1) % k] for q in range(k)])
            parts.append(Mesh(cv, cf if rev else cf[:, ::-1], uv=np.zeros((k + 1, 2))))
    return merge(parts)


def ellipse(w, h, n=10, p=2.0):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    c, s = np.cos(t), np.sin(t)
    return np.stack([w / 2 * np.sign(c) * np.abs(c) ** (2 / p), h / 2 * np.sign(s) * np.abs(s) ** (2 / p)], 1)


def stitches(path, nrm, pitch=.05, length=.034, r=.007, lift=.002, sides=4, div=8):
    """Individual thread stitches laid along a surface path."""
    p, n, s = resample(path, pitch / div, nrm)
    out = []
    h = max(1, int(round(length / pitch * div / 2)))
    for c in range(2, len(p) - h - 1, div):
        seg, sn = p[c - h:c + h + 1], n[c - h:c + h + 1]
        q = np.linspace(-1, 1, len(seg))
        seg = seg + sn * (lift + r * .8 * (1 - q ** 4))[:, None]
        if len(seg) >= 2:
            out.append(sweep(seg, sn, ellipse(2 * r * 1.15, 2 * r, sides), caps=True,
                             scale=np.sqrt(np.clip(1.12 - q ** 6, .12, 1))))
    return merge(out) if out else None


def rings_loft(rings, closed=True, uvscale=1.0):
    """Loft equal-length closed rings (R x N x 3)."""
    R = np.asarray(rings, float)
    R = np.concatenate([R, R[:, :1]], 1)
    nr, nn = R.shape[:2]
    su = np.r_[0, np.cumsum(np.linalg.norm(np.diff(R[nr // 2], axis=0), axis=1))]
    sv = np.r_[0, np.cumsum(np.linalg.norm(np.diff(R, axis=0), axis=2).mean(1))]
    uv = np.stack(np.broadcast_arrays(su[None], sv[:, None]), -1).reshape(-1, 2) * uvscale
    i, j = np.meshgrid(np.arange(nr - 1), np.arange(nn - 1), indexing='ij')
    a = (i * nn + j).ravel()
    f = np.vstack([np.c_[a, a + 1, a + nn + 1], np.c_[a, a + nn + 1, a + nn]])
    return Mesh(R.reshape(-1, 3), f, uv=uv)


def extrude_poly(poly, z0, z1, bevel=.012, zfun=None):
    """Extrude a shapely polygon with a small top/bottom bevel."""
    import shapely
    from shapely.geometry import Polygon
    parts = []
    polys = [poly] if poly.geom_type == 'Polygon' else list(poly.geoms)
    for P in polys:
        if P.area < 1e-4:
            continue
        P = P.simplify(.002)
        for ring, sign in [(P.exterior, 1)] + [(h, -1) for h in P.interiors]:
            c = np.array(ring.coords)[:-1]
            if (Polygon(c).exterior.is_ccw) != (sign > 0):
                c = c[::-1]
            e = np.roll(c, -1, 0) - c
            e /= np.linalg.norm(e, axis=1, keepdims=True) + 1e-9
            nn = np.stack([e[:, 1], -e[:, 0]], 1)
            vn = nn + np.roll(nn, 1, 0)
            vn /= np.maximum((vn * vn).sum(1, keepdims=True) / 2, .35)
            ins = c - vn * bevel
            r = [np.c_[ins, np.full(len(c), z0)], np.c_[c, np.full(len(c), z0 + bevel)],
                 np.c_[c, np.full(len(c), z1 - bevel)], np.c_[ins, np.full(len(c), z1)]]
            parts.append(rings_loft(r))
        Q = P.buffer(-bevel, join_style=2)
        if Q.is_empty:
            continue
        for tri in shapely.constrained_delaunay_triangles(Q).geoms:
            c = np.array(tri.exterior.coords)[:3]
            if not tri.exterior.is_ccw:
                c = c[::-1]
            parts.append(Mesh(np.c_[c, [z1] * 3], [[0, 1, 2]], uv=c))
            parts.append(Mesh(np.c_[c, [z0] * 3], [[2, 1, 0]], uv=c))
    return merge(parts)
