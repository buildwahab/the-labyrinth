"""Blender 4.3.2 -b --factory-startup -P authoring/sentinel.py
Sentry 08. Hinged hard-surface rigs use local origins as swivel pins.
Forward is +Y in the workshop, -Z in glTF. Dimensions in metres.
"""
import bpy, random, math
from pathlib import Path
from mathutils import Vector as V
from math import pi, sin,cos
from mathutils.noise import noise
random.seed(17)
R=random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
folder=Path(__file__).resolve().parent
M=[]
for name,metal,rough in [('Ferro',.69,.35),('Chrysalis',.06,.47),('Amber',.2,.19)]:
    m=bpy.data.materials.new(name); m.use_nodes=True
    bs=m.node_tree.nodes['Principled BSDF']
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Roughness'].default_value=rough
    col=m.node_tree.nodes.new('ShaderNodeVertexColor')
    col.layer_name='Tint'; col.location=(-580,250)
    m.node_tree.links.new(col.outputs['Color'],bs.inputs['Base Color'])
    if name=='Amber':
        bs.inputs['Emission Color'].default_value=(1,.16,.005,1)
        bs.inputs['Emission Strength'].default_value=5
    M.append(m)
X,Y,Z=V((1,0,0)),V((0,1,0)),V((0,0,1))
iron='6f6660'; dark='272425'; trim='b1ada4'; copper='b46b3c'; skin='baae8b'; blood='56281e'; pale='c8bda0'
def tint(c):
    return [(n/255)**2.2 for n in bytes.fromhex(c)]
verts=[]; faces=[]; indices=[]; colors=[]; uvs=[]
def finish(name,anchor,parent=None):
    mesh=bpy.data.meshes.new(name)
    anchor=V(anchor)
    mesh.from_pydata([p-anchor for p in verts],[],faces)
    for m in M: mesh.materials.append(m)
    uv=mesh.uv_layers.new(name='Scale')
    color=mesh.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
    for k,f in enumerate(mesh.polygons):
        f.use_smooth=True; f.material_index=indices[k]
    uv.data.foreach_set('uv',[x for l in mesh.loops for x in uvs[l.vertex_index]])
    color.data.foreach_set('color',[x for c in colors for x in c])
    mesh.update()
    o=bpy.data.objects.new(name,mesh); bpy.context.collection.objects.link(o)
    if parent:
        o.parent=parent
        o.location=anchor-V(parent['pivot'])
    else: o.location=anchor
    o['pivot']=list(anchor)
    for l in [verts,faces,indices,colors,uvs]: l.clear()
    return o

def sweep(path,radii,c=iron,n=8,m=0,side=X,organic=0,facets=0):
    """Elliptical and chamfered sweeps with parallel transport and patina."""
    path=list(map(V,path))
    if facets: n=16
    axis=side.copy(); d=0
    for i,(p,r) in enumerate(zip(path,radii)):
        a,b=(r,r) if isinstance(r,(float,int)) else r
        if i: d+=(p-path[i-1]).length
        T=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
        if abs(T.dot(axis))>.9999: axis=Y if abs(T.y)<.95 else Z
        B=T.cross(axis).normalized()
        axis=B.cross(T)
        base=len(verts); shade=tint(c[i] if type(c)==list else c)
        for j in range(n+1):
            theta=2*pi*j/n
            u,v=cos(theta),sin(theta)
            if facets:
                # Twin loops just inside actual bevels keep the forged flats planar.
                octant=[(1,0),(1,.871),(.951,.952),(.871,1),(0,1)]
                x,y=octant[j%4]
                u,v=[(x,y),(-y,x),(-x,-y),(y,-x)][(j//4)%4]
            off=(axis*u*a+B*v*b)
            q=p+off
            grain=noise(q*17)*.6+noise(q*5)*.9+noise(q*59)*.32
            q+=off*(grain*organic)
            verts.append(q); uvs.append((j/n*max(.1,radii[len(radii)//2] if type(radii[len(radii)//2])!=tuple else max(radii[len(radii)//2]))*6.28,d))
            wear=(.97+1.07*grain)*((1.92 if j%4==2 else .86) if facets else 1)*(.57+.47*(1+off.normalized().z)*.5)
            colors.append(tuple(max(.001,min(1,v*wear)) for v in shade)+(1,))
            if i and j:
                k=base+j
                faces.append((k-n-2,k-n-1,k,k-1));indices.append(m)
def pod(p,r,c=iron,n=12,m=0,organic=0,axis=Z,side=X):
    a,b,h=r
    ts=[(i/n-.5)*pi for i in range(n+1)]
    sweep([V(p)+axis*(h*sin(t)) for t in ts],[(max(.0001,a*cos(t)),max(.0001,b*cos(t))) for t in ts],c,n+2,m,side,organic)
def tube(a,b,r,c=dark,n=7,m=0):
    a=V(a);b=V(b)
    sweep([a,a.lerp(b,.024),b.lerp(a,.024),b],[.001,r,r,.001],c,n,m)
def hose(ps,rs,c=dark,n=6,m=0,sub=5):
    path=[]; r=[]
    ps=list(map(V,ps))
    for i in range(len(ps)-1):
        a,b,d,e=ps[max(0,i-1)],ps[i],ps[i+1],ps[min(i+2,len(ps)-1)]
        for j in range(sub):
            t=j/sub
            path.append(b+.5*t*((d-a)+t*((2*a-5*b+4*d-e)+t*(-a+3*b-3*d+e))))
            r.append(rs[i]*(1-t)+rs[i+1]*t)
    sweep(path+[ps[-1]],r+[rs[-1]],c,n,m,organic=.104 if m==1 else 0)
def joint(p,A,r):
    # Recessed axle and castellated lock ring with a broken zinc finish.
    A=A.normalized()
    T=A.cross(Z if abs(A.z)<.9 else X).normalized()
    B=A.cross(T)
    for sign in [-1,1]:
        base=p+A*(sign*r)
        tube(base-A*sign*r*.31,base,r*.948,'403932',14)
        tube(base,base+A*sign*r*.04,r*.887,'938674',14)
        tube(base+A*sign*r*.04,base+A*sign*r*.08,r*.697,dark,14)
        tube(base+A*sign*r*.08,base+A*sign*r*.145,r*.47,trim,8)
        tube(base+A*sign*r*.145,base+A*sign*r*.165,r*.325,'181516',6)
        if r>.124:
            for i in range(6):
                phi=pi*i/3
                q=base+(T*sin(phi)+B*cos(phi))*(r*.793)
                tube(q,q+A*sign*r*.092,r*.087,'2c2824',5)

    p=V(p)
    ns=[-1.01,-1,-.84,-.8,-.7,-.65,.65,.7,.8,.84,1,1.01]
    sweep([p+A*(k*r) for k in ns],[i*r for i in [.01,.5,.54,.92,.97,1,1,.97,.92,.54,.5,.01]],
        [dark,trim,iron,iron,trim,dark,dark,trim,iron,iron,trim,dark],12)
    for s in [-1,1]:
        tube(p+A*(r*s*1.16),p+A*(r*s*1.218),r*.17,copper,6)
def plate(a,b,D,r,curve=0,col=iron):
    """Forged blade with contrasting polished edge."""
    a,b=V(a),V(b)
    E=(b-a).normalized().cross(D)
    ts=[0,.04,.11,.33,.72,.95,1]
    sweep([a.lerp(b,t)+E*(curve*sin(t*pi)) for t in ts],
          [(v*r*.56,v*r) for v in [.57,.94,1,.91,.62,.39,.11]],
          [dark,trim,col,col,col,trim,dark],8,side=D,facets=1)


center=V((0,0,1.34))
# Tense, drooping larval body. Shape its profile instead of stacking spheres.
def hump(y): return math.exp(-((y+.21)/1.21)**2)
def larva(y,a,f=1):
    fullness=max(.001,1-((y+.11)/1.643)**2)**.53
    profile=.942+.058*cos(y*25)+.028*sin(a*9+y*11)
    rho=f*fullness*profile
    return V((.075*sin(y*2)+.89*rho*cos(a),y,1.084+.622*hump(y)+.687*rho*sin(a)))
def manifold(rows,cols,fn,c,material=1,deform=.021):
    for i in range(rows+1):
        for j in range(cols+1):
            p=fn(i/rows,j/cols)
            n=noise(p*6)+.45*noise(p*25)
            verts.append(p+V((n,noise(p*7),noise(p*8)))*deform)
            uvs.append((i/rows*3.19,j/cols*4.8))
            colors.append(tuple(v*max(.16,.72+n*.73) for v in tint(c))+(1,))
            if i and j:
                k=len(verts)-1
                faces.append((k-cols-2,k-cols-1,k,k-1));indices.append(material)
manifold(72,38,lambda u,v:larva(-1.751+u*3.282,-2*pi*v),skin)
# Caged ventral compartment
pod((0,-.121,1.051),(.698,1.38,.332),'341f1c',13,1,.16)
for s in [-1,1]:
    for i in range(9):
        y=.762-.243*i
        a=.346 if s==1 else pi-.346
        def row(angle=0,dy=0,r=1):
            return larva(y+dy,a+angle*s,r)
        p=row(0,0,1.024)
        N=V((.98*s,0,.18)).normalized()
        pod(p,(.096,.128,.029),blood,8,1,.23,N,Y)
        pod(p+.022*N,(.059,.086,.025),'120d09',7,1,.089,N,Y)
        hose([row(.17,.063,.91),row(.16,.025,1.17),row(.14,-.062,1.123),row(.03,-.12,1.096),row(-.36,-.071,.97)],[.081,.065,.051,.072,.025],pale,8,1,4)
        hose([p,p+N*.137-Z*.143,row(-.563,.021,1.138),row(-.912,0,1.252),row(-1.331,.065,1.221)],[.034,.029,.019,.031,.048],dark,6,0,3)
        for k in range(2):
            start=row(.78,-.05*k,1.046)
            end=row(.232,-.04*k,1.124)
            mid=row(.549,.063*k,1.127)
            hose([start,mid,end],[.021,.009,.004],blood,5,1,4)
        # Uneven metallic scutes welded into dorsal tissue.
        q=row(.916,.019,1.047)
        if i!=4 or s<0:
            plate(q+Y*.152,row(.48,-.21,1.167),Z,.094,.055*s,'635b51')
        for j in range(3):
            t=row(R(.53,1.236),R(-.113,.113),.981)
            h=R(.069,.251)
            hose([t,t+V((s*.071,-.167,h)),t+V((s*R(-.01,.36),-R(.423,1.221),h+R(-.185,.173)))],[.007,.004,.0001],pale,4,1,4)
        # Ribcage and protected conduits
        q=V((s*.607,y,1.238))
        plate(q+Z*.15,q-X*s*.28-Z*.491,Y,.094,.152*s)
        h=R(.419,.832)
        hose([q,q+V((s*.16,.012,-.219)),(s*.581,y-.111,h),(s*.362,y-.367,h+.022),(s*.304,y-.518,1.27)],[.041,.036,.022,.018,.052],dark if i%3 else '655345',5,0,4)
    tube((s*.47,.69,1.07),(s*.47,-.78,1.07),.124,iron)
    # Scapula framing the neck and an asymmetric rack of harpoons.
    hose([(s*.21,.12,2.15),(s*.47,.663,1.942),(s*.547,.914,1.782),(s*.704,1.014,1.333),(s*.584,1.134,1.101)],[.219,.266,.198,.109,.013],skin,16,1,7)
    for i in range(6):
        q=V((s*(.451+.039*i),.946-.141*i,1.707+.049*i))
        hose([q+V((0,.021,.151)),q+V((s*.09,.124,.018)),q+V((.171*s,.191,-.23)),q+V((s*.231,.207,-R(.344,.594)))],[.038,.075,.069,.006],'a98d6e' if i%2==0 else pale,9,1,4)
        if i in [1,3,4]:
            plate(q+V((s*.24,.17,-.21)),q+V((s*R(.398,.648),-.331,R(.294,.514))),Z,.091,.093*s)
    # Lateral cranial flange with capillaries, stitching and a cut end.
    for i in range(7):
        slide=.027*i
        a=V((s*(.304+.027*i),.281+slide,2.268-.049*i))
        b=V((s*(.416+.031*i),.692+slide,2.111-.034*i))
        c=V((s*(.477+.021*i),.978+slide,1.844-.052*i))
        d=V((s*(.449+.024*i),1.139+slide*.36,1.581-.032*i))
        hose([a,b,c,d],[.008,.021,.015,.003],'6d5541' if i%3 else '372d23',6,1,5)
        if i%2==0:
            tube(b-X*.042,b+X*.038,.018,iron,6)
            tube(c-X*.042,c+X*.034,.017,dark,6)
        if i in [2,4]:
            hose([a,b,c,d],[.021,.023,.027,.009],dark,6,0,4)
    for i in range(4):
        p=V((s*(.521+i*.04),1.002+.032*i,1.566+.026*i))
        hose([p,p+V((s*.154,.155,-.196)),p+V((s*.128,.127,-.733-.111*i)),p+V((s*.04,-.121,-.847-.089*i)),p+V((0,-.348,-.369))],[.031,.027,.021,.015,.026],dark if i%2 else '604f40',6,0,5)
for i in range(10):
    y=.937-.267*i
    h=larva(y,pi/2,1.04)
    plate(h+Y*.16-Z*.047,h-Y*.418+Z*R(.175,.426),X,.092,.047)
body=finish('Carapace',center)

# Asymmetrical cranial shell. Optical units are grafted into separate sloping
# cheek channels on either side of the split, eyeless ivory rostrum.
pod((0,1.084,1.351),(.443,.491,.381),'482f24',24,1,.137)
sweep([(0,.716,1.64),(-.033,1.032,1.61),(-.041,1.375,1.513),(-.006,1.538,1.291),(.043,1.613,.991),(.023,1.559,.766)],[(.24,.219),(.361,.279),(.295,.199),(.205,.123),(.113,.067),(.012,.006)],'221310',21,1,X,.127)
for s in [-1,1]:
    def skull(u,v):
        y=.668+u*1.164
        arc=sin(u*pi*.831)
        x=.008+.366*v*(1-.911*u**4)+.009*sin(v*22+u*11)
        z=1.787+.123*arc-.17*v*v-.098*u-(.691 if s>0 else .529)*u**4
        return V((s*x+.036*sin(u*6),y-.117*v*v,z+.031*sin(u*22+v*7)))
    manifold(34,15,lambda u,v:skull(u,v if s>0 else 1-v),skin,1,.021)
    for j in range(8):
        v=.052+.119*j+.017*sin(j*2.683)
        pts=[skull(t,v)+Z*.003 for t in [.04,.24,.41,.61,.74,.879,.918+.074*sin(j*3.29)]]
        rs=[.015,.044,.029,.023,.019,.012,.002]
        hose(pts,rs,skin if j%2 else '7e735d',7,1,4)
        if j in [0,4,6]:
            hose([p+X*.023*s for p in pts],[r*.38 for r in rs],blood,5,1,4)
    # Interrupted graft plates and fasteners through the bone mantle
    if s<0:
        for i in range(4):
            u=.19+.107*i
            a=skull(u,.089)+Z*.027
            b=skull(u-.017,.66)+Z*.046
            c=skull(u+.077,1.077)+X*s*.046
            hose([a,b,c],[.038,.063,.016],iron,7,0,5)
            hose([a+Z*.032,b+Z*.057,c+Z*.018],[.011,.015,.006],trim,5,0,4)
            tube(b,b+Z*.072,.022,dark,6)
    for j in range(9):
        u=.159+.077*j
        a=skull(u,.087)
        b=skull(u,.42)
        hose([a+Z*.031,b+Z*.028,skull(u+.028,.73)+Z*.011],[.014,.005,.002],blood,5,1,3)
    # The socket runs downwards from the lateral cranial wing.
    for j in range(4 if s>0 else 2):
        x=s*(.231+.078*j); z=1.312+.079*j+.065*s
        p=V((x,1.578-.081*j-.017*j*j,z))
        D=V((s*(.21+.27*j),1,-.033*j)).normalized()
        r=[.063,.037,.044,.024][j] if s>0 else [.043,.029][j]
        pod(p,(r*1.68,r*1.59,r*1.41),dark,11,0,0,D)
        tube(p+D*r*.63,p+D*r*1.33,r*1.28,copper,12)
        tube(p+D*r*.77,p+D*r*1.45,r*1.06,dark,12)
        pod(p+D*r*1.53,(r*.67,r*.57,r*.45),'ff8219',11,2,0,D)
        for n in range(4):
            h=V((cos(n*pi*.5),0,sin(n*pi*.5)))
            pod(p+D*r*1.43+h*r*.944,(.008,.008,.008),trim,4)
    hose([(s*.203,1.18,1.537),(s*.423,1.207,1.449),(s*.384,1.386,1.189),(s*.309,1.524,.923)],[.193,.138,.132,.035],'9d8762',14,1,6)
    for j in range(7):
        q=V((s*(.255+.026*j),1.527-.062*j,1.236+.022*j))
        hose([q+Z*.068,q+V((s*.114,.028,-.086)),q+V((s*.072,.011,-.181)),q+V((-.078*s,.124,-.409-R(.01,.14)))],[.036,.061,.039,.002],skin if j%2 else '92714f',7,1,4)
    for j in range(14):
        q=V((s*R(.196,.347),R(1.511,1.555),R(1.118,1.237)))
        r=R(.009,.028)
        pod(q,(r,r,r*1.19),'765033' if j%3 else '432321',6,1,.29)
    for i in range(4):
        q=V((s*(.293+.03*i),1.131,1.539-.059*i))
        hose([q,q+V((s*.284,.063,.03)),q+V((s*.317,.106,-.511)),q+V((s*.257,-.123,-.811)),q+V((s*.346,-.349,-.148))],[.035,.017,.013,.021,.027],dark if i%2 else iron,6,0,4)
# Throat fringe and feelers
for i in range(11):
    p=V((R(-.17,.17),1.389,R(.856,1.131)))
    s=R(-.165,.163)
    hose([p,p+V((s,.092,-.171)),p+V((s*.91,.139,-R(.351,.69)))],[.014,.005,.0001],'6a5544' if i%3 else dark,5,1,5)
head=finish('Mask',(0,.81,1.44),body)
# The jaw halves hinge sideways and carry staggered inward-pointing spines.
for s in [-1,1]:
    q=V((s*.348,1.273,1.179))
    joint(q,X,.083)
    jaw=[q,(s*.255,1.559,1.166),(s*.223,1.658,.963),(s*.194,1.666,.813),(s*.038,1.741,.575)]
    hose(jaw,[.142,.102,.091,.062,.002],blood,13,1,6)
    hose([q,(s*.347,1.598,1.072),(s*.318,1.712,.925),(s*.176,1.811,.679)],[.083,.076,.055,.001],pale,10,1,6)
    for j in range(11):
        f=j/10
        p=V((s*(.231-.096*f),1.681-.115*(f-.641)**2,1.243-.484*f))
        r=R(.025,.044)
        pod(p,(r,r,r*1.32),blood,6,1,.17)
        hose([p,p+V((-s*.048,.054,-.021)),p+V((-s*R(.089,.19),.042,-R(.068,.173)))],[r*.651,r*.47,.0001],'d3b994',6,1,4)
        if j%3==0:
            hose([p,p+V((-.054*s,.05,-.129)),p+V((-.087*s,.003,-R(.19,.37)))],[.009,.003,.0001],'85766b',4)
    plate(q,(s*.467,1.732,.793),X,.071,-.037)
    hose([q,(s*.529,1.559,.972),(s*.561,1.673,.721),(s*.43,1.818,.432),(s*.278,1.914,.589)],[.095,.064,.049,.033,.001],'8f7860',9,1,5)
    finish('Fang'+str(int(s>0)),q,head)
# Eight individually profiled hydraulic legs. The forward pair are short
# graspers; the load-bearing pair reach above the thorax.
for i in range(8):
    j=i%4;s=-1 if i<4 else 1
    p=V((s*.519,.811-j*.511,1.309-.039*j))
    k=V((s*[1.223,1.63,1.812,1.429][j]+R(-.096,.089),[1.86,.936,-.412,-1.632][j]+R(-.19,.14),[1.643,2.772,2.429,1.855][j]+R(-.13,.141)))
    u=V((s*[1.448,2.146,2.243,1.736][j]+R(-.11,.11),[2.224,1.148,-.82,-2.214][j]+R(-.164,.195),[.459,.212,.319,.269][j]))
    tip=u+V((s*[.084,.306,.315,.19][j],[.34,.149,-.092,-.324][j],.003-u.z))
    A=Z.cross((k-p)).normalized();B=(k-p).normalized().cross(A)
    joint(p,A,.133)
    plate(p,k,A,.093,.054)
    # Offset actuator, alternating grease bands, coaxial hard lines.
    tube(p-B*.149,k-B*.202,.042,trim)
    tube(p-B*.149,p.lerp(k,.488)-B*.176,.061,iron)
    for t in [.131,.152,.414,.436,.455]:
        tube(p.lerp(k,t)-B*.169,p.lerp(k,t+.017)-B*.169,.067,copper if t==.436 else dark)
    for z in [-1,1]:
        hose([p+A*z*.096,p.lerp(k,.271)-B*.274+A*z*.124,p.lerp(k,.71)-B*.366+A*z*.071,k+A*z*.098],[.025,.013,.022,.029],dark,6,0,4)
        tube(p+A*(z*.087),p.lerp(k,.924)+A*(z*.074)-B*.112,.017,iron)
        for f in [.241,.718]:
            t=p.lerp(k,f)+A*z*.079
            plate(t-B*.172,t+B*.028,A,.046,.01)
            tube(t,t+A*z*.037,.024,trim,6)
    hip=finish('Hip'+str(i),p,body)
    joint(k,A,[.092,.146,.139,.107][j])
    D=(u-k).normalized().cross(A)
    r=[.067,.098,.077,.082][j]
    plate(k,u,A,r,.074)
    plate(k+Z*.064,k.lerp(u,.61)+D*.177,A,r*.86,.067,'746858')
    # Open-web titanium bracing. Exposed drilled flanges, welds and serial bands.
    for sign in [-1,1]:
        off=A*(sign*r*.64)
        hose([k+off,k.lerp(u,.253)+D*.21+off,k.lerp(u,.59)+D*.164+off,k.lerp(u,.82)+off],[.012,.011,.019,.013],trim,6,0,3)
        for f in range(4):
            t=.15+.121*f
            q=k.lerp(u,t)+D*(.152+.071*sin(t*4.830))+off*.82
            h=k.lerp(u,t+.076)+off*.64+D*.056
            tube(q,h,.023,iron,6)
            tube(q-off*.47,q+off*.61,.032,iron,8)
            tube(q+off*.61,q+off*.831,.017,dark,6)
            tube(h-off*.24,h+off*.64,.028,trim,6)
        tube(k+off,u+off*.41,.017,trim if sign==1 else dark)
        # Riveted cheek plate bridges the socket and the reinforced flange.
        a=k+off*1.611+D*.019
        b=k.lerp(u,.243)+off*1.237+D*.117
        plate(a,b,A,.076,.041,'756755')
        for f in [.139,.534,.816]:
            q=a.lerp(b,f)+D*(.041*sin(f*pi))
            tube(q,q+off*.839,.025,trim,6)
            tube(q+off*.83,q+off*1.054,.017,dark,6)
    tube(k.lerp(u,.116)-D*.16,k.lerp(u,.737)-D*.086,.031,trim)
    tube(k.lerp(u,.211)-D*.149,k.lerp(u,.529)-D*.113,.049,'77462f')
    tube(k.lerp(u,.116)-D*.16,k.lerp(u,.111)+D*.054,.036,iron)
    tube(k.lerp(u,.737)-D*.086,k.lerp(u,.728)+D*.039,.041,iron)
    for t in [.21,.249,.486,.512,.713]:
        tube(k.lerp(u,t)-D*(.174-t*.107),k.lerp(u,t+.016)-D*(.172-t*.107),.056,trim if t==.249 else dark)
    hose([k,k.lerp(u,.24)-D*.242,k.lerp(u,.67)-D*.172,u],[.022,.013,.019,.024],dark,5,0,4)
    if j in [0,2]:
        # Forward cutting hook and split armor of the rear load bearing arm.
        height=.29 if j==0 else .16
        for f in range(4 if j==0 else 2):
            t=.29+f*.146
            start=k.lerp(u,t)-D*.131
            hose([start,start-D*height*.47-Z*.106,start-D*height-Z*.124],[.051,.029,.002],iron,7,0,3)
    else:
        plate(k.lerp(u,.11),k+Z*.247+D*.204,A,r*.742,-.025)
        hose([k,k+Z*.171+D*.183,k+Z*.367+D*.241],[.061,.037,.001],trim,6)
    tibia=finish('Knee'+str(i),k,hip)
    joint(u,A,.068)
    plate(u,tip,A,.068,-.059,'918776')
    plate(u,u-D*.193-Z*.129,A,.037,.044)
    hose([u,u+D*.096-Z*.082,tip],[.049,.036,.002],dark,6)
    claw=finish('Claw'+str(i),u,tibia)
    claw['toe']=list(tip-u)
# Recurved probe with laterally cantilevered vertebrae and long asymmetric tines.
tail=body
for i in range(10):
    def base(t):
        return V((-.069-.811*sin(t*.157),-1.313-1.086*sin(t*.273),1.162+1.283*(1-cos(.219*t))))
    p=base(i);q=base(i+1)
    r=.213-.012*i
    tube(p,q,r,'382d27',11)
    pod(p,(r*1.14,r*1.07,r*1.14),iron,8)
    plate(p,p+Z*r*1.92-Y*r*1.69,X,r*.49)
    for s in [-1,1]:
        tube(p+X*s*r,q+X*s*(r-.011),.021,copper)
        hose([p,p+X*s*r*1.22+Y*.17,p+X*s*r*.972+Y*.39-Z*.07],[.047,.026,.001],trim,6,0,3)
    if i==9:
        for s in [-1,1]:
            hose([p,p+X*.167*s+Z*.24,q+Y*.423+Z*.071],[.054,.034,.001],trim,7)
    tail=finish('Spine'+str(i),p,tail)

# Bake close-range occlusion directly into the vertex tint, including the
# undercuts of the armor, so the patina survives skeletal articulation.
from mathutils.bvhtree import BVHTree
bpy.context.view_layer.update()
allp=[]; tri=[]
for part in bpy.context.scene.objects:
    mesh=part.data
    n=len(allp)
    allp.extend(part.matrix_world @ v.co for v in mesh.vertices)
    tri.extend(tuple(i+n for i in t.vertices) for t in mesh.loop_triangles)
shell=BVHTree.FromPolygons(allp,tri,all_triangles=True)
probes=[V((cos(i*2.39996)*math.sqrt(1-((i+.5)/20-.999999)**2),
           sin(i*2.39996)*math.sqrt(1-((i+.5)/20-.999999)**2),
           (i+.5)/20-.999999)) for i in range(40)]
for part in bpy.context.scene.objects:
    mesh=part.data
    layer=mesh.color_attributes['Tint']
    for v,a in zip(mesh.vertices,layer.data):
        co=part.matrix_world @ v.co
        normal=v.normal
        origin=co+.003*normal
        occlusion=0
        for ray in probes:
            l=normal.dot(ray)
            if l<=0: continue
            d=shell.ray_cast(origin,ray,.21)[3]
            if d!=None: occlusion+=l*(1-d/.21)
        fac=max(.146,1-.93*occlusion/10)
        a.color=tuple(c*fac if k<3 else c for k,c in enumerate(a.color))
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Sentinel.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(folder.parent/'assets'/'sentinel.glb'),export_animations=False,export_extras=True,export_vertex_color='ACTIVE')
print('tris',sum(sum(len(p.vertices)-2 for p in m.polygons) for m in bpy.data.meshes))
