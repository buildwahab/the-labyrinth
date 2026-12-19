"""Rebuild the field surveyor, with rig and secondary details.
blender -b -t 2 -P authoring/surveyor.py
"""
import bpy, math, random
import numpy as np
from math import sin,cos,pi
from mathutils import Vector
from pathlib import Path
random.seed(220)
base=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0

# Rig points in metres. Keep all rest rotations parallel for procedural motion.
rig=bpy.data.armatures.new("Field rig")
arm=bpy.data.objects.new("Surveyor",rig)
bpy.context.collection.objects.link(arm)
bpy.context.view_layer.objects.active=arm
arm.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
def bone(name,origin,parent=None):
    b=rig.edit_bones.new(name)
    b.head=origin
    b.tail=Vector(origin)+Vector((0,0,.09))
    b.parent=rig.edit_bones.get(parent) if parent else None
bone("hips",(0,0,.93))
bone("spine",(0,0,.96),"hips")
bone("head",(0,-.021,1.547),"spine")
bone("load",(0,.119,1.37),"spine")
for s,k in [(1,'A'),(-1,'B')]:
    bone("arm"+k,(s*.224,0,1.422),"spine")
    bone("fore"+k,(s*.252,0,1.125),"arm"+k)
    bone("hand"+k,(s*.266,-.025,.859),"fore"+k)
    bone("thigh"+k,(s*.106,0,.93),"hips")
    bone("shin"+k,(s*.106,-.009,.511),"thigh"+k)
    bone("foot"+k,(s*.106,0,.092),"shin"+k)
bpy.ops.object.mode_set(mode="OBJECT")
arm.show_in_front=True
rig.display_type='STICK'

palette={
    'coat':(0x7f8771,.9,0), 'pants':(0x49493e,.88,0), 'pad':(0x31362d,.81,.08),
    'leather':(0x4a2f24,.57,.05),'strap':(0x3b3329,.95,0), 'hide':(0x856247,.68,0),
    'steel':(0xb0aca0,.36,.94),'black':(0x151a17,.69,0), 'thread':(0xb8a991,.82,0),
    'amber':(0xd2923e,.6,0), 'metal':(0x343636,.48,.68), 'mask':(0x101416,.3,.5),
    'pack':(0x6a623f,.84,0),
    'skin':(0xbf8564,.6,0),'lip':(0x9b5943,.61,0),'iris':(0x413725,.21,0),
    'sclera':(0xb8a895,.43,0),'hair':(0x372920,.73,0),'brown':(0x564030,.69,0),
    'hemp':(0xbba37d,.89,0),'lens':(0xc9c5b6,.18,.32)
}
materials={}
for key,(rgb,rough,metal) in palette.items():
    m=bpy.data.materials.new("Surveyor "+key)
    m.use_nodes=True
    m.diffuse_color=(*[((rgb>>q&255)/255)**2.2 for q in [16,8,0]],1)
    m.roughness=rough
    m.metallic=metal
    shader=m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=m.diffuse_color
    shader.inputs['Roughness'].default_value=rough
    shader.inputs['Metallic'].default_value=metal
    materials[key]=m
P=[]; F=[]; M=[]; B=[]; C=[]
def vertex(p,b,c=1.0):
    if isinstance(b,str) and b.startswith('foot') and p[2]>.09:
        # The shaft of the high boots follows the shin.
        w=min(1.,(p[2]-.09)/.068)
        b={b:1-w,'shin'+b[-1]:w}
    P.append(p); B.append(b); C.append(c)
    return len(P)-1
def face(indices,m):
    F.append(indices); M.append(list(palette).index(m))
def shape(b,m,rows,n=20,sq=1,fold=0):
    # rows ascend from sole to crown; recessed correlated wrinkles around joints
    f=len(P)
    for j,row in enumerate(rows):
        z,x,y,w,d,*extra=row
        weight=extra[0] if extra else b
        for i in range(n):
            a=2*pi*i/n
            r=1+fold*(.5*sin(5*a+16*z)+.37*cos(7*a-14*z)+.13*sin(a*11))
            def s(t): return math.copysign(abs(t)**sq,t)
            offZ=fold*.16*(sin(2*a+18*z)+.4*cos(3*a-20*z))
            vertex((x+w*s(cos(a))*r,y+d*s(sin(a))*r,z+offZ),weight,
                   (.81 if j==0 or j==len(rows)-1 else 1)*min(1,max(.42,1+3*(r-1))))
            if j:
                l=f+(j-1)*n+i; h=f+(j-1)*n+(i+1)%n
                face((l,h,h+n,l+n),m)
    face(tuple(reversed(range(f,f+n))),m)
    face(tuple(range(len(P)-n,len(P))),m)
def box(b,m,pos,size,e=.003):
    x,y,z=pos; w,d,h=[q*.5 for q in size]
    e=min(e,w*.5,d*.5,h*.5)
    shape(b,m,[(z-h,x,y,w-e,d-e),(z-h+e,x,y,w,d),(z+h-e,x,y,w,d),(z+h,x,y,w-e,d-e)],12,.22)
def cord(b,m,path,r,n=6):
    f=len(P)
    for j,p in enumerate(path):
        v=Vector(path[min(j+1,len(path)-1)])-Vector(path[max(j-1,0)])
        v.normalize()
        basis=Vector((1,0,0)) if abs(v.x)<.9 else Vector((0,1,0))
        a=v.cross(basis).normalized(); c=v.cross(a)
        for i in range(n):
            t=2*pi*i/n
            vertex(Vector(p)+r*(a*cos(t)+c*sin(t)),b)
            if j:
                l=f+(j-1)*n+i; h=f+(j-1)*n+(i+1)%n
                face((l,h,h+n,l+n),m)
    face(tuple(reversed(range(f,f+n))),m)
    face(tuple(range(len(P)-n,len(P))),m)
def loop(b,m,center,dims,r,sq=.6):
    x,y,z=center; dx,dy=dims
    def s(t): return math.copysign(abs(t)**sq,t)
    cord(b,m,[(x+dx*s(cos(a*pi/14)),y+dy*s(sin(a*pi/14)),z) for a in range(29)],r)

# Worn high-collar olive field coat with dark leather shoulder harness.
shape('hips','pants',[(.838,0,.02,.146,.083),(.872,0,.018,.18,.117),(.93,0,.014,.191,.132),(.99,0,.01,.17,.117),(1.052,0,0,.158,.11)],28,.77,.06)
shape('spine','coat',[(z,0,y,w,d) for z,y,w,d in [
    (.99,.007,.178,.117),(1.03,.007,.172,.118),(1.07,.01,.179,.126),
    (1.085,.01,.167,.122),(1.125,.005,.172,.13),(1.16,0,.168,.124),
    (1.202,0,.177,.124),(1.26,-.005,.19,.132),(1.32,-.008,.209,.139),
    (1.37,-.008,.219,.144),(1.41,-.005,.229,.134),(1.442,0,.231,.123),
    (1.472,0,.21,.104),(1.5,0,.155,.093),(1.528,0,.081,.079)
]],32,.84,.053)
shape('hips','leather',[(z,0,.01,.183,.135) for z in [.985,1.045]],28,.69)
loop('hips','hide',(0,.01,1.038),(.183,.135),.003)
box('hips','steel',(0,-.129,1.013),(.086,.016,.049))
box('hips','strap',(0,-.139,1.013),(.065,.006,.03))
for i in (-1,1):
    box('hips','strap',(i*.154,-.091,1.014),(.066,.081,.091),.01)
    box('hips','pad',(i*.154,-.098,1.028),(.072,.08,.046),.01)
    box('hips','metal',(i*.154,-.142,1.012),(.019,.012,.03))
    cord('spine','strap',[(i*.122,-.074,1.033),(i*.139,-.11,1.34),(i*.145,-.079,1.454),(i*.136,0,1.488),(i*.132,.119,1.394),(i*.135,.085,1.04)],.028,10)
    box('spine','steel',(i*.137,-.139,1.316),(.063,.014,.036))
    box('spine','strap',(i*.137,-.147,1.316),(.043,.004,.019))
cord('spine','pad',[(0,-.127,1.033),(0,-.134,1.225),(0,-.153,1.35),(0,-.143,1.411),(0,-.106,1.505)],.009)
box('spine','leather',(0,-.153,1.385),(.279,.021,.034))
box('spine','metal',(0,-.164,1.385),(.051,.024,.039))
box('spine','amber',(0,-.177,1.385),(.014,.003,.025))

# Canvas pack, stitched cinch and provision pockets.
box('load','leather',(0,.141,1.282),(.305,.094,.377),.037)
shape('load','pack',[(1.073,0,.179,.12,.051),(1.101,0,.18,.155,.083),(1.18,0,.18,.164,.085),(1.31,0,.172,.162,.079),(1.364,0,.171,.16,.078),(1.409,0,.161,.146,.076),(1.435,0,.162,.124,.046)],24,.43,.035)
box('load','hide',(0,.204,1.362),(.324,.136,.155),.031)
box('load','pack',(0,.26,1.176),(.225,.103,.145),.028)
box('load','leather',(0,.271,1.235),(.222,.094,.058),.018)
for i in (-1,1):
    x=.095*i
    cord('load','strap',[(x,.132,1.082),(x,.24,1.094),(x,.271,1.119),(x,.272,1.378),(x,.256,1.42),(x,.181,1.443),(x,.137,1.413)],.013,8)
    box('load','steel',(x,.28,1.304),(.041,.01,.039))
    box('load','leather',(x,.287,1.309),(.025,.009,.026))
    box('load','pack',(i*.164,.186,1.206),(.078,.115,.186),.027)
    box('load','pad',(i*.164,.186,1.266),(.084,.117,.068),.026)
    box('load','strap',(i*.201,.186,1.232),(.007,.023,.083))
for j in range(13):
    box('load','thread',(-.119+j*.02,.274,1.311),(.012,.002,.0017))
box('load','strap',(0,.273,1.364),(.119,.01,.054))
for j in range(3):
    box('load','amber',((j-1)*.022,.279,1.367),(.014,.002,.026))
cord('load','leather',[(0,.145,1.439),(0,.136,1.473),(0,.115,1.496),(0,.082,1.497)],.011)

# Soft collar and linen scarf fall below the jaw. The neck is weighted into
# the cervical pivot, leaving the head free to track the camera.
shape('spine','skin',[(1.453,0,0,.078,.067),(1.51,0,0,.064,.064),
    (1.552,0,-.01,.056,.059,{'spine':.54,'head':.46}),
    (1.598,0,-.022,.058,.058,'head'),(1.637,0,-.03,.059,.058,'head')],32)
for j,(z,w,d) in enumerate([(1.467,.129,.116),(1.485,.123,.106),(1.502,.096,.095)]):
    loop('spine','pad',(0,.002,z),(w,d),.017,.91)
for j in range(3):
    cord('spine','coat',[(.153*cos(t),.143*sin(t)+.029,1.466+.011*j-.047*sin(t))
         for t in np.linspace(-.31,pi+.31,29)],.024-j*.002,9)
for s in [-1,1]:
    cord('spine','thread',[(s*.103,-.084,1.487),(s*.121,-.099,1.453),(s*.111,-.134,1.39)],.0026)

# Head sections run from chin to vertex with progressively broader zygoma
# and rounded occiput. Dimensions are metres relative to the ground plane.
outline=np.array([
    [1.553,.012,-.122,-.106],[1.559,.029,-.135,-.073],
    [1.569,.047,-.142,-.023],[1.58,.057,-.141,.001],
    [1.597,.063,-.139,.025],[1.617,.066,-.137,.041],
    [1.64,.072,-.135,.054],[1.66,.077,-.133,.060],
    [1.676,.077,-.131,.063],[1.692,.076,-.137,.064],
    [1.713,.077,-.133,.064],[1.734,.077,-.128,.058],
    [1.754,.072,-.117,.052],[1.771,.062,-.099,.042],
    [1.786,.045,-.08,.023],[1.794,.027,-.058,.004],
    [1.799,.004,-.032,-.023]
])
def mound(dx,dz):
    return math.exp(-dx*dx-dz*dz)
def skull(a,z):
    w,front,back=[float(np.interp(z,outline[:,0],outline[:,i])) for i in (1,2,3)]
    u=sin(a); f=cos(a)
    x=u*w
    y=(front+back)/2-f*(back-front)/2
    if f<=0:return x,y,z
    # Flatten the frontal plane, then sculpt the brow, eye sockets, cheeks,
    # nasolabial region, nose bridge, nostril wings and broken lip line.
    t=abs(x)
    y-=(f**.63-f)*(back-front)*.51
    y-=.009*mound((t-.044)/.021,(z-1.649)/.017)
    y+=.008*mound((t-.049)/.019,(z-1.623)/.019)
    y+=.0061*mound((t-.032)/.018,(z-1.675)/.011)
    y-=.007*mound((t-.036)/.023,(z-1.691+.10*t)/.007)
    y-=.014*mound(x/.010,(z-1.661)/.029)
    y-=.029*mound(x/.010,(z-1.634)/.011)
    y-=.011*mound((t-.011)/.006,(z-1.631)/.0063)
    y+=.002*mound(x/.003,(z-1.619)/.007)
    y-=.003*mound(t/.021,(z-1.605)/.009)
    y-=.0035*mound(t/.016,(z-1.607+.063*t)/.0028)
    y-=.0041*mound(t/.017,(z-1.599+.067*t)/.0034)
    y+=.003*mound(x/.023,(z-1.589)/.004)
    return x,y,z
def skinPoint(x,z):
    w=float(np.interp(z,outline[:,0],outline[:,1]))
    return skull(math.asin(max(-.999,min(.999,x/w))),z)[1]
def attach(x,z,out=0):
    return x,skinPoint(x,z)-out,z
def oval(b,m,point,scale,n=14):
    x,y,z=point;w,d,h=scale
    shape(b,m,[(z+h*sin(a),x,y,w*cos(a),d*cos(a)) for a in np.linspace(-1.54,1.54,10)],n)
count=108
first=len(P)
for j,z in enumerate(np.linspace(1.553,1.799,112)):
    for i in range(count):
        a=i*2*pi/count
        x,y,z=skull(a,z)
        t=abs(x)
        tan=.98+.028*sin(211*x+1311*z)+.026*cos(413*z)+random.uniform(-.038,.034)
        beard=max(0,min(1,(1.614-z+t*.36)/.017))*min(1,t/.028+.45) if y<-.033 else 0
        temple=mound((t-.031)/.025,(z-1.674)/.014) if y<-.08 else 0
        tone=tan*(1-beard*random.uniform(.26,.65))*(1-temple*.33)
        vertex((x,y,z),'head',tone)
        if j:
            l=first+(j-1)*count+i; h=first+(j-1)*count+(i+1)%count
            red=y<-.114 and t<.022 and abs(z-1.603)<.006*(1-(t/.022)**1.7)
            face((l,h,h+count,l+count),'lip' if red else 'skin')
for s in (-1,1):
    # Elliptic eye apertures conform to the cheek surface. Irises and
    # catchlights are inset inside the lids rather than separate spheres.
    off=len(P)
    for i in range(25):
        t=i/12-1
        x=s*.032+.014*t
        z=1.673+.0014*s*t
        upper=.0053*(1-t*t)**.76
        lower=-.0039*(1-t*t)**.82
        for j in range(9):
            a=z+lower+(upper-lower)*j/8
            vertex(attach(x,a,.0007+.002*mound(t,(a-z)/.006)),'head')
            if i and j:
                l=off+(i-1)*9+j-1
                rad=math.hypot(x-s*.032,a-1.673)
                face((l,l+9,l+10,l+1),'black' if rad<.0027 else 'iris' if rad<.0056 else 'sclera')
    for ty,dz,r in [('hair',.0053,.00077),('skin',-.004,.00119),('skin',.0076,.0014)]:
        cord('head',ty,[attach(s*.032+.014*t,1.673+.0014*s*t+dz*(1-t*t)**.77,.00138)
           for t in np.linspace(-1,1,16)],r)
    oval('head','sclera',attach(s*.032-.0012,1.6743,.00304),(.00084,.0006,.00084),8)
    for i in range(4):
        cord('head','hair',[attach(s*(.012+t*.044),1.686+.005*sin(3.7*t)-.002*t+i*.00083,.0018) for t in np.linspace(0,1,12)],.001-.00009*i)
    oval('head','hair',attach(s*.0085,1.628,.00096),(.0037,.0018,.00132))
    oval('head','skin',(s*.074,-.027,1.65),(.012,.019,.032))
    oval('head','lip',(s*.083,-.032,1.649),(.004,.01,.017))
    cord('head','skin',[(s*.083,-.025+.014*cos(a),1.651+.026*sin(a)) for a in np.linspace(-2,3.5,21)],.0037)
cord('head','hair',[attach(x,1.603-.078*abs(x)+.00072*sin(x*231),.00098) for x in np.linspace(-.022,.022,27)],.0008)

# Cropped temple and nape, a textured crown and longer wind-swept locks.
def curl(a,f):
    hairline=1.673+.059*cos(a)+.006*cos(a*6)+.005*sin(a*3)
    z=hairline+f*(1.798-hairline)
    x,y,z=skull(a,z)
    return Vector((x+.006*sin(a)-.009*f,y-.007*cos(a),z+.01*f))
off=len(P)
for j in range(21):
    for i in range(60):
        a=i*pi/30
        vertex(curl(a,j/20),'head',random.uniform(.61,1.04))
        if j:
            l=off+(j-1)*60+i; h=off+(j-1)*60+(i+1)%60
            face((l,h,h+60,l+60),'hair')
face(tuple(range(len(P)-60,len(P))),'hair')
for i in range(410):
    a=random.uniform(-pi,pi)
    f=random.random()**.91
    length=random.uniform(.09,.24)+.2*max(0,cos(a))
    width=random.uniform(.002,.0069)
    sweep=.35*max(0,cos(a))+.045*sin(6*a)
    off=len(P)
    for j in range(7):
        t=j/6;u=a+sweep*t
        pt=curl(u,max(0,f-t*length))
        push=.002+.004*f+.011*sin(pi*t)**1.3
        pt+=Vector((sin(u)*push,-cos(u)*push,push*f+.006*f-.013*max(0,t*length-f)))
        for k in range(4):
            r=width*(1-.99*t**3)
            b=k*pi*.5
            vertex(pt+Vector((r*cos(u+b),r*sin(u+b),cos(b)*r*.37)),'head',random.uniform(.58,1.47))
            if j:
                l=off+(j-1)*4+k;h=off+(j-1)*4+(k+1)%4
                face((l,l+4,h+4,h),'brown' if i%7==4 else 'hair')
for s,k in [(1,'A'),(-1,'B')]:
    armName='arm'+k
    fore='fore'+k
    hand='hand'+k
    # Elastic joint blends between upper arm and forearm.
    shape(armName,'coat',[(z,s*x,0,w,d,weight) for z,x,w,d,weight in [
       (1.104,.252,.06,.066,{fore:.8,armName:.2}),(1.123,.252,.074,.086,{fore:.54,armName:.46}),
       (1.152,.252,.069,.071,{fore:.2,armName:.8}),(1.187,.25,.064,.075,armName),
       (1.221,.25,.073,.083,armName),(1.26,.246,.069,.077,armName),
       (1.33,.242,.074,.089,armName),(1.389,.235,.077,.097,armName),
       (1.435,.228,.075,.091,{armName:.8,'spine':.2}),(1.467,.217,.062,.078,{armName:.46,'spine':.54}),(1.478,.208,.04,.058,'spine')
    ]],18,.91,.061)
    shape(fore,'coat',[(z,s*x,y,w,d) for z,x,y,w,d in [
      (.852,.266,-.026,.036,.041),(.883,.266,-.025,.046,.047),(.913,.265,-.021,.048,.055),
      (.966,.261,-.017,.061,.067),(.989,.26,-.014,.057,.062),(1.027,.258,-.011,.067,.069),
      (1.061,.257,-.006,.061,.066),(1.102,.254,-.002,.071,.074),(1.142,.252,0,.05,.059)]],18,.94,.061)
    shape(fore,'leather',[(.85,s*.266,-.024,.049,.058),(.917,s*.264,-.022,.055,.067),(.96,s*.262,-.018,.067,.071)],16)
    for z in [.875,.941]: loop(fore,'hide',(s*.265,-.02,z),(.06,.07),.006,.98)
    shape(hand,'leather',[(.758,s*.267,-.032,.025,.042),(.795,s*.269,-.03,.031,.049),(.831,s*.268,-.027,.034,.046),(.866,s*.266,-.026,.032,.039)],16,.73)
    for j in range(4):
        y=-.063+j*.021
        cord(hand,'pad',[(s*.27,y,.781),(s*.269,y,.755),(s*.248,y-.008,.72+.005*abs(j-1)),(s*.23,y-.011,.729+.005*abs(j-1))],.011)
    cord(hand,'leather',[(s*.26,-.055,.824),(s*.24,-.076,.791),(s*.236,-.078,.765)],.016)
    # Trousers, utility pocket, articulated knee guard.
    thigh='thigh'+k
    shin='shin'+k
    foot='foot'+k
    x=.106*s
    shape(thigh,'pants',[(z,x,y,w,d,weight) for z,y,w,d,weight in [
        (.421,.007,.071,.084,shin),(.462,0,.074,.087,{shin:.9,thigh:.1}),
        (.501,-.008,.071,.074,{shin:.57,thigh:.43}),(.535,-.013,.079,.086,{shin:.25,thigh:.75}),
        (.58,-.008,.087,.085,thigh),(.614,-.004,.083,.09,thigh),
        (.668,-.006,.093,.096,thigh),(.732,.001,.1,.112,thigh),
        (.814,.012,.108,.125,thigh),(.879,.011,.106,.125,{thigh:.9,'hips':.1}),
        (.937,.013,.094,.113,{thigh:.49,'hips':.51}),(.967,.01,.085,.099,'hips'),
    ]],22,.84,.072)
    shape(shin,'pants',[(z,x,y,w,d) for z,y,w,d in [
        (.163,0,.049,.06),(.192,.006,.062,.067),(.232,.008,.061,.066),(.258,.013,.067,.067),
        (.277,.011,.062,.061),(.317,.015,.077,.079),(.342,.011,.071,.071),(.384,.009,.076,.085),
        (.426,.003,.081,.09),(.462,0,.075,.073),(.486,-.004,.069,.071)
    ]],18,.91,.079)
    box(thigh,'pack',(s*.195,0,.712),(.065,.138,.151),.02)
    box(thigh,'pants',(s*.199,0,.764),(.079,.147,.053),.016)
    box(thigh,'strap',(s*.232,0,.742),(.016,.035,.064))
    box(shin,'pad',(x,-.084,.5),(.121,.04,.13),.017)
    box(shin,'metal',(x,-.104,.505),(.093,.015,.096),.012)
    loop(shin,'leather',(x,0,.468),(.081,.09),.011)
    # Leather boot, lugged sole and crossed laces.
    shape(foot,'leather',[(z,x,y,w,d) for z,y,w,d in [
        (.02,-.054,.066,.147),(.046,-.056,.065,.146),(.071,-.054,.066,.141),
        (.086,-.039,.064,.122),(.106,-.014,.062,.092),(.133,0,.062,.073),
        (.17,.008,.059,.068),(.214,.007,.064,.072),(.238,.01,.068,.079)
    ]],20,.62,.033)
    shape(foot,'black',[(0,x,-.054,.067,.15),(.028,x,-.054,.068,.15),(.039,x,-.054,.066,.148)],18,.63)
    for j in range(5):
        z=.109+j*.021
        y=-.101+.015*min(j,2)
        for sign in (-1,1):
            cord(foot,'strap',[(x+.035*sign,y,z),(x,y-.006,z+.01),(x-.035*sign,y+.004,z+.017)],.0038)
    loop(foot,'strap',(x,.01,.238),(.067,.081),.009)

    # Patched shoulders and sleeve bands.
    box(armName,'pad',(s*.311,.002,1.347),(.023,.105,.097),.01)
    for j in range(3):
        box(armName,'thread',(s*.323,.002+(j-1)*.017,1.347),(.003,.011,.051))
    loop(armName,'strap',(s*.247,0,1.236),(.071,.078),.009,.93)
    for j in range(3):
        box('spine','strap',(s*.12,.26,1.156+j*.021),(.041,.039,.011))
    cord('spine','hide',[(s*.133,.25,1.084),(s*.146,.252,1.158),(s*.149,.242,1.341),(s*.141,.22,1.382)],.004)
    for j in range(5):
        box('spine','thread',(s*.026,.313,1.203-.016*j),(.012,.002,.002))
    for j in range(3):
        box(foot,'pad',(x,-.032-.032*j,.016),(.14,.019,.023))
    for j in range(3):
        box(shin,'pad',(x,-.11,.521-j*.018),(.058,.009,.009))

# Rolled waterproof shelter, straps and cap seams. This layer belongs to
# a separate harness joint so it can absorb impacts independently.
def roll(b,m,x,y,z,length,radius,turns=28):
    first=len(P)
    for j,u in enumerate([-.5,-.47,-.38,-.22,-.04,.18,.37,.47,.5]):
        for i in range(turns):
            a=2*pi*i/turns
            r=radius*(1+.051*sin(a*5+u*5)+.032*sin(a*9-u*23)-(.057 if abs(u)>.48 else 0))
            vertex((x+length*u,y+r*cos(a),z+r*sin(a)),b)
            if j:
                l=first+(j-1)*turns+i; h=first+(j-1)*turns+(i+1)%turns
                face((l,h,h+turns,l+turns),m)
    face(tuple(reversed(range(first,first+turns))),m)
    face(tuple(range(len(P)-turns,len(P))),m)
roll('load','pad',0,.194,1.459,.382,.057)
for s in (-1,1):
    x=s*.124
    roll('load','leather',x,.194,1.46,.031,.061)
    box('load','metal',(x,.255,1.463),(.034,.006,.022))
    box('load','strap',(x,.261,1.46),(.022,.005,.018))
    cord('load','strap',[(s*.193,.194+.0035*t*cos(t),1.46+.0035*t*sin(t)) for t in np.linspace(.05,pi*4,47)],.003)
    cord('load','thread',[(s*.129,.274,1.305),(s*.137,.274,1.315),(s*.137,.256,1.405)],.0016)
    for j in range(6):
        box('load','thread',(s*.08,.269,1.132+j*.024),(.0019,.003,.013))
# Amber enamel tab, locator and spare rope clipped to the canvas.
box('load','amber',(.172,.246,1.262),(.047,.018,.023))
box('load','metal',(-.153,.257,1.258),(.055,.032,.099))
box('load','black',(-.153,.276,1.259),(.048,.009,.087))
for j in range(5):box('load','steel',(-.153,.282,1.238+j*.006),(.036,.003,.0019))
box('load','amber',(-.153,.281,1.282),(.036,.003,.013))
cord('load','black',[(-.171,.249,1.291),(-.171,.245,1.341),(-.178,.229,1.50)],.0045)
for i in range(5):
    cord('load','hemp',[(.169+.041*cos(t)+.004*i,.27+.004*i+.005*sin(t),1.145+.088*sin(t)) for t in np.linspace(0,pi*2,30)],.0045)
box('load','leather',(.174,.291,1.221),(.038,.022,.029))
# Water staining, a worn reflective strip and raised double-stitched seams.
for s,k in [(1,'A'),(-1,'B')]:
    thigh='thigh'+k; shin='shin'+k
    cord(thigh,'strap',[(s*.19,-.023,.846),(s*.203,-.019,.77),(s*.191,-.018,.62),(s*.177,-.01,.557)],.0041)
    cord(shin,'strap',[(s*.175,.004,.443),(s*.184,.014,.341),(s*.162,.012,.212)],.0037)
    cord('arm'+k,'pad',[(s*.267,.041,1.459),(s*.302,.037,1.379),(s*.315,.027,1.251),(s*.314,.017,1.188)],.0044)
    box('thigh'+k,'amber',(s*.226,.04,.746),(.013,.027,.019))
    for j in (-1,1):
        cord('fore'+k,'thread',[(s*.302,.016*j,.877),(s*.316,.022*j,.938)],.0016)
    for j in range(4):
        box('hand'+k,'pad',(s*.294,-.061+j*.021,.787),(.011,.017,.022))
# Hand torch, aimed along the axis of the gripped handle.
shape('handA','metal',[(z,.236,-.034,w,w) for z,w in [(.631,.031),(.638,.036),(.671,.036),(.691,.023),(.809,.021),(.82,.019)]],16)
for z in [.65,.659,.67,.687,.706,.719,.731]:
    r=.035 if z<.681 else .021
    loop('handA','black',(.236,-.034,z),(r,r),.0029,.98)
oval('handA','lens',(.236,-.034,.631),(.03,.03,.003),18)

mesh=bpy.data.meshes.new('Field kit and garments')
mesh.from_pydata(P,[],F)
mesh.update()
body=bpy.data.objects.new('Surveyor body',mesh)
bpy.context.collection.objects.link(body)
body.parent=arm
for m in materials.values(): mesh.materials.append(m)
for i,polygon in enumerate(mesh.polygons):
    polygon.use_smooth=True
    polygon.material_index=M[i]
for name in rig.bones.keys():
    group=body.vertex_groups.new(name=name)
    group.add([i for i,b in enumerate(B) if b==name],1,'REPLACE')
    for i,b in enumerate(B):
        if isinstance(b,dict) and name in b: group.add([i],b[name],'REPLACE')
# Ray-based contact occlusion in the model's rest pose.
from mathutils.bvhtree import BVHTree
bvh=BVHTree.FromPolygons(P,F)
vc=mesh.color_attributes.new('Occlusion','FLOAT_COLOR','POINT')
for i,v in enumerate(mesh.vertices):
    n=v.normal
    p=v.co+n*.001
    ao=0.
    for j in range(8):
        q=Vector((random.gauss(0,1),random.gauss(0,1),random.gauss(0,1)))
        d=(q.normalized()+n).normalized()
        hit=bvh.ray_cast(p,d,.083)
        if hit[0] is not None: ao+=(1-hit[3]/.083)*.072
    c=C[i]*(1-ao)*random.uniform(.94,1.06)
    if v.co.z<.5: c*=.72+.48*v.co.z
    vc.data[i].color=(c,c,c,1)
mesh.color_attributes.active_color=vc
# Woven canvas albedo and fine relief. Directional box projection keeps the
# same density over the shoulders, straps and backpack panels.
uv=mesh.uv_layers.new(name="Canvas")
for poly in mesh.polygons:
    face_axis=max(range(3),key=lambda a:abs(poly.normal[a]))
    a=(face_axis+1)%3; b=(face_axis+2)%3
    for j in poly.loop_indices:
        loc=mesh.vertices[mesh.loops[j].vertex_index].co
        uv.data[j].uv=(loc[a]*3.3,loc[b]*3.3)
rng=np.random.default_rng(12)
side=512
y,x=np.mgrid[0:side,0:side]
def patch(size):
    src=rng.normal(size=(size,size))
    a=x*size/side; b=y*size/side; u=a.astype(int); v=b.astype(int)
    fx=a-u; fy=b-v
    return ((1-fy)*((1-fx)*src[v,u]+fx*src[v,(u+1)%size])+fy*((1-fx)*src[(v+1)%size,u]+fx*src[(v+1)%size,(u+1)%size]))
weave=np.cos(y*np.pi/2.)*np.sin(x*np.pi/3.)+.55*np.cos((x+y)*np.pi/2)
wear=.16*patch(6)+.24*patch(16)+.2*patch(48)+.25*patch(95)+.16*patch(168)+.23*rng.normal(size=(side,side))
def image(name,channels,linear=False):
    tex=bpy.data.images.new(name,width=side,height=side,alpha=False)
    if linear: tex.colorspace_settings.name='Non-Color'
    rgba=np.stack([*channels,np.ones_like(x)],axis=-1).clip(0,1).astype(np.float32)
    tex.pixels.foreach_set(rgba.ravel())
    tex.pack()
    return tex
cloth=.9+.175*wear+.032*weave
albedo=image("Warp and weft",[cloth]*3)
relief=weave*.061+wear*.21
dy,dx=np.gradient(relief)
detail=image("Woven relief",[.5-dx,.5-dy,1-dx**2-dy**2],True)
for k,m in materials.items():
    if k in ('steel','black','mask','metal','amber','thread','hair','brown','skin','lip','iris','sclera','lens'): continue
    nodes=m.node_tree.nodes
    link=m.node_tree.links.new
    shader=nodes.get('Principled BSDF')
    maps=nodes.new('ShaderNodeTexImage'); maps.image=albedo; maps.location=(-760,500)
    multiply=nodes.new('ShaderNodeMix'); multiply.data_type='RGBA'; multiply.blend_type='MULTIPLY'; multiply.inputs[0].default_value=1; multiply.location=(-430,500)
    multiply.inputs[6].default_value=m.diffuse_color
    link(maps.outputs['Color'],multiply.inputs[7]); link(multiply.outputs[2],shader.inputs['Base Color'])
    normals=nodes.new('ShaderNodeTexImage'); normals.image=detail; normals.location=(-760,-50)
    normal=nodes.new('ShaderNodeNormalMap'); normal.location=(-410,-50)
    normal.inputs['Strength'].default_value=.62
    link(normals.outputs['Color'],normal.inputs['Color']); link(normal.outputs[0],shader.inputs['Normal'])
mod=body.modifiers.new('Field rig','ARMATURE')
mod.object=arm
body.select_set(True)
arm.show_in_front=False
bpy.context.view_layer.objects.active=body
bpy.ops.wm.save_as_mainfile(filepath=str(base/'Surveyor.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(base.parent/'assets'/'surveyor.glb'),export_animations=False,export_vertex_color='ACTIVE',export_all_vertex_colors=True)
