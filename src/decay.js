// Surface archaeology. All distances are in metres. The physical maze and its
// collision graph stay authoritative, including when the shutters are moving.
import * as T from 'three'
import {detailField} from './nature.js'
import profiles from '../assets/decay-profiles.js'

const TAU=Math.PI*2
const V=(x,y,z)=>new T.Vector3(x,y,z)
let atlas
class Batch {
  constructor(){this.position=[];this.uv=[];this.color=[];this.index=[]}
  vertex(p,u,v,c,a=1){
    this.position.push(p.x,p.y,p.z)
    this.uv.push(u,v)
    this.color.push(c.r,c.g,c.b,a)
  }
  triangle(a,b,c,color){
    const j=this.position.length/3
    this.vertex(a,a.x+a.z,a.y+.47*a.z,color)
    this.vertex(b,b.x+b.z,b.y+.47*b.z,color)
    this.vertex(c,c.x+c.z,c.y+.47*c.z,color)
    this.index.push(j,j+1,j+2)
  }
  mesh(mat){
    if(!this.index.length)return
    const g=new T.BufferGeometry()
    for(const [key,n] of [['position',3],['color',4],['uv',2]])g.setAttribute(key,new T.Float32BufferAttribute(this[key],n))
    g.setIndex(this.index)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    const obj=new T.Mesh(g,mat)
    obj.receiveShadow=true
    return obj
  }
}
function plane(x,z,a,d,floor=false){
  const c=Math.cos(a),s=Math.sin(a)
  return (u,v,f=0)=>floor ?
    V(x+c*u+s*(d-v),f,z-s*u+c*(d-v)) :
    V(x+c*u+s*(d+f),v,z-s*u+c*(d+f))
}

export async function createDecay(scene,maze,nature,quality=2,camera){
  if(!atlas)atlas=new T.TextureLoader().loadAsync('./assets/decay.webp')
  const map=await atlas
  map.anisotropy=quality<1?2:6
  map.colorSpace=T.SRGBColorSpace
  const damp=new T.MeshLambertMaterial({name:'Mineral wash',map,vertexColors:true,transparent:true,
    alphaTest:.031,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  const stone=nature.concrete.clone()
  stone.name='Exposed aggregate'
  stone.side=T.DoubleSide
  stone.vertexColors=true
  const iron=nature.rust.clone()
  iron.name='Salvage'
  iron.side=T.DoubleSide
  iron.vertexColors=true
  let seed=97103
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
  const range=(a,b)=>a+(b-a)*rand()
  const pick=()=>Math.floor(rand()*4)
  const color=(hex,m=1)=>new T.Color(hex).multiplyScalar(m)
  let paint,block,rust
  // Draw projected decals in the local surface frame. A 5px gutter keeps
  // neighbouring cuts out of the sample footprint at oblique angles.
  function stamp(frame,row,x,y,w,h,depth,opacity,variant=pick(),tint=0xffffff,angle=0){
    const j=paint.position.length/3
    const c=Math.cos(angle),s=Math.sin(angle)
    const a=color(tint)
    const flip=rand()<.5&&row!==1
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      const lx=(u-.5)*w,ly=(v-.5)*h
      paint.vertex(frame(x+c*lx-s*ly,y+s*lx+c*ly,depth),
        (variant+.007+.986*(flip?1-u:u))*.25,(3-row+.007+.986*v)*.25,a,opacity)
    }
    paint.index.push(j,j+1,j+2,j,j+2,j+3)
  }
  function chip(frame,x,y,z,rx,ry,rz,col){
    const ring=[],corners=5
    const top=frame(x+range(-.4,.4)*rx,y+range(-.4,.4)*ry,z+rz)
    const step=rand()*TAU
    for(let j=0;j<corners;j++){
      const t=step+j*TAU/corners
      ring.push(frame(x+Math.cos(t)*rx*range(.6,1.35),y+Math.sin(t)*ry*range(.6,1.35),z))
    }
    for(let j=0;j<corners;j++)block.triangle(ring[j],ring[(j+1)%corners],top,col)
  }
  function bar(a,b,r,c){
    const v=b.clone().sub(a).normalize()
    const s=v.clone().cross(V(.08,.13,1)).normalize()
    const t=v.clone().cross(s)
    const j=rust.position.length/3
    for(let i=0;i<=6;i++){
      const theta=i*TAU/6
      const n=s.clone().multiplyScalar(r*Math.cos(theta)).addScaledVector(t,r*Math.sin(theta))
      rust.vertex(a.clone().add(n),i*.03,0,c)
      rust.vertex(b.clone().add(n),i*.03,a.distanceTo(b),c)
      if(i){
        const o=j+(i-1)*2
        rust.index.push(o,o+2,o+1,o+1,o+2,o+3)
      }
    }
  }
  function breach(surface,x,y,w,h){
    const variant=pick(),profile=profiles[variant]
    stamp(surface,1,x,y,w,h,.026,.89,variant,0xe7e2d8)
    // Match fragmented lips to the cut edge instead of ringing the opening.
    for(const side of [1,2]){
      const dir=side===1?-1:1
      for(let i=1;i<profile.length;i++){
        const a=profile[i-1],b=profile[i]
        if(rand()<.39)continue
        const u=x+a[side]*w*.5,v=y+a[0]*h*.5
        const du=(b[side]-a[side])*w*.5,dv=(b[0]-a[0])*h*.5
        const segments=3+quality
        let toe=surface(u,v,.018),edge=surface(u+dir*.046,v,.039)
        for(let j=1;j<=segments;j++){
          const t=j/segments,dx=u+du*t+range(-.026,.026),dy=v+dv*t
          const nextToe=surface(dx,dy,.014)
          const nextEdge=surface(dx+dir*range(.014,.09),dy,range(.024,.071))
          const shade=color(0xc1b8a7,range(.39,.91))
          block.triangle(toe,nextToe,edge,shade)
          block.triangle(nextToe,nextEdge,edge,shade)
          block.triangle(edge,nextEdge,surface(dx+dir*.13,dy,-.008),color(0xe1d9ca,.8))
          if(rand()<.24)chip(surface,dx,dy,.009,range(.013,.071),range(.019,.058),range(.025,.081),shade)
          edge=nextEdge;toe=nextToe
        }
      }
    }
    // Intersect the actual irregular profile with a straight reinforcing
    // grid, deforming individual rods where the concrete has fallen away.
    const contour=[...profile.map(([v,u])=>[u,v]),...profile.map(([v,,u])=>[u,v]).reverse()]
    for(let d=0;d<2;d++){
      const spacing=range(.18,.25)
      for(let k=-2;k<=2;k++){
        const offset=spacing*k
        const crossing=[]
        for(let i=0;i<contour.length;i++){
          const a=contour[i],b=contour[(i+1)%contour.length]
          if((a[d]<offset)===(b[d]<offset))continue
          const t=(offset-a[d])/(b[d]-a[d])
          crossing.push(a[1-d]+t*(b[1-d]-a[1-d]))
        }
        if(crossing.length<2)continue
        const lo=Math.min(...crossing),hi=Math.max(...crossing)
        if(hi-lo<.24)continue
        const at=(q,height,shift=0)=>surface(
          x+(d===0?offset+shift:q)*w*.5,y+(d===1?offset+shift:q)*h*.5,height)
        const depth=.059+d*.029, radius=d===0 ? .022 : .017
        const shade=color(0xffd5a9,range(1.17,2.1))
        const start=at(lo-.054,-.016)
        const foot=at(lo+.052,depth)
        const joint=at((lo+hi)*.5,depth+range(-.01,.056),range(-.026,.021))
        const head=at(hi-.047,depth)
        bar(start,foot,radius,shade)
        bar(foot,joint,radius,shade)
        if(rand()>.16){
          bar(joint,head,radius,shade)
          bar(head,at(hi+.032,-.027),radius,shade)
        }else{
          bar(joint,at(hi-.12,depth+.139,.083),radius,shade)
        }
      }
    }
  }
  function rubble(floor,x,scale){
    for(let j=0;j<18+quality*4;j++){
      const size=scale*range(.015,.078)*(j<3?2.8:1)
      const u=x+range(-1,1)*scale*1.25
      const v=-range(.19,1.22)*scale
      const shade=color(0xcdc8ac,range(.54,1.16))
      chip(floor,u,v,-.004,size*1.37,size,size*range(.5,1.41),shade)
    }
    stamp(floor,2,x,-.62*scale,3.65*scale,1.25*scale,.024,.77,pick(),0x959379,Math.PI)
  }
  // Each sample uses a local surface frame. Independent instancing of
  // the wash and breaches prevents a recurring crack from always being
  // paired with the same exposed rods.
  const field=detailField(scene,camera)
  const radius=[40,48,62,76][quality]
  function sample(){
    paint=new Batch()
    block=new Batch()
    rust=new Batch()
    return {paint,block,rust,sites:[]}
  }
  const wallPlane=plane(0,0,0,0),floor=plane(0,0,0,0,true)
  function finish(collection,reach,name){
    for(const part of collection){
      for(const [geometry,material] of [[part.block,stone],[part.rust,iron],[part.paint,damp]]){
        const obj=geometry.mesh(material)
        if(!obj)continue
        obj.name=name
        field.add(obj,part.sites,reach,{maxY:61})
      }
    }
  }
  const washes=[],spalls=[],slabs=[]
  for(let i=0;i<8;i++){
    washes.push(sample())
    const runoff=range(2.1,6.8)
    stamp(wallPlane,2,0,runoff*.5,13.98,runoff,.022,range(.52,.89))
    stamp(wallPlane,3,0,38,13.94,12,.022,range(.43,.93))
    for(const offset of [-1,1]){
      const level=range(1.4,4.2)
      stamp(wallPlane,2,offset*3.15,level/2,7,level,.038,range(.48,.86))
    }
    const drop=range(3.4,7.7)
    stamp(wallPlane,3,range(-3,3),7.33-drop/2,range(2.7,6.4),drop,.024,range(.45,.79))
    const cracks=2+i%2
    for(let k=0;k<cracks;k++){
      const w=range(2.5,4.6)
      const h=range(2.33,5.1)
      stamp(wallPlane,0,(k+.5-cracks/2)*14/cracks,
        Math.max(h*.5,range(1.34,4.45)),w,h,.034,range(.64,.96))
    }
    const border=range(.91,2.25)
    stamp(floor,2,0,-border/2,14,border,.031,range(.5,.86),pick(),0xb5ab8e,Math.PI)
    stamp(floor,0,range(-3,3),-range(1.1,3.2),range(2.2,4.8),range(1.3,3.7),.039,range(.45,.84))
    if(i%2===0)rubble(floor,range(-4,4),range(.42,.92))
  }
  for(let i=0;i<4;i++){
    spalls.push(sample())
    const H=range(1.96,3.62)
    breach(wallPlane,0,H*.5+range(.014,.19),range(1.79,3.38),H)
    rubble(floor,0,range(.74,1.24))
    slabs.push(sample())
    for(let j=0;j<3;j++){
      const dx=range(-4.7,4.7),dz=range(-4.7,4.7)
      stamp(floor,0,dx,dz,range(2,6.6),range(2.25,5.8),.034,range(.54,.94),pick(),0xd9d3bb,range(-1.5,1.5))
      if(j===1&&i%2)stamp(floor,1,dx,dz,range(.9,2.25),range(.73,1.45),.046,.68)
    }
  }
  for(const [index,wall] of maze.walls.entries()){
    if(wall.moving)continue
    const {x,z,w,d,h,angle}=wall
    const court=Math.max(Math.abs(x),Math.abs(z))<=maze.radius+16
    for(let side=0;side<4;side++){
      seed=(19743+index*1203973+side*78403)>>>0
      const width=side%2?d:w,front=(side%2?w:d)*.5
      if(width<2)continue
      const a=angle+side*Math.PI/2
      const forward=V(Math.sin(a),0,Math.cos(a)),along=V(forward.z,0,-forward.x)
      const origin=V(x,0,z).addScaledVector(forward,front)
      const pieces=Math.max(1,Math.round(width/14))
      for(let k=0;k<pieces;k++){
        const length=width/pieces
        const center=origin.clone().addScaledVector(along,(k+.5-pieces*.5)*length)
        const transform=new T.Matrix4().makeRotationY(a).scale(V(length/14,h/44,1)).setPosition(center)
        washes[Math.floor(rand()*washes.length)].sites.push({center,transform,forward})
        if(length>6 && (rand()<(court?.28:.155) || (Math.abs(x+7)<.01&&Math.abs(z+56)<1&&side===0))){
          const foot=center.clone().addScaledVector(along,range(-.21,.21)*length)
          const scale=range(.77,1.11)
          const m=new T.Matrix4().makeRotationY(a).scale(V(scale,scale,scale)).setPosition(foot)
          spalls[pick()].sites.push({center:foot,forward,transform:m})
        }
      }
    }
  }
  // Floor cracks follow the navigable cells, including the annular sectors.
  for(const {x,z} of maze.cells){
    seed=(39411019+Math.abs(x*4009+z*2586))>>>0
    if(rand()<.29)continue
    const center=V(x,0,z)
    const transform=new T.Matrix4().makeRotationY(rand()*TAU).setPosition(center)
    slabs[pick()].sites.push({center,transform})
  }
  finish(washes,radius+9,'Runoff')
  finish(spalls,radius,'Exposed reinforcement')
  finish(slabs,radius,'Slab fracture')
  field.update()
  return {update:field.update}
}
