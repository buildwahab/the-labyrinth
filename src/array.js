import * as T from 'three'

const {sin,cos,PI}=Math
const tau=2*PI
const {smoothstep}=T.MathUtils

// Geometry in world metres. The bridge ties into the existing north apron
// at z = -516. The machine's spindle points back towards the playable maze.
export function createArray(nature={}){
  const root=new T.Group()
  root.name='Intake 09'
  const rotor=new T.Group()
  rotor.position.set(0,22,-576)
  root.add(rotor)
  const materials=new Set(),maps=[]
  const remember=m=>{materials.add(m);return m}
  const metal=(color,roughness=.54,metalness=.61)=>remember(new T.MeshStandardMaterial({color,roughness,metalness}))
  const lit=(color,power)=>remember(new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(power)}))
  const concrete=remember(nature.concrete?.clone()??new T.MeshStandardMaterial())
  const steel=remember(nature.steel?.clone()??new T.MeshStandardMaterial())
  const floor=remember(nature.floor?.clone()??new T.MeshStandardMaterial())
  concrete.color.set(0xb1bcc2).multiplyScalar(1.66)
  steel.color.set(0xc8d2da).multiplyScalar(1.86)
  steel.metalness=.47
  const dark=metal(0x293039,.78,.48)
  const glass=metal(0x18222d,.15,.53)
  const paint=metal(0xba5316,.59,.3)
  const rail=metal(0x728489,.41,.61)
  const amber=lit(0xff7821,6.2),tube=lit(0xb8f6ff,3.61),warning=lit(0xff2805,9)
  const pupil=lit(0xffca72,2)
  const batches=new Map()
  const cube=new T.BoxGeometry()
  const {position,normal,uv}=cube.attributes
  const coord=new T.Vector3(),norm=new T.Vector3(),color=new T.Color()
  let seed=8013453
  const noise=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
  const rot=new T.Euler()
  const unit=new T.Quaternion()
  // A single draw per finish, preserving metric UVs through every rotation.
  function box(mat,x,y,z,w,h,d,ry=0,rz=0,shade=1){
    if(!batches.has(mat))batches.set(mat,{v:[],n:[],uv:[],c:[],i:[]})
    const b=batches.get(mat),offset=b.v.length/3
    unit.setFromEuler(rot.set(0,ry,rz,'YXZ'))
    color.setScalar(shade)
    for(let i=0;i<position.count;i++){
      const px=position.getX(i),py=position.getY(i),pz=position.getZ(i)
      coord.set(px*w,py*h,pz*d).applyQuaternion(unit)
      norm.fromBufferAttribute(normal,i).applyQuaternion(unit)
      b.v.push(x+coord.x,y+coord.y,z+coord.z)
      b.n.push(norm.x,norm.y,norm.z)
      const a=i>>2
      b.uv.push(uv.getX(i)*(a<2?d:w)+x*.163,uv.getY(i)*(a===2||a===3?d:h)+z*.044)
      const gain=mat.isMeshBasicMaterial?1:.90+.20*py
      b.c.push(color.r*gain,color.g*gain,color.b*gain)
    }
    for(const j of cube.index.array)b.i.push(offset+j)
  }
  function add(parent,geometry,material,x,y,z){
    const mesh=new T.Mesh(geometry,material)
    mesh.position.set(x,y,z)
    mesh.castShadow=mesh.receiveShadow=!material.isMeshBasicMaterial&&!material.transparent
    parent.add(mesh)
    return mesh
  }
  function flush(parent){
    for(const [mat,b] of batches){
      const g=new T.BufferGeometry()
      for(const [key,data,width] of [['position',b.v,3],['normal',b.n,3],['color',b.c,3],['uv',b.uv,2]])
        g.setAttribute(key,new T.Float32BufferAttribute(data,width))
      g.setIndex(b.i)
      mat.vertexColors=true
      add(parent,g,mat,0,0,0)
    }
    batches.clear()
  }
  // Rollers, alternating turbine vanes and the radial registration bar.
  for(let i=0;i<54;i++){
    const a=i*tau/54
    box(steel,6.87*cos(a),6.87*sin(a),0,8.25,.9,.62,0,a+.335,.54+noise()*.35)
    box(rail,9.64*cos(a),9.64*sin(a),.37,1.96,.13,.13,0,a+.145)
    if(i%9===0)box(amber,8*cos(a),8*sin(a),.39,1.19,.128,.06,0,a+.3)
  }
  flush(rotor)
  // Deep spillway with a shallow reflective pool on its floor.
  box(dark,0,-20,-567,285,1,128)
  box(steel,0,-6.55,-551,6.3,2,78)
  for(let i=0;i<23;i++){
    const z=-515.5-3*i
    box(floor,0,-.44,z,7.46,.89,2.984,0,0,.63+noise()*.19)
    for(const s of [-1,1]){
      box(steel,s*3.3,-.04,z,.833,.13,2.99)
      box(steel,s*1.97,.011,z,.17,.03,2.99)
      box(paint,s*2.47,.017,z,.145,.012,i%3===2?1.88:2.99)
      box(rail,s*3.4,.55,z,.076,1.11,.08)
      box(dark,s*3.4,.094,z,.248,.18,.22)
      box(steel,s*3.4,-1.15,z,.76,1.57,2.9)
      if(i%2===0){
        box(dark,s*2.78,.051,z,.33,.095,1.24)
        box(tube,s*2.78,.103,z,.105,.022,1.01)
      }
      if(i%4===0&&i>=4){
        box(steel,s*3.65,1.23,z,.28,2.46,.39)
        box(amber,s*3.65,2.43,z,.206,.532,.253)
        box(dark,s*3.65,2.75,z,.267,.14,.37)
        box(concrete,s*3.41,-10,z,1.91,20,3.68)
      }
    }
  }
  for(const s of [-1,1]){
    for(const y of [.39,.71,1.088])box(rail,3.4*s,y,-546,.052,.063,69)
    // Outer watch galleries, repeating experiment bays and space between them.
    for(let j=0;j<8;j++){
      const x=s*(30+16*j),z=-585+Math.min(36,j*6),H=28+noise()*22
      box(concrete,x,H*.5-10,z,15.8,H+20,17.73,0,0,.65+noise()*.52)
      box(steel,x,11,z+9.49,16,5.55,1.8)
      box(glass,x,11.38,z+10.48,15.68,3.56,.5)
      for(let k=-6;k<8;k+=2){
        box(rail,x+k,11.42,z+10.83,.23,3.89,.23)
        box(noise()>.41?tube:steel,x+k-.91,12.5,z+10.79,1.42,.14,.11)
      }
      box(concrete,x,13.96,z+11,16,.82,3.7)
      box(steel,x,8.72,z+11,16,.37,4.13)
      for(let k=-1;k<2;k++){
        box(concrete,x+5.16*k,0,z+10,2.51,17.36,5.9)
        box(steel,x+5.16*k,0,z+13.01,1.65,15.57,.52)
        box(amber,x+5.16*k,4.49,z+13.32,.16,4.46,.09)
      }
      box(concrete,x+6*s,H/2+5.9,z+10,2.39,H-13.27,4)
      box(steel,x+6*s,H/2+6.1,z+12.1,.81,H-15.67,.53)
      for(let k=-3;k<3;k++){
        box(rail,x+k*1.09,H+.81,z+4,.071,1.64,.09)
        if(j>0)box(steel,x+k*1.72,19.6,z+9,.62,6.8,.73)
      }
      box(dark,x,H+1.61,z+4,8,.081,.09)
      box(steel,x-2,H+2.21,z,.58,7,.58)
      box(rail,x-2,H+8,z,.19,11,.19)
      box(warning,x-2,H+13.6,z,.32,.43,.32)
      if(j%2===1)box(concrete,x,H*.5-5,z-33,21,H+70,23)
    }
    // Cantilevered buttresses at the iris housing, with service elevators.
    box(concrete,s*18.4,16.5,-583,7.7,63,24)
    box(steel,s*18.4,15,-570.61,3.47,59,.96)
    box(dark,s*18.4,18,-570.02,2.38,55,.352)
    for(const k of [-1,1]){
      box(rail,s*18.4+k*.95,20,-569.81,.123,53,.3)
      box(amber,s*18.4+k*.61,26,-569.79,.107,16,.172)
      box(concrete,s*18.4+k*2.97,16,-571.82,1.32,58,4.64)
    }
    for(let i=0;i<16;i++)box(steel,s*18.4,i*3.6-12,-569.47,2.56,.21,.35)
    box(steel,s*18.4,44,-569.42,4.98,2.37,3.49)
    box(tube,s*18.4,43.61,-567.61,2.56,.31,.19)
    box(rail,s*18.4,52,-578,.23,12,.23)
    box(warning,s*18.4,58.05,-578,.41,.48,.41)
    // Track lights in the airlock breach frame the closing leaves.
    for(let j=0;j<6;j++){
      const z=-496.7-j*3.19
      box(dark,s*4.26,1.55,z,.44,3.19,.32)
      box(amber,s*4.014,1.43,z,.089,1.99,.182)
      box(paint,s*2.75,.009,z,.114,.013,2.53)
      box(steel,s*4.087,.106,z,1.09,.23,3.15)
    }
  }
  box(concrete,0,8,-589,30.46,67,17.2)
  box(steel,0,21,-580,28,29,1.72,0,0,.76)
  box(glass,0,3.79,-579,17.84,8.5,3.4)
  for(const s of [-1,1]){
    box(steel,s*3.61,3.5,-577,7.12,7.13,.83)
    box(tube,s*6.99,3.43,-576.34,.144,6.23,.11)
    box(amber,s*.49,3.43,-576.34,.166,5.23,.2)
  }
  box(concrete,0,7.31,-577,21,.93,4.42)
  box(tube,0,6.74,-575.24,14.24,.15,.27)
  box(glass,0,38.28,-580,30,3.42,3.61)
  for(let k=-14;k<=14;k+=2){
    box(rail,k,38.29,-578.13,.12,3.5,.28)
    box(tube,k+.77,39.46,-578.06,1.33,.103,.15)
  }
  box(concrete,0,40.35,-578.26,32,1.05,5.21)
  for(let j=0;j<72;j++){
    const a=j*tau/72
    box(steel,12.38*cos(a),22+12.38*sin(a),-576,2.94,1.05,5.91,0,a)
    box(j%6===0?paint:dark,12.44*cos(a),22+12.44*sin(a),-572.88,1.76,.77,.49,0,a)
    box(rail,12.71*cos(a),22+12.71*sin(a),-572.57,.19,.19,.34,0,a)
    box(amber,11.21*cos(a),22+11.21*sin(a),-572.93,.19,.801,.342,0,a)
  }
  flush(root)
  cube.dispose()
  function disk(r,d,z,mat){
    const g=new T.CylinderGeometry(r,r,d,96)
    g.rotateX(PI/2)
    if(mat.vertexColors)g.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1),3))
    return add(root,g,mat,0,22,z)
  }
  disk(11.51,1,-578.21,dark)
  disk(4.6,2.29,-574.93,glass)
  disk(2.71,1,-573.68,dark)
  disk(1.55,.41,-572.7,pupil)
  for(const [r,w,z,mat] of [[13.47,.31,-572.33,rail],[10.97,.29,-574,rail],[4.61,.17,-573.8,rail],[3.54,.088,-573.53,amber],[1.84,.21,-572.58,rail]]){
    const geometry=new T.TorusGeometry(r,w,8,96)
    geometry.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count*3).fill(1),3))
    add(root,geometry,mat,0,22,z)
  }
  if(typeof document!=='undefined'){
    const label=document.createElement('canvas')
    label.width=512;label.height=512
    const c=label.getContext('2d')
    c.fillStyle='#f4e8cf'
    c.font='115px Bebas, sans-serif';c.textAlign='center';c.textBaseline='middle'
    c.fillText('A R R A Y',256,96,445)
    c.fillRect(36,150,440,8)
    c.font='418px Bebas, sans-serif'
    c.fillText('09',256,365,449)
    const map=new T.CanvasTexture(label)
    map.colorSpace=T.SRGBColorSpace
    maps.push(map)
    const decal=remember(new T.MeshStandardMaterial({map,transparent:true,depthWrite:false}))
    add(root,new T.PlaneGeometry(12.4,12.4),decal,29.14,21.6,-576.01)
    const c2=document.createElement('canvas')
    c2.width=c2.height=256
    const g=c2.getContext('2d')
    const gradient=g.createRadialGradient(128,128,0,128,128,128)
    for(const [stop,value] of [[0,1],[.14,.64],[.26,.27],[.52,.087],[1,0]])gradient.addColorStop(stop,'rgba(255,122,34,'+value+')')
    g.fillStyle=gradient;g.fillRect(0,0,256,256)
    const glow=new T.CanvasTexture(c2)
    maps.push(glow)
    const haze=remember(new T.MeshBasicMaterial({map:glow,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
    add(root,new T.PlaneGeometry(23,23),haze,0,22,-571.87)
    pupil.userData.halo=haze
  }
  function update(t){
    const f=smoothstep(t,6.21,9.22)
    rotor.rotation.z=-f*1.03-Math.max(t-9.22,0)*.024
    pupil.color.set(0xff9441).multiplyScalar(.11+f**4*16)
    if(pupil.userData.halo)pupil.userData.halo.opacity=.19+f**4*.81
    warning.color.set(0xff2500).multiplyScalar(.48+9*(.5+.5*cos(t*4.9))**4)
  }
  function dispose(){
    root.removeFromParent()
    root.traverse(o=>o.geometry?.dispose())
    for(const map of maps)map.dispose()
    for(const material of materials)material.dispose()
  }
  return {root,update,dispose}
}
