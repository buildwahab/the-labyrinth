"""Rebuild the editable architecture and vegetation field, including animated gates.
First run node authoring/level.mjs <cache> <seed>, then:
blender -b -t 2 -P authoring/level.py -- <cache> [output.blend]
"""
import bpy, sys, json, os
import numpy as np
from mathutils import Vector, Matrix
from pathlib import Path

args=sys.argv[sys.argv.index('--')+1:]
base=Path(__file__).resolve().parent
cache=Path(args[0]).resolve()
output=Path(args[1]).resolve() if len(args)>1 else base/'Labyrinth.blend'
data=json.loads((cache/'level.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene['Generation seed']=data['seed']
scene.render.fps=24
scene.frame_end=595
collections={}
def coll(name):
    if name not in collections:
        c=bpy.data.collections.new(name)
        scene.collection.children.link(c)
        collections[name]=c
    return collections[name]

def material(info):
    m=bpy.data.materials.new(info['name'])
    m.use_nodes=True
    links=m.node_tree.links.new
    def node(id,x,y):
        n=m.node_tree.nodes.new('ShaderNode'+id)
        n.location=(x,y)
        return n
    shader=m.node_tree.nodes.get('Principled BSDF')
    shader.location=(100,200)
    shader.inputs['Roughness'].default_value=info.get('roughness',.89)
    shader.inputs['Metallic'].default_value=info.get('metal',0)
    col=node('VertexColor',-500,450)
    col.layer_name='Weathering'
    src=col.outputs['Color']
    def img(kind,y):
        path=(base.parent/info[kind]).resolve()
        pic=bpy.data.images.load(str(path),check_existing=True)
        if kind!='albedo': pic.colorspace_settings.name='Non-Color'
        tex=node('TexImage',-660,y)
        tex.image=pic
        return tex
    if info.get('albedo'):
        albedo=img('albedo',230)
        if info['alpha']:
            links(albedo.outputs['Alpha'],shader.inputs['Alpha'])
            m.surface_render_method='DITHERED'
        mix=node('MixRGB',-210,300)
        mix.blend_type='MULTIPLY'
        mix.inputs[0].default_value=1
        links(src,mix.inputs[1])
        links(albedo.outputs['Color'],mix.inputs[2])
        src=mix.outputs[0]
    links(src,shader.inputs['Base Color'])
    if info.get('fade'):
        alpha=col.outputs['Alpha']
        if info.get('alpha') and info.get('albedo'):
            mix_a=node('Math',-140,590)
            mix_a.operation='MULTIPLY'
            links(alpha,mix_a.inputs[0])
            links(albedo.outputs['Alpha'],mix_a.inputs[1])
            alpha=mix_a.outputs[0]
        links(alpha,shader.inputs['Alpha'])
        m.surface_render_method='DITHERED'
    if '/ lamp' in info['name']:
        links(src,shader.inputs['Emission Color'])
        shader.inputs['Emission Strength'].default_value=4
    if info.get('normal'):
        n=node('NormalMap',-210,-150)
        links(img('normal',-140).outputs['Color'],n.inputs['Color'])
        links(n.outputs['Normal'],shader.inputs['Normal'])
    if info.get('rough'):
        links(img('rough',-460).outputs['Color'],shader.inputs['Roughness'])
    return m

mats={k:material(v) for k,v in data['materials'].items()}
motion={}
for k,info in data['motion'].items():
    o=bpy.data.objects.new(info['name']+' '+k,None)
    motion[int(k)]=o
    coll('02 • Mechanical assemblies').objects.link(o)
    for frame,x,y,angle in info['points']:
        o.location=(x,y,0)
        o.rotation_euler[2]=angle
        o.keyframe_insert(data_path='location',frame=frame)
        o.keyframe_insert(data_path='rotation_euler',index=2,frame=frame)
    # Keep sampled stop positions exact when a panel reverses.
    for curve in o.animation_data.action.fcurves:
        for pt in curve.keyframe_points:
            pt.interpolation='LINEAR'
with (cache/'level.bin').open('rb') as f:
    for i,b in enumerate(data['meshes']):
        n=b['count']
        def load(width):
            return np.fromfile(f,np.float32,count=n*width).reshape((n,width))
        v=load(3)
        v=v[:,[0,2,1]].copy()
        v[:,1]*=-1
        uv=load(2)
        col=load(3)
        alpha=load(1)
        ix=np.fromfile(f,np.int32,count=b['indices']).reshape((-1,3))
        # Remove degenerate tri-fan padding around hand-cut rubble.
        p=v[ix]
        a=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
        ix=ix[np.sum(a*a,axis=1)>1e-19].ravel()
        if not len(ix):continue
        m=bpy.data.meshes.new(b['name'])
        m.vertices.add(n)
        m.vertices.foreach_set('co',v.ravel())
        m.loops.add(len(ix))
        m.loops.foreach_set('vertex_index',ix)
        m.polygons.add(len(ix)//3)
        m.polygons.foreach_set('loop_start',np.arange(0,len(ix),3,dtype=np.int32))
        m.update(calc_edges=True)
        layer=m.uv_layers.new()
        layer.data.foreach_set('uv',uv[ix].ravel())
        colors=m.color_attributes.new(name='Weathering',type='FLOAT_COLOR',domain='POINT')
        colors.data.foreach_set('color',np.column_stack((col,alpha)).ravel())
        m.materials.append(mats[b['id']])
        convert=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))
        for site in b.get('instances',[b]):
            obj=bpy.data.objects.new(m.name,m)
            if 'mobile' in site:
                obj.parent=motion[site['mobile']]
                coll('02 • Mechanical assemblies').objects.link(obj)
            else:
                coll(b.get('layer') or ('01 • Concrete and services' if 'Foundry' in b['name'] else '03 • Flora')).objects.link(obj)
            if 'matrix' in site:
                mat=Matrix(np.array(site['matrix']).reshape((4,4)).T)
                obj.matrix_basis=convert @ mat @ convert.transposed()
scene.frame_set(1)
cam=bpy.data.cameras.new('Surveyor')
cam.lens=22
cam.clip_end=2450
scene.camera=o=bpy.data.objects.new('Walkway',cam)
coll('04 • Site study').objects.link(o)
o.location=Vector((data['spawn']['x'],-data['spawn']['z'],1.62))
target=Vector((data['gate']['x'],-data['gate']['z'],6.2))
o.rotation_euler=(target-o.location).to_track_quat('-Z','Y').to_euler()
if len(motion)>8:
    plan=bpy.data.cameras.new('Site plan')
    plan.type='ORTHO'
    plan.ortho_scale=1920
    plan.clip_end=2450
    survey=bpy.data.objects.new('Overhead survey',plan)
    survey.location=(0,0,1200)
    coll('04 • Site study').objects.link(survey)
sun=bpy.data.lights.new('Afternoon',type='SUN')
sun.energy=5.1
sun.color=(1,.871,.683)
o=bpy.data.objects.new('Meridian',sun)
coll('04 • Site study').objects.link(o)
o.location=(12,100,110)
o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
scene.world=bpy.data.worlds.new('Skylight')
scene.world.color=(.32,.41,.52)
scene.render.engine='CYCLES'
for s in bpy.data.screens:
    for a in s.areas:
        if a.type=='VIEW_3D':
            space=a.spaces.active
            space.clip_end=2800
            space.region_3d.view_distance=926 if len(motion)>8 else 90
            space.region_3d.view_location=Vector((0,0,17))
            space.overlay.show_overlays=False
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(output),compress=True)
print('Saved',output,'with',len(scene.objects),'objects')
