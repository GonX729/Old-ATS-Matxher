"""Blender glue: meshes -> objects, materials, cameras, renders."""
import bpy, numpy as np, math
from mathutils import Vector


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, rough=.6, metal=0., bump=None, sheen=0., scale=1.0, strength=.2, image=None, coat=0.):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Sheen Weight'].default_value = sheen
    b.inputs['Sheen Roughness'].default_value = .45
    b.inputs['Coat Weight'].default_value = coat
    if bump:
        uv = nt.nodes.new('ShaderNodeUVMap')
        mp = nt.nodes.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (scale, scale, 1)
        nt.links.new(uv.outputs[0], mp.inputs[0])
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(bump, check_existing=True)
        t.image.colorspace_settings.name = 'Non-Color'
        nt.links.new(mp.outputs[0], t.inputs[0])
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = strength
        nt.links.new(t.outputs[0], nm.inputs['Color'])
        nt.links.new(nm.outputs[0], b.inputs['Normal'])
    if image:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(image, check_existing=True)
        nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    return m


def obj(name, parts, mats, angle=38, parent=None):
    """parts: {material: Mesh} -> single object with one slot per material."""
    vs, fs, uv, mi, off = [], [], [], [], 0
    keys = list(parts)
    for i, k in enumerate(keys):
        m = parts[k]
        vs.append(m.v); fs.append(m.f + off); off += len(m.v)
        uv.append(m.a['uv'][m.f].reshape(-1, 2)); mi.append(np.full(len(m.f), i))
    v, f = np.vstack(vs), np.vstack(fs)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype('f4').ravel())
    me.loops.add(len(f) * 3); me.loops.foreach_set('vertex_index', f.astype('i4').ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, len(f) * 3, 3, dtype='i4'))
    l = me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', np.vstack(uv).astype('f4').ravel())
    me.polygons.foreach_set('material_index', np.concatenate(mi).astype('i4'))
    me.update(calc_edges=True)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    for k in keys:
        me.materials.append(mats[k])
    # weld grid seams so shading is continuous, keep real creases
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
    bm.to_mesh(me); bm.free()
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    me.set_sharp_from_angle(angle=math.radians(angle))
    if parent:
        o.parent = parent
    return o


def look(cam, pos, tgt, lens=70, fstop=None, roll=0):
    cam.location = pos
    d = Vector(tgt) - Vector(pos)
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens
    cam.data.dof.use_dof = fstop is not None
    if fstop:
        cam.data.dof.focus_distance = d.length
        cam.data.dof.aperture_fstop = fstop


def camera():
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    bpy.context.collection.objects.link(c)
    c.data.clip_end = 500
    bpy.context.scene.camera = c
    return c


def area(pos, tgt, size, power, color=(1, 1, 1)):
    l = bpy.data.lights.new('a', 'AREA')
    l.shape = 'RECTANGLE'
    l.size, l.size_y = size
    l.energy, l.color = power, color
    o = bpy.data.objects.new('a', l)
    bpy.context.collection.objects.link(o)
    o.location = pos
    o.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    return o


def world(c=(.02, .02, .022), s=1.):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w
    w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (*c, 1); bg.inputs[1].default_value = s


def render(path, w, h, samples=32, transparent=False):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'; s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.use_adaptive_sampling = True
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.film_transparent = transparent
    s.render.image_settings.file_format = 'PNG'
    s.view_settings.view_transform = 'Khronos PBR Neutral'
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
