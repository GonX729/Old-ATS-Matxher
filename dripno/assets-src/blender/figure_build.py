"""Turns the draped shells into panelled garments (all panel shapes live in rest space)."""
import numpy as np
from meshkit import *
from garments import J
from shoe_geometry import ss


def edge(d, t, r):
    return t * np.sqrt(np.clip(1 - (1 - np.clip(d / r, 0, 1)) ** 2, 0, 1))


def box_uv(m):
    r = m.a['rest']
    t = r[m.f]
    n = np.abs(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]))
    n[:, 2] *= .55
    ax = n.argmax(1)
    vs, fs, us, off = [], [], [], 0
    for a, (i, j) in enumerate(((1, 2), (0, 2), (1, 0))):
        f = m.f[ax == a]
        if not len(f):
            continue
        u, inv = np.unique(f, return_inverse=True)
        vs.append(m.v[u]); us.append(r[u][:, [i, j]]); fs.append(inv.reshape(-1, 3) + off); off += len(u)
    return Mesh(np.vstack(vs), np.vstack(fs), uv=np.vstack(us))


def boundary(m):
    e = np.vstack([m.f[:, [0, 1]], m.f[:, [1, 2]], m.f[:, [2, 0]]])
    s = np.sort(e, 1)
    _, idx, c = np.unique(s, axis=0, return_index=True, return_counts=True)
    nxt = {a: b for a, b in e[idx[c == 1]]}
    loops = []
    while nxt:
        s0, b = nxt.popitem()
        L = [s0, b]
        while b in nxt:
            b = nxt.pop(b); L.append(b)
        if len(L) > 20:
            loops.append(np.array(L))
    return loops


def panel(b, field, t, r=.05, lift=0.):
    """Raised fabric panel where field > 0."""
    s = split_iso(b, field)
    s = split_iso(s, field, r * .3, discard=False)
    s = split_iso(s, field, r, discard=False)
    n = s.a['n0'] / np.linalg.norm(s.a['n0'], axis=1, keepdims=True)
    s.v = s.v + n * (lift + .004 + edge(s.a[field], t, r))[:, None]
    return s


def topstitch(s, field, at, out, pitch=.075, ln=.05, r=.0085, ok=None, sm=6):
    for p, n, a in isolines(s, field, at):
        good = np.ones(len(p), bool) if ok is None else ok(a)
        for seg in np.split(np.arange(len(p)), np.where(~good)[0]):
            seg = seg[good[seg]]
            if len(seg) > 6:
                q = stitches(smooth_line(p[seg], sm), n[seg], pitch, ln, r, sides=3, div=4)
                if q:
                    out.append(q)


def hem(m, r, out, squash=1.3):
    nn = m.normals()
    for L in boundary(m):
        cl = L[0] == L[-1]
        p, n = smooth_line(m.v[L], 14, cl), smooth_line(nn[L], 14, cl)
        p, n, _ = resample(p, .07, n)
        out.append(sweep(p, n, ellipse(2 * r * squash, 2 * r, 10), closed=cl, caps=False))


def base(npz):
    d = np.load(npz)
    m = Mesh(d['v'], d['f'], rest=d['rest'])
    m.a['n0'] = m.normals()
    return m, d


def rect(u, v, u0, u1, v0, v1):
    return np.minimum(np.minimum(u - u0, u1 - u), np.minimum(v - v0, v1 - v))


def jacket(npz):
    m, d = base(npz)
    x, y, z = m.a['rest'].T
    a = m.a
    big = np.full(len(x), -1.)
    P = {'shell': [m], 'trim': [], 'zip': [], 'metal': [], 'red': [], 'patch': []}
    st = []
    front = x > .1
    tors = np.abs(y) < 1.9
    # storm placket either side of the zip
    a['zip'] = np.where(front & (z < 15.9), .30 - np.abs(y), big)
    pk = panel(m, 'zip', .035, .05)
    P['shell'].append(pk)
    topstitch(pk, 'zip', .05, st, ok=lambda q: q['rest'][:, 2] > 8.95)
    # zip: tape + teeth down the centre line
    a['cf'] = y.copy()
    a['tape'] = np.where(front & (z < 15.75), .075 - np.abs(y), big)
    tp = split_iso(m, 'tape'); tp.v = tp.v + tp.a['n0'] * .044
    P['trim'].append(tp)
    lines = []
    for lp, ln_, la in isolines(m, 'cf'):
        good = (la['rest'][:, 0] > .1) & (la['rest'][:, 2] < 15.75)
        for sg in np.split(np.arange(len(lp)), np.where(~good)[0]):
            sg = sg[good[sg]]
            if len(sg) > 8:
                lines.append((lp[sg], ln_[sg], {k: v[sg] for k, v in la.items()}))
    p, n, q = max(lines, key=lambda L: len(L[0]))
    if q['rest'][0, 2] > q['rest'][-1, 2]:
        p, n = p[::-1], n[::-1]
    p, n, _ = resample(smooth_line(p, 8), .05, smooth_line(n, 8))
    T = np.gradient(p, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    teeth = []
    for i in range(1, len(p) - 3):
        sd = np.cross(T[i], n[i]) * (1 if i % 2 else -1)
        c = p[i] + n[i] * .058 + sd * .018
        teeth.append(sweep(np.array([c - sd * .032, c + sd * .032]), np.repeat(n[i][None], 2, 0), ellipse(.030, .032, 6, 4)))
    P['zip'] += teeth
    i = len(p) - 14                                   # slider and pull
    sl = np.array([p[i - 1], p[i + 2]]) + n[i] * .085
    P['metal'].append(sweep(sl, np.repeat(n[i][None], 2, 0), ellipse(.15, .06, 10, 4)))
    pull = np.array([p[i] + n[i] * .12, p[i - 5] + n[i - 5] * .115, p[i - 11] + n[i - 11] * .10])
    P['red'].append(sweep(resample(pull, .05)[0], np.repeat(n[i][None], len(resample(pull, .05)[0]), 0), ellipse(.10, .035, 8, 4)))
    # yoke seam, pocket welts, back yoke
    a['yoke'] = 13.35 + .22 * np.abs(y) - z
    topstitch(m, 'yoke', 0., st, ok=lambda q: (np.abs(q['rest'][:, 1]) > .36) & (np.abs(q['rest'][:, 1]) < 1.7) & (q['rest'][:, 2] > 12))
    topstitch(m, 'yoke', .07, st, ok=lambda q: (np.abs(q['rest'][:, 1]) > .36) & (np.abs(q['rest'][:, 1]) < 1.7) & (q['rest'][:, 2] > 12))
    for s in (-1, 1):
        u, w = (y * s - 1.10), z - 10.55
        c, sn = np.cos(.32), np.sin(.32)
        uu, ww = u * c + w * sn, -u * sn + w * c
        k = f'pk{s}'
        a[k] = np.where(front, rect(uu, ww, -.15, .15, -.85, .85), big)
        q = panel(m, k, .05, .05); P['shell'].append(q); topstitch(q, k, .055, st)
        a[k + 'z'] = np.where(front, rect(uu, ww, .15, .215, -.80, .80), big)
        q = split_iso(m, k + 'z'); q.v = q.v + q.a['n0'] * .045; P['red' if s > 0 else 'trim'].append(q)
    # chest pocket, wearer's left
    a['ch'] = np.where(front, rect(y, z, .52, 1.55, 12.05, 13.15), big)
    q = panel(m, 'ch', .055, .06); P['shell'].append(q); topstitch(q, 'ch', .06, st)
    a['chf'] = np.where(front, rect(y, z, .48, 1.59, 12.86, 13.24), big)
    q = panel(m, 'chf', .045, .05, .055); P['shell'].append(q); topstitch(q, 'chf', .055, st)
    # sleeves: seam, tab, red sleeve patch facing the camera (-Y arm)
    for s in 'LR':
        sh, el, wr = (np.array(J[k + s]) for k in ('sh', 'el', 'wr'))
        r = m.a['rest']
        ax = (el - sh) / np.linalg.norm(el - sh)
        t = (r - sh) @ ax
        arm = np.abs(y) > 1.75
        a['arm' + s] = np.where(arm & (np.sign(y) == np.sign(sh[1])), t - .15, big * 9)
        topstitch(m, 'arm' + s, 0., st, ok=lambda q: np.abs(q['rest'][:, 1]) > 2.0)
        af = (wr - el) / np.linalg.norm(wr - el)
        tf = (r - el) @ af
        a['cu' + s] = np.where((np.sign(y) == np.sign(sh[1])) & (np.abs(y) > 2.6), tf - 1.98, big * 9)
        q = panel(m, 'cu' + s, .06, .06); P['trim'].append(q); topstitch(q, 'cu' + s, .07, st)
        if s == 'R':
            out = -np.sign(1) * 1.
            c0 = sh + ax * 1.35
            fw = np.array([1., 0, 0]); up = -ax
            up = up - fw * (up @ fw); up /= np.linalg.norm(up)
            u, w = (r - c0) @ fw, (r - c0) @ up
            hw = .50
            a['pt'] = np.where((y < -2.2) & (m.a['n0'][:, 1] < -.15), np.minimum(hw - np.abs(u - .05), hw - np.abs(w)), big)
            q = panel(m, 'pt', .03, .035); topstitch(q, 'pt', .05, st)
            u, w = (q.a['rest'] - c0) @ fw, (q.a['rest'] - c0) @ up
            P['red'].append(q)
            q2 = q.copy(); q2.v = q2.v + q2.a['n0'] * .004
            q2.a['duv'] = np.stack([(u - .05) / (2 * hw) + .5, w / (2 * hw) + .5], 1)
            P['patch'].append(q2)
    # hood panels: centre stripe seams
    a['hd'] = np.where((z > 15.9) & (x < 1.3), .33 - np.abs(y), big * 9)
    topstitch(m, 'hd', 0., st, ok=lambda q: q['rest'][:, 2] > 16.2)
    a['neck'] = z - 15.05 + .25 * x
    topstitch(m, 'neck', 0., st, ok=lambda q: (np.abs(q['rest'][:, 1]) > .34) & (np.abs(q['rest'][:, 1]) < 1.5))
    topstitch(m, 'neck', .07, st, ok=lambda q: (np.abs(q['rest'][:, 1]) > .34) & (np.abs(q['rest'][:, 1]) < 1.5))
    hems = []
    hem(m, .045, hems)
    tree_v, tree_n, rr = m.v, a['n0'], a['rest']
    # drawcords from the hood rim
    for s in (-1, 1):
        pts, ns = [], []
        for z0 in np.linspace(15.6, 13.75 if s > 0 else 14.1, 16):
            i = np.argmin((rr[:, 1] - s * .47) ** 2 + (rr[:, 2] - z0) ** 2 + 50 * (rr[:, 0] < .2))
            pts.append(tree_v[i] + tree_n[i] * .06); ns.append(tree_n[i])
        c, cn, _ = resample(smooth_line(np.array(pts), 6), .08, smooth_line(np.array(ns), 6))
        P['trim'].append(sweep(c, cn, ellipse(.055, .055, 8)))
        P['metal'].append(sweep(np.array([c[-1], c[-1] + (c[-1] - c[-2]) / .08 * .16]), cn[-2:], ellipse(.08, .08, 10)))
    out = {}
    for k, v in P.items():
        v = [(Mesh(q.v, q.f, uv=q.a['duv']) if 'duv' in q.a else box_uv(q)) if 'rest' in q.a else q for q in v]
        if v:
            out[k] = merge(v)
    out['trim'] = merge([out['trim']] + hems)
    out['thread'] = merge(st)
    return out, d


def pants(npz):
    m, d = base(npz)
    zr = m.a['rest'][:, 2]
    m.v[:, :2] *= (1 - .16 * ss(zr, 8.5, 9.3))[:, None]
    m = split_iso(m, 10.2 - zr)
    x, y, z = m.a['rest'].T
    a = m.a
    big = np.full(len(x), -1.)
    P, st = {'cargo': [m], 'strap': [], 'metal': []}, []
    for s, leg in ((1, 'L'), (-1, 'R')):
        k = np.array(J['knee' + leg]); h = np.array(J['hip' + leg])
        cx = h[0] + (k[0] - h[0]) * (h[2] - z) / (h[2] - k[2])
        outw = (a['n0'][:, 1] * s > -.1) & (y * s > 1.2)
        u = x - cx
        f = f'cp{leg}'
        a[f] = np.where(outw, rect(u, z, -.72, .72, 5.0, 6.75), big)
        q = panel(m, f, .10, .09); P['cargo'].append(q); topstitch(q, f, .07, st); topstitch(q, f, .13, st)
        a[f + 'f'] = np.where(outw, rect(u, z, -.77, .77, 6.42, 7.02), big)
        q = panel(m, f + 'f', .06, .06, .10); P['cargo'].append(q); topstitch(q, f + 'f', .06, st)
        a[f + 's'] = np.where(outw, rect(u, z, .22, .40, 5.55, 6.95), big)
        q = panel(m, f + 's', .035, .03, .165); P['strap'].append(q)
        for lv in (4.55, 3.0):
            a[f + 'k'] = np.where(np.sign(y) == s, z - lv - .12 * u, big * 9)
            topstitch(m, f + 'k', 0., st); topstitch(m, f + 'k', .08, st)
        a[f + 'ss'] = np.where((y * s > 1.0) & (z < 9.5), u + .02, big * 9)
        topstitch(m, f + 'ss', 0., st, ok=lambda q: ((q['rest'][:, 2] < 4.9) | (q['rest'][:, 2] > 7.1)) & (np.abs(q['rest'][:, 1]) > 1.2))
    hems = []
    hem(m, .05, hems, 1.8)
    out = {k: merge([box_uv(q) for q in v]) for k, v in P.items() if v}
    out['strap'] = merge([out['strap']] + hems)
    out['thread'] = merge(st)
    return out


def head(d):
    v, f = d['hv'], d['hf']
    m = Mesh(v, f, uv=v[:, 1:] * 1.)
    keep = split_iso(m, v[:, 2] - 15.45)
    m.a['n0'] = m.normals()
    t = np.arctan2(v[:, 1], v[:, 0] - .1)
    a = np.abs(t)
    m.a['vis'] = np.where(v[:, 0] > -.1, np.minimum(np.minimum(.255 - .07 * a - (v[:, 2] - 17.14), (v[:, 2] - 17.14) + .21 - .06 * a + .12 * np.exp(-(t / .16) ** 2) * -1), 1.42 - a), -1)
    s = split_iso(m, 'vis'); s = split_iso(s, 'vis', .02, discard=False); s = split_iso(s, 'vis', .05, discard=False)
    s.v = s.v + s.a['n0'] * (.03 + edge(s.a['vis'], .075, .05))[:, None]
    return {'knit': Mesh(keep.v, keep.f, uv=keep.a['uv']), 'visor': Mesh(s.v, s.f, uv=s.a['uv'])}


def gloves(npz):
    d = np.load(npz)
    return {'knit': Mesh(d['v'], d['f'], uv=d['v'][:, [0, 2]])}
