import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Prop origins sit in the palm. +X passes out through the thumb side of
// the left fist. Welded collars and bindings share a mesh per surface.
export function createImplements(wrist){
  const {sin,cos,PI}=Math
  let seed=3902
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const tube=(a,b,r,s=r,n=20)=>new T.CylinderGeometry(s,r,b-a,n).rotateZ(-PI/2).translate((a+b)*.5,0,0)
  const mat=(roughness,metalness,cloth=false,wood=false)=>{
    const n=128,data=new Uint8Array(n*n*4)
    for(let i=0;i<n*n;i++){
      const u=i%n,v=Math.floor(i/n)
      const r=cloth?178+31*sin(u*PI/2)*cos(v*PI/2)+38*rand():178+35*rand()+14*sin(v+u*.5)+14*cos(u*PI/8)
      const f=2*PI*u/n,h=2*PI*v/n
      const vein=sin(f*8+sin(h*3)+.55*sin(f*9+h*12))*.56+.44*sin(h*5+cos(f*3+h))
      const wear=rand()*.36+.16*sin(f*21-h*8)+.57*vein
      const grain=sin(f*38+2*sin(h+f*6))+sin(f*19+sin(h*2+f*3))
      const base=wood?r-47+31*grain:cloth?r:r-48+39*vein
      const rust=cloth?0:Math.max(0,wear-.19)
      const byte=t=>Math.min(255,Math.max(14,t))
      data.set([byte(base+52*rust),byte(base-79*rust),byte(base-131*rust),255],i*4)
    }
    for(let j=0;j<55;j++){
      const x=rand()*n|0,y=rand()*n|0
      for(let k=0;k<2+rand()*22;k++){
        const i=((x+(k>>3))%n+(y+k)%n*n)*4
        data[i]=data[i+1]=data[i+2]=j%4?248:97
      }
    }
    const map=new T.DataTexture(data,n,n)
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter
    map.magFilter=T.LinearFilter;map.needsUpdate=true
    return new T.MeshStandardMaterial({vertexColors:true,roughness,metalness,
      map,bumpMap:map,bumpScale:cloth?.00021:.00014})
  }
  const iron=mat(.53,.63),fibre=mat(.83,.036,true),timber=mat(.85,.02,true,true)
  const batches=new Map()
  function part(material,hex,geometry,repeat=1){
    const color=new T.Color(hex)
    const {position:v,uv}=geometry.attributes,c=[]
    for(let i=0;i<v.count;i++){
      const t=(.8+rand()*.37)*(.96+.12*sin(v.getX(i)*117+v.getZ(i)*270))
      c.push(t*color.r,t*color.g,t*color.b)
      uv.setXY(i,uv.getX(i),uv.getY(i)*repeat)
    }
    geometry.setAttribute('color',new T.Float32BufferAttribute(c,3))
    if(!batches.has(material))batches.set(material,[])
    batches.get(material).push(geometry)
  }
  function assemble(name){
    const root=new T.Group()
    for(const [material,parts] of batches){
      const g=mergeGeometries(parts)
      for(const p of parts)p.dispose()
      const mesh=new T.Mesh(g,material)
      mesh.receiveShadow=true
      root.add(mesh)
    }
    batches.clear()
    root.visible=false
    root.name=name
    root.position.set(.002,-.035,-.079)
    wrist.add(root)
    return root
  }
  const steel=0x9da7ac,dark=0x383736,rust=0xa47666,ochre=0xd28223
  function bind(start,count,r,colour=0x544837){
    for(let j=0;j<count;j++){
      const x=start+j*.009
      part(fibre,j%3===0?0x756555:colour,tube(x,x+.012,r,r+.0004,16).rotateZ(.053*sin(2*j)).translate(0,-.053*x*sin(2*j),0))
    }
  }
  // Salvaged length of conduit with wrench flats and a worn annular bore.
  part(iron,0x999797,tube(-.129,.444,.0178),6)
  bind(-.083,17,.0197,0x362f2b)
  for(const x of [-.14,.389]){
    part(iron,dark,tube(x,x+.052,.023))
    part(iron,steel,tube(x+.004,x+.011,.024,.025))
    part(iron,rust,tube(x+.012,x+.043,.029,.029,8))
    part(iron,steel,tube(x+.044,x+.05,.024))
  }
  part(iron,0x100f0e,tube(.444,.4446,.0146))
  for(let j=0;j<8;j++)part(iron,j%2?dark:steel,tube(.351+j*.004,.355+j*.004,.019,.018))
  for(let j=0;j<3;j++)part(fibre,j===2?0x40332b:ochre,tube(.179+j*.021,.196+j*.021,.0183))
  const pipe=assemble('SalvagedPipe')
  // Worked timber and a central ridge on both faces of the riveted point.
  part(timber,0x8c653e,tube(-.167,.493,.019,.0146,14),3)
  bind(-.066,15,.0196)
  bind(.39,6,.0172)
  part(iron,dark,tube(.45,.53,.019,.014))
  for(let j=0;j<3;j++){
    const x=.451+j*.021
    part(iron,j===1?rust:steel,tube(x,x+.009,.0205-j*.0011))
  }
  part(iron,dark,tube(.497,.538,.0161,.017,12))
  for(let k=0;k<4;k++)part(fibre,0x564430,tube(.392+k*.009,.397+k*.009,.0187, .0183,11))
  const blade=new T.BufferGeometry(),v=[],n=[],uv=[]
  for(const [x,w,d] of [[.509,.013,.006],[.55,.031,.008],[.612,.023,.005],[.738,.0004,.0003]]){
    for(let i=0;i<5;i++){
      const a=i*PI*.5
      v.push(x,w*cos(a),d*sin(a));uv.push(i*.25,x*8)
      if(x<.7){const k=v.length/3-1;if(i<4)n.push(k,k+1,k+5,k+5,k+1,k+6)}
    }
  }
  blade.setIndex(n)
  blade.setAttribute('position',new T.Float32BufferAttribute(v,3))
  blade.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  blade.computeVertexNormals()
  blade.rotateX(-.41)
  part(iron,0x949c9f,blade)
  part(iron,steel,tube(.518,.6,.008,.0036,8))
  for(const x of [.55,.578]){
    part(iron,dark,tube(-.009,.009,.0044,.0044,8).rotateY(PI/2).rotateX(-.41).translate(x,0,0))
  }
  const spear=assemble('FieldSpear')
  part(fibre,0xcb3523,tube(-.072,.128,.0178),2)
  part(fibre,0xf6e2c8,tube(.052,.108,.0183))
  for(let i=0;i<7;i++){
    const x=.061+i*.005
    part(fibre,i===0?0xbc2518:dark,tube(x,x+(i===0?.004:.0014),.01854))
  }
  part(iron,dark,tube(-.081,-.064,.019))
  part(iron,steel,tube(.116,.139,.0198))
  part(iron,0x252629,tube(.135,.156,.02,.015))
  const flare=assemble('RescueFlare')
  const core=new T.Mesh(new T.SphereGeometry(.019,12,7),new T.MeshBasicMaterial({color:new T.Color(16,4,1.07)}))
  core.position.x=.163
  flare.add(core)
  const pixels=new Uint8Array(128*128*4)
  for(let i=0;i<128*128;i++){
    const r=Math.hypot((i%128)-64,(i>>7)-64)/64
    const f=Math.max(0,1-r)**2
    pixels.set([255*f,68*f,21*f,255*f],i*4)
  }
  const halo=new T.DataTexture(pixels,128,128)
  halo.magFilter=T.LinearFilter;halo.needsUpdate=true
  const glow=new T.Sprite(new T.SpriteMaterial({map:halo,color:new T.Color(5,.8,.23),
    transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
  glow.position.x=.178
  flare.add(glow)
  const m=new T.Object3D()
  const hot=new T.MeshBasicMaterial({color:new T.Color(9,1.2,.29)})
  const sparks=new T.InstancedMesh(new T.BoxGeometry(.009,.0011,.001),hot,18)
  sparks.frustumCulled=false
  flare.add(sparks)
  function show(item,casting,t){
    pipe.visible=item==='pipe'
    spear.visible=item==='spear'
    flare.visible=casting
    if(casting){
      const warmth=.92+.08*sin(181*t)
      glow.scale.setScalar(.35*warmth)
      core.scale.set(1.95*warmth,.98,.87)
      for(let j=0;j<sparks.count;j++){
        const age=(t*10+j*.2879)%1
        const a=j*9.78
        m.position.set(.168+.124*age,.061*age*sin(a),.07*age*cos(a))
        m.rotation.set(0,-.59*cos(a),.79*sin(a))
        m.scale.setScalar(1.19-age)
        m.updateMatrix()
        sparks.setMatrixAt(j,m.matrix)
      }
      sparks.instanceMatrix.needsUpdate=true
    }
  }
  return {show,pipe,spear,flare}
}
