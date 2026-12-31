"""Cloth-simulated DRIPNO outfit: hooded shell jacket, baggy cargos, hidden body.

Units: 1 = 10 cm, +X is the direction the figure faces, +Z up, feet at z = 0.
The garment shells are sculpted as signed distance fields, meshed, draped with
Blender's cloth solver, then panelled in rest space (pockets, seams, zip).
"""
import sys, numpy as np, bpy
from skimage import measure
from meshkit import *
import bl

cap = lambda p, a, b, ra, rb: _cap(p, np.array(a, float), np.array(b, float), ra, rb)


def _cap(p, a, b, ra, rb):
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def ell(p, c, r):
    r = np.array(r, float)
    q = np.linalg.norm((p - np.array(c, float)) / r, axis=-1)
    return (q - 1) * r.min()


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def union(ds, k):
    d = ds[0]
    for e in ds[1:]:
        d = smin(d, e, k)
    return d


# joints (left = +Y). Weight on the right leg, left foot forward and out.
J = dict(hipL=(0, .88, 9.1), kneeL=(.70, 1.42, 5.0), ankL=(.50, 1.72, 1.05),
         hipR=(0, -.88, 9.1), kneeR=(.30, -1.32, 5.0), ankR=(-.20, -1.52, 1.05),
         shL=(-.15, 1.85, 14.35), elL=(-.45, 3.20, 11.7), wrL=(.35, 3.62, 9.15),
         shR=(-.15, -1.85, 14.35), elR=(-.60, -3.25, 11.75), wrR=(.05, -3.75, 9.15))


def body_sdf(p):
    j = J
    d = [ell(p, (0, 0, 9.4), (1.05, 1.6, 1.3)), ell(p, (.05, 0, 11.2), (1.0, 1.35, 1.8)), ell(p, (.05, 0, 13.3), (1.15, 1.75, 1.7)),
         cap(p, (0, -1.5, 14.45), (0, 1.5, 14.45), .62, .62), cap(p, (0, 0, 14.6), (.15, 0, 15.8), .6, .55)]
    for s in 'LR':
        d += [cap(p, j['hip' + s], j['knee' + s], .85, .58), cap(p, j['knee' + s], j['ank' + s], .56, .38),
              cap(p, j['sh' + s], j['el' + s], .56, .44), cap(p, j['el' + s], j['wr' + s], .42, .32),
              ]
    return union(d, .35)


def head_sdf(p):
    """Balaclava head. The visor is cut from this surface later."""
    d = union([ell(p, (.10, 0, 17.15), (.98, .77, 1.05)), ell(p, (.40, 0, 16.55), (.70, .56, .74)),
               cap(p, (.96, 0, 17.05), (1.14, 0, 16.75), .08, .13), cap(p, (.2, 0, 16.2), (.05, 0, 15.2), .56, .62)], .30)
    return d


def glove_sdf(p):
    """Relaxed half-closed glove for the figure's left hand, at the wrist joint."""
    ds = []
    for s, m in (('L', 1), ('R', -1)):
        w = np.array(J['wr' + s]); e = np.array(J['el' + s])
        ax = (w - e) / np.linalg.norm(w - e)
        fwd = np.array([1., 0, 0]) - ax * ax[0]; fwd /= np.linalg.norm(fwd)
        inn = np.cross(ax, fwd) * m
        if inn[1] * m > 0:
            inn = -inn
        q = lambda a, f, i: w + ax * a + fwd * f + inn * i
        d = [cap(p, q(-.6, 0, 0), q(.15, 0, 0), .30, .27), cap(p, q(.25, .16, 0), q(.75, .20, .02), .20, .19), cap(p, q(.25, -.14, 0), q(.72, -.18, .02), .20, .18)]
        for k in range(4):
            f = .27 - k * .185
            L = [.92, 1.0, .95, .80][k]
            d.append(smin(cap(p, q(.78, f, .0), q(.78 + .36 * L, f + .03, .10), .105, .098), cap(p, q(.78 + .36 * L, f + .03, .10), q(.80 + .50 * L, f, .40), .098, .082), .04))
        d.append(smin(cap(p, q(.25, .30, .08), q(.62, .50, .20), .13, .11), cap(p, q(.62, .50, .20), q(.95, .46, .32), .11, .088), .05))
        ds.append(union(d, .07))
    return np.minimum(*ds)


def jacket_sdf(p):
    j = J
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    # boxy torso
    h = np.clip((z - 8.6) / 6.0, 0, 1)
    rx, ry = 1.50 - .02 * h, 1.98 + .14 * h
    q = (np.abs(x / rx) ** 2.5 + np.abs(y / ry) ** 2.5) ** (1 / 2.5)
    tors = np.maximum((q - 1) * 1.5, np.maximum(8.6 - z, z - 14.4 + .32 * np.abs(y) - .55))
    d = tors
    for s in 'LR':
        a, e, w = j['sh' + s], j['el' + s], j['wr' + s]
        sl = smin(cap(p, a, e, .98, .84), cap(p, e, np.array(w) + .12 * (np.array(w) - np.array(e)), .84, .58), .3)
        d = smin(d, sl, .28)
    hood = smin(ell(p, (-.16, 0, 17.05), (1.50, 1.16, 1.55)), ell(p, (-.62, 0, 15.75), (.95, 1.12, .95)), .35)
    hood = smin(hood, cap(p, (.10, 0, 15.0), (.22, 0, 15.75), 1.05, .92), .3)
    return smin(d, hood, .30)


def pants_sdf(p):
    j = J
    d = [ell(p, (0, 0, 9.5), (1.4, 1.95, 1.7))]
    for s in 'LR':
        k, a = np.array(j['knee' + s]), np.array(j['ank' + s])
        d += [cap(p, j['hip' + s], k, 1.24, 1.08), cap(p, k, a + (a - k) * -.02, 1.08, .98)]
    return union(d, .3)


def mesh_sdf(fn, lo, hi, step):
    ax = [np.arange(lo[i], hi[i] + step, step) for i in range(3)]
    g = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    vol = fn(g)
    v, f, _, _ = measure.marching_cubes(vol, 0, spacing=(step,) * 3)
    v += np.array(lo)
    m = Mesh(v, f[:, ::-1])
    for _ in range(4):                       # snap back to the surface
        n = m.normals()
        m.v -= n * fn(m.v)[:, None] * .7
    n = m.normals()
    if (np.einsum('ij,ij->i', n, m.v - m.v.mean(0)).mean()) < 0:
        m.flip()
    return m


def tidy(m, dist=.045):
    """Collapse the slivers a clip leaves behind; the solver hates them."""
    import bmesh
    o = bl.obj('t', {'x': Mesh(m.v, m.f, uv=np.zeros((len(m.v), 2)))}, {'x': None}, 180)
    b = bmesh.new(); b.from_mesh(o.data)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=dist)
    bmesh.ops.triangulate(b, faces=b.faces)
    b.to_mesh(o.data); b.free()
    r = to_mesh(o)
    bpy.data.objects.remove(o)
    return r


def remesh(m, target, name='r'):
    """Even, near-regular triangles make far better cloth than marching cubes."""
    m = Mesh(m.v, m.f, uv=np.zeros((len(m.v), 2)))
    o = bl.obj(name, {'x': m}, {'x': None}, 180)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    o.data.remesh_voxel_size = target
    bpy.ops.object.voxel_remesh()
    md = o.modifiers.new('s', 'SMOOTH'); md.iterations = 4; md.factor = .5
    md = o.modifiers.new('t', 'TRIANGULATE')
    r = to_mesh(o)
    bpy.data.objects.remove(o)
    return r


def to_mesh(o):
    dg = bpy.context.evaluated_depsgraph_get()
    me = o.evaluated_get(dg).to_mesh()
    me.calc_loop_triangles()
    v = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', v)
    f = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('vertices', f)
    return Mesh(v.reshape(-1, 3), f.reshape(-1, 3))


def drape(m, pin, colliders, frames, gravity=1., bend=.6, tension=18, thick=.05, pressure=0., grow=1.0, name='cloth'):
    o = bl.obj(name, {'x': Mesh(m.v, m.f, uv=np.zeros((len(m.v), 2)))}, {'x': None}, 180)
    assert len(o.data.vertices) == len(m.v)
    vg = o.vertex_groups.new(name='pin')
    for lvl in np.unique(np.round(pin, 2)):
        if lvl > 0:
            vg.add(np.where(np.round(pin, 2) == lvl)[0].tolist(), float(lvl), 'REPLACE')
    md = o.modifiers.new('c', 'CLOTH')
    s = md.settings
    s.quality = 7
    s.mass = .35
    s.tension_stiffness = s.compression_stiffness = tension
    s.shear_stiffness = tension * .5
    s.bending_stiffness = bend
    s.tension_damping = s.compression_damping = 8
    s.air_damping = 2.
    s.vertex_group_mass = 'pin'
    s.pin_stiffness = 1.
    s.shrink_min = 1 - grow
    if pressure:
        s.use_pressure = True
        s.uniform_pressure_force = pressure
    s.effector_weights.gravity = gravity
    c = md.collision_settings
    c.collision_quality = 3
    c.distance_min = thick
    c.use_self_collision = True
    c.self_distance_min = .035
    md.point_cache.frame_start, md.point_cache.frame_end = 1, frames
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, frames
    for i in range(1, frames + 1):
        sc.frame_set(i)
    r = to_mesh(o)
    bpy.data.objects.remove(o)
    return r


def taubin(m, it, w=None):
    """Shrink-free smoothing; w masks how much each vertex moves."""
    from scipy.sparse import coo_matrix, diags
    e = np.vstack([m.f[:, [0, 1]], m.f[:, [1, 2]], m.f[:, [2, 0]]])
    n = len(m.v)
    A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr()
    A.data[:] = 1
    A = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    w = np.ones(n) if w is None else w
    v = m.v.copy()
    for _ in range(it):
        for k in (.55, -.565):
            v += (A @ v - v) * (k * w)[:, None]
    return Mesh(v, m.f)


def collider(m, name):
    o = bl.obj(name, {'x': Mesh(m.v, m.f, uv=np.zeros((len(m.v), 2)))}, {'x': None}, 180)
    md = o.modifiers.new('col', 'COLLISION')
    o.collision.thickness_outer = .04
    o.collision.cloth_friction = 12
    return o


def simulate(cache):
    import time
    t0 = time.time()
    bl.reset()
    body = remesh(mesh_sdf(body_sdf, (-3, -5, .3), (3.4, 5, 16.6), .14), .16)
    head = mesh_sdf(head_sdf, (-1.4, -1.2, 15.4), (1.8, 1.2, 18.5), .05)
    collider(body, 'body'); collider(head, 'head')
    out = dict(body=body, head=head)
    which = sys.argv[1]
    if which == 'pants':
        m = remesh(mesh_sdf(pants_sdf, (-3, -4, -.4), (3.4, 4, 12), .14), .115)
        f = np.minimum(m.v[:, 2] - .75, 10.9 - m.v[:, 2])
        m = tidy(split_iso(m, f))
        z = m.v[:, 2]
        pin = np.where(z > 10.4, 1, 0).astype(float)
        # hems gathered over the shoe collar: pinned while the leg slackens onto them
        rest = m.copy()
        hem = z < .98
        for s in 'LR':
            a = np.array(J['ank' + s])
            sel = (z < 1.7) & (np.sign(m.v[:, 1]) == np.sign(a[1]))
            k = np.clip((1.7 - z[sel]) / .8, 0, 1)
            c = a[:2] + [-.02, 0]
            m.v[sel, :2] = c + (m.v[sel, :2] - c) * (1 - .30 * k)[:, None]
        pin[hem] = 1
        r = drape(m, pin, None, 46, bend=.6, tension=14, grow=1.07)
        r = taubin(r, 10, np.clip((3.2 - rest.v[:, 2]) / 1.5, .3, 1))
    else:
        m = remesh(mesh_sdf(jacket_sdf, (-3.4, -5.4, 8), (3.4, 5.4, 19.2), .14), .10)
        # open the hem, the cuffs and the face
        v = m.v
        f = v[:, 2] - 8.75
        for s in 'LR':
            w, e = np.array(J['wr' + s]), np.array(J['el' + s])
            d = (w - e) / np.linalg.norm(w - e)
            far = np.linalg.norm(v - w, axis=1) < 1.35
            f = np.where(far, np.minimum(f, .02 - (v - w) @ d), f)
        face = np.sqrt(((v[:, 1]) / .80) ** 2 + ((v[:, 2] - 16.9) / 1.05) ** 2)
        f = np.where((v[:, 0] > .35) & (v[:, 2] > 15.3), np.minimum(f, face - 1), f)
        m = tidy(split_iso(m, f))
        rest = m.copy()
        v = m.v
        face = np.sqrt((v[:, 1] / .80) ** 2 + ((v[:, 2] - 16.9) / 1.05) ** 2)
        pin = np.zeros(len(v))
        for s in 'LR':
            w, e = np.array(J['wr' + s]), np.array(J['el' + s])
            d = (w - e) / np.linalg.norm(w - e)
            near = np.linalg.norm(v - w, axis=1) < 1.3
            t = (v - w) @ d
            k = np.where(near, np.clip((t + .5) / .4, 0, 1), 0)
            ax = w + t[:, None] * d
            m.v = m.v + ((ax - m.v) * (.22 * k)[:, None])
            pin = np.maximum(pin, (k > .75).astype(float))
        hem = v[:, 2] < 8.98
        k = np.clip((9.35 - v[:, 2]) / .5, 0, 1)
        m.v[:, :2] *= (1 - .10 * k)[:, None]
        pin[hem] = 1
        rim = (np.abs(face - 1) < .10) & (v[:, 0] > .35) & (v[:, 2] > 15.3)
        pin[rim] = np.maximum(pin[rim], .55)
        pin[(v[:, 2] > 17.9)] = .6
        r = drape(m, pin, None, 46, bend=1.1, tension=15, grow=1.05)
    if which == 'jacket':
        r = taubin(r, 14, np.clip((np.abs(rest.v[:, 1]) - 1.3) / .8, .35, 1))
        gl = mesh_sdf(glove_sdf, (-1.4, -4.8, 7.2), (1.8, 4.8, 10.2), .05)
        np.savez(cache + '.glove.npz', v=gl.v, f=gl.f)
    np.savez(cache, bv=body.v, bf=body.f, hv=head.v, hf=head.f, rest=rest.v, f=rest.f, v=r.v)
    print('SIM', which, len(r.v), len(r.f), round(time.time() - t0), 's')


if __name__ == '__main__':
    simulate(sys.argv[2])
