import assert from 'node:assert/strict';
import {createMaze} from '../src/maze.js';
import {createEnemy,createPlayer} from '../src/survival.js';
import * as T from 'three';
const corridor=()=>createMaze('survey','survival',true);
const dt=1/60;
const run=(seconds,step)=>{for(let i=0;i<Math.round(seconds/dt);i++)step(dt,i);};
{
  const m=corridor(),p=createPlayer(m);
  run(1,h=>p.update(h,{forward:1}));
  assert.ok(p.z>1.25&&p.z<1.5);
  p.yaw=Math.PI/2;
  run(1,h=>p.update(h,{forward:1,sprint:true}));
  assert.ok(p.x<-3.5&&p.x>-3.67,'cannot penetrate wall');
  assert.ok(p.stamina<1);
  run(1,h=>p.update(h,{crouch:true}));
  assert.ok(p.eye<1.1 && p.crouched);
  run(.25,h=>p.update(h,{jump:true}));
  assert.ok(!p.grounded && p.y>.75);
  run(1,h=>p.update(h,{jump:true}));
  assert.ok(p.grounded && p.y===0,'holding jump does not auto-repeat');
  const box={x:0,z:0,h:1.5,d:2,w:2,angle:Math.PI/4};
  m.obstacles.push(box);
  Object.assign(p,{x:0,z:0,y:1.5});
  run(1,h=>p.update(h,{}));
  assert.equal(p.y,1.5);
  run(1.25,h=>p.update(h,{forward:1}));
  assert.equal(p.y,0);
  assert.ok(p.x<-3);
  p.hidden=true;
  const x=p.x;
  run(.75,h=>p.update(h,{right:1}));
  assert.equal(p.x,x);
  p.hidden=false;p.underground=true;p.y=-5;
  run(2,h=>p.update(h,{forward:1}));
  assert.ok(p.x<-8&&p.y===-5);
  run(10,h=>p.update(h,{forward:1,sprint:true}));
  assert.ok(p.stamina<.24 && !p.sprinting);
  run(8,h=>p.update(h,{}));
  assert.equal(p.stamina,1);
}
for(const mode of ['survival','nightmare']){
  const m=corridor(), e=createEnemy(m,mode), p=createPlayer(m);
  run(.5,h=>e.update(h,p));
  assert.equal(e.state,'chase');
  let firstCatch=Infinity;
  run(3,(h,i)=>{if(e.update(h,p))firstCatch=Math.min(firstCatch,i*dt);});
  assert.ok(firstCatch<(mode==='nightmare'?1.6:2));
  p.hidden=true;
  run(1,h=>assert.equal(e.update(h,p),false));
  assert.equal(e.state,'search');
  run(8,h=>e.update(h,p));
  assert.equal(e.state,'patrol');
  e.hear({x:1,z:-10},100);
  assert.equal(e.state,'investigate');
  run(4,h=>e.update(h,p));
  assert.equal(e.state,'search');
  assert.ok(Math.hypot(e.x-1,e.z+10)<2);
}
{
  const m=corridor(), e=createEnemy(m,'survival'), p=createPlayer(m);
  p.z=-32;p.hidden=true;
  let top=0,lean=0;
  run(18,h=>{
    assert.equal(e.update(h,p),false);
    top=Math.max(e.y,top);
    lean=Math.max(lean,Math.abs(new T.Vector3(0,1,0).applyQuaternion(e.quaternion).x));
    assert.ok(Math.abs(e.quaternion.length()-1)<1e-6);
  });
  assert.ok(top>6 && lean>.98 && e.y===0,'climbs, banks, descends');
}
{
  const m=corridor(),e=createEnemy(m,'survival'),p=createPlayer(m);
  p.z=-24;
  p.speed=6;
  e.yaw=0;
  e.update(dt,p);
  assert.equal(e.state,'investigate','audible through closed wall');
  run(1,h=>e.update(h,p,true));
  assert.equal(e.state,'investigate','opaque closed wall');
  m.update(6,false);
  run(.5,h=>e.update(h,p,true));
  assert.equal(e.state,'chase','pursues after shutter opens');
  p.underground=true;
  run(5,h=>assert.equal(e.update(h,p),false));
  assert.equal(e.state,'search');
}
console.log('Player traversal, stamina, hearing, sight, pursuit, hiding and wall climbing passed');

// Run the opening run against the rendered level's actual collider set.
// A tiny canvas stub supplies the painted decals, leaving the simulation intact.
{
  const {readFile}=await import('node:fs/promises');
  const {buildArchitecture}=await import('../src/architecture.js');
  const {createNature}=await import('../src/nature.js');
  const {createProps}=await import('../src/props.js');
  const {startRun}=await import('../src/run.js');
  globalThis.fetch=async url=>new Response(await readFile(url));
  T.TextureLoader.prototype.loadAsync=async()=>new T.Texture();
  const ctx={beginPath(){},lineTo(){},moveTo(){},stroke(){},save(){},restore(){},translate(){},fillText(){},fillRect(){},clearRect(){}};
  const elem={getContext:()=>ctx,querySelector:()=>elem};
  globalThis.document={
    createElement:()=>elem,getElementById:()=>elem,querySelector:()=>elem
  };
  const n=await createNature();
  for(const mode of ['normal']){
    console.log('Testing',mode);
    const maze=createMaze('DELTA',mode);
    const scene=new T.Scene();
    const camera=new T.PerspectiveCamera();
    await buildArchitecture(scene,maze,n,2,camera);
    await n.decorate(scene,maze,2,camera);
    const props=createProps(scene,maze,n);
    const events=[];
    const world={maze,props,mode,camera,audio:{play(){}},hands:{action:k=>events.push(k)}};
    const s=startRun(world,()=>{});
    let rattled=false,warning=false;
    run(34,(h,i)=>{
      if(s.ended)return;
      s.tick(h,{forward:s.p.z>-82?1:0,sprint:true});
      assert.equal(s.enemy,null);
      warning ||= !!s.preparing;
      rattled ||= s.shake>.18;
      assert.ok(maze.clear(s.p,s.p,.33));
    });
    assert.ok(!s.ended&&s.enemies.length===0);
    assert.ok(warning&&rattled,'motion warning and localized vibration');
    console.log('Peaceful opening and localized warnings passed');

    // An automated runner uses current pathfinding results as input directions only.
    // Travel, fatigue, all three interactions and the final gate use normal ticks.
    const runner=startRun(world,(reason,s)=>{
      console.log(reason, Math.round(s.elapsed),s.active.size,Math.round(s.p.x),Math.round(s.p.z));
      assert.equal(reason,'Escaped');
      assert.equal(s.active.size,3);
    });
    const goTo=(dest,rad=2.6)=>{
      let path=[], count=0;
      const p=runner.p;
      while(!runner.ended&&Math.hypot(p.x-dest.x,p.z-dest.z)>rad && count++<36000) {
        if(count%60===1)path=maze.path(p,dest);
        while(path.length&&Math.hypot(p.x-path[0].x,p.z-path[0].z)<.6)path.shift();
        const goal=path[0];
        if(goal)p.yaw=Math.atan2(p.x-goal.x,p.z-goal.z);
        runner.tick(1/60,{forward:goal?1:0,sprint:!!goal});
      }
      assert.ok(count<36000);
    };
    runner.p.yaw=Math.PI;
    run(12,h=>runner.tick(h,{forward:1,sprint:true}));
    for(const idx of [1,2,0]){
      const dest=maze.terminals[idx];
      goTo(dest,3.35);
      runner.action('KeyE');
      assert.ok(runner.active.has(idx));
      console.log('Signal',idx+1,'activated at',Math.round(runner.elapsed),'s');
    }
    goTo(maze.exits[0]);
    assert.ok(runner.escaped&&runner.score>5000);
    console.log('Completed full run in',Math.round(runner.elapsed),'s, score',runner.score);

    // Exercise the time-limited refuge, chalk and climbing in isolation.
    const peaceful={...world,mode:'exploration'};
    // Independent fixtures start at each threshold. The actual escape run
    // above starts in the meadow and does not set player coordinates.
    assert.equal(scene.children.filter(o=>o.userData.outlet).length,4);
    for(const [i,goal] of maze.exits.entries()){
      const lock=startRun(peaceful,reason=>assert.equal(reason,'Escaped'));
      const angle=-Math.PI*i/2;
      Object.assign(lock.p,{x:goal.x*482/505,z:goal.z*482/505,yaw:angle});
      run(3,h=>lock.tick(h,{forward:1,sprint:true}));
      assert.ok(!lock.escaped&&Math.hypot(lock.p.x,lock.p.z)<494);
      for(const k of [0,1,2])lock.active.add(k);
      run(6,h=>lock.tick(h,{forward:1,sprint:true}));
      assert.ok(lock.escaped,'airlock '+i+' should admit the player');
    }
    const testPress=startRun(peaceful,()=>assert.fail('unexpected ending in press'));
    const press=maze.walls.find(w=>w.kind==='compress'&&Math.abs(w.pivot.x)<.1&&Math.abs(w.pivot.z+114)<2);
    assert.ok(press);
    run(12,h=>testPress.tick(h));
    Object.assign(testPress.p,press.pivot);
    let peak=0;
    run(24,h=>{
      testPress.tick(h);
      peak=Math.max(peak,testPress.pressure);
      assert.ok(maze.clear(testPress.p,testPress.p,.331),'pressure cannot crush the runner');
    });
    assert.ok(peak>.3,'pressure should be measurable');
    assert.ok(Math.abs(testPress.p.z-press.pivot.z)>6,'cleared the compression zone');
    console.log('Four airlocks and pressure relief passed');
    events.length=0;
    const field=startRun({...world,mode:'exploration'},()=>assert.fail('Peaceful run ended'));
    assert.equal(field.enemy,null);
    assert.equal(field.active.size,0);
    field.action('KeyF');
    field.action('KeyX');
    field.action('KeyQ');
    assert.equal(field.stones,4);
    assert.deepEqual(events,['KeyF','KeyX','KeyQ']);
    field.action('KeyP');
    field.action('KeyM');
    assert.equal(field.survey.visible,true);
    field.action('KeyM');
    assert.equal(field.survey.visible,false);
    field.action('KeyP');
    assert.ok(field.torch&&props.marks.length===1);
    Object.assign(field.p,maze.hides[0]);
    field.action('KeyE');
    assert.ok(field.p.underground&&props.vault.visible);
    run(3,h=>field.tick(h,{forward:1}));
    assert.ok(field.p.y<0&&field.p.z<maze.hides[0].z-5);
    run(22,h=>field.tick(h));
    assert.ok(!field.p.underground&&!props.vault.visible);
    assert.equal(field.p.y,0);
    const box=maze.obstacles.find(o=>o.climbable);
    assert.ok(box);
    Object.assign(field.p,{x:box.x+1,z:box.z});
    field.action('KeyE');
    assert.ok(field.p.climbing);
    run(1,h=>field.tick(h));
    assert.ok(!field.p.climbing&&field.p.grounded&&field.p.y===box.h);
    const night=startRun({...world,scene},reason=>assert.fail('unexpected '+reason));
    assert.equal(props.marks.length,0);
    assert.equal(night.stones,5);
    const dusk=mode==='normal'?1020:600;
    const dawn=mode==='normal'?1320:1020;
    night.elapsed=dusk-5;
    night.p.z=-46;
    night.action('KeyF');
    run(14,h=>night.tick(h));
    assert.ok(night.enemy&&night.cycle.night&&night.health<100);
    assert.ok(night.battery<100);
    const kits=night.meds;
    night.action('KeyG');
    assert.equal(night.meds,kits-1);
    assert.equal(night.health,100);
    night.elapsed=dawn-.1;
    run(60,h=>night.tick(h));
    assert.equal(night.cycle.day,2);
    assert.equal(night.enemy,null);
    assert.equal(night.health,100);
    night.dispose();
    console.log('Exploration, vault, chalk, climbing, restart, injury, healing and dawn withdrawal passed');
  }
}
