import * as T from 'three'
import {streamWalls} from './wallStream.js'

const PI=Math.PI
// All modules are in metres, with +Z as the front of a façade.
function transform(x=0,z=0,angle=0){
  const c=Math.cos(angle),s=Math.sin(angle)
  return {x,z,c,s,angle,
    local(u,v,a=0){return transform(x+c*u+s*v,z+c*v-s*u,angle+a)}
  }
}
async function loadFoundry(){
  const response=await fetch('./assets/foundry.bin')
  if(!response.ok) throw new Error('Missing foundry kit')
  const buf=await response.arrayBuffer(), view=new DataView(buf)
  const str=(p,n)=>new TextDecoder().decode(new Uint8Array(buf,p,n)).split('\0')[0]
  const parts={}
  for(let p=0;p<buf.byteLength;){
    const id=str(p,16), mat=str(p+16,12), n=view.getUint32(p+28,true)
    ;(parts[id]??=[]).push([mat,new Float32Array(buf,p+32,n*6)])
    p+=32+n*24
  }
  return parts
}

async function soil(){
  const loader=new T.TextureLoader()
  const [map,normalMap,roughnessMap]=await Promise.all(['diff','nor_gl','rough'].map(async id=>{
    const tex=await loader.loadAsync('./assets/trail_'+id+'.jpg')
    tex.wrapS=tex.wrapT=T.RepeatWrapping
    tex.repeat.set(1/2.17,1/2.17)
    tex.anisotropy=4
    return tex
  }))
  map.colorSpace=T.SRGBColorSpace
  return {map,normalMap,roughnessMap,normalScale:new T.Vector2(.81,.81)}
}

function stencil(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fff'
  for(let k=0;k<16;k++){
    const x=k%4*256,y=(k>>2)*256
    ctx.save();ctx.translate(x,y)
    ctx.font='900 178px "Arial", sans-serif';ctx.textAlign='center'
    ctx.fillText(String(k+1).padStart(2,'0'),128,173,228)
    ctx.fillRect(23,191,210,4)
    ctx.font='bold 20px monospace'
    ctx.fillText('S E C T O R  / '+String.fromCharCode(65+k),128,225,213)
    for(let i=0;i<2;i++) ctx.clearRect(72+i*99,0,5,176)
    ctx.clearRect(0,89,246,4)
    ctx.restore()
  }
  let seed=27
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
  for(let j=0;j<43000;j++){
    ctx.clearRect(rnd()*1024,rnd()*1024,1+rnd()*2,rnd()*4)
  }
  const tex=new T.CanvasTexture(canvas)
  tex.anisotropy=4
  return tex
}

let kitAsset, soilAsset
export async function buildArchitecture(scene,maze,nature,quality,camera){
  const [kit,dirt]=await Promise.all([kitAsset??=loadFoundry(),maze.slice?null:(soilAsset??=soil())])
  const base=new T.Group()
  base.name='The Foundry'
  scene.add(base)
  const materials={}
  for(const name of ['concrete','floor','steel','wood','grass']){
    const m=materials[name]=nature[name].clone()
    m.vertexColors=true
  }
  // The mechanisms sit under overhangs. Retain oxidized diffuse response there.
  materials.concrete.userData.mineral=true
  materials.concrete.roughness=.94
  materials.steel.color.multiplyScalar(2.1)
  materials.steel.metalness=.46
  materials.steel.roughness=.82
  const std=props=>new T.MeshStandardMaterial({vertexColors:true,...props})
  materials.shadow=new T.MeshBasicMaterial({color:0x091008,vertexColors:true,transparent:true,depthWrite:false})
  materials.lamp=std({emissive:0xff6106,emissiveIntensity:3})
  materials.paint=std({map:stencil(),transparent:true,depthWrite:false,roughness:.84})
  materials.canvas=std({map:nature.concrete.map,normalMap:nature.concrete.normalMap,
    normalScale:new T.Vector2(.34,.34),roughness:.96,side:T.DoubleSide})
  materials.canvas.color.multiplyScalar(2.68)
  materials.wood.color.multiplyScalar(1.49)
  // Compact radial scattering around the glass lanterns. This shares a
  // single batch per shelter and works at low quality without extra lights.
  materials.halo=new T.MeshBasicMaterial({vertexColors:true,transparent:true,
    side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
  materials.halo.userData.alpha=true
  materials.water=std({metalness:.22,roughness:.096,normalMap:nature.floor.normalMap,
    normalScale:new T.Vector2(.108,.09),transparent:true,depthWrite:false})
  materials.trail=std({...dirt,roughness:.98})
  materials.trail.transparent=true
  materials.trail.depthWrite=false
  for(const key of ['water','trail','shadow'])materials[key].userData.alpha=true
  const foundryColors={iron:0x525758,steel:0xc0cacf,rust:0xbe8060,bronze:0xdca461,safety:0xffb51d,silver:0xffffff,lamp:0xff8507}
  const colors=new Map()
  const color=n=>{
    if(typeof n!=='number')return n
    if(!colors.has(n))colors.set(n,new T.Color(n))
    return colors.get(n)
  }

  let seed=627
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
  const tiles=new Map(), cull=[]
  let target
  function tile(t,detail=false){
    const x=Math.round(t.x/28)*28,z=Math.round(t.z/28)*28
    const key=[x,z,+detail].join('/')
    if(!tiles.has(key)){
      const group=new T.Group()
      base.add(group)
      tiles.set(key,{group,parts:{}})
      cull.push({group,x,z,detail})
    }
    target=tiles.get(key)
  }
  // Material batches are local to spatial tiles so unseen geometry is culled.
  function buffer(mat){
    return target.parts[mat]??={p:[],n:[],uv:[],rgb:[],ix:[],mat}
  }
  function flush(batch){
    for(const b of Object.values(batch.parts)){
      const g=new T.BufferGeometry()
      for(const [key,arr,n] of [['position',b.p,3],['normal',b.n,3],['uv',b.uv,2],['color',b.rgb,materials[b.mat].userData.alpha?4:3]])
        g.setAttribute(key,new T.Float32BufferAttribute(arr,n))
      g.setIndex(b.ix)
      const m=new T.Mesh(g,materials[b.mat])
      m.name='Foundry / '+b.mat
      m.castShadow=['steel','concrete','wood','canvas'].includes(b.mat)
      m.receiveShadow=b.mat!=='shadow'
      m.renderOrder=b.mat==='halo'?4:b.mat==='water'?3:b.mat==='trail'?1:b.mat==='shadow'?2:0
      batch.group.add(m)
    }
    batch.parts={}
  }
  // Quad point order is counterclockwise when viewed from outside.
  function quad(t,key,points,tint,uv=null,fades=null){
    const b=buffer(key), k=b.p.length/3, col=color(tint)
    const [a,d,e]=points, u=d[0]-a[0],v=d[1]-a[1],w=d[2]-a[2],r=e[0]-a[0],s=e[1]-a[1],h=e[2]-a[2]
    let i=v*h-w*s,j=w*r-u*h,l=u*s-v*r
    if(!i&&!j&&!l){
      const f=points[3],x=f[0]-a[0],y=f[1]-a[1],z=f[2]-a[2]
      i=s*z-h*y;j=h*x-r*z;l=r*y-s*x
    }
    const len=Math.hypot(i,j,l)||1
    i/=len;j/=len;l/=len
    for(let f=0;f<4;f++){
      const [x,y,z]=points[f], shade=fades?.[f]??1
      b.p.push(t.x+t.c*x+t.s*z,y,t.z+t.c*z-t.s*x)
      b.n.push(i*t.c+l*t.s,j,l*t.c-i*t.s)
      if(materials[key].userData.alpha) b.rgb.push(col.r,col.g,col.b,shade)
      else b.rgb.push(col.r*shade,col.g*shade,col.b*shade)
      if(uv)b.uv.push(uv[f*2],uv[f*2+1])
      else b.uv.push(Math.abs(i)>.6?z:x,Math.abs(j)>.6?z:y)
    }
    b.ix.push(k,k+1,k+2,k,k+2,k+3)
  }
  function face(t,key,x,y,z,w,h,col,uv=null,shade=null){
    const a=x-w*.5,b=x+w*.5,c=y-h*.5,d=y+h*.5
    quad(t,key,[[a,c,z],[b,c,z],[b,d,z],[a,d,z]],col,uv,shade)
  }
  function flat(t,key,x,y,z,w,d,col,shade=null){
    const a=x-w*.5,b=x+w*.5,c=z-d*.5,e=z+d*.5
    quad(t,key,[[a,y,e],[b,y,e],[b,y,c],[a,y,c]],col,null,shade)
  }
  function box(t,key,x,y,z,w,h,d,col,cap=true){
    const a=x-w*.5,b=x+w*.5,c=y-h*.5,e=y+h*.5,f=z-d*.5,g=z+d*.5
    face(t,key,x,y,g,w,h,col)
    face(t,key,x,y,f,-w,h,col)
    quad(t,key,[[a,c,f],[a,c,g],[a,e,g],[a,e,f]],col)
    quad(t,key,[[b,c,g],[b,c,f],[b,e,f],[b,e,g]],col)
    if(cap){
      flat(t,key,x,e,z,w,d,col)
      flat(t,key,x,c,z,-w,d,col)
    }
  }
  const assemblies=new Map()
  function part(t,id,y=0){
    if(!assemblies.has(id))assemblies.set(id,[])
    const local=new T.Matrix4().makeRotationY(t.angle).setPosition(t.x,y,t.z)
    assemblies.get(id).push({local,wallIndex:target.group.userData.wallIndex})
  }
  function foundryMesh(id){
    const t=transform(),y=0
    const group=new T.Group()
    target={group,parts:{}}
    for(const [mat,verts] of kit[id]){
      const b=buffer(mat==='lamp'?'lamp':'steel')
      const col=color(foundryColors[mat])
      for(let p=0;p<verts.length;p+=6){
        const x=verts[p],a=verts[p+1],z=verts[p+2],i=verts[p+3],j=verts[p+4],l=verts[p+5]
        const ao=Math.min(.98,.45+a*2)
        b.ix.push(b.p.length/3)
        b.p.push(t.x+t.c*x+t.s*z,a+y,t.z+t.c*z-t.s*x)
        b.n.push(i*t.c+l*t.s,j,l*t.c-i*t.s)
        b.uv.push(Math.abs(i)>.6?z:x,Math.abs(j)>.6?z:a)
        b.rgb.push(col.r*ao,col.g*ao,col.b*ao)
      }
    }
    flush(target)
    return group.children
  }

  // Heavy machinery shares one geometry and one draw per finish. A moving
  // drive block inherits the very same transform used by panel collision.
  function installAssemblies(){
    const groups=[]
    for(const [id,sites] of assemblies){
      const meshes=foundryMesh(id).map(template=>{
        const m=new T.InstancedMesh(template.geometry,template.material,sites.length)
        m.name=template.name+' • '+id
        m.castShadow=template.castShadow
        m.receiveShadow=template.receiveShadow
        m.frustumCulled=false
        m.instanceMatrix.setUsage(T.DynamicDrawUsage)
        if(!camera)m.userData.sites=sites
        base.add(m)
        return m
      })
      groups.push({sites,meshes})
    }
    const matrix=new T.Matrix4()
    const reach=[23,32,41,54][quality]
    return ()=>{
      for(const {sites,meshes} of groups){
        let count=0
        for(const site of sites){
          const {local,wallIndex}=site
          const w=maze.walls[wallIndex]
          if(w)matrix.makeRotationY(w.angle).setPosition(w.x,0,w.z).multiply(local)
          else matrix.copy(local)
          if(camera){
            const x=camera.position.x-matrix.elements[12]
            const z=camera.position.z-matrix.elements[14]
            const limit=reach+(site.active?5:0)
            site.active=x*x+z*z<=limit*limit
            if(!site.active)continue
          }
          for(const m of meshes)m.setMatrixAt(count,matrix)
          count++
        }
        for(const m of meshes){
          m.count=count
          m.visible=count>0
          if(!count)continue
          m.instanceMatrix.clearUpdateRanges()
          m.instanceMatrix.addUpdateRange(0,count*16)
          m.instanceMatrix.needsUpdate=true
        }
      }
    }
  }
  function mark(t,x,y,z,w,id,light=false){
    const l=(id%4)/4,r=l+.249,a=.75-(id>>2)/4,b=a+.249
    face(t,'paint',x,y,z,w,w,light?0xd4c59e:0x332d20,[l,a,r,a,r,b,l,b])
  }
  function occlusion(t,w,d,strength=.75){
    // Concentrate most of the falloff within the first few centimetres.
    flat(t,'shadow',0,.018,d*.036,w,d*.072,0xffffff,[strength*.62,strength*.62,strength,strength])
    flat(t,'shadow',0,.018,d*.176,w,d*.208,0xffffff,[strength*.33,strength*.33,strength*.62,strength*.62])
    flat(t,'shadow',0,.018,d*.64,w,d*.72,0xffffff,[0,0,strength*.33,strength*.33])
  }
  function puddle(t,w,d,y=.008){
    const k=rand()*6
    const p=[]
    for(let j=0;j<72;j++){
      const a=j*2*PI/72,r=.77+rand()*.12+.137*Math.sin(a*3+k)+.07*Math.sin(a*7)+.039*Math.sin(a*21)
      p.push([w*r*Math.cos(a),y,d*r*Math.sin(a)])
    }
    for(let j=0;j<p.length;j++){
      const outer=p[j],next=p[(j+1)%p.length]
      const inner=([x,y,z])=>[x*.86,y,z*.86]
      const center=[0,y,0]
      quad(t,'water',[inner(outer),inner(next),next,outer],0x4e5e61,null,[.66,.66,0,0])
      quad(t,'water',[center,inner(next),inner(outer),center],0x4e5e61,null,[.87,.66,.66,.87])
    }
  }
  function debris(t,scale){
    const h=scale*(rand()*.56+.36)
    const p=[],q=[],col=rand()>.5?0xbab9a7:0x8c8f83
    for(let i=0;i<5;i++){
      const a=i*2*PI/5,r=(rand()*.45+.55)*scale
      p.push([r*Math.cos(a),-.018,r*Math.sin(a)*.75])
      q.push([r*Math.cos(a)*.71,h*(.72+.28*rand()),r*Math.sin(a)*.5])
    }
    for(let i=0;i<5;i++)quad(t,'concrete',[p[(i+1)%5],p[i],q[i],q[(i+1)%5]],col,null,[.23,.23,.85,.85])
    quad(t,'concrete',[q[4],q[3],q[2],q[1]],col)
    quad(t,'concrete',[q[1],q[0],q[4],q[4]],col)
  }
  // Recessed cores and panel gaps leave a physical shadow line at seams.
  function shell(t,w,d,h,mobile,id){
    const c=mobile ? .12 : .053
    const nx=Math.max(1,Math.round(w/4.9)),ny=Math.round(h/8)
    const tint=mobile?0xb9ae95:0xffffff
    // Carry the recessed core all the way to the cap. The open 19 mm slot
    // that used to separate the two read as a sliver of sky at grazing angles.
    box(t,'concrete',0,h*.5-.05,0,w-c,h+.1,d-c,0x686b60,false)
    for(let side=0;side<4;side++){
      const u=t.local(0,0,side*PI/2), width=side%2?d:w, front=(side%2?w:d)*.5
      const n=side%2?1:nx
      for(let j=0;j<n;j++){
        const start=width*(j/n-.5)+c*.5,end=width*((j+1)/n-.5)-c*.5
        const off=rand()*15
        for(let k=0;k<ny;k++){
          const y0=k*h/ny+.025,y1=(k+1)*h/ny-.025
          // Break the seven-metre scan repeat at actual construction joints.
          // Albedo, aggregate relief and roughness share this registration.
          const phase=off*.731+k*3.53+side*1.79
          const stain=.957+.044*Math.cos(phase*4.39)
          const yv=k===0?[.27,.32,.98,.98]:k===ny-1?[1,1,.64,.66]:[stain,1,1,stain]
          const shift=rand()*.014-.007
          const u0=start+off+k*1.73,u1=end+off+k*1.73
          const v0=y0+phase,v1=y1+phase
          face(u,'concrete',(start+end)*.5,(y0+y1)*.5,front+shift,end-start,y1-y0,tint,[u0,v0,u1,v0,u1,v1,u0,v1],yv)
          if(k===0 || k===ny-1){
            quad(u,'concrete',[[start-c*.5,y0,front-c*.5],[start,y0,front+shift],[start,y1,front+shift],[start-c*.5,y1,front-c*.5]],tint,null,yv)
            quad(u,'concrete',[[end,y0,front+shift],[end+c*.5,y0,front-c*.5],[end+c*.5,y1,front-c*.5],[end,y1,front+shift]],tint,null,yv)
          }
        }
      }
      occlusion(u.local(0,front),width,1.39)
      if(side%2){
        if(mobile){
          // Edge armour, with the worn chevrons on the moving contact face.
          for(const s of [-1,1]){
            box(u,'steel',s*(width*.5-.23),h*.5,front-.037,.38,h,.12,0x7b644c)
            box(u,'steel',s*(width*.5-.23),h*.5,front+.011,.19,h,.05,0xc0b498)
          }
          for(let i=0;i<12;i++){
            const y=.61+i*.35
            quad(u,'steel',[[-.55,y,front+.023],[.55,y+.29,front+.023],[.55,y+.45,front+.023],[-.55,y+.16,front+.023]],i%2===0?0xe6b55b:0x807049)
          }
        }
        continue
      }
      if(mobile){
        const power=w<6
        for(const s of [-1,1]){
          const x=s*(width*.5-.33)
          box(u,'steel',x,h*.5,front,.56,h+.6,.23,0x53483e)
          box(u,'steel',x,h*.5,front+.11,.273,h+.59,.18,0x998369)
          for(let i=0;i<6;i++)
            box(u,'steel',x,(i+.4)*h/6,front+.18,.674,.57,.19,0xd5ad87)
          for(let i=0;i<8;i++)face(u,'lamp',x,1.2+i*.19,front+.212,.073,.092,0xd99b47)
        }
        for(const y of [.25,3.4,10.66,20.3,h-.5]){
          box(u,'steel',0,y,front,width-.08,.526,.266,0x7e6449)
          box(u,'steel',0,y+.13,front+.106,width-.08,.068,.142,0xada18d)
        }
        if(power){
          box(u,'steel',0,6.9,front,2.29,5.44,.138,0x67564a)
          for(let j=0;j<14;j++){
            const y=4.4+j*.35
            const a=1.031
            quad(u,'steel',[[-a,y+.33,front+.093],[0,y,front+.093],[0,y+.228,front+.093],[-a,y+.558,front+.093]],0xbd9247)
            quad(u,'steel',[[0,y,front+.093],[a,y+.33,front+.093],[a,y+.558,front+.093],[0,y+.228,front+.093]],0xbd9247)
          }
          for(const a of [-1,1])box(u,'steel',a*1.21,6.93,front+.064,.127,5.62,.171,0xe5e0da)
        }
        for(const s of power?[0]:[-1,1]){
          const x=s*width*.275
          // Separate moving carriages are supplied by drives.js.
          for(const a of [-1,1]){
            box(u,'steel',x+a*.72,1.88,front,.12,3,.23,0x998166)
            for(const y of [.78,1.72,2.72]){
              box(u,'steel',x+a*.72,y,front+.14,.24,.135,.09,0xd2d0ce)
              box(u,'steel',x+a*.72,y,front+.213,.055,.069,.092,0x72503a)
            }
          }
        }
      }else if(width>6){
        // Recessed lower waterproof course and corroded form-tie scars.
        box(u,'concrete',0,.104,front-.06,width-.05,.238,.17,0xafaa92)
        for(let j=0;j<n;j++){
          for(const a of [-1,1]){
            const tx=width*((j+.5)/n-.5)+a*width/n*.36
            for(const y of [1.4,3.8,6.2]){
              face(u,'steel',tx,y,front+.012,.067,.067,0x6e5244)
              face(u,'steel',tx,y-.053,front+.012,.033,.081,0x998168)
            }
          }
        }
        box(u,'concrete',-width*.36,13.3,front-.15,.63,26.63,.49,0xbcb7aa)
        box(u,'steel',-width*.36,13.3,front+.081,.09,26.63,.058,0x554135)
      }
    }
    flat(t,'concrete',0,h,0,w,d,0xa5af88)
  }
  function scatter(t,w,d,id){
    for(let side=0;side<4;side+=2){
      const u=t.local(0,0,side*PI/2).local(0,d*.5)
      for(let i=0;i<9+quality*4;i++){
        const x=(rand()-.5)*w,z=.15+rand()**3*1.15
        debris(u.local(x,z,rand()*PI),.04+rand()**4*.26)
      }
      // Worn joints rooted at the wall and fading towards the centre line.
      for(let j=-1;j<2;j++){
        const q=u.local(w/3*j,0)
        flat(q,'shadow',0,.011,2.4,.033,4.8,0xffffff,[0,0,.74,.74])
        flat(q,'shadow',0,.011,2.32,.113,4.64,0xffffff,[0,0,.28,.28])
      }
      if((id+side)%3===1)puddle(u.local((rand()-.5)*w*.5,2.9,rand()*.4),2.7,1.23)
    }
  }
  function solid(t,w,d,h,climbable=false){
    maze.obstacles.push({x:t.x,z:t.z,w,d,h,angle:t.angle,climbable})
  }
  function crates(t,stacked=true){
    part(t,'fieldcase')
    if(stacked)part(t.local(.02,.023,.044),'fieldcase',.721)
    solid(t,1.19,.75,stacked?1.46:.74,stacked)
    occlusion(t.local(0,-.37),1.3,.97,.71)
  }
  function camp(t){
    tile(t)
    const timber=0xc6ac91
    // Pegged timber shelters. The split boards and braces all follow the
    // ridge line. The open side faces the clearing and has no collision wall.
    for(const s of [-1,1]){
      for(const x of [-3.5,0,3.5]){
        const p=t.local(x,s*2.02)
        box(p,'wood',0,1.414,0,.205,2.83,.215,timber)
        box(p,'steel',0,.238,0,.241,.449,.251,0x704934)
        solid(p,.242,.25,2.8)
        for(const d of [-1,1]){
          if(d*x>0)continue
          const u=p.local(0,0,d===1?0:PI)
          const brace=[[.02,1.91,.05],[.86,2.54,.05],[.65,2.54,.05],[.02,2.11,.05]]
          quad(u,'wood',brace,timber)
          quad(u,'wood',brace.map(([x,y])=>[x,y,-.05]).reverse(),timber)
        }
      }
      box(t,'wood',0,2.62,s*2,7.62,.213,.204,timber)
      const u=t.local(0,0,s===1?0:PI)
      const profile=(a,b)=>[[a,2.46,2.68],[b,2.46,2.68],[b,3.87,-.02],[a,3.87,-.02]]
      for(let i=0;i<4;i++){
        const x=[.31,2.08,3.48,3.81][i]
        for(const d of [-1,1]){
          const v=u.local(d*x,0)
          const rail=profile(-.085,.085).map(([x,y,z])=>[x,y-.13,z])
          quad(v,'wood',rail.slice().reverse(),timber)
          for(let j=0;j<2;j++){
            const a=rail[j],b=rail[3-j]
            const p=[a,b,[b[0],b[1]+.132,b[2]],[a[0],a[1]+.132,a[2]]]
            quad(v,'wood',j?p:p.reverse(),timber)
          }
        }
      }
      for(let j=0;j<32;j++){
        const x=j*.25-4
        const board=profile(x,x+.247)
        const variation=rand()*.172
        for(const a of board)if(a[2]>0){a[2]+=variation;a[1]-=variation*.515}
        const tint=[0xbaab98,0xd3c6b3,0xa18e7c,0xcab598][Math.floor(rand()*4)]
        quad(u,'wood',board,tint)
        const lower=board.map(([x,y,z])=>[x,y-.043,z])
        quad(u,'wood',lower.slice().reverse(),tint)
        quad(u,'wood',[lower[0],lower[1],board[1],board[0]],tint)
      }
      for(let i=0;i<11;i++){
        const z=-1.84+i*.35
        box(t,'wood',3.5*s,1.41,z,.074,2.68+rand()*.23,.32,timber)
      }
      solid(t.local(3.5*s,0),.205,4,2.76)
      box(t,'wood',3.5*s,2.79,0,.224,.227,4.83,timber)
      box(t,'wood',3.5*s,3.18,0,.206,1.19,.168,timber)
    }
    box(t,'wood',0,3.73,0,8.17,.216,.244,timber)
    for(let i=0;i<10;i++)
      box(t,'wood',0,.12+i*.263,-2.02,6.94,.239,.084,i%2?timber:0xbaab98)
    solid(t.local(0,-2),7,.159,2.68)
    flat(t,'shadow',0,.027,0,7.16,4.61,0xffffff,[.32,.32,.62,.62])
    crates(t.local(-2.38,-1.29,.098))
    crates(t.local(-1.07,-1.29,-.024),false)
    crates(t.local(-2.43,-.435,-.13),false)
    crates(t.local(2.48,2.91,.29))
    part(t.local(1.2,-1.95),'transformer')
    solid(t.local(1.2,-1.72),.91,.54,1.56)
    for(let i=-3;i<=3;i++){
      const q=t.local(4.64,i*.21,PI*.5)
      box(q,'wood',0,.102,0,2.01+rand()*.43,.147,.204,timber)
      box(q,'wood',0,.27,0,1.99+rand()*.41,.162,.204,timber)
    }
    solid(t.local(4.64,0),1.53,2.34,.35)
    weathered(t)
  }

  // Camp dressing uses a separate stream. Its detail level never changes the
  // seed sequence of the rest of the environment or the physics scene.
  let campSeed=120329
  const roll=()=>((campSeed=Math.imul(1664525,campSeed)+1013904223|0)>>>0)/4294967296
  const hemp=0xb59c71, oak=0xe0b885,iron=0x887565
  function dowel(t,mat,start,end,r,col,sides=5,endRadius=r){
    const a=new T.Vector3(...start),b=new T.Vector3(...end)
    const axis=b.clone().sub(a).normalize()
    const right=axis.clone().cross(Math.abs(axis.y)>.96?new T.Vector3(1,0,0):new T.Vector3(0,1,0)).normalize()
    const up=axis.clone().cross(right).normalize()
    let left0,left1
    for(let i=0;i<=sides;i++){
      const q=i*2*PI/sides
      const radial=right.clone().multiplyScalar(Math.cos(q)).addScaledVector(up,Math.sin(q))
      const p=a.clone().addScaledVector(radial,r).toArray()
      const f=b.clone().addScaledVector(radial,endRadius).toArray()
      if(i)quad(t,mat,[left0,p,f,left1],col)
      left0=p;left1=f
    }
  }
  function wire(t,a,b,slack,r=.014,col=hemp){
    const count=quality>1?13:8
    let prev=a
    for(let i=1;i<=count;i++){
      const f=i/count
      const p=a.map((q,k)=>q*(1-f)+b[k]*f)
      p[1]-=slack*4*f*(1-f)
      dowel(t,'canvas',prev,p,r,col,4)
      prev=p
    }
  }
  function sheet(t,point,tint,n=12,m=6){
    let prev
    for(let i=0;i<=m;i++){
      const row=[]
      for(let j=0;j<=n;j++){
        row.push(point(j/n,i/m))
        if(i&&j)quad(t,'canvas',[prev[j-1],prev[j],row[j],row[j-1]],tint,null,
          [.93,.96,.89,.83])
      }
      prev=row
    }
  }
  function weathered(t){
    // Soil apron under the raised threshold and slatted floor.
    const apron=[[0,.94],[.7,.87],[1,0]]
    for(let i=1;i<apron.length;i++){
      const vertex=(j,q)=>{
        const a=2*PI*j/42,r=apron[q][0]*(.96+Math.sin(a*6)*.046+Math.cos(a*13)*.068)
        return [r*5.89*Math.cos(a),.024,.78+r*4.68*Math.sin(a)]
      }
      for(let j=0;j<42;j++)
        quad(t,'trail',[vertex(j+1,i-1),vertex(j+1,i),vertex(j,i),vertex(j,i-1)],0xc8af95,null,
          [apron[i-1][1],apron[i][1],apron[i][1],apron[i-1][1]])
    }
    for(let i=0;i<19;i++){
      const z=(i-9)*.214
      box(t,'wood',0,.033,z,6.9,.064,.21,[0x8c795f,0xb7a186,0xbba48d][i%3])
    }
    for(const s of [-1,1]){
      box(t,'wood',s*3.37,1.52,-.03,.097,.193,3.94,oak)
      for(const x of [-3.5,0,3.5]){
        const p=t.local(x,s*2.02)
        for(let j=0;j<6;j++)
          box(p,'canvas',0,2.303+j*.037,0,.238+roll()*.013,.032,.252,hemp)
        box(p,'steel',0,1.71,0,.224,.184,.254,iron)
        for(const y of [1.65,1.76])box(p,'steel',0,y,.135,.034,.036,.023,0xe0daca)
      }
      for(const y of [.35,1.38,2.37])box(t,'wood',s*3.556,y,0,.092,.142,4.12,0xbab295)
    }
    // Lean-to over the hand tools. Real cut boards shade the small shutters.
    for(const s of [-1,1]){
      const u=t.local(3.55*s,0,s*PI*.5)
      for(let j=0;j<8;j++)
        box(u,'wood',j*.416-1.44,2.98,.02,.401,Math.max(.08,1.52-.91*Math.abs(j*.416-1.44)),.071,0xa18f78)
      for(const x of [-1.76,1.76])dowel(u,'wood',[x,.35,.094],[-x,2.37,.094],.065,oak,4)
      box(u,'steel',0,1.705,.12,1.38,.93,.089,0x544739)
      for(let j=0;j<7;j++)box(u,'wood',0,1.34+j*.113,.18,1.26,.081,.083,0x928472)
      for(const x of [-.714,.714])box(u,'wood',x,1.69,.154,.12,1.02,.189,oak)
    }
    // A chalked survey board and old day's tally, inside.
    box(t,'wood',2.53,1.624,-1.91,1.57,1.01,.079,oak)
    box(t,'canvas',2.53,1.624,-1.85,1.45,.882,.062,0x3d514a)
    for(let i=0;i<26;i++){
      const x=1.91+i*.045
      if(i%5===4)dowel(t,'canvas',[x-.20,1.994,-1.81],[x,1.835,-1.81],.006,0xffeed4,3)
      else box(t,'canvas',x,1.9,-1.815,.012,.12+roll()*.03,.009,0xf0efdc)
      if(i%3===0)box(t,'canvas',1.97+roll()*1.12,1.34+roll()*.32,-1.815,.164,.023,.011,0xc7beab)
    }
    // Round glass and warm spill with a strong central hot spot and a
    // soft outer falloff. Orient two intersecting lobes along the eaves.
    function glow(origin,ax,ay,amount){
      const rings=[.018,.115,.173,.316,.57,1]
      const weight=[1,.82,.31,.103,.035,0]
      function arc(j,k){
        const a=j*PI/8,h=Math.cos(a)*rings[k],v=Math.sin(a)*rings[k]
        return origin.map((x,i)=>x+h*ax[i]+v*ay[i])
      }
      for(let k=1;k<rings.length;k++)for(let j=0;j<16;j++){
        const w=amount*weight[k-1],u=amount*weight[k]
        quad(t,'halo',[arc(j,k-1),arc(j,k),arc(j+1,k),arc(j+1,k-1)],0xff9538,null,[w,u,u,w])
      }
    }
    // Oil lanterns hanging from the eaves.
    for(const x of [-3.17,.29,3.21]){
      const y=1.86+roll()*.29
      wire(t,[x,2.58,2.215],[x,y+.147,2.215],.013,.012,0x4f4037)
      dowel(t,'lamp',[x,y-.108,2.215],[x,y+.106,2.215],.063,0xffbd45,8)
      glow([x,y,2.303],[.72,0,0],[0,.86,0],.46)
      glow([x,y,2.186],[0,0,.61],[0,.77,0],.21)
      glow([x,.068,1.49],[1.74,0,0],[0,0,1.83],.064)
      glow([x,2.411,2.709],[.71,0,0],[0,.092,0],.112)
      for(const altitude of [-.121,.111])
        dowel(t,'steel',[x,y+altitude,2.215],[x,y+altitude+.021,2.215],.107,0xba9253,12)
      dowel(t,'steel',[x-.11,y+.097,2.215],[x+.11,y+.097,2.215],.015,iron)
      dowel(t,'steel',[x-.11,y-.097,2.215],[x+.11,y-.097,2.215],.015,iron)
      for(const side of [-1,1]){
        dowel(t,'steel',[x,y+side*.084,2.215],[x,y+side*.17,2.215],.117,iron,10,.044)
        dowel(t,'steel',[x+side*.083,y-.101,2.23],[x+side*.083,y+.101,2.23],.012,iron)
      }
    }
    // Hand saw, pick and spade lashed to the stack of planks.
    for(let j=0;j<3;j++){
      const x=3.69+j*.33,z=.87-j*.52
      dowel(t,'wood',[x,.344,z],[3.64,1.75,z+.21],.036,oak,7)
      if(j===0)box(t,'steel',3.7,1.684,z+.21,.125,.127,.491,0xd4bf93)
      if(j===1)box(t,'steel',x-.05,.47,z,.121,.207,.308,0xb0ae9c)
      if(j===2){
        box(t,'steel',3.65,1.51,z+.21,.074,.46,.19,0xc2b39f)
        for(let k=0;k<9;k++)box(t,'steel',3.65,1.315+k*.046,z+.32,.045,.021,.048,iron)
      }
    }
    // Shingled patches, ridge flashings, water stains, ridge lashings.
    for(let side=0;side<2;side++){
      const u=t.local(0,0,side*PI)
      for(let row=0;row<7;row++)for(let j=0;j<20;j++){
        if(roll()<.11)continue
        const l=-3.96+j*.396
        const a=.393*row,b=a+.453+roll()*.069
        const v=(x,z,h)=>[x,3.883-z*.522+h,z]
        quad(u,'wood',[v(l,b,.048),v(l+.386,b,.048),v(l+.386,a,0),v(l,a,0)],
          [0x9e8464,0x87775f,0xcab598,0xb5a686,0x847868][Math.floor(roll()*5)])
      }
      box(u,'wood',0,2.364,2.591,8.09,.197,.156,0xb6a282)
      box(u,'steel',0,2.391,2.705,8.054,.063,.093,iron)
    }
    for(let i=-6;i<=6;i++)
      box(t,'steel',i*.604,3.913,0,.598,.075,.297,i%3===0?0xc2ae8d:iron)
    // Sagging lines and wind-folded drying linen, fixed to the inner posts.
    const linen=[0xd6c9ab,0x8b4732,0x486775,0xccaf83,0x8b957e]
    wire(t,[-3.5,2.294,2.213],[0,2.275,2.213],.31)
    for(let j=0;j<4;j++){
      const x=-3.072+j*.726
      const run=(x+3.5)/3.5
      const y=2.28-1.24*run*(1-run)
      const h=.57+roll()*.43
      sheet(t,(u,v)=>{
        const a=x+(u-.5)*(.553+.05*v)
        return [a,y+(.55-run)*(u-.5)*.359-h*v+.033*Math.cos(u*11+v)*v,2.228+.045*Math.sin(u*18+v)+v*v*.118]
      },linen[(j+(t.x>0?1:0))%5],10,5)
      for(const a of [-1,1])
        box(t,'wood',x+a*.219,y+(.55-run)*a*.154,2.242,.031,.139,.041,oak)
    }
    // Coils, hanging harnesses and an enamel water can.
    for(let j=0;j<3;j++){
      const p=t.local(3.42,.061,2.13+j*.014)
      let prev
      for(let i=0;i<=18;i++){
        const a=2*PI*i/18
        const q=[Math.cos(a)*(.18+.021*j),1.34+Math.sin(a)*(.37+.025*j),0]
        if(prev)dowel(p,'canvas',prev,q,.017,hemp,4)
        prev=q
      }
    }
    for(const x of [-1.32,-1.07,-.81]){
      dowel(t,'steel',[x,.742,-1.29],[x,1.085,-1.29],.091,0xcbaa71,9)
      dowel(t,'steel',[x,1.085,-1.29],[x,1.139,-1.29],.091,iron,9,.036)
      box(t,'steel',x,1.151,-1.29,.073,.037,.073,0xc1b490)
    }
    for(let i=0;i<9;i++){
      const x=-3.36+i*.833
      box(t,'wood',x,.023,2.42+roll()*.053,.796,.04,.51,0xae9a81)
    }
    // Salvaged packs strapped to a side wall.
    for(let j=0;j<3;j++){
      const p=t.local(-3.52,-.81+j*.59,-PI/2)
      box(p,'canvas',0,1.27,.164,.447,.618,.241,linen[2+j])
      box(p,'canvas',0,1.41,.297,.452,.192,.064,0x9c8358)
      for(const s of [-1,1])box(p,'canvas',.124*s,1.28,.338,.047,.64,.041,0x574333)
    }
    if(t.z<0)lookout(t)
    else{
      const x=t.x<0?-2.15:2.37
      dowel(t,'steel',[x,3.49,-.34],[x,5.28,-.34],.129,iron,12)
      dowel(t,'steel',[x,5.16,-.34],[x,5.37,-.34],.246,iron,12,.043)
      for(let j=0;j<3;j++)dowel(t,'steel',[x,4+j*.41,-.34],[x,4.09+j*.41,-.34],.153,0xbfa993,12)
      sheet(t,(u,v)=>[-3.93+u*3.21,3.933-v*1.58+.062*Math.sin(11*u+v),2.962*v],t.x>0?0x704f32:0x3b595a,20,12)
    }
  }
  function lookout(t){
    // Open loft supported by the ridge truss. A mast, signal flag and
    // drying awning distinguish the survey camp from the two storehouses.
    const u=t.local(-1.75,0)
    for(const s of [-1,1]){
      for(const z of [-1.55,1.55]){
        box(u,'wood',s*1.531,4.851,z,.164,3.99,.162,oak)
        box(u,'wood',0,4.03,z,3.62,.18,.177,oak)
        box(u,'wood',0,5.13,z,3.28,.143,.101,oak)
        dowel(u,'wood',[-1.52,4.16,z],[1.52,5.12,z],.061,oak,4)
        dowel(u,'wood',[1.52,4.16,z],[-1.52,5.12,z],.061,oak,4)
        box(u,'steel',s*1.53,4.19,z,.189,.152,.2,iron)
      }
      box(u,'wood',s*1.52,5.1,0,.126,.144,3.17,oak)
      box(u,'wood',s*1.52,6.671,0,.173,.185,3.76,oak)
      wire(u,[s*1.511,6.71,-1.87],[s*1.511,6.71,1.87],.15,.022)
    }
    for(let j=-7;j<=7;j++)box(u,'wood',j*.234,4.158,0,.226,.09,3.722,j%2?oak:0xc09f73)
    for(let j=0;j<4;j++){
      for(const s of [-1,1])box(u,'wood',s*1.521,4.37+j*.182,0,.064,.153,3.05,0xcfb189)
    }
    for(const z of [-1.48,1.48])box(u,'wood',0,6.584,z,3.48,.157,.181,oak)
    sheet(u,(a,b)=>[3.75*(a-.5),6.81-.194*Math.sin(b*PI)+Math.sin(a*PI*4)*.042-.118*a,3.71*(b-.5)],0xb88447,22,16)
    sheet(u,(a,b)=>[3.1*(a-.5),6.61-b*(.34+.065*Math.sin(21*a)),1.469+.054*Math.sin(a*24+b)],0xa36842,18,4)
    dowel(u,'wood',[-1.56,5.26,1.58],[-1.56,8.377,1.58],.057,oak,6,.044)
    sheet(u,(a,b)=>[-1.56-1.7*a,8.29-.845*b-.19*a+.08*Math.sin(a*9+b),1.58+.227*Math.sin(a*10+b)*a],0x9e3526,16,6)
    wire(u,[-1.56,8.249,1.58],[-2.12,2.71,2.08],.41,.013)
    wire(u,[-1.56,8.249,1.58],[2.87,3.79,0],.47,.013)
    for(const x of [-1.22,-.69])dowel(t,'wood',[x,2.344,2.949],[x,4.93,1.835],.041,oak)
    for(let j=0;j<9;j++)box(t,'wood',-.957,2.381+j*.301,2.933-j*.128,.61,.051,.075,oak)
    part(u.local(.73,-.673,.092),'fieldcase',4.21)
    part(u.local(.82,.396,-.162),'fieldcase',4.21)
  }
  function footway(t,ex,ez){
    const a=t.local(.8,2.56)
    const d=Math.hypot(ex-a.x,ez-a.z)
    const p=transform(a.x,a.z,Math.atan2(ex-a.x,ez-a.z))
    tile(p)
    let prev
    const steps=quality>1?87:59
    for(let i=0;i<=steps;i++){
      const f=i/steps,z=d*f
      const center=(1.18*Math.sin(7*f)+.47*Math.sin(17*f))*Math.sin(f*PI)
      const w=.96+.116*Math.sin(.55*z)+.331*roll()
      const q=[-1.41,-.67,-.32,.37,.71,1.57].map((x,j)=>[
        center+w*(x+.164*roll()),.027,z,[0,.58,.96,.976,.55,0][j]*(.63+roll()*.37)
      ])
      if(prev)for(let j=0;j<5;j++){
        const corners=[q[j],q[j+1],prev[j+1],prev[j]]
        quad(p,'trail',corners,0xd4c0a6,null,corners.map(c=>c[3]))
      }
      if(roll()<.57){
        const r=p.local(center+(roll()>.5?-1:1)*w*(.57+roll()*.78),z,roll()*PI)
        for(let j=0;j<3;j++)debris(r.local(roll()*.23,roll()*.25),.043+roll()**3*.127)
      }
      prev=q
    }
  }
  function wetland(){
    const previous=seed
    seed=11897
    for(const [x,z,w,d] of [[-2.23,-26,1.66,.691],[11,-12,3.05,1.16],[7,-11,1.94,1.13],[-13,14,2.89,1.55],[-18.4,-21.5,1.91,.76],[.1,-36,1.64,.491]]){
      const t=transform(x,z,roll()*PI)
      tile(t)
      puddle(t,w,d,.032)
      for(let j=0;j<12;j++){
        const f=roll()*PI*2
        const p=t.local(w*Math.sin(f),d*Math.cos(f),roll()*PI)
        debris(p,.077+roll()**2*.182)
      }
    }
    for(let i=0;i<44;i++){
      const x=(roll()-.5)*85,z=(roll()-.5)*82
      if(Math.abs(x)<3)continue
      const p=transform(x,z,roll()*PI)
      tile(p,true)
      const size=.13+roll()*.27
      for(let j=0;j<quality*2+6;j++)debris(p.local(roll()*.94,roll()*.89,roll()*PI),.053+size*roll()**2)
    }
    seed=previous
  }

  function clearing(){
    const r=maze.radius,origin=transform()
    tile(origin)
    const n=74,step=2*r/n
    const row=(x,z)=>[x,.013,z]
    const tint=(x,z)=>.97+.17*Math.cos(x*.33+Math.sin(z*.17))+.17*Math.sin(z*.57+x*.28)+.16*Math.sin(x*.84+z*.77)
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){
      const x=i*step-r,z=j*step-r
      const corners=[row(x,z+step),row(x+step,z+step),row(x+step,z),row(x,z)]
      quad(origin,'grass',corners,0xe2e4d9,null,corners.map(([x,,z])=>tint(x,z)))
    }
    // Feathered trampled trail. A wet margin and scattered stones lead into
    // the threshold. Keep the geometry clear along the route from spawn.
    const rows=[]
    for(let j=0;j<274;j++){
      const z=26-(26+r)*j/273, center=Math.cos(z*.19)*.97+Math.sin(z*.72)*.34
      const width=.43+(j/273)**3*1.03
      rows.push([-1.95,-1.21,-.49,0,.49,1.21,1.95].map((x,i)=>[
        center+(x+rand()*.41)*width,.021,z,[0,.46,.98,.73,.96,.42,0][i]*Math.min(1,j/11)*(.77+rand()*.32)
      ]))
      if(j===0)continue
      for(let i=0;i<6;i++){
        const a=rows[j-1],b=rows[j],q=[a[i],a[i+1],b[i+1],b[i]]
        quad(origin,'trail',q,0xfdf5e9,null,q.map(v=>v[3]))
      }
      if(rand()<.44)debris(origin.local(center+width*(.4+rand()*1.34)*(rand()>.5?-1:1),z,rand()),rand()*.12)
    }
    camp(transform(-22,-27,.64))
    camp(transform(21,11,-1.78))
    camp(transform(-22,22,2.59))
    for(const [i,p] of (maze.gates||[maze.gate]).entries()){
      const entrance=transform(p.x,p.z,-i*PI*.5)
      portal(entrance,i*2)
      if(i!==0)footway(entrance,0,0)
    }
    const saved=seed
    seed=86821
    footway(transform(-22,-27,.64),-.41,-18)
    footway(transform(21,11,-1.78),.34,6)
    footway(transform(-22,22,2.59),.12,5)
    wetland()
    seed=saved
  }

  function portal(t,id){
    tile(t)
    // Stationary frame supports the suspended double door above a clear run.
    box(t,'concrete',0,33,0,14.4,32,4.56,0xb5aa95)
    box(t,'steel',0,16.91,0,15.8,.73,5.18,0xb59f86)
    for(const s of [-1,1]){
      const p=t.local(6.12*s,2.45)
      box(p,'concrete',0,23,0,2.57,46,2.43,0xaba491)
      box(p,'steel',s*.66,14,1.21,.81,28,.59,0x7d6b55)
      box(p,'steel',0,1.66,1.03,2.67,3.32,1.08,0x8d755f)
      solid(p.local(0,.29),2.67,2.63,46)
      part(p.local(0,1.52),'drive',.32)
      for(let j=0;j<12;j++){
        box(p,'steel',0,3.53+j*2,1.23,2.77,.27,.34,0xaa8b69)
        box(p,'steel',-.86*s,4.4+j*2,1.14,.36,1.78,.23,0x524735)
        if(j<7)box(p,'lamp',-.86*s,4.4+j*2,1.279,.065,1.12,.025,0xd68528)
      }
      box(p,'steel',0,23,1.1,.24,46,.41,0x9e8a77)
      for(const a of [-1,1]){
        const q=t.local(0,0,a>0?0:PI)
        box(q,'concrete',s*6.49,29.74,2.18,1.43,27.12,1.63,0xc4bea6)
        box(q,'steel',s*5.83,21,2.77,.29,8.11,.45,0xc2aa88)
      }
    }
    for(const a of [0,PI]){
      const u=t.local(0,0,a)
      mark(u,0,22.36,2.32,9.7,id)
      for(let j=-5;j<=5;j++)box(u,'steel',j*.71,17.06,2.52,.22,.99,.356,0xc9bca5)
      for(let j=0;j<6;j++)box(u,'steel',0,28.61+j*.28,2.25,9.71,.19,.3,0x645d51)
    }
    solid(t.local(-6,4.03),1.39,1.15,3.15)
    solid(t.local(6,4.03),1.39,1.15,3.15)
  }
  // The refuge appears between the existing concrete piers. Upper service
  // beams rest on the sides of the bay, leaving the walkable floor untouched.
  function vault(t){
    box(t,'concrete',0,8.41,0,14,.79,17,0x847b6e)
    for(const j of [-1,1]){
      box(t,'steel',j*5.98,7.85,0,.26,.62,21,0x695947)
      box(t,'steel',j*5.98,7.53,0,.61,.08,21,0xae9075)
      for(const z of [-6.61,-2.21,2.21,6.61]){
        if(j===1){
          box(t,'steel',0,7.93,z,19,.48,.24,iron)
          box(t,'steel',0,7.72,z,19,.058,.56,0xab9a7d)
        }
        box(t,'steel',j*5.94,7.32,z,.56,.36,.52,0x715a40)
      }
      box(t,'steel',j*2.85,7.79,0,1.24,.52,2.43,iron)
      for(let i=-1;i<=1;i++)box(t,'lamp',j*2.85+i*.26,7.511,0,.106,.037,2.29,0xffb346)
      const shadow=t.local(0,0,j===1?0:PI)
      flat(shadow,'shadow',0,.028,-4.36,13.94,8.72,0xffffff,[.36,.36,0,0])
    }
  }
  const vaults=[]
  if(maze.chambers?.length){
    target={group:new T.Group(),parts:{}}
    vault(transform())
    flush(target)
    for(const part of target.group.children){
      const mesh=new T.InstancedMesh(part.geometry,part.material,maze.chambers.length)
      mesh.name=part.name
      mesh.frustumCulled=false
      mesh.castShadow=part.castShadow
      mesh.receiveShadow=part.receiveShadow
      mesh.renderOrder=part.renderOrder
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      vaults.push(mesh)
      base.add(mesh)
    }
  }
  const roofMatrix=new T.Matrix4()
  function updateVaults(){
    let count=0
    for(const p of maze.chambers||[]){
      roofMatrix.makeRotationY(-p.angle).setPosition(p.x,0,p.z)
      for(const m of vaults)m.setMatrixAt(count,roofMatrix)
      count++
    }
    for(const m of vaults){
      m.count=count
      m.visible=count>0
      if(count)m.instanceMatrix.needsUpdate=true
    }
  }

  // One texture-aligned walking surface. The circle follows the actual
  // perimeter. Its four short extensions are the exit bays.
  target={group:new T.Group(),parts:{}}
  base.add(target.group)
  const origin=transform()
  if(maze.slice){
    flat(origin,'floor',0,0,-23,19,82,0xffffff)
    puddle(transform(-1.37,-1.83,.51),1.43,.75)
  }else{
    const point=i=>[497*Math.cos(i*PI/128),0,497*Math.sin(i*PI/128)]
    for(let i=0;i<256;i++)quad(origin,'floor',[[0,0,0],point(i+1),point(i),[0,0,0]],0xffffff)
    for(let j=0;j<4;j++)flat(transform(0,0,-j*PI*.5),'floor',0,-.007,-505,16,24,0xffffff)
  }
  flush(target)
  if(!maze.slice)clearing()

  // Place a small number of solid cases next to static returns. The scene
  // always registers them so crossing an LOD threshold never changes physics.
  for(let i=0;i<maze.walls.length;i++){
    const w=maze.walls[i]
    if(w.moving||w.outer||w.w<14||w.band<0||i%47!==8)continue
    const edge=transform(w.x,w.z,w.angle+(i%2?PI:0)).local(0,w.d*.5)
    const box=edge.local(-.51,.63,.22),cabinet=edge.local(.75,.25)
    if(!maze.clear(box,box,.44)||!maze.clear(cabinet,cabinet,.21))continue
    tile(edge,true)
    part(edge.local(.75,0),'transformer')
    part(box,'fieldcase',.721)
    part(box,'fieldcase')
    solid(cabinet,.85,.51,1.56)
    solid(box,1.19,.75,1.46,true)
    occlusion(edge,2.43,1.52)
  }
  for(const tile of tiles.values())flush(tile)
  const placeMachinery=installAssemblies()
  // Compile each modular casting just once. All near and distant instances
  // are repacked against the real collision transforms at frame boundaries.
  function template(type,w,d,h){
    if(type==='stamp'){
      target={group:new T.Group(),parts:{}}
      mark(origin,0,0,0,1,w)
      mark(origin.local(0,0,PI),0,0,0,1,w)
      flush(target)
      return [target.group]
    }
    const mobile=type==='gate'||type==='blade'
    const id=type==='long'?1:2
    target={group:new T.Group(),parts:{}}
    shell(origin,w,d,h,mobile,id)
    flush(target)
    const main=target.group
    if(mobile||type==='pier')return [main]
    target={group:new T.Group(),parts:{}}
    scatter(origin,w,d,id)
    flush(target)
    return [main,target.group]
  }
  const stream=streamWalls(base,maze,nature,camera,quality,template)
  // The bay roofs never move. Keep the same silhouettes down long avenues.
  updateVaults()
  function update(){
    placeMachinery()
    stream.update()
    if(camera)for(const {group,x,z,detail} of cull){
      // Entrance lintels, the lawn and settlement are physical landmarks.
      // Three culls their batches against the camera and shadow frusta.
      group.visible=!detail||Math.hypot(x-camera.position.x,z-camera.position.z)<[45,56,68,85][quality]
    }
  }
  update()
  return {update,stats:stream.stats,visible:stream.visible}
}
