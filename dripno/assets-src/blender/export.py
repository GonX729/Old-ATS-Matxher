"""Build + AO-bake + export. usage: export.py <sneaker|figure|type> <out.glb> [cache-dir|font]"""
import sys, json, bpy, numpy as np
import bl
from meshkit import *

what, out, extra = sys.argv[1:4]
bl.reset(); bl.world((1, 1, 1))
names = {}


class Auto(dict):
    def __missing__(self, k):
        self[k] = bl.material(k, (.5, .5, .5))
        return self[k]


mats = Auto()
objs, decals = [], {}


def add(k, parts, angle=38):
    """Printed marks float a hair above the surface, so they must not cast baked AO onto it."""
    dec = {n: m for n, m in parts.items() if n.startswith('decal') or n == 'patch'}
    objs.append(bl.obj(k, {n: m for n, m in parts.items() if n not in dec}, mats, angle))
    if dec:
        decals[k] = bl.obj(k + '_decal', dec, mats, angle)
        decals[k].hide_render = True


if what == 'sneaker':
    import shoe_geometry as S
    for k, p in S.build().items():
        add(k, p)
elif what == 'figure':
    import figure_build as F
    j, d = F.jacket(f'{extra}/jacket.npz')
    for k, p, a in (('jacket', j, 60), ('pants', F.pants(f'{extra}/pants.npz'), 60), ('head', F.head(d), 60), ('gloves', F.gloves(f'{extra}/jacket.npz.glove.npz'), 180)):
        add(k, p, a)
else:
    font = bpy.data.fonts.load(extra)
    adv = {}
    from fontTools.ttLib import TTFont
    tt = TTFont(extra); cm = tt.getBestCmap(); capH = tt['OS/2'].sCapHeight or tt['hhea'].ascent
    for ch in sorted(set('AFTERHOURSBUILTFORTHESTREETSVECTORINSIDETHERUNNERSIGNALSHELLSHOPTHEDROPLOWMK')):
        c = bpy.data.curves.new('g_' + ch, 'FONT'); c.body = ch; c.font = font; c.size = 1
        c.extrude, c.bevel_depth, c.bevel_resolution, c.resolution_u = .035, .006, 1, 8
        o = bpy.data.objects.new('g_' + ch, c); bpy.context.collection.objects.link(o)
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(o)
        co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        adv[ch] = [tt['hmtx'][cm[ord(ch)]][0], co]
        me.calc_loop_triangles()
        f = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('vertices', f)
        adv[ch].append(f)
    h = adv['H'][1]; y0, y1 = h[:, 1].min(), h[:, 1].max(); k = 1 / (y1 - y0)
    unit = k * (h[:, 0].max() - h[:, 0].min()) and k
    info = {}
    upm = tt['head'].unitsPerEm
    # Blender scales by its own em; recover the ratio from the H glyph outline.
    gs = tt.getGlyphSet(); from fontTools.pens.boundsPen import BoundsPen
    bp = BoundsPen(gs); gs[cm[ord('H')]].draw(bp); fu = 1 / (bp.bounds[3] - bp.bounds[1])
    for ch, (aw, co, f) in adv.items():
        v = (co - [0, y0, 0]) * k
        v = np.c_[v[:, 0], -v[:, 2], v[:, 1]]            # stand the letters up, facing -Y (three.js +Z)
        objs.append(bl.obj('g_' + ch, {'type': Mesh(v, f.reshape(-1, 3), uv=v[:, [0, 2]])}, mats, 30))
        info[ch] = round(aw * fu, 4)
    json.dump(info, open(out.replace('.glb', '.json'), 'w'))

if what != 'type':
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.samples = 48; s.cycles.device = 'CPU'
    s.world.light_settings.distance = .9 if what == 'sneaker' else 2.5
    outer = {'upper', 'laces', 'tongue'}
    for o in objs:
        for q in objs:                                  # internal parts bake alone: they are seen exploded
            q.hide_render = what == 'sneaker' and q is not o and not (o.name in outer and q.name in outer)
        ca = o.data.color_attributes.new('AO', 'BYTE_COLOR', 'POINT')
        o.data.color_attributes.active_color = ca
        ca2 = o.data.color_attributes
        ca2.render_color_index = ca2.active_color_index
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        a = np.empty(len(o.data.vertices) * 4, 'f4'); ca.data.foreach_get('color', a)
        print('AO', o.name, len(o.data.polygons), a.reshape(-1, 4)[:, 0].mean())
for o in objs:
    if o.name in decals:
        d = decals[o.name]
        ca = d.data.color_attributes.new('AO', 'BYTE_COLOR', 'POINT')
        ca.data.foreach_set('color', np.ones(len(d.data.vertices) * 4, 'f4'))
        bpy.ops.object.select_all(action='DESELECT')
        d.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.join()
        o.data.color_attributes.active_color = o.data.color_attributes['AO']
bpy.ops.object.select_all(action='DESELECT')
kw = dict(filepath=out, export_format='GLB', export_yup=True, export_apply=True, export_materials='EXPORT', export_animations=False)
if what != 'type':
    kw |= dict(export_vertex_color='ACTIVE', export_all_vertex_colors=False)
props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
bpy.ops.export_scene.gltf(**{k: v for k, v in kw.items() if k in props})
