"""Run using blender -b --factory-startup -P authoring/architecture.py.
The foundry kit is in meters. Mesh origins face -Y, with the floor at Z=0.
An editable stacked-modifier file and a flattened web binary are saved together.
"""
import bpy, math, os, struct
from mathutils import Euler, Vector
from math import pi, cos, sin
from pathlib import Path

root=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
swatches={
 'steel':(.22,.225,.213),'rust':(.25,.13,.076),'iron':(.054,.061,.06),
 'silver':(.41,.42,.40),'bronze':(.35,.235,.082),'safety':(.705,.333,.046),
 'lamp':(1,.385,.03),'concrete':(.44,.421,.40),'wood':(.27,.159,.072)}
materials={}
for name, rgb in swatches.items():
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb,1)
    m.roughness=.75 if name not in ['steel','silver'] else .34
    m.metallic=.75 if name not in ['concrete','wood'] else 0
    materials[name]=m
catalog={}
def begin(name,offset):
    global part,ref
    part=bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(part)
    ref=Vector((offset,0,0))
    catalog[name]=(part,ref)
def finish(o,mat,bevel,label):
    o.name=label
    o.data.materials.append(materials[mat])
    if bevel:
        b=o.modifiers.new('Rounded casting', 'BEVEL')
        b.width=bevel
        b.segments=1
        b.harden_normals=True
    for c in list(o.users_collection):
        c.objects.unlink(o)
    part.objects.link(o)
    o.location+=ref
    return o
def box(mat,label,x,z,y,w,h,d,bevel=.006,r=0):
    bpy.ops.mesh.primitive_cube_add(location=(x,-y,z))
    o=bpy.context.object
    for v in o.data.vertices:
        v.co.x*=w*.5
        v.co.y*=d*.5
        v.co.z*=h*.5
    o.rotation_euler[1]=-r
    return finish(o,mat,bevel,label)
def spindle(mat,label,x,z,y,rad,d,n=16,vertical=False):
    bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=rad,depth=d,location=(x,-y,z),rotation=(0 if vertical else pi*.5,0,0))
    return finish(bpy.context.object,mat,0,label)
def cable(mat,label,coords,r):
    c=bpy.data.curves.new(label,'CURVE')
    c.dimensions='3D'
    c.bevel_depth=r
    c.bevel_resolution=1
    c.resolution_u=4
    s=c.splines.new('BEZIER')
    s.bezier_points.add(len(coords)-1)
    for p,(x,z,y) in zip(s.bezier_points,coords):
        p.co=(x,-y,z)
        p.handle_left_type='AUTO'
        p.handle_right_type='AUTO'
    o=bpy.data.objects.new(label,c)
    return finish(o,mat,0,label)

begin('drive',0)
box('iron','Sill',0,1.43,.05,1.26,2.86,.19,.04)
for s in [-1,1]:
    box('rust','Side cheek',s*.55,1.49,.2,.15,2.76,.23,.025)
    spindle('silver','Conduit',s*.35,1.54,.21,.062,2.45,12,True)
    spindle('steel','Ram',s*.35,2.17,.21,.12,1.01,12,True)
    for z in [.16,.3,1.72,2.45,2.64]:
        spindle('bronze','Gland',s*.35,z,.21,.136,.067,12,True)
    for z in [.23,1.0,1.94,2.78]:
        spindle('silver','Hex bolt',s*.55,z,.33,.047,.058,6)
    cable('iron','Hydraulic return',[(s*.44,.88,.38),(s*.56,1.22,.46),(s*.44,1.58,.43),(s*.27,1.82,.33)],.031)
    cable('rust','Igniter lead',[(s*.38,.51,.38),(s*.47,1.38,.51),(s*.26,1.62,.36),(s*.23,2.5,.17)],.018)
box('steel','Governor',0,2.33,.23,.49,.65,.43,.058)
for j in range(7):
    box('iron','Vent',0,2.18+j*.056,.454,.365,.03,.035,.001)
box('iron','Lamp cage',0,1.894,.245,.355,.165,.235,.015)
box('lamp','Indicator',0,1.89,.365,.249,.045,.012,.002)
box('rust','Carrier',0,.559,.241,1.04,1.02,.353,.077)
for z,r,d,m in [(.427,.501,.13,'iron'),(.51,.42,.106,'steel'),(.58,.31,.09,'bronze'),(.64,.24,.066,'iron'),(.686,.11,.11,'silver')]:
    spindle(m,'Bearing',0,.56,z,r,d,24)
for i in range(12):
    t=i*pi/6
    spindle('silver','Retainer',.353*cos(t),.56+.353*sin(t),.585,.028,.075,6)
    box('rust','Tooth',.467*cos(t),.56+.467*sin(t),.527,.103,.115,.117,.004,t)
begin('fieldcase',3)
box('iron','Seal',0,.366,0,1.14,.655,.68,.045)
box('steel','Casing',0,.34,0,1.15,.55,.697,.048)
box('rust','Lid',0,.668,0,1.19,.107,.716,.018)
for s in [-1,1]:
    box('iron','Skid',s*.448,.044,0,.085,.088,.7,.012)
    box('silver','Strap',s*.448,.41,0,.086,.65,.745,.015)
    box('steel','Catch',s*.448,.57,.383,.129,.157,.035,.008)
    box('iron','Clasp',s*.448,.625,.406,.064,.085,.02)
    for z in [.18,.43,.685]:
        spindle('silver','Rivet',s*.448,z,.379,.012,.032,6)
    for i in range(3):
        box('rust','Rib',0,.732,s*(.048+i*.085),.739,.024,.042,.008)
for i in range(6):
    box('iron','Louvre',-.222,.203+.048*i,.35,.262,.025,.027,.005)
box('bronze','ID plate',.217,.422,.356,.28,.163,.018,.002)
for j in range(4):
    box('iron','Punch',.22,.39+.022*j,.366,.155+.011*j,.006,.005,.001)
cable('iron','Grip',[(-.148,.606,.353),(-.109,.532,.43),(.11,.532,.43),(.148,.606,.353)],.016)

begin('transformer',5)
box('rust','Socket',0,.085,.16,.833,.162,.47,.012)
box('steel','Relay casing',0,.825,.161,.736,1.41,.383,.042)
box('iron','Seal',0,.894,.359,.655,.843,.046,.006)
box('rust','Door',0,.894,.39,.619,.813,.045,.007)
box('steel','Drip cap',0,1.544,.166,.803,.055,.478,.02)
box('iron','Dial housing',0,1.119,.428,.447,.224,.066,.02)
for s in [-1,1]:
    spindle('silver','Dial',s*.11,1.12,.458,.092,.024,16)
    box('iron','Needle',s*.11,1.12,.475,.116,.012,.02,.002,.33*s)
    cable('iron','Lead',[(s*.135,.154,.405),(s*.182,.114,.539),(s*.461,.036,.536),(s*.681,.023,.241),(s*.734,.186,.013)],.014)
for i in range(8):
    box('iron','Vent',0,.576+i*.044,.417,.395,.026,.031,.004)
for z in [.557,1.19]:
    spindle('silver','Hinge',-.313,z,.4,.028,.149,8,True)
box('safety','Caution plate',0,.937,.416,.271,.055,.013,.003)

# Store editable modules separately, then evaluate modifiers for efficient browser loading.
bpy.ops.wm.save_as_mainfile(filepath=str(root/'Foundry.blend'))
deps=bpy.context.evaluated_depsgraph_get()
with open(root.parent/'assets'/'foundry.bin','wb') as out:
    for label,(collection,origin) in catalog.items():
        batches={}
        for obj in collection.objects:
            source=obj.evaluated_get(deps)
            mesh=source.to_mesh()
            mesh.calc_loop_triangles()
            name=obj.data.materials[0].name
            dest=batches.setdefault(name,[])
            for tri in mesh.loop_triangles:
                n=source.matrix_world.to_3x3()@tri.normal
                for idx in tri.vertices:
                    v=source.matrix_world@mesh.vertices[idx].co-origin
                    dest.extend([v.x,v.z,-v.y,n.x,n.z,-n.y])
            source.to_mesh_clear()
        for name,buf in batches.items():
            out.write(struct.pack('<16s12sI',label.encode(),name.encode(),len(buf)//6))
            out.write(struct.pack('<%df'%len(buf),*buf))
