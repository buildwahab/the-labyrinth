import { Vector3 } from 'three';
import { soundscape } from './soundscape.js';

// Ambience and effects are synthesized. Offline and interactive playback share the
// graph and event timing, including listener movement and the wall reflections.
export function createAudio(offline = false) {
  let ctx, master, bus, noise, hum, started = false, level = .72;
  let elapsed = 0, room, rendered=false;
  const shots=new Map();
  const telemetry = {warning:0,release:0,brake:0,seal:0,joint:0,motors:0,pressureHz:0,cues:{}};
  const score=soundscape(play,telemetry);
  function cut(){
    // In an OfflineAudioContext callbacks have not run yet. Never extend
    // a completed cue by rescheduling its stop to the new run's start.
    const now=clock();
    for(const [voice,end] of shots)if(end>now)voice.stop(now);
    shots.clear();
    drives([],{});
  }
  let seed = 26876943;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const forward = new Vector3();
  const up = new Vector3();
  const clock = () => offline ? elapsed : ctx.currentTime;

  function connect() {
    ctx = offline ? new OfflineAudioContext(2, 65 * 44100, 44100) : new AudioContext();
    bus = ctx.createGain();
    master = ctx.createGain();
    master.gain.value = level;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 13;
    comp.ratio.value = 5;
    comp.attack.value = .004;
    comp.release.value = .18;
    bus.connect(comp).connect(master).connect(ctx.destination);
    // Asymmetric early reflections and a diffuse, stereo concrete tail.
    const impulse = ctx.createBuffer(2, Math.floor(1.8 * ctx.sampleRate), ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const a = impulse.getChannelData(c);
      let z = 0;
      for (let i = 0; i < a.length; i++) {
        const t = i / ctx.sampleRate;
        z += .31 * (random() * 2 - 1 - z);
        if (t > .045) a[i] = z * Math.exp(-4.2 * t);
      }
      for (const d of [.038,.066,.108,.181]) {
        a[Math.round((d+.009*random())*ctx.sampleRate)] += 2.1 * Math.exp(-5*d);
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    const wet = ctx.createGain();
    wet.gain.value = .52;
    bus.connect(convolver).connect(wet).connect(comp);

    noise = ctx.createBuffer(1, ctx.sampleRate*4, ctx.sampleRate);
    const arr = noise.getChannelData(0);
    for(let i = 0; i < arr.length; i++) arr[i] = random()*2 - 1;
    // Low ventilation resonance. Slight detuning gives slow beats.
    hum = ctx.createGain();
    hum.gain.value = .029;
    room = ctx.createGain();
    room.connect(bus);
    hum.connect(room);
    for (const hz of [49, 49.22, 73.46, 98.24]) {
      const osc = ctx.createOscillator();
      osc.frequency.value = hz;
      const gain = ctx.createGain();
      gain.gain.value = 42 / hz;
      osc.connect(gain).connect(hum);
      osc.start();
    }
    for(const pan of [-.9,.9]) {
      const wind = ctx.createBufferSource();
      wind.loop = true;
      wind.buffer = noise;
      const pass = ctx.createBiquadFilter();
      pass.type = 'lowpass';
      pass.frequency.value = 430;
      const tide = ctx.createOscillator();
      tide.frequency.value = .07 + pan * .023;
      const depth = ctx.createGain();
      depth.gain.value = 280;
      tide.connect(depth).connect(pass.frequency);
      tide.start();
      const balance = ctx.createStereoPanner();
      balance.pan.value = pan;
      const level = ctx.createGain();
      level.gain.value = .22;
      wind.connect(pass).connect(balance).connect(level).connect(room);
      wind.start(0, 1 + pan);
    }
  }

  let voice,voiceBuffer,voiceData
  async function loadVoice(){
    if(offline)return
    const response=await fetch(new URL('../assets/awakening.mp3',import.meta.url))
    if(!response.ok)throw Error('Narration unavailable')
    voiceData=await response.arrayBuffer()
  }
  function silenceVoice(){
    if(voice){voice.stop();voice.disconnect();voice=null}
  }
  function narrate(){
    if(!started||!voiceBuffer)return
    silenceVoice()
    voice=ctx.createBufferSource()
    voice.buffer=voiceBuffer
    voice.connect(master)
    voice.start()
  }
  function start() {
    if (rendered) {
      ctx=null;
      rendered=false;
      elapsed=0;
      seed=26876943;
      states=new WeakMap();
      stations.length=0;
      siren=null;
      shots.clear();
      score.reset();
    }
    if (!ctx) {
      if (!offline && !window.AudioContext) return;
      connect();
      if(voiceData)ctx.decodeAudioData(voiceData).then(buffer=>voiceBuffer=buffer).catch(()=>{})
    }
    if (!offline && ctx.state === 'suspended') ctx.resume().catch(()=>{});
    started = true;
  }
  function suspend() {
    started = false;
    if (ctx && !offline) ctx.suspend().catch(()=>{});
  }
  function volume(v) {
    level = Math.min(1, Math.max(0, v));
    if (ctx) master.gain.setTargetAtTime(level,clock(),.03);
  }

  function spatial(point, ref) {
    if (!point) return bus;
    const source = ctx.createPanner();
    source.panningModel = offline ? 'equalpower' : 'HRTF';
    source.distanceModel = 'inverse';
    source.refDistance = ref;
    source.rolloffFactor = .86;
    source.positionX.value = point.x;
    source.positionY.value = point.y ?? .45;
    source.positionZ.value = point.z;
    source.connect(bus);
    return source;
  }
  function play(name, point, strength=1) {
    if (!started || !ctx) return;
    const t = clock();
    telemetry.cues[name]=(telemetry.cues[name]||0)+1;
    const far=name==='farCry'||name==='distantStep'||name==='distantLock';
    const route = spatial(point, far ? 18 : ['gate','wall','release','seal','brake','joint','warning'].includes(name) ? 10 : 3.3);
    // A one-shot is either a resonant band of grit, or a pitched oscillator.
    // Each has a short attack, hold and exponential release.
    function hit(delay, startHz, endHz, dur, gain, wave = 'sine', attack = .004, hold = 0, q = 1) {
      const time = t + delay;
      const grain = wave === 'noise';
      const voice = grain ? ctx.createBufferSource() : ctx.createOscillator();
      let source = voice;
      if (grain) {
        voice.buffer = noise;
        voice.loop = true;
        source = ctx.createBiquadFilter();
        source.type = 'bandpass';
        source.Q.value = q;
        voice.connect(source);
      } else voice.type = wave;
      source.frequency.setValueAtTime(startHz, time);
      source.frequency.exponentialRampToValueAtTime(endHz, time + dur);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0, time);
      amp.gain.linearRampToValueAtTime(gain, time + attack);
      amp.gain.setValueAtTime(gain, time + attack + hold);
      amp.gain.exponentialRampToValueAtTime(.00001, time + dur);
      source.connect(amp).connect(route);
      if (grain) voice.start(time, random()*3);
      else voice.start(time);
      voice.stop(time + dur + .005);
      shots.set(voice,time+dur+.005);
      voice.onended=()=>shots.delete(voice);
    }
    const pitch = (.87 + random()*.24) * strength;
    function knock(delay, amount) {
      hit(delay, 145*pitch, 44, .32, .22*amount, 'triangle');
      hit(delay, 830, 131, .27, .65*amount, 'noise', .004, .015, .8);
      hit(delay+.008, 3200, 1400, .11, .13*amount, 'noise');
    }
    switch (name) {
      case 'swing':
        hit(0,412,1500,.33,.47,'noise',.21,.05,1.4);break;
      case 'clang': case 'parry':
        knock(0,1.65);
        hit(.01,220,78,.4,.76,'noise');
        if(name==='clang')for(const hz of [570,827,1387])hit(.006,hz,hz*.96,.6,.065,'sine');
        break;
      case 'flare': case 'fizz':
        if(name==='flare')knock(0,.65);
        hit(0,1800,3600,name==='flare'?.8:7.8,.32,'noise',.05,.47,1.5);
        break;
      case 'sunset': case 'klaxon': case 'finalCall': {
        // Detuned turbines wind up then coast down. The far harmonic lags
        // like a second perimeter horn returning through the passage.
        const span=name==='finalCall'?.52:name==='klaxon'?1.87:3.14;
        for(const [ratio,level,delay] of [[1,.12,0],[1.018,.05,.06],[1.495,.062,.176],[2.03,.022,.25]]){
          const osc=ctx.createOscillator(),gain=ctx.createGain();
          const at=t+delay, hz=ratio*(name==='finalCall'?359:235);
          osc.type='triangle';
          osc.frequency.setValueAtTime(hz*.51,at);
          osc.frequency.exponentialRampToValueAtTime(hz,at+.38*span);
          osc.frequency.linearRampToValueAtTime(hz*1.02,at+.74*span);
          osc.frequency.exponentialRampToValueAtTime(hz*.59,at+span*1.2);
          gain.gain.setValueAtTime(0,at);
          gain.gain.linearRampToValueAtTime(level,at+.31*span);
          gain.gain.setValueAtTime(level,at+.75*span);
          gain.gain.exponentialRampToValueAtTime(.00001,at+1.2*span);
          osc.connect(gain).connect(route);
          osc.start(at);osc.stop(at+1.21*span);
          shots.set(osc,at+1.21*span);osc.onended=()=>shots.delete(osc);
        }
        break;
      }
      case 'night':
        hit(0,86,23,4,.27,'sine',.023,.08);
        hit(.016,132,38,3,.91,'noise',.06,.23,.4);
        for(const hz of [97,101,148,156])hit(.083,hz,hz*.61,4.4,.043,'triangle',.29,.51);
        knock(.32,1.7);knock(.63,.97);
        break;
      case 'sunrise':
        for(const [i,hz] of [147,220,293.7,441].entries())
          hit(i*.38,hz*.988,hz,3,.061,'sine',.15,.2);
        break;
      case 'supply':
        hit(0,2250,1100,.42,.27,'noise',.015,.07);
        knock(.13,.42);hit(.16,1010,950,.4,.034);
        break;
      case 'battery':
        knock(0,.5);knock(.108,.47);
        hit(.2,770,392,.35,.056,'triangle',.022,.07);
        break;
      case 'heal':
        hit(0,2800,1620,.55,.23,'noise',.014,.2);
        hit(.29,937,369,.48,.23,'noise',.03,.105);
        hit(.43,292,440,.63,.041,'sine',.032,.08);
        break;
      case 'injury':
        knock(0,1.9);
        hit(.012,130,32,.52,.32,'sine',.007,.095);
        hit(.017,780,220,.81,.52,'noise',.025,.115);
        hit(.051,2400,2100,1.3,.021,'sine',.031,.18);
        break;
      case 'breath': {
        const scale=1.55-.8*strength;
        // Two moving formants shape a short inhale and a longer exhale.
        for(const [hz,q,vol] of [[627,1.1,.23],[1723,2.3,.099]]){
          hit(0,hz*.74,hz*1.3,.59*scale,vol*strength,'noise',.14*scale,.04,q);
          hit(.44*scale,hz,hz*.56,.83*scale,vol*strength*1.2,'noise',.106*scale,.042,q);
        }
        break;
      }
      case 'distantStep':
        hit(0,157*pitch,51,.73,.26,'triangle',.015,.04);
        hit(.04,400,98,.65,.77,'noise',.006);
        hit(.12,980*pitch,729,.39,.052,'sine');
        break;
      case 'distantLock':
        hit(.01,63,29,3,.245,'triangle',.14,.42);
        hit(.05,188,76,2.7,.85,'noise',.18,.54);
        hit(.25,443,327,2.5,.22,'noise',.13,.71,24);
        knock(1.41,.86);knock(1.76,.73);
        break;
      case 'servo':
        hit(0,916*pitch,1660*pitch,.57,.23,'noise',.042,.16,14);
        hit(.1,188*pitch,94*pitch,.77,.065,'triangle',.1,.084);
        break;
      case 'farCry': case 'snarl':
        for(const hz of [71,78,151,192]){
          hit(.01,hz*pitch*1.3,hz*pitch*.57,1.85,.073,'triangle',.11,.23);
        }
        hit(0,720,196,2,.74,'noise',.05,.23,3);
        if(name==='snarl')hit(.096,1430,321,.92,.6,'noise',.012,.09);
        break;
      case 'step': case 'run': case 'land': case 'climb': {
        const impact = {step:.55,run:.85,land:1.37,climb:.64}[name];
        knock(0, impact);
        hit(.04, 1920*pitch, 240, .27, .22*impact, 'noise', .016);
        hit(.08, 4200, 2400, .16, .07*impact, 'noise');
        if(name==='climb') knock(.29, .54);
        break;
      }
      case 'stone':
        for(const [i,d] of [0,.19,.32,.405,.47].entries()){
          const amount = 1 / (1 + i*.65);
          knock(d, amount*.6);
          hit(d, 1858*pitch + i*110, 1690, .12, .15*amount, 'triangle');
          hit(d, 3400, 600, .18, .52*amount, 'noise');
        }
        break;
      case 'warning': {
        // The controller's two-tone beacon precedes hydraulic unlock. A
        // compressor and a linked carousel have distinct alarm intervals.
        const hz=point?.cluster?375:point?.kind==='compress'?548:
          point?.kind==='rotate'?448:point?.kind==='slide'?331:259;
        hit(0,hz*.95,hz,.33,.117,'triangle',.017,.105);
        hit(.018,hz*2.08,hz*2.03,.3,.035,'sine',.01,.064);
        hit(.17,hz*.763,hz*.722,.31,.065,'triangle',.014,.07);
        break;
      }
      case 'release':
        // A short pair of ratchet snaps ahead of the pump hiss.
        knock(0,1.07);
        hit(.01,122,43,.73,.24,'triangle');
        hit(.055,2320,560,.92,.35,'noise',.055,.112,2.7);
        hit(.089,511*pitch,442,.58,.063,'triangle');
        knock(.148,.91);
        break;
      case 'joint':
        hit(0,186*pitch,69,.27,.17,'triangle');
        hit(.008,850,171,.226,.66,'noise');
        hit(.023,1680,1369,.21,.14,'noise',.004,.012,7);
        break;
      case 'brake': case 'seal': {
        // The decelerating drive hands off to the mechanical end stop.
        const force=name==='seal'?1.16:.8;
        knock(0,force*1.62);
        hit(.009,95,26,1.48,.47*force,'sine',.018,.025);
        hit(.016,174,66,1.21,1.88*force,'noise',.014,.031,.39);
        hit(.029,428,89,.52,.63*force,'noise');
        for(const [i,hz] of [172,291,433,713,1227].entries()){
          hit(.01+i*.001,hz*1.02,hz,1.33-i*.13,.085*force/(1+.54*i));
        }
        knock(.112,force*.83);
        for(let i=0;i<6;i++)hit(.14+i*.082+random()*.03,3410,620,.19,.131*force,'noise');
        break;
      }
      case 'wall': case 'gate': {
        const length = name === 'gate' ? 4.1 : 3.2;
        knock(0,1.7);
        hit(.02, 77, 34, length, .34, 'triangle', .25, length*.54);
        hit(.04, 140, 54, length, 1.35, 'noise', .3, length*.55, .48);
        hit(.15, 480, 170, length-.3, .51, 'noise', .53, .7);
        hit(.18, 740, 489, length-.25, .19, 'noise', .4,.3,27);
        for(let i=0;i<length*7-2;i++){
          const d = i*.14 + random()*.03;
          hit(d, 150 + random()*150, 85, .21, .46, 'noise');
          hit(d, 1068*pitch, 839, .12, .012, 'triangle');
        }
        knock(length-.27,2);
        hit(length-.26, 82, 26, 1.65, .46);
        break;
      }
      case 'terminal': case 'win':
        knock(0, .49);
        for (const [i,hz] of (name==='win'?[147,220,294,392,440,587]:[440,659,880]).entries()) {
          hit(.12*i, hz, hz, 1.25, .13, 'sine', .012);
          hit(.12*i, hz*2, hz*2.002, .75, .039);
        }
        break;
      case 'torch': case 'hide':
        hit(0, 4600, 680, .066, .26, 'noise');
        hit(.035, 1700, 640, .093, .17, 'noise');
        if(name==='hide') knock(.08, .84);
        break;
      case 'chalk':
        for (const d of [0,.13,.24]) hit(d, 2900*pitch, 1400, .23, .22, 'noise', .015, .05, 4);
        break;
      case 'talon':
        knock(0, .91);
        hit(.014, 1070*pitch, 952*pitch, .35, .095, 'triangle');
        hit(.038, 2470*pitch, 2230*pitch, .25, .043);
        hit(.067, 5500, 2240, .12, .19, 'noise');
        break;
      case 'alert': case 'death': case 'growl': {
        const gain = name==='growl' ? .31 : 1;
        if (name==='death') knock(0, 3);
        for (const ratio of [1,1.062,1.497,2.03,2.61]) {
          hit(.025, 103*ratio*strength, 29*ratio*strength, 1.6, gain*.094, 'sawtooth', .1,.17);
        }
        hit(0, 2700, 240, 1.56, gain*.87, 'noise', .067,.11,5);
        hit(0, 154, 35, 2.3, gain*.41, 'triangle', .054);
        break;
      }
      case 'heart':
        hit(0, 77, 34, .26, .234*strength, 'sine', .025);
        hit(.155, 72, 39, .25, .147*strength, 'sine', .03);
        break;
      case 'bird':
        hit(0, 1720*pitch, 2530*pitch, .185, .043, 'sine', .034);
        hit(.14, 2150*pitch, 1480*pitch, .27, .041, 'sine', .052);
        break;
    }
  }

  // Keep at most two powered carriages audible. The servo and the bearing
  // rumble track travel per second, including reversals and deceleration.
  let states = new WeakMap();
  const selected = new Set(), audible = [];
  const byDistance = (a,b)=>a.distance-b.distance;

  function driveCue(name,p){
    telemetry[name]++;
    play(name,p);
  }
  const stations = [];
  function ramp(param,value,t,lag=.065){
    if(offline) param.linearRampToValueAtTime(value,t);
    else param.setTargetAtTime(value,t,lag);
  }
  function station(panel) {
    const center=spatial({x:panel.x,z:panel.z,y:1.35},11);
    const gain=ctx.createGain();
    gain.gain.value=0;
    gain.connect(center);
    function band(type,amp,freq,q=0){
      const voice=type==='noise'?ctx.createBufferSource():ctx.createOscillator();
      const level=ctx.createGain();
      let filter=voice;
      if(type==='noise'){
        voice.buffer=noise;
        voice.loop=true;
        filter=ctx.createBiquadFilter();
        filter.type='bandpass';
        filter.Q.value=q;
        voice.connect(filter);
      } else voice.type=type;
      filter.frequency.value=freq;
      level.gain.value=amp;
      filter.connect(level).connect(gain);
      if(type==='noise')voice.start(0,random()*3);
      else voice.start();
      return filter.frequency;
    }
    const axle=band('triangle',.15,35);
    const engine=band('sine',.12,51);
    const rubble=band('noise',1.6,90,.6);
    const rollers=band('noise',.54,198,1.6);
    const whine=band('noise',.27,620,31);
    const squeal=band('noise',.069,1540,26);
    return {center,gain,axle,engine,rubble,rollers,whine,squeal};
  }
  let siren;
  // A pressure sensor warns only the person inside the closing press.
  // A resonant fifth follows the horn as its pitch rises with compression.
  function pressureAlarm(amount,origin,t){
    if(!amount){
      if(siren){
        siren.gain.gain.setTargetAtTime(0,t,.025);
        for(const osc of siren.voices)osc.stop(t+.17);
        siren=null;
      }
      telemetry.pressureHz=0;
      return;
    }
    const hz=221+516*amount**1.42;
    telemetry.pressureHz=hz;
    if(!siren){
      const gain=ctx.createGain(), voices=[];
      gain.gain.setValueAtTime(0,t);
      gain.connect(spatial(origin,11));
      for(const [ratio,level,type] of [[1,.147,'triangle'],[1.495,.046,'sine']]){
        const osc=ctx.createOscillator(), amp=ctx.createGain();
        osc.type=type;
        osc.frequency.setValueAtTime(hz*ratio,t);
        amp.gain.value=level;
        osc.connect(amp).connect(gain);
        osc.start(t);
        voices.push(osc);
      }
      siren={voices,gain};
    }
    ramp(siren.voices[0].frequency,hz,t,.024);
    ramp(siren.voices[1].frequency,hz*1.495,t,.024);
    const pulse=.75+.25*Math.sin(17*t);
    siren.gain.gain.setTargetAtTime((.38+amount*.72)*pulse,t,.018);
  }
  function drives(panels,listener){
    if(!started || !ctx)return;
    const t=clock();
    let pressure=0, pinch;
    selected.clear();
    audible.length=0;
    if(!panels.length)states=new WeakMap();
    // Only one sound per motor, even when its leaves open in opposite
    // directions. Both the pivot and the moving panel can be off-axis.
    for(const p of panels){
      if(listener.underground)break;
      const id=p.drive??p;
      if(selected.has(id))continue;
      const key=p.pivot??p;
      const lock=p.kind==='gate'||p.kind==='exit';
      const origin=lock||p.cluster||p.kind==='compress'?key:p;
      const dist2=(origin.x-listener.x)**2+(origin.z-listener.z)**2;
      if(dist2>43**2)continue;
      selected.add(id);
      if(p.kind==='compress' && p.pressure>pressure){
        pressure=p.pressure;
        pinch=origin;
      }
      let s=states.get(key);
      if(!s){
        s={time:t,x:p.x,z:p.z,angle:p.angle,active:false,next:0,pending:0,speed:0,alarm:0};
        states.set(key,s);
      }
      const delta=s.part===p?Math.hypot(p.x-s.x,p.z-s.z)+3*Math.abs(p.angle-s.angle):0;
      const dt=t-s.time;
      s.pending+=delta;
      if(dt>0){
        s.speed=Math.min(1.3,s.pending/(dt*(lock?1.6:2.8)));
        s.pending=0;
      }
      s.distance=Math.sqrt(dist2);
      s.lock=lock;s.p=p;s.origin=origin;
      const alarm=Math.ceil((p.warning||0)*2);
      if(alarm>0&&alarm!==s.alarm&&s.distance<31)driveCue('warning',p);
      s.alarm=alarm;
      if(p.active){
        if(!s.active)driveCue('release',p);
        audible.push(s);
        s.next-=Math.min(delta,.52);
        if(s.next<=0&&s.distance<23&&s.speed>.15){
          driveCue('joint',p);
          s.next=.65;
        }
      } else if(s.active&&dt<.5){
        const closed=Math.hypot(p.x-p.anchor.x,p.z-p.anchor.z)<.02&&Math.abs(p.angle-p.anchor.angle)<.015;
        driveCue(closed?'seal':'brake',p);
      }
      s.x=p.x;s.z=p.z;s.angle=p.angle;s.active=p.active;s.time=t;s.part=p;
    }
    pressureAlarm(pressure,pinch,t);
    audible.sort(byDistance);
    telemetry.motors=Math.min(audible.length,2);
    for(let i=0;i<2;i++){
      const active=audible[i];
      if(!active){
        if(stations[i]?.busy){
          ramp(stations[i].gain.gain,0,t,.13);
          stations[i].busy=false;
        }
        continue;
      }
      const {p,speed,lock,origin}=active;
      const v=stations[i]??=station(p);
      v.busy=true;
      const k=p.cluster ? .78 : p.kind==='rotate' ? 1.14 : p.kind==='compress' ? .91 : lock ? .87 : 1;
      ramp(v.center.positionX,origin.x,t,.02);
      ramp(v.center.positionZ,origin.z,t,.02);
      ramp(v.gain.gain,(.24+Math.min(1,speed)*.73)*(i===0?1:.62),t);
      ramp(v.axle,(26+12*speed)*k,t);
      ramp(v.engine,(41+21*speed)*k,t);
      ramp(v.rubble,64+71*speed,t);
      ramp(v.rollers,(169+125*speed)*k,t);
      ramp(v.whine,(349+221*speed)*k,t);
      ramp(v.squeal,(1412+88*Math.sin(7*t)-320*speed)*k,t);
    }
  }

  function update(dt,camera,enemy,darkness=0,state) {
    if (!started || !ctx) return;
    elapsed += dt;
    const t = clock(), listener = ctx.listener, pos = camera.position;
    camera.getWorldDirection(forward);
    up.set(0,1,0).applyQuaternion(camera.quaternion);
    if (listener.positionX) {
      for(const [group,v] of [['position',pos],['forward',forward],['up',up]]) {
        for(const axis of ['x','y','z']) {
          const control = listener[group+axis.toUpperCase()];
          if (offline) control.linearRampToValueAtTime(v[axis], t);
          else control.setTargetAtTime(v[axis],t,.012);
        }
      }
    } else {
      listener.setPosition(pos.x,pos.y,pos.z);
      listener.setOrientation(forward.x,forward.y,forward.z,up.x,up.y,up.z);
    }
    const {danger,quiet,under,night}=score.update(dt,pos,enemy,darkness,state,cut);
    hum.gain.setTargetAtTime(.019 + darkness*.019 + danger*.031,t,.23);
    room.gain.setTargetAtTime(quiet?.015:under?.23:night?.84:1,t,quiet?.096:.72);
  }

  async function wav() {
    if (!offline || !ctx) throw Error('Start offline audio before exporting');
    if (elapsed > 65.001) throw Error('Preview exceeds 65 seconds');
    const recording = await ctx.startRendering();
    rendered=true;started=false;
    const frames = Math.min(recording.length,Math.round(recording.sampleRate*elapsed));
    const bytes = new Uint8Array(44+frames*4);
    const data = new DataView(bytes.buffer);
    const text = (index,s)=>bytes.set(new TextEncoder().encode(s),index);
    const dword = (i,n)=>data.setUint32(i,n,true);
    const word = (i,n)=>data.setUint16(i,n,true);
    text(0,'RIFF'); dword(4,36+frames*4); text(8,'WAVEfmt '); dword(16,16);
    word(20,1); word(22,2); dword(24,recording.sampleRate); dword(28,recording.sampleRate*4);
    word(32,4); word(34,16); text(36,'data'); dword(40,frames*4);
    for (let c=0;c<2;c++) {
      const channel = recording.getChannelData(c);
      for(let i=0;i<frames;i++) word(44 + 4*i + 2*c, Math.round(Math.min(1,Math.max(-1,channel[i]))*32767));
    }
    return bytes;
  }
  return {loadVoice,narrate,silenceVoice,start,suspend,volume,play,drives,update,wav,telemetry};
}
