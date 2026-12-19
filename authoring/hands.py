"""Original first-person field surveyor. Blender 4.3, no external dependencies.
blender -b --factory-startup -P authoring/hands.py
All lengths in the anatomy tables are millimetres. Model coordinates are metres.
"""
from pathlib import Path
import bpy, random, math
from math import sin, cos, pi
from mathutils import Vector as V
from mathutils.noise import noise
from mathutils.bvhtree import BVHTree
R=random.uniform
random.seed(8501)
base=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
X,Y,Z=V((1,0,0)),V((0,1,0)),V((0,0,1))
# Widths at the shaft/PIP/DIP, phalanx lengths, spread, roll, nail width/length/arch.
digits=[
 ('Index', -29, 85, (19.6,18.6,16.1), (39.5,23,18.6), -.073,-.057, (11.4,12.6,1.9)),
 ('Middle', -8.4, 90, (20.1,19.2,16.2), (44.2,26.2,19.1), -.018,-.024, (12.1,13.1,2.1)),
 ('Ring', 12.1, 86, (19.6,18.4,15.3), (41.1,24.3,18.2), .041,.048, (11.7,12.1,2.3)),
 ('Little',30.6,77, (16.7,15.1,13.4), (32.6,17.2,16.3), .113,.101, (9.3,9.2,1.9)),
 ('Thumb',-33,36, (24.3,22.4,19.8), (31.2,27.4), -.47,1.09,(14.1,14.3,2.9))]
import runpy
digits=runpy.run_path(str(base/"digit_fit.py"))["fit"](digits)
def mix(a,b,u):return a+(b-a)*u
def rgb(code):return V(tuple((v/255)**2.2 for v in bytes.fromhex(code)))
def lerp(c,d,t):return tuple(mix(x,y,t) for x,y in zip(c,d))
rig=bpy.data.armatures.new('FieldRig')
arm=bpy.data.objects.new('Hands',rig)
bpy.context.collection.objects.link(arm)
bpy.context.view_layer.objects.active=arm
arm.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
def bone(name,pt,parent=None,length=.033):
    b=rig.edit_bones.new(name)
    b.head=pt
    b.tail=pt+Z*length
    if parent:b.parent=rig.edit_bones[parent]
def digit(s,o,d):
    name,x,y,w,l,a,roll,n=d
    A=V((sin(a)*s,cos(a),-.199 if name=='Thumb' else 0)).normalized()
    D=V((cos(a),-sin(a)*s,0))
    D=D*cos(roll)+D.cross(A)*sin(roll)*s
    return o+V((s*x,y,-10 if name=='Thumb' else 1))*.001,A,D,D.cross(A).normalized()
def origins(s):
    a=V((s*.197,-.015,-.158))
    return a,a+Y*.305,a+Y*.57
for s,k in [(1,'R'),(-1,'L')]:
    shoulder,elbow,o=origins(s)
    bone('Shoulder'+k,shoulder)
    bone('Elbow'+k,elbow,'Shoulder'+k)
    bone('Wrist'+k,o,'Elbow'+k)
    for d in digits:
        p,A,D,N=digit(s,o,d)
        prev='Wrist'+k
        for j,l in enumerate(d[4]):
            name=d[0]+str(j)+k
            bone(name,p,prev,.016)
            prev=name
            p=p+A*(.001*l)
bpy.ops.object.mode_set(mode='OBJECT')
arm.show_in_front=True
rig.display_type='STICK'
materials=[]
for name,rough,metal in [('Dermis',.62,.024),('Twill',.91,0),('FieldMetal',.4,.72),('Diode',.2,.11),('Stone',.92,0)]:
    m=bpy.data.materials.new(name);m.use_nodes=True
    n=m.node_tree.nodes;bs=n['Principled BSDF']
    col=n.new('ShaderNodeVertexColor')
    col.layer_name='Albedo';col.location=(-560,310)
    m.node_tree.links.new(col.outputs['Color'],bs.inputs['Base Color'])
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Roughness'].default_value=rough
    if name=='Diode':
        bs.inputs['Emission Color'].default_value=(1,.82,.526,1)
        bs.inputs['Emission Strength'].default_value=2.0
    materials.append(m)
P=[]; F=[]; C=[]; W=[]; U=[]; M=[]
def vertex(p,col,weight,uv):
    P.append(p);C.append(col);W.append(weight);U.append(uv)
def face(f,m):F.append(f);M.append(m)
def bridge(start,i,j,m,flip=False):
    a=len(P)-1
    f=(a-i-2,a-1,a,a-i-1)
    face(tuple(reversed(f)) if flip else f,m)
def loft(rows,n=18,m=0,square=1,fold=0):
    # rings: centre, lateral axis, dorsal axis, halfwidth, depth, color, skin weight
    L=0
    for i,(p,D,N,w,h,col,b) in enumerate(rows):
        if i:L+=(p-rows[i-1][0]).length
        for j in range(n+1):
            a=2*pi*j/n
            def f(v):return math.copysign(abs(v)**square,v)
            x=f(cos(a));z=f(sin(a))
            q=p+D*x*w+N*z*h
            fibre=noise(q*71)+noise(q*291)*.32
            contour=1+fold*(.53*sin(5*a+39*L)+.51*sin(3*a-99*L)+.29*fibre)
            q=p+(q-p)*contour
            tone=(1+.19*fibre+.087*sin(3*a+5*L))*(.79+.21*z if m==0 else .93)
            vertex(q,col*tone,b,(a*max(.006,rows[len(rows)//2][3]),L))
            if i and j: bridge(0,n,j,m)
def cord(points,radii,col,b,m=0,n=7):
    rows=[]
    D=X.copy()
    for i,p in enumerate(points):
        A=(points[min(i+1,len(points)-1)]-points[max(i-1,0)]).normalized()
        if abs(A.dot(D))>.95:D=Y.copy() if abs(A.y)<.85 else Z.copy()
        N=D.cross(A).normalized();D=A.cross(N).normalized()
        rows.append((p,D,N,radii[i],radii[i],col,b[i] if type(b)==list else b))
    loft(rows,n,m)
def tube(p,q,r,col,b,m=2,n=12):
    cord([p,p.lerp(q,.05),p.lerp(q,.95),q],[r*.01,r,r,r*.01],col,b,m,n)
def ball(p,r,col,b,m=0,D=X,A=Y,n=10):
    N=D.cross(A).normalized()
    rows=[]
    for i in range(n+1):
        t=(i/n-.5)*pi
        rows.append((p+A*(r[1]*sin(t)),D,N,r[0]*cos(t),r[2]*cos(t),col,b))
    loft(rows,n+2,m)
def weights(a,b,t):
    if t<=0:return a
    if t>=1:return b
    return {a:1-t,b:t}
pale=rgb('dcb79b'); skin=rgb('a5795d'); flush=rgb('ac654f'); joint=rgb('945843')
tendon=rgb('ba8061'); vein=rgb('89705a'); dirt=rgb('624134'); nail=rgb('c28b75')
canvas=rgb('535548'); wrap=rgb('73664e'); thread=rgb('b0a17d')
metal=rgb('828379'); charcoal=rgb('292c28'); copper=rgb('ba7d43')
for s,k in [(1,'R'),(-1,'L')]:
    shoulder,elbow,o=origins(s)
    UPPER='Shoulder'+k;FORE='Elbow'+k;HAND='Wrist'+k
    # Worn olive jacket. Folds vary through the elbow and gather into a cuff.
    rows=[]
    for i in range(45):
        t=i/44;f=.456*t
        w=.055+.021*(1-t)**2+.007*sin(t*17)+.004*sin(t*69)
        rows.append((shoulder+Y*f,X,Z,w,w*1.052,canvas*(.83+.24*sin(t*69)),weights(UPPER,FORE,(f-.26)/.081)))
    loft(rows,24,1,1,.101)
    for j in range(4):
        p=o-Y*(.161-j*.011)
        w=.065-j*.0037
        loft([(p+Y*t,X,Z,w*r,w*r,canvas*f,FORE) for t,r,f in [(-.008,.84,.31),(-.005,1,.94),(.004,1,1.16),(.008,.844,.53)]],28,1,1,.037)
    # A single contiguous forearm and palm. Narrows at the wrist, then fans
    # across the metacarpal heads. Curled palm side, flatter extensor surface.
    rows=[]
    for h,x,z,w,d in [
      (-201,0,-2,48,40),(-169,0,-3,46,39),(-135,-1,-4,43,36),
      (-106,-2,-3,40,34),(-89,-2,-2,38,32),(-62,-1,-1,35,28),
      (-33,0,0,31,23),(-21,0,-1,30,21),(-12,0,-1,29,20),(-6,1,-1,30,19),
      (0,1,-1,31,18),(7,0,0,34,18),(16,-2,0,37,18),(31,-4,0,42,18),
      (43,-4,.32,44,17),(56,-2,.92,43,16),(68,0,.97,42,15),
      (75,-1,.81,41,14),(81,-3,.7,39,13),(87,-7,.42,31,9),(91,-9,0,17,4)]:
        b=weights(FORE,HAND,(h+13)/25)
        rows.append((o+V((x*s,h,z))*.001,X,Z,w*.001,d*.001,skin if h<70 else joint,b))
    start=len(P)
    dense=[]
    for row_a,row_b in zip(rows,rows[1:]):
        dense.append(row_a)
        if row_a[0].y-o.y<-.071:continue
        for j in range(1,4):
            t=j/4
            q=row_a[0].lerp(row_b[0],t)
            dense.append((q,X,Z,mix(row_a[3],row_b[3],t),mix(row_a[4],row_b[4],t),
                          row_a[5].lerp(row_b[5],t),weights(FORE,HAND,(q.y-o.y+.013)/.025)))
    dense.append(rows[-1])
    loft(dense,52,0,.741,.015)
    # Fold the extensor ridges into the surface, including narrow bluish
    # branches beneath the skin. No disconnected cords on the hand.
    for i in range(start,len(P)):
        q=P[i]-o
        x=q.x*s;y=q.y
        if q.z<.006 or y<-.071: continue
        tendons=sum(math.exp(-((x-(j-1.5)*(.012+y*.101))/.0042)**2) for j in range(4))
        branch=math.exp(-((x-.011-.0045*sin(y*135)+.103*y)/.00199)**2)
        branch+=math.exp(-((x+.017-.0025*sin(231*y)-.22*y)/.00166)**2)
        accent=(.64+.24*sin(62*y))*max(0,min(1,(q.z-.006)/.009))
        P[i].z+=accent*(.00132*tendons+.00061*branch)
        C[i]*=1+accent*(.114*tendons-.27*branch+.057*noise(q*291))
        C[i].z+=branch*accent*.012
    # Thenar eminence and the small hypothenar mound.
    ball(o+V((s*-.019,.033,-.007)),(.018,.029,.013),skin,HAND,0,n=15)
    ball(o+V((s*.023,.043,-.008)),(.015,.03,.012),skin,HAND,0,n=13)
    # Distal wrist wraps, folded binding and punctured edge stitches.
    for j in range(6):
        p=o-Y*(.106-.0117*j)
        w=.0458-.00126*j;h=.0406-.00129*j
        C0=wrap if j%2==0 else rgb('655b47')
        D=V((.998,s*.065*(1 if j%2 else -1),0)).normalized()
        loft([(p+Y*t,D,Z,w*r,h*r,C0*f,FORE) for t,r,f in [(-.009,.926,.41),(-.006,1,.83),(.002,1.01,1.13),(.007,.994,.91),(.008,.92,.46)]],28,1,.88,.025)
        if j in [0,5]:
            for i in range(25):
                a=2*pi*i/25
                def stitch(a):return p+Y*.002+D*(w*1.037*cos(a))+Z*(h*1.036*sin(a))
                tube(stitch(a),stitch(a+.129),.00068,thread,FORE,1,5)
    p=o-Y*.075
    loft([(p+Y*t,X,Z,.045*r,.0402*r,col,FORE) for t,r,col in [(-.009,.93,dirt),(-.008,1,charcoal),(.008,1,canvas),(.009,.94,charcoal)]],28,1,.88)
    a=p+Z*.040
    for end in [-1,1]:
        tube(a+X*.013*end-Y*.0095,a+X*.013*end+Y*.0095,.0019,metal,FORE,2,7)
        tube(a+Y*.0095*end-X*.013,a+Y*.0095*end+X*.013,.0018,metal,FORE,2,7)
    tube(a+Y*.009,a-Y*.004,.0018,copper,FORE)
    for di,d in enumerate(digits):
        name,x,y,widths,lengths,spread,roll,(nw,nl,arch)=d
        tip=sum(lengths)
        p,A,D,N=digit(s,o,d)
        thumb=di==4
        names=[name+str(i)+k for i in range(len(lengths))]
        if not thumb:
            b=p-Y*.008
            ball(b+Z*.008,(.0096,.014,.0067),tendon,weights(HAND,names[0],.26),0,n=10)

        def weight(x):
            last=HAND
            f=0
            for i,l in enumerate(lengths):
                if x<f+6:return weights(last,names[i],(x-f+6)/12)
                last=names[i]; f+=l
            return last
        ext=[0,*[sum(lengths[:j+1]) for j in range(len(lengths))]]
        rows=[]
        if thumb:
            for dd,r in [(-18,.005),(-13,.013),(-8,.015)]:
                rows.append((p+A*dd*.001,D,N,r,r,skin,HAND))
        for j,L in enumerate(lengths):
            w0=widths[j]*.0005; w1=widths[min(j+1,2)]*.0005
            vals=[(-5 if j==0 else 0,1,flush),(2,1.025,flush),(5,1,skin),(L*.55,.934,skin),(L-6,.952,skin),(L-3,1,joint)]
            if j==len(lengths)-1:
                vals=[(0,1,flush),(2,.963,skin),(L*.46,.974,skin),(L*.715,1,flush),
                      (L-3,.872,skin),(L-1,.528,joint),(L-.25,.217,dirt),(L,.016,dirt)]
            for t,fac,col in vals:
                h=ext[j]+t
                r=fac*mix(w0,w1,max(0,t)/L)*(.993 if thumb else 1)
                centre=p+A*h*.001-N*(.00072 if j==len(lengths)-1 else 0)
                rows.append((centre,D,N,r,r*(.989 if thumb else .906),col,weight(h)))
            if j<len(lengths)-1:
                for pos in [L-2.3,L-.25]:
                    pts=[]
                    for h in range(8):
                        v=h/7-.5
                        pts.append(p+A*(.001*(ext[j]+pos+v*v*3))+D*v*w1*1.44+N*(.893*w1*(1-(v*1.45)**2)**.5))
                    cord(pts,[.00006,.00032,.00038,.00038,.00039,.00033,.00028,.00003],dirt,weight(ext[j]+pos),0,4)
        loft(rows,16,0,.86,.018)
        for j in range(3):
            t=.004+.0022*j
            b=p+A*(lengths[0]*.001+t-.009)
            coords=[b+D*x+N*(.0009*widths[0]*.455*(1-(x/.011)**2)**.5) for x in (-.005,-.002,.002,.005)]
            cord(coords,[.0001,.00019,.00019,.0001],joint,weight(lengths[0]-5),0,4)
        # Raised curved nail plates. Keep each taper inside the distal pad.
        nw=min(nw,widths[-1]*.826)
        for j in range(10):
            t=j/9
            for h in range(10):
                u=h/9*2-1
                edge=.21*(1-t)**5+.08*t**4
                f=tip-nl-1+nl*t+u*u*(1.73-2.47*t)
                v=p+A*.001*f+D*(u*.0005*nw*(1-edge))
                elev=widths[-1]*(.426 if not thumb else .391)-.51+arch*(1-u*u)-1.414*t**4
                v+=N*.001*(elev-.87*max(0,1-7*t))
                col=(dirt if j>=9 or h in [0,9] else pale if j==8 else nail)
                vertex(v,col*(.87+.09*noise(v*211)),names[-1],(.007*u,.012*t))
                if j and h:bridge(0,9,h,0,True)
    # Fibrous threads hanging from torn sleeve on the inside.
    for i in range(11):
        a=R(0,2*pi)
        radial=(X*cos(a)+Z*sin(a))*.054
        p=o-Y*.126+radial
        cord([p,p+Y*.008+Z*.004,p+Y*R(.012,.036)-Z*R(.001,.014)],[.00076,.00058,.00003],thread,FORE,1,4)
def finish(name,skinned=False):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(P,[],F); mesh.update()
    for m in materials:mesh.materials.append(m)
    for f,m in zip(mesh.polygons,M):
        f.use_smooth=True; f.material_index=m
    uv=mesh.uv_layers.new(name='Metric')
    tint=mesh.color_attributes.new(name='Albedo',type='FLOAT_COLOR',domain='POINT')
    uv.data.foreach_set('uv',[x for l in mesh.loops for x in U[l.vertex_index]])
    tint.data.foreach_set('color',[v for c in C for v in [max(.001,c.x),max(.001,c.y),max(.001,c.z),1]])
    mesh.update()
    obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj)
    if skinned:
        obj.parent=arm
        mod=obj.modifiers.new('Field rig','ARMATURE');mod.object=arm
        groups={b.name:obj.vertex_groups.new(name=b.name) for b in rig.bones}
        for i,b in enumerate(W):
            for g,w in ({b:1} if type(b)==str else b).items():
                if w>0:groups[g].add([i],w,'REPLACE')
    for q in [P,F,C,M,U,W]:q.clear()
    return obj
for i,q in enumerate(P):
    f=q.y-origins(1)[2].y
    if f<-.05:continue
    stain=max(0,.65*noise(q*68)+.63*noise(q*118)+.42*noise(q*308)-.171)
    C[i]*=max(.31,1-1.144*stain)
hands=finish('SurveyorArms',True)
# Machined right-angle signal lamp, origin at the mid-grip.
O=V((0,0,0))
rubber=rgb('24231f')
tube(X*-.087,X*.066,.019,rubber,None,2,28)
for i in range(14):
    f=-.046+i*.007
    tube(X*f,X*(f+.0041),.0202,charcoal,None,2,18)
for f in [-.071,-.058,.055,.061]:
    tube(X*f,X*(f+.0048),.022,metal if f<0 else charcoal,None,2,23)
lens=-X*.084
tube(lens-Y*.032,lens+Y*.047,.029,charcoal,None,2,32)
for i,(y,r,col) in enumerate([(-.037,.024,rubber),(-.034,.028,metal),(-.03,.029,rubber),(-.024,.03,charcoal),(-.021,.03,metal),(.023,.032,copper),(.029,.033,charcoal),(.038,.033,metal),(.042,.034,rubber),(.046,.031,metal),(.049,.029,pale)]):
    tube(lens+Y*y,lens+Y*(y+.004),r,col,None,3 if i==10 else 2,28)
for i in range(20):
    a=2*pi*i/20
    p=lens+(X*cos(a)+Z*sin(a))*.03
    tube(p+Y*.001,p+Y*.027,.00184,charcoal,None,2,6)
tube(lens-X*.026,lens-X*.032,.011,metal,None)
tube(lens-X*.032,lens-X*.036,.009,copper,None)
torch=finish('AngleLamp');torch.location=V((.45,.265,0))
ball(O,(.031,.037,.03),rgb('776c59'),None,4,n=16)
for i,p in enumerate(P):
    v=noise(p*61)*.26+noise(p*301)*.071
    P[i]=p*(1+v); C[i]*=(.91+v*3)
stone=finish('Pebble');stone.location=V((-.45,.265,0))
# Short ray vertex occlusion locked to authored skin and accessories.
for obj in [hands,torch,stone]:
    mesh=obj.data
    tree=BVHTree.FromPolygons([v.co for v in mesh.vertices],[f.vertices[:] for f in mesh.polygons])
    tint=mesh.color_attributes['Albedo']
    for v,c in zip(mesh.vertices,tint.data):
        normal=v.normal; start=v.co+normal*.00017
        total=0
        for j in range(24):
            z=(j+.5)/12-1; w=math.sqrt(1-z*z)
            ray=V((w*cos(j*2.39996),w*sin(j*2.39996),z))
            l=normal.dot(ray)
            if l>0:
                length=tree.ray_cast(start,ray,.023)[3]
                if length is not None:total+=l*(1-length/.023)
        fac=max(.218,1-.121*total)
        c.color=[v*fac if i<3 else 1 for i,v in enumerate(c.color)]
bpy.ops.wm.save_as_mainfile(filepath=str(base/'Hands.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(base.parent/'assets'/'hands.glb'),export_animations=False,export_vertex_color='ACTIVE')
print(sum(len(f.loop_indices)-2 for m in bpy.data.meshes for f in m.polygons),'triangles')
