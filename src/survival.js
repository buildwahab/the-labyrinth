import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const clamp = THREE.MathUtils.clamp;
const damp = THREE.MathUtils.damp;
const dist = (a,b) => Math.hypot(b.x-a.x,b.z-a.z);
const point = ({x,z}) => ({x,z});
const yawTo = (a,b) => Math.atan2(a.x-b.x,a.z-b.z);
const turn = (a,b,d) => a + clamp(Math.atan2(Math.sin(b-a),Math.cos(b-a)),-d,d);

function supportedHeight(maze,p) {
  let ground=0;
  for (const o of maze.nearby?maze.nearby(p,.45):maze.obstacles) {
    const top = (o.y||0)+o.h;
    if (top <= ground || top > p.y+.001) continue;
    const x=p.x-o.x,z=p.z-o.z, c=Math.cos(o.angle||0),s=Math.sin(o.angle||0);
    if (Math.abs(x*c-z*s)<=o.w/2+.19 && Math.abs(z*c+x*s)<=o.d/2+.19) ground=top;
  }
  return ground;
}

export function createPlayer(maze) {
  let vx=0,vz=0, exhausted=false, rest=0, jumpHeld=false, buffer=0, grace=0;
  const longCourse=!!maze.exits;
  const p={
    ...point(maze.spawn), y:0, yaw:0, pitch:0, speed:0, eye:1.63, stamina:1,
    speedScale:1, grounded:true, crouched:false, hidden:false, underground:false,
    climbing:false, vy:0, sprinting:false,
    update(dt,input) {
      p.push=0;
      if (p.hidden || p.climbing) {
        p.stamina=Math.min(1,p.stamina+dt*.16);
        p.vy=vx=vz=p.speed=0;
        p.sprinting=false;
        jumpHeld=input.jump;
        return;
      }
      p.crouched=!!input.crouch;
      p.eye=damp(p.eye,p.crouched?1.06:1.63,13,dt);
      const forward=input.forward||0,right=input.right||0;
      const mag=Math.hypot(forward,right);
      if (p.stamina>(longCourse ? .42 : .24)) exhausted=false;
      p.sprinting=!!input.sprint && !exhausted && mag>.1 && !p.crouched;
      const speed=(p.crouched ? 1.58 : p.sprinting ? 7.15 : 3.75)*clamp(p.speedScale,.4,1)/Math.max(1,mag);
      const cos=Math.cos(p.yaw),sin=Math.sin(p.yaw);
      const accel=p.grounded?18:4.8;
      vx=damp(vx,(right*cos-forward*sin)*speed,accel,dt);
      vz=damp(vz,(-forward*cos-right*sin)*speed,accel,dt);
      buffer=input.jump && !jumpHeld ? .13 : Math.max(0,buffer-dt);
      jumpHeld=input.jump;
      const last=point(p);
      // Small integration steps prevent tunneling past corners on low frame rates.
      const steps=Math.ceil(dt*75);
      for(let i=0;i<steps;i++) {
        const h=dt/steps;
        if (p.underground) {
          p.x+=vx*h;
          p.z+=vz*h;
          p.grounded=true;
          p.vy=0;
          continue;
        }
        grace=p.grounded ? .095 : Math.max(0,grace-h);
        if(buffer>0 && grace>0 && !p.crouched && p.stamina>=.1) {
          p.vy=5.35;
          p.grounded=false;
          grace=buffer=0;
          p.stamina-=.1;
          rest=.85;
        }
        maze.move(p,vx*h,vz*h,.335,p.y+.001);
        const ground=supportedHeight(maze,p);
        p.vy-=15*h;
        p.y+=p.vy*h;
        p.grounded=p.y<=ground;
        if (p.grounded) {p.y=ground; p.vy=0;}
      }
      p.push=Math.hypot(p.x-last.x-vx*dt,p.z-last.z-vz*dt);
      p.speed=dt>0 ? dist(last,p)/dt : 0;
      if(p.sprinting && p.speed>2.4){
        p.stamina=Math.max(0,p.stamina-dt*.115);
        if(p.stamina===0) exhausted=true;
        rest=longCourse ? .56 : 1.1;
      } else if((rest-=dt)<=0) {
        p.stamina=Math.min(1,p.stamina+dt*(p.speed<.25 ? .225 : longCourse ? .19 : .142));
      }
    }
  };
  return p;
}

// Closest point on a long vertical face with its outward normal and tangent.
// Stay clear of corners so the articulated legs have a continuous contact plane.
function climbFace(maze,e) {
  let face=null, best=5.7;
  for (const w of maze.nearby?maze.nearby(e,8):maze.walls){
    if(w.moving||w.h<12||w.kind!=='wall') continue;
    let tx=Math.cos(w.angle||0), tz=-Math.sin(w.angle||0);
    if(w.w<w.d) [tx,tz]=[-tz,tx];
    const x=e.x-w.x,z=e.z-w.z;
    const along=x*tx+z*tz,side=z*tx-x*tz;
    const d=Math.abs(side)-Math.min(w.w,w.d)/2;
    if(d<.15||d>=best||Math.abs(along)>Math.max(w.w,w.d)/2-2.3) continue;
    const nx=-tz*Math.sign(side),nz=tx*Math.sign(side);
    const dest={x:e.x-nx*(d-.065),z:e.z-nz*(d-.065)};
    if(!maze.clear(e,dest,.03)) continue;
    face={...dest,nx,nz};
    best=d;
  }
  return face;
}

const UP=new THREE.Vector3(0,1,0);
const axis=new THREE.Vector3(), forwardAxis=new THREE.Vector3(),sideAxis=new THREE.Vector3();
const orientation=new THREE.Matrix4(), worldRotation=new THREE.Quaternion(), rotation=new THREE.Euler();

export function createEnemy(maze,mode,options={}) {
  const spawn=options.spawn||maze.enemySpawn;
  const multiplier=({easy:.83,quick:.89,story:.95,endless:1.03,normal:1,hard:1.095,nightmare:1.2})[mode]||1;
  const alertness=(({easy:.74,quick:.84,story:.92,endless:1.04,normal:1,hard:1.16,nightmare:1.32})[mode]||1)*(options.vigilance||1);
  const scale=multiplier*(options.pace||1);
  let recall=null, stagger=0, sweep=0, searchOrigin=null, lure=0;
  let repelled=0, blazing=0;
  const role=options.slot||0;
  const hunts=!!options.patrol;
  // A search checks two plausible exits from the last observed position,
  // alternating directions. No access to the hidden player's coordinates.
  function probe(){
    if(!searchOrigin)return;
    for(let i=0;i<7;i++){
      const a=scanYaw+((role+sweep)%2?1:-1)*(.65+i*.7);
      const r=3+((role+sweep+i)%4);
      const post={x:searchOrigin.x-Math.sin(a)*r,z:searchOrigin.z-Math.cos(a)*r};
      if(maze.clear(searchOrigin,post,.98)){
        target=post;
        repath=0;
        path=[];
        return;
      }
    }
  }
  const hard=mode==='nightmare';
  const patrol=options.patrol||(maze.patrol.length?maze.patrol:[spawn]);
  const orbit=!!maze.exits;
  const visitedRelays=new Set();
  let station=null,stationary=0,staleRoute=0;
  let progressAt=point(spawn);
  let target=null, waypoint=0, path=[], revision=-1, repath=0, timer=0;
  let lastSeen=0, soundLock=0, awareness=0;
  let climb=null, climbWait=options.climbWait??6, scanYaw=0, tracking=0;
  const e={
    ...point(spawn),y:0,yaw:options.yaw??yawTo(spawn,maze.spawn),
    get climbing(){return !!climb;},
    get distracted(){return lure>0;},
    get sighted(){return lastSeen<.3 && e.state==='chase';},
    flank:null,
    repel(post,seconds){
      if(recall||repelled>0)return false;
      lure=blazing=awareness=0;
      repelled=seconds;
      station=null;
      stagger=.81;
      tracking=0;
      setState('repelled',post);
      return true;
    },
    flare(post,seconds){
      if(recall||repelled>0)return false;
      blazing=lure=soundLock=seconds;
      awareness=0;
      setState('investigate',post);
      timer=repath=0;
      return true;
    },
    // Sunrise makes every active actor harmless immediately. They still
    // have to turn around, descend, walk home and enter the lift.
    withdraw(post){
      recall=point(post);
      setState('retreat',post);
      repath=staleRoute=0;
    },
    recoil(seconds){stagger=seconds;tracking=0;},
    quaternion:new THREE.Quaternion(),speed:0,state:'patrol',
    // Terminals broadcast their own addresses over the machinery network.
    // The Sentinel learns nothing about the player's subsequent movements.
    relay(stationPoint){
      if(recall||repelled>0||blazing>0)return;
      visitedRelays.add(stationPoint);
      station=point(stationPoint);
      if(e.state!=='chase'){
        setState('investigate',station);
        soundLock=1;
        repath=timer=0;
      }
    },
    hear(p,loudness,impact=true){
      if (recall||repelled>0||blazing>0||(!impact&&lure>0)||dist(e,p)>loudness*alertness) return;
      // Sharp impacts take priority over distant sightings and pack calls.
      // A distinct impact wins over footsteps, unless already in close pursuit.
      if(e.state==='chase' && lastSeen<.7 && target && dist(e,target)<10) return;
      setState('investigate',p);
      timer=repath=0;
      soundLock=impact ? 2.6 : .88;
      if(impact&&hunts)lure=1.9;
      awareness=0;
    },
    update(dt,p,flashlight=false) {
      timer+=dt;
      lastSeen+=dt;
      soundLock-=dt;
      lure-=dt;
      const d=dist(e,p);
      if(recall){
        if(climb)scramble(dt);
        else navigate(dt);
        e.speed=damp(e.speed,tracking,11,dt);
        return false;
      }
      if(repelled>0){
        repelled-=dt;
        if(repelled<=0)setState('patrol',nextPost());
        else if(stagger<=0){
          if(climb)scramble(dt);
          else navigate(dt);
          e.speed=damp(e.speed,tracking,11,dt);
          return false;
        }
      }
      if(stagger>0){
        stagger-=dt;
        e.speed=damp(e.speed,0,16,dt);
        // Pull the toothed mask away after impact. Sweep against the
        // actual wall geometry so recoil cannot cross a shutter.
        const retreat=Math.max(0,Math.min(4.5-d,(stagger-.45)*dt*11))/(d||1);
        maze.move(e,(e.x-p.x)*retreat,(e.z-p.z)*retreat,.96,0);
        return false;
      }
      if(blazing>0){
        blazing-=dt;
        if(climb)scramble(dt);
        else if(dist(e,target)<2.6 && e.state!=='search')setState('search',target);
        else navigate(dt);
        e.speed=damp(e.speed,tracking,11,dt);
        return false;
      }
      const concealed=p.hidden||p.underground;
      const dot=((e.x-p.x)*Math.sin(e.yaw)+(e.z-p.z)*Math.cos(e.yaw))/(d||1);
      const sight=33*alertness*(flashlight?1.3:p.crouched ? .49 : 1);
      const visible=!concealed && (lure<=0||d<5) && d<sight &&
        (d<4 || dot>(e.state==='chase'?-.46:.23) || (flashlight&&d<14)) &&
        maze.clear({x:e.x,z:e.z,y:e.y+1.5},{x:p.x,z:p.z,y:p.y+p.eye},.05);
      const audible=p.speed>.32 && p.grounded && d<(p.crouched?2.7:p.speed>4.45?(options.rover?32:26):11)*alertness;
      awareness=clamp(awareness+dt*(visible?3.1*alertness**2*(flashlight?1.5:1):-1.65),0,1);
      if(visible && (awareness>=1 || e.state==='chase' || d<3)){
        setState('chase',e.flank||p);
        lure=0;
        lastSeen=0;
        soundLock=0;
      } else if (!concealed && audible && soundLock<=0 && e.state!=='chase') {
        setState('investigate',p);
      }
      if(e.state==='chase' && lastSeen>(hard||e.night?5:3.5)) setState('search',target);
      if(e.state==='investigate' && timer>(station?180:14)) setState('search',target);
      if(e.state==='search' && timer>(hard?7.5:5.2)) setState('patrol',null);
      if(hunts&&e.state==='search'&&sweep<2&&timer>1.2+sweep*2.35){
        sweep++;
        probe();
      }
      if(!target) setState('patrol',nextPost());
      if(e.state==='patrol' && (dist(e,target)<1.7||timer>(orbit?280:32)||stationary+dt>7)){
        setState('patrol',nextPost());
        timer=0;
        repath=0;
      } else if((e.state==='investigate'||(e.state==='chase'&&!visible)) && dist(e,target)<1.83){
        setState('search',target);
      }
      if(station&&dist(e,station)<2.5)station=null;
      stationary+=dt;
      if(climb||dist(e,progressAt)>1.55){
        progressAt=point(e);
        stationary=0;
      }
      if(stationary>7){
        if(e.state==='investigate')setState('search',target);
        stationary=0;
      }
      climbWait-=dt;
      const before={x:e.x,y:e.y,z:e.z};
      if(!climb && climbWait<=0 && (e.state==='patrol'||(hunts&&e.state==='search'&&timer>1.5)) && d>9) {
        const face=climbFace(maze,e);
        if(face) {
          climb={...face, progress:0, leaving:false,height:hunts?5.8+(role%3)*1.08:6.2};
          climbWait=17/alertness;
        } else climbWait=.8;
      }
      if(climb) scramble(dt);
      else navigate(dt);
      const speed=dt>0 ? Math.hypot(dist(before,e),e.y-before.y)/dt : 0;
      e.speed=damp(e.speed,speed,14,dt);
      return !concealed && dist(e,p)<(options.patrol?2.92:1.64) && Math.abs(e.y-p.y)<2.25 &&
        maze.clear({x:e.x,z:e.z,y:e.y+1.3},{x:p.x,z:p.z,y:p.y+p.eye},.02);
    }
  };
  e.quaternion.setFromAxisAngle(UP,e.yaw);
  function nextPost(){
    // A search returns to the last disturbance if interrupted by a distraction.
    if(station)return station;
    if(orbit&&visitedRelays.size&&!options.patrol){
      const guards=maze.terminals.filter(t=>!visitedRelays.has(t));
      const posts=guards.length?guards:maze.exitGates;
      if(posts?.length)return posts[waypoint++%posts.length];
    }
    return patrol[waypoint++%patrol.length];
  }
  function setState(state,pos){
    if(e.state!==state){
      if(state==='search'){
        sweep=0;
        searchOrigin=pos&&point(pos);
      }
      e.state=state;
      repath=timer=0;
      scanYaw=e.yaw;
      path=[];
    }
    target=pos && point(pos);
  }
  function navigate(dt){
    const stop=e.state==='search' && dist(e,target)<1.96;
    const direct=(!orbit||dist(e,target)<64) && maze.clear(point(e),target,.97);
    repath-=dt;
    // Distant walls shift continuously. Refresh the long route on a timer
    // and replan immediately when a local shutter obstructs the next link.
    staleRoute-=dt;
    if(!direct && (repath<=0 || (revision!==maze.revision && staleRoute<=0 &&
        (!path[0]||!maze.clear(point(e),path[0],.94))))){
      path=maze.path(point(e),target);
      revision=maze.revision;
      staleRoute=.2;
      // Stagger distant sweeps. A newly blocked step or a chase keeps its immediate response.
      repath=e.state==='chase' ? .31 : orbit&&dist(e,target)>65 ? 3.25 + (e.night ? (role%5)*.017 : 0) : 1.06;
    }
    while(path.length && dist(e,path[0])<.5) path.shift();
    const goal=direct?target:path[0];
    let speed=0;
    if(stop){
      e.yaw=turn(e.yaw,scanYaw+Math.sin(timer*(1.6+role*.08)+role)*1.93,2.6*dt);
    } else if(goal){
      const desired=yawTo(e,goal);
      e.yaw=turn(e.yaw,desired,dt*(e.windup>0?1.8:hard?5.8:4.65));
      const dispatch=orbit&&station&&dist(e,station)>35;
      const base=({repelled:4.5,retreat:5.6,patrol:orbit&&timer>18?3.75:options.rover?3.35:2.12,search:2.9,investigate:dispatch?5.35:4.26,chase:5.45})[e.state];
      speed=base*scale*clamp(Math.cos(e.yaw-desired)*1.6,0,1);
      if(e.state==='chase' && timer<.4) speed*=.56;
      // A distinct acceleration and recovery cycle breaks up long charges
      // while leaving a sustained sprint capable of opening a gap.
      if(e.state==='chase' && options.patrol){
        const pulse=(timer+2.5)%9;
        speed*=pulse<.85?1.075:pulse>7.2 ? .68 : 1;
        if(e.encounter==='escape')speed=Math.min(7.55,speed*1.4);
        if(e.night)speed*=1.045;
        else if(e.encounter==='rover'){
          // Day patrols tire under sustained load but keep tracking.
          // A sprint can open a gap. Stopping in sight still invites a hit.
          speed*=1-.35*THREE.MathUtils.smoothstep(timer,9,14);
          if(e.recovering)speed*=.54;
        }
        if(e.flank)speed*=.85;
        if(e.windup>0)speed*=.64;
      }
    }
    tracking=damp(tracking,speed,speed<.4?20:5,dt);
    // Plant at striking distance instead of sliding into the player
    // and being pushed back out on every simulation tick.
    const stand=direct&&e.sighted&&!e.flank&&options.patrol?2.76:0;
    const step=Math.min(tracking*dt,goal?Math.max(0,dist(e,goal)-stand):0);
    let dx=0,dz=0;
    if(goal && step>0) {
      const factor=step/dist(e,goal);
      dx=(goal.x-e.x)*factor;
      dz=(goal.z-e.z)*factor;
    }
    maze.move(e,dx,dz,.96,0);
    worldRotation.setFromAxisAngle(UP,e.yaw);
    e.quaternion.slerp(worldRotation,1-Math.exp(-dt*16));
  }
  function scramble(dt) {
    const c=climb;
    const distance=dist(e,c);
    if(e.state!=='patrol'&&e.state!=='search') c.leaving=true;
    if(!c.leaving && c.progress===0 && distance>.17){
      const step=Math.min(1,dt*3/distance);
      const heading=yawTo(e,c);
      e.yaw=turn(e.yaw,heading,dt*5);
      maze.move(e,(c.x-e.x)*step,(c.z-e.z)*step,.05,0);
      const d=dist(e,c);
      // Rock up onto the front feet before the head reaches the concrete.
      const rise=1-THREE.MathUtils.smoothstep(d,.18,2.3);
      e.y=1.46*rise;
      e.quaternion.setFromEuler(rotation.set(rise*Math.PI*.5,e.yaw,0,'YXZ'));
      if(Math.abs(d-distance)<.001) c.leaving=true;
      return;
    }
    c.progress+=dt*(c.leaving?-1.02:.49);
    if(c.progress>=1) {c.progress=1; c.leaving=true;}
    if(c.progress<=0) {
      climb=null;
      e.y=0;
      repath=0;
      e.yaw=yawTo(c,{x:c.x+c.nx,z:c.z+c.nz});
      maze.move(e,0,0,.96,0);
      return;
    }
    // Climb, bank around the surface normal and descend head-first.
    e.y=c.leaving?c.progress*c.height:1.46+c.progress*(c.height-1.46);
    const ramp=c.leaving?THREE.MathUtils.smoothstep(c.progress,0,.39):1;
    const t=ramp*Math.PI/2;
    const n=axis.set(c.nx*Math.sin(t),Math.cos(t),c.nz*Math.sin(t));
    const back=forwardAxis.set(c.nx*Math.cos(t),-Math.sin(t),c.nz*Math.cos(t));
    const bank=THREE.MathUtils.smoothstep(c.progress,.7,1)*Math.PI/2;
    back.applyAxisAngle(n,c.leaving?Math.PI-bank:bank);
    sideAxis.crossVectors(n,back);
    orientation.makeBasis(sideAxis,n,back);
    worldRotation.setFromRotationMatrix(orientation);
    e.quaternion.slerp(worldRotation,1-Math.exp(-dt*12));
    const push=c.leaving && c.progress<.39 ? Math.max(0,.903*(1-ramp)-dist(e,c)):0;
    maze.move(e,c.nx*push,c.nz*push,.05,e.y);
    if(dist(e,c)>.4) c.leaving=true;
  }
  return e;
}

// The Surveyor rig faces +Z. All 16 joints have parallel axes in the rest pose.
export async function createAvatar(){
  const {scene:root}=await new GLTFLoader().loadAsync('./assets/surveyor.glb');
  const b={},mix=THREE.MathUtils.lerp,smooth=THREE.MathUtils.smoothstep;
  let lens;
  root.traverse(o=>{
    if(o.isBone) b[o.name]=o;
    if(o.isMesh) {
      o.castShadow=o.receiveShadow=true;
      o.frustumCulled=false;
      o.material.side=/hair|brown/i.test(o.material.name)?THREE.DoubleSide:THREE.FrontSide;
      if(/lens/i.test(o.material.name))lens=o.material;
    }
  });
  let phase=0,time=0,weight=0,run=0,crouch=0,jump=0,climb=0,reach=0,impact=0,aim=0;
  let prev=null,gesture='',age=1,start;
  function action(key,state){
    gesture=key;
    age=0;
    start=state?.elapsed;
  }
  function update(dt,p,state={}) {
    const distance=prev?dist(prev,p):0;
    const moving=distance>.0002&&distance<2;
    const bearing=moving?yawTo(prev,p):p.yaw;
    root.position.set(p.x,p.y,p.z);
    root.rotation.y=prev?turn(root.rotation.y,bearing+Math.PI,dt*13):bearing+Math.PI;
    if(prev&&!prev.grounded&&p.grounded)impact=clamp(-(prev.vy||0)*.18,0,1);
    prev={...point(p),grounded:p.grounded,vy:p.vy};
    const speed=clamp(p.speed,0,7.15);
    const pitch=clamp(p.pitch,-1,1);
    time+=dt;
    age=start!=null&&state.elapsed!=null?state.elapsed-start:age+dt;
    const pulse=(key,end)=>gesture===key?smooth(age,0,.15)*(1-smooth(age,end*.57,end)):0;
    const toss=pulse('KeyQ',.68),touch=pulse('KeyE',.65),mark=pulse('KeyX',.85);
    const release=smooth(age,.15,.32);
    const crouching=p.crouched?1:.92*mark;
    weight=damp(weight,clamp(speed/1.22,0,1),13,dt);
    climb=damp(climb,p.climbing?1:0,19,dt);
    reach=p.climbing?Math.min(1,reach+dt*1.3):0;
    run=damp(run,clamp((speed-3.75)/3.4,0,1),12,dt);
    crouch=damp(crouch,crouching,15,dt);
    jump=damp(jump,p.grounded||p.climbing?0:1,18,dt);
    impact=damp(impact,0,9,dt);
    aim=damp(aim,state.torch?1:0,14,dt);
    if(lens)lens.emissive.setRGB(5*aim,4.5*aim,3.6*aim);
    const walking=weight*(1-jump)*(1-climb);
    // Advance the stride by distance. A linear rearward stance cancels root motion.
    const stride=2.16+1.14*run-.94*crouch;
    const contact=.35-.115*run+.145*crouch;
    phase=(phase+(moving?distance:speed*dt)/stride*(1-jump))%1;
    const angle=(phase-contact*.5)*Math.PI*2;
    const swing=-Math.sin(angle),passing=Math.cos(angle);
    const bob=(.025+.019*run)*walking*Math.cos(2*angle);
    const body=.924-.35*crouch-(.113-.065*crouch+.015*run)*walking+bob-.093*jump-.107*impact-.16*climb;
    b.hips.position.set(.023*walking*passing,body,-.144*crouch);
    b.hips.rotation.set(0,-swing*.07*walking,0);
    const lean=.045+.46*crouch+.11*walking+.17*run+.16*jump+.39*climb+.24*impact+.24*mark;
    const twist=swing*.21*walking+.46*toss*(1-2*release)+.21*touch;
    const winded=1-(p.stamina??1);
    b.spine.rotation.set(lean+(.011+.03*winded)*Math.sin(time*(2.85+winded*2)),twist,.048*walking*passing);
    const look=Math.atan2(Math.sin(p.yaw+Math.PI-root.rotation.y),Math.cos(p.yaw+Math.PI-root.rotation.y));
    b.head.rotation.set(-lean*.83-pitch*.6+.54*mark,clamp(look,-.88,.88)-twist*.73,-.038*walking*passing);
    b.load.rotation.set(.042*walking*Math.sin(2*angle)+.15*impact,-.21*twist,-.045*walking*passing);
    for(const [k,side] of [['A',1],['B',-1]]){
      const t=(phase+(side<0?.5:0))%1;
      const recovery=Math.max(0,(t-contact)/(1-contact));
      const travel=t<contact?.5-t/contact:smooth(recovery,0,1)-.5;
      const lift=Math.sin(Math.PI*recovery);
      const toe=walking*(t<contact?-.14+.42*smooth(t/contact,.15,1):
        mix(.28,-.14,recovery)+(.36+.58*run)*Math.sin(2*Math.PI*recovery)*lift);
      const z=travel*stride*contact*walking+.13*crouch+jump*side*.195;
      const sole=.092+.204*Math.max(0,Math.sin(toe))+.08*Math.max(0,-Math.sin(toe));
      const down=body-sole-(.09+.173*run)*walking*lift**2-jump*(.089+.066*side);
      // 419 mm links, with a 9 mm forward knee offset in the authored bind pose.
      const knee=Math.acos(clamp(Math.hypot(down,z)/.83819,0,1))-.02148;
      const step=smooth(reach,side>0?.05:.26,side>0?.55:.9);
      const thigh=mix(-Math.atan2(z,down)-knee,-.31-1.17*Math.sin(step*Math.PI),climb);
      const shin=mix(2*knee,.61+1.01*Math.sin(step*Math.PI),climb);
      b['thigh'+k].rotation.set(thigh,0,side*(.047*crouch+.13*climb));
      b['shin'+k].rotation.x=shin;
      b['foot'+k].rotation.x=toe-thigh-shin+.28*jump;
      const counter=side*swing*walking;
      let arm=.13*walking+(.57+.26*run)*counter-.36*crouch-.21*jump;
      let elbow=-.19-.4*walking-.72*run-.69*crouch;
      let lateral=.066+.05*walking+.32*jump+.12*crouch;
      if(k==='A'){
        arm=mix(arm,-.54-lean-.41*pitch+.056*counter,aim);
        elbow=mix(elbow,-1.03-.59*pitch,aim);
      }else{
        arm=mix(arm,mix(.83,-1.62,release),toss);
        elbow=mix(elbow,mix(-2.25,-.18,release),toss);
        lateral+=.87*toss*(1-.69*release);
        arm=mix(arm,-1.24-lean,touch);
        elbow=mix(elbow,-.4,touch);
        arm=mix(arm,-.97+.24*Math.sin(age*19),mark);
        elbow=mix(elbow,-.58,mark);
      }
      b['arm'+k].rotation.set(mix(arm,-2.34+1.66*step,climb),
        -side*(.12+.16*run)*(k==='A'?1-aim:1),side*(lateral+.13*climb));
      b['fore'+k].rotation.x=mix(elbow,-.32-.71*Math.sin(step*Math.PI),climb);
      b['hand'+k].rotation.x=.065-.064*counter-.24*climb;
    }
  }
  root.rotation.y=Math.PI;
  return {root,update,action};
}
