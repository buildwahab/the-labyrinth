import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3} from 'three';
import {createAvatar} from '../src/survival.js';

// Exercise the shipped rig. Only browser image decoding is stubbed in Node.
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const bytes=await readFile(new URL('../assets/surveyor.glb',import.meta.url));
GLTFLoader.prototype.loadAsync=function(){
  return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
};
const {root,update,action}=await createAvatar();
const bones={};
let lens;
root.traverse(o=>{
  if(o.isBone)bones[o.name]=o;
  if(/lens/i.test(o.material?.name))lens=o.material;
});
assert.equal(Object.keys(bones).length,16);
assert(lens);
const p={x:0,y:0,z:0,yaw:0,pitch:0,grounded:true,speed:0,vy:0};
const s={torch:false,elapsed:0};
const dt=1/60;
const frame=()=>{
  p.z-=p.speed*dt;
  s.elapsed+=dt;
  update(dt,p,s);
  root.updateMatrixWorld(true);
  for(const joint of Object.values(bones)) assert(joint.matrixWorld.elements.every(Number.isFinite));
};
const frames=n=>{for(let i=0;i<n;i++)frame()};
const ankle=key=>bones['foot'+key].getWorldPosition(new Vector3()).y;
frames(60);
assert(Math.abs(ankle('A')-.092)<.005);
for(const [speed,crouched] of [[1.58,true],[3.75,false],[7.15,false]]){
  Object.assign(p,{speed,crouched});
  frames(60);
  const heights=[];
  for(let i=0;i<120;i++){
    frame();
    heights.push(ankle('A'),ankle('B'));
  }
  assert(Math.min(...heights)>.08);
  assert(Math.min(...heights)<.11);
  assert(Math.max(...heights)>.18);
  assert.equal(bones.hips.position.y<.7,crouched);
}
Object.assign(p,{speed:0,grounded:false,vy:4});
frames(10);
assert(ankle('A')>.145);
Object.assign(p,{grounded:true,vy:0,climbing:true});
frames(12);
assert(bones.armA.rotation.x<-1.5);
frames(34);
p.climbing=false;
frames(60);
s.torch=true;
action('KeyF',s);
frames(24);
assert(lens.emissive.r>4);
action('KeyQ',s);
frames(9);
assert(bones.armB.rotation.x>.55);
frames(10);
assert(bones.armB.rotation.x<-1.35);
action('KeyE',s);
frames(14);
assert(bones.armB.rotation.x<-1.1);
action('KeyX',s);
frames(24);
assert(bones.hips.position.y<.7);
console.log('Surveyor GLB · 16 joints, locomotion, climbing, jump, gestures and flashlight passed');
