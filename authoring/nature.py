"""Bake weathered PBR and cutout atlases. Run from project root with Python, Pillow and NumPy."""
from pathlib import Path
import json, random, os, math, subprocess
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
cache = Path(os.environ.get('PH_CACHE','.ph-cache')); cache.mkdir(exist_ok=True)
out=Path('assets/nature'); out.mkdir(parents=True,exist_ok=True)
random.seed(910); R=random.uniform; rand=np.random.default_rng(910)
def download(filename,url):
    target=cache/filename
    if not target.exists(): subprocess.run(['curl','-fsSL',url,'-o',str(target)],check=True)
    return target

def tex(name,kind='diff'):
    res='2k' if name.startswith('concrete') else '1k'
    url=f'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/{res}/{name}/{name}_{kind}_{res}.jpg'
    return np.float32(Image.open(download(name+('' if kind=='diff' else '_'+kind)+'.jpg',url)).convert('RGB'))

def photo(name,base='Diffuse',mask='Alpha'):
    data=json.loads(download(name+'.json','https://api.polyhaven.com/files/'+name).read_text())
    def load(k):
        d=data[k]['1k']
        return Image.open(download(name+'_'+k+'.jpg',d.get('jpg',next(iter(d.values())))['url']))
    im=load(base).convert('RGB'); im.putalpha(load(mask).convert('L')); return im

def save(name,array,size=None,q=90):
    im=Image.fromarray(np.uint8(array.clip(0,255)))
    if size: im=im.resize((size,size),Image.Resampling.LANCZOS)
    im.save(out/(name+'.jpg'),quality=q,subsampling=0 if name.endswith('_n') else 2)

def noise(s,x,y):
    a=np.float32(rand.normal(size=(y,x)))
    # Pad and crop so both value and derivative match at tile boundaries.
    b=Image.fromarray(np.pad(a,2,mode='wrap')).resize((s,s),Image.Resampling.BICUBIC,box=(2,2,x+2,y+2))
    return np.asarray(b)

def fissures(s,count):
    im=Image.new('L',(s,s));dr=ImageDraw.Draw(im)
    def fork(x,y,a,l,w):
        for i in range(int(l)):
            a+=R(-.42,.42); aa=a+R(-.66,.66)
            d=R(2,11); x2=x+math.cos(aa)*d; y2=y+math.sin(aa)*d
            g=w*(1-i/l)**.6*R(.6,1.2)
            dr.line((x%s,y%s,x%s+x2-x,y%s+y2-y),fill=min(215,int(g*140)),width=max(1,round(g)))
            if w>1 and random.random()<.05:fork(x,y,a+random.choice([-1,1])*R(.7,1.6),l*R(.18,.46),w*.5)
            x,y=x2,y2
    for i in range(count):fork(R(0,s),R(0,s),R(0,math.tau),R(14,122),R(.6,3.5))
    return np.float32(im.filter(ImageFilter.GaussianBlur(.55)))/255

def maps():
    for name,source in [('wall','concrete_wall_007'),('path','concrete_floor_damaged_01'),('wood','rough_wood'),('rust','rusty_metal_04'),('grass','sparse_grass'),('bark','bark_willow_02')]:
        color=tex(source); normal=tex(source,'nor_gl'); rough=tex(source,'rough')[:,:,1]
        s=len(color); grain=noise(s,s,s)
        n=sum(noise(s,2**i,2**i)*.86**i for i in range(2,11))
        if name in ('wall','path'):
            # Layer weathering and micro-breakup on the scanned aggregate.
            crack=fissures(s,16 if name=='path' else 8)
            if name=='wall':
                streak=sum(noise(s,2**i,2**(i-4))*.91**i for i in range(4,11))
                lichen=(n*.6+streak*.61+grain*.2)
                patches=np.clip((lichen-1.1)*1.3,0,1)
                c=(color-color.mean((0,1)))*1.9+[148,146,136]
                c-=np.maximum(0,streak+.25)[:,:,None]*[23,20,18]
                c+=(n*8+grain*4)[:,:,None]
                moss=tex('concrete_moss')*[.94,1.06,1.42]
                color=c+(moss-c)*patches[:,:,None]*.83
                rough+=10*n-9*streak
            else:
                color=(color-color.mean((0,1)))*1.6+[115,109,95]+(n*6+grain*5)[:,:,None]
                rough=np.clip(rough-26+22*n,45,248)
            color*=1-crack[:,:,None]*.86
            h=color.mean(2)*.24-crack*48
            normal[:,:,0]+=np.roll(h,1,1)-np.roll(h,-1,1)
            normal[:,:,1]+=np.roll(h,-1,0)-np.roll(h,1,0)
        elif name=='grass':
            color=color*[1.,1.57,1.84]+tex('leafy_grass')*.14+(n*7+grain*2)[:,:,None]
        elif name=='rust':
            steel=color.mean(2)[:,:,None]*[.86,.94,.96]+[9,9,9]
            save('steel',steel)
        save(name,color)
        save(name+'_n',normal,q=87)
        if name not in ('grass','bark','wood'):save(name+'_r',rough,1024,84)

if __name__=='__main__':maps()

def atlas():
    random.seed(1950)
    result=Image.new('RGBA',(2048,2048))
    im=photo('island_tree_01','leaves_diff','leaves_alpha')
    leaf=[im.crop(box) for box in [(16,20,151,524),(167,20,351,409),(364,26,498,372),(521,46,672,379),(707,16,842,428)]]
    fern=photo('fern_02').crop((726,104,861,920))
    grass=photo('grass_medium_02').crop((362,228,422,744))
    def place(tile,src,x,y,w,h,angle,tint):
        m=src.resize((max(1,int(w)),max(1,int(h))),Image.Resampling.LANCZOS)
        m=Image.fromarray(np.uint8((np.asarray(m)*[*tint,1]).clip(0,255)))
        m=m.rotate(angle,resample=Image.Resampling.BICUBIC,expand=True)
        tile.alpha_composite(m,(round(x-m.width/2),round(y-m.height/2)))
    for i in range(16):
        tile=Image.new('RGBA',(512,512))
        line=ImageDraw.Draw(tile).line
        if i<4:
            for j in range([10,6,4,15][i]):
                X=R(88,424); drift=R(-46,46); p=(X,0)
                h=R(163,440) if j else 462
                for y in range(10,int(h),random.randint(8,17)):
                    x=X+math.sin(.026*y)*drift+R(-11,11)
                    line((*p,x,y),fill=(55,47,29,255),width=int(3.8-y/h*2))
                    p=(x,y)
                    if random.random()<(.75 if i!=2 else .45):
                        l=R(31,67)*(1-y/h*.44)
                        s=R(.45,1.2)+j*.025
                        place(tile,random.choice(leaf),x+R(-33,33),y+8,l*R(.6,1.2),l,R(110,250),(.71*s,.95*s,1.04*s))
        elif i==6:
            # Field grasses spread laterally, avoiding repeated tuft silhouettes.
            for j in range(335):
                x=R(24,488); h=R(80,454)*math.sin(math.pi*x/512)**.81; dx=R(-28,29)
                d=R(.71,1.28)*(1-j/3000)
                c=np.array([106,126,54]) if j%11 else np.array([163,152,99])
                for k in range(10):
                    def point(u): return x+dx*(u*u+.12*u),525-h*u
                    a=k/10
                    color=tuple(int(v*d*(.68+.56*a)) for v in c)+(255,)
                    line((*point(a),*point(a+.1)),fill=color,width=max(1,int(3.7*(1-a))))
        elif i<8:
            for j in range(10 if i==7 else 82):
                a=R(-.98,.98); l=R(136,448)
                if i==7:l=R(220,455)
                a*=min(1,235/l); x=256+R(-49,49)-math.sin(a)*l/2; y=515-math.cos(a)*l/2
                d=R(.53,1.23)
                color=([.89*d,1.09*d,1.14*d] if i==7 else [1.1*d,.97*d,.91*d] if i==5 else [.7*d,.94*d,.6*d])
                place(tile,fern if i==7 else grass,x,y,R(62,99) if i==7 else R(6,13),l,math.degrees(a),color)
            a=np.float32(tile)
            a[:,:,:3]*=np.interp(np.arange(512),[0,250,512],[1.21,1.15,.63])[:,None,None]
            tile=Image.fromarray(np.uint8(a.clip(0,255)))
        elif i<12:
            for j in range(22 if i==10 else 40):
                a=R(0,math.tau);l=R(95,202)
                dx,dy=math.cos(a),math.sin(a)
                x,y=256+l*dx,256+l*dy
                line((256,256,x,y),fill=(60,47,36),width=2)
                for _ in range(12):
                    r=R(.44,1);s=(.28+r*.98)*R(.68,1.4)
                    place(tile,random.choice(leaf),256+dx*l*r+R(-30,30),256+dy*l*r+R(-30,30),R(17,37),R(24,49),R(0,360),(.93*s,1.05*s,.95*s))
        elif i<14:
            place(tile,leaf[i-12],256,256,420,476,160,(.74,1.,1.18))
        else:
            for _ in range(36):
                d=R(.55,1.46)
                place(tile,random.choice(leaf),R(40,469),R(40,469),R(25,51),R(40,73),R(0,360),(1.28*d,.76*d,.54*d))
        # Protect the cutout at mip levels.
        a=np.asarray(tile).copy()
        if i==6:
            # Fade the roots unevenly at each end. This also suppresses
            # straight edges as the GPU generates the distant mip chain.
            taper=np.sin(np.pi*np.arange(512)/512)**.73
            a[:,:,3]=np.uint8(a[:,:,3]*taper[None,:])
        a[:6,:,3]=a[-6:,:,3]=a[:,:6,3]=a[:,-6:,3]=0
        a[a[:,:,3]<20,:3]=[65,77,35]
        result.paste(Image.fromarray(a),(i%4*512,i//4*512))
    result.save(out/'hedgerow.webp',quality=92,method=4,exact=True)
if __name__=='__main__':atlas()
