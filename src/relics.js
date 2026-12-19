import * as T from 'three'
import {detailField} from './nature.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// The abandoned galleries were installed after the concrete was poured.
// All hardware fits above the playable envelope of the permanent bays.
const Y=new T.Vector3(0,1,0)
const V=(...p)=>new T.Vector3(...p)
function gallery(nature,variant){
  const g=new T.Group(),parts=new Map()
  const metal=nature.rust.clone()
  metal.color.set(0xb4aca0);metal.roughness=.81
  const dark=nature.steel.clone()
  dark.color.set(0x7f827a);dark.metalness=.37
  const glass=new T.MeshStandardMaterial({metalness:.7,color:0x202d2b,roughness:.31,envMapIntensity:1.35})
  const light=new T.MeshBasicMaterial({color:0xffcf86})
  const stone=nature.concrete.clone();stone.color.set(0x898779)
  function add(m,b){
    if(!parts.has(m))parts.set(m,[])
    parts.get(m).push(b)
  }
  function box(m,x,y,z,w,h,d,rz=0,rx=0){
    const b=new T.BoxGeometry(w,h,d)
    const uv=b.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*(i<8?d:w)+y,uv.getY(i)*(i>=8&&i<16?d:h)+x)
    add(m,b.rotateZ(rz).rotateX(rx).translate(x,y,z))
  }
  function strut(m,start,end,r){
    const a=V(...start),b=V(...end),dir=b.clone().sub(a)
    const geo=new T.CylinderGeometry(r,r,dir.length(),8)
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y,dir.normalize()))
    add(m,geo.translate(...a.lerp(b,.5)))
  }
  function cable(points,r){
    const curve=new T.CatmullRomCurve3(points.map(p=>V(...p)))
    add(dark,new T.TubeGeometry(curve,17,r,5,false))
  }
  if(variant===0){
    // Blind observation post with louvred sill and two corroded outriggers.
    box(stone,0,1.04,.56,5.16,2.41,1.41)
    box(metal,0,1.18,1.29,4.9,1.37,.19)
    box(glass,0,1.18,1.4,4.68,.99,.05)
    for(let i=-3;i<=3;i++)box(dark,i*.72,1.18,1.45,.049,1.13,.1)
    for(const s of [-1,1]){
      box(metal,2.48*s,1.12,1.32,.24,2.43,.3)
      box(metal,1.97*s,-.31,1.13,.16,.28,2.28)
      strut(metal,[1.97*s,-1.74,.04],[1.97*s,-.37,1.84],.107)
      box(dark,1.97*s,-1.74,.055,.33,.42,.11)
      for(let j=0;j<3;j++)box(dark,s*1.01,.19+j*.085,1.33,1.72,.046,.09)
    }
    box(metal,0,2.28,.82,5.47,.13,1.96)
    box(dark,0,1.9,1.57,2.2,.17,.3)
    box(light,-.42,1.86,1.73,1.06,.06,.013)
    box(light,.29,1.86,1.73,.22,.06,.013)
    box(dark,0,-.09,1.15,5.9,.19,2.32)
    for(let j=-3;j<=3;j++)box(metal,j*.94,.41,2.31,.042,1,.044)
    for(const y of [.4,.9])strut(metal,[-2.86,y,2.31],[2.86,y,2.31],.033)
    cable([[-2,.1,1.92],[-.9,-1,1.77],[1,-1.39,1.48],[2,-.25,1.67]],.038)
    cable([[-1.8,.1,1.91],[-.32,-1.3,1.55],[.56,-2.71,1.39],[.38,-2.91,1.19]],.019)
  }else if(variant===1){
    // Torn end of a maintenance catwalk. Bent handrail and snapped return.
    for(let s of [-1,1]){
      box(metal,0,.04+s*.07,1.02,7.3,.14,1.96)
      box(dark,0,.04+s*.07,2.03,7.31,.067,.11)
      for(const y of [.53,1.15]){
        strut(metal,[s*3.54,y,1.99],[s*.91,y,1.99],.031)
        strut(metal,[s*.91,y,1.99],[s*.28,y-.27,2.15],.031)
      }
      for(let i=0;i<4;i++)box(dark,s*(.91+i*.86),.61,1.99,.042,1.08,.047)
      strut(metal,[2.4*s,-1.62,0],[2.4*s,-.08,1.91],.076)
      cable([[s*.69,0,1.72],[s*.42,-1.15,2.16],[s*.75,-2.62,1.82]],.024)
    }
    box(stone,1.4,1.5,.06,3.02,3.34,.34)
    box(dark,1.4,1.5,.27,2.04,2.84,.09)
    for(let j=0;j<12;j++)box(metal,1.4,.38+j*.215,.34,1.95,.154,.102)
    for(const s of [-1,1])strut(metal,[-2.45+s*.32,-3.66,.34],[-2.45+s*.32,4.8,.34],.038)
    for(let j=0;j<23;j++)if(j!==4)strut(metal,[-2.77,-3.49+j*.36,.34],[-2.13,-3.49+j*.36,.34],.021)
  }else{
    // A manifold of cooling pipes and sagging instrument lines.
    for(let j=0;j<4;j++){
      const y=j*.41
      strut(j%2?metal:dark,[-6.99,y,.23],[6.99,y,.23],.155)
      for(let i=-2;i<=2;i++){
        const x=i*2.75
        strut(metal,[x-.12,y,.23],[x+.12,y,.23],.206)
        strut(dark,[x-.024,y,.23],[x+.024,y,.23],.219)
      }
    }
    for(let i=-2;i<=2;i++)box(metal,2.75*i,.59,.47,.18,2.21,.1)
    for(let i=0;i<5;i++)cable([[-5.5,.4,.36],[-3,-1.8-i*.093,.86],[.02,-1.8-i*.23,.91],[2.75,.42,.38],[4.12,-.79,.51],[5.5,0,.34]],.017+i*.006)
  }
  for(const [m,list] of parts){
    const o=new T.Mesh(mergeGeometries(list),m)
    o.receiveShadow=o.castShadow=true
    g.add(o)
  }
  return g
}
export function createRelics(scene,maze,nature,quality,camera){
  const templates=[0,1,2].map(i=>gallery(nature,i))
  const field=detailField(scene,camera)
  const sites=[[],[],[]]
  function mount(index,x,y,z,angle){
    const center=V(x,y,z)
    const forward=V(Math.sin(angle),0,Math.cos(angle))
    const transform=new T.Matrix4().makeRotationY(angle).setPosition(center)
    sites[index].push({center,forward,transform})
  }
  for(const w of maze.walls){
    if(w.moving||w.w<12||Math.max(Math.abs(w.x),Math.abs(w.z))<maze.radius+1)continue
    const isEntry=w.band===-1 && w.w>23
    if(isEntry){
      const a=w.angle
      const sign=w.x*Math.sin(a)+w.z*Math.cos(a)<0?1:-1
      const facing=sign>0?a:a+Math.PI
      const distance=w.d*.5-.03
      mount(sign>0?0:2,w.x+distance*Math.sin(facing),sign>0?6.45:5.11,w.z+distance*Math.cos(facing),facing)
      continue
    }
    const code=Math.abs(Math.imul(73,w.x)+Math.imul(93,w.z)+w.h*113)
    if(code%7>1 || w.outer)continue
    const angle=w.angle+(code%2?0:Math.PI)
    const x=w.x+w.d*.49*Math.sin(angle),z=w.z+w.d*.49*Math.cos(angle)
    if(Math.max(Math.abs(x),Math.abs(z))>maze.bounds.maxX)continue
    if(maze.staticClear){
      const p={x:x+Math.sin(angle)*1.24,z:z+Math.cos(angle)*1.24}
      if(!maze.staticClear(p,p,.23))continue
    }
    const kind=Math.floor(code/41)%(w.w>=14?3:2)
    mount(kind,x,7+(code%59)*.14,z,angle)
  }
  const names=['Observation gallery','Broken gantry','Coolant return']
  templates.forEach((g,i)=>{
    for(const part of g.children){
      part.name=names[i]
      field.add(part,sites[i],[46,58,72,88][quality],{maxY:58})
    }
  })
  field.update()
  return {update:field.update}
}
