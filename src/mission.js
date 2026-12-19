// Campaign state belongs to a single attempt. It never controls the clock,
// edits geometry or advances a signal without an interaction in run.js.
export const transmission='The labyrinth is not a prison. It is a test. Restore the three signals. Whatever happens, do not remain outside after dark.'
const chapters=Object.freeze(['The Awakening','Into the Unknown','The Forgotten Sector',
  'Nightfall','The Final Signal','The Last Run','Beyond the Walls'])
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const closest=(p,items,accept=()=>true)=>{
  let best=null,range=Infinity
  for(const item of items)if(accept(item)){
    const d=distance(p,item)
    if(d<range){best=item;range=d}
  }
  return best
}

export function createMission(world,s,tip){
  const {maze,mode,mobile}=world
  const campaign=s.campaign??['story','daily','nightmare','quick'].includes(mode)
  const quick=mode==='quick',peace=mode==='exploration',endless=mode==='endless'
  const {p,active}=s
  const use=mobile?'Tap Use':'Press E',map=mobile?'Map':'M',stone=mobile?'Pack → Stone':'Q → Stone',heal=mobile?'Pack → Medical kit':'Q → Medical kit'
  const gates=maze.gates||[maze.gate],exits=maze.exits||[maze.exit]
  const notes=new Set(),prompts=new Set(),seen=new Set()
  const signalPlaces=['Overgrowth',quick?'Machinery':'Ruins','Flooded Sector']
  const objectiveNotes=[
    quick?'Ivy, Surveyor 07. “I marked the second signal east of here, inside the machine hall. Keep clear of the pistons.”':
      'Ivy, Surveyor 07. “If you hear this, I made it past the first ring. I hid a bypass fuse high in the southwest ruins.”',
    quick?'A printout shows every turn I took. A second line follows mine, a few paces behind. Both end at the next relay.':
      'Ivy again. “They use our footsteps to train the hunters. Power the pump in the east. Shut the inlet before you open the drain.”',
    'The third receiver prints my route beside hers. Her line stops at the north airlock. My line goes through it.'
  ]
  let finished=false,departed=false,goal='',best=Infinity,stalled=0,quiet=0
  let helpIndex=0,lastPhase=s.cycle?.phase,tutorialGate=false
  const m={
    campaign,chapter:campaign?1:0,chapters,title:'',objective:'',clues:[],hint:'',
    label:'',target:null,radio:false,stock:false,
    ending:campaign?'Route accepted. Wake the next surveyor.':'',
    read,collect,allow,signal,update,help,complete,
    get history(){
      const stage=finished?7:!departed&&active.size===0?1:[2,3,5,6][active.size]
      return [...seen].map(number=>({
        number,title:chapters[number-1],
        status:number===m.chapter&&!finished?'Current':number===stage&&!finished?'Paused':'Complete'
      }))
    },
    get retry(){return failureAdvice()},
    get guide(){return fieldGuide()}
  }

  function record(id,text){
    if(notes.has(id))return
    notes.add(id);m.clues.push(text)
  }
  function announce(message,seconds=4){
    quiet=seconds+.8
    tip(message,seconds)
  }
  function read(){
    if(!m.radio){
      m.radio=true
      record('radio',transmission)
    }
    announce('Receiver logged · Read the transmission in your journal',3)
    sync()
  }
  function collect(o){
    if(!o||m.stock)return
    m.stock=true
    if(campaign)record('case','Scratched into the case lid, under seven tally marks, I find a name. Ivy. Someone has started an eighth mark.')
    sync()
  }
  function allow(i){
    if(!campaign)return null
    if(!active.has(i)&&i!==active.size)return 'Restore signal 0'+(active.size+1)+' first.'
    return null
  }
  // The caller has already committed the signal to the run's active set.
  function signal(i){
    if(campaign&&objectiveNotes[i]){
      record('signal'+i,objectiveNotes[i])
      const next=i===2?(s.cycle.night?'Survive until dawn':'Run to the north airlock'):
        i===1?(quick?'Head southeast to the flooded sector':'Charge the pumps in Machinery'):quick?'Go east to Machinery':'Go southwest to the Ruins'
      announce('Signal 0'+(i+1)+' online  ·  '+next,4)
    }else if(!endless){
      announce('Signal 0'+(i+1)+' online  ·  '+(active.size===3?
        (s.cycle.night?'Wait for dawn':'Reach any outer airlock'):(3-active.size)+' remaining'),3)
    }
    sync()
  }
  function complete(){
    if(finished)return
    finished=true
    if(campaign)record('escape','Array 09. The door recognises me as Surveyor 08. A voice on the other side says, “'+m.ending+'”')
    sync()
  }

  // No timed chapter locks. Night is an interruption that leaves progress,
  // such as a recovered fuse or the first valve, intact until morning.
  function assign(key,chapter,objective,label='',target=null){
    m.title=campaign?chapters[chapter-1]:peace?'Exploration':endless?'Endless':'Survival'
    m.chapter=campaign?chapter:0
    if(campaign)seen.add(chapter)
    m.objective=objective;m.label=label;m.target=target
    if(key!==goal){
      goal=key;best=target?distance(p,target):Infinity
      stalled=0;helpIndex=0
      m.hint=taskAdvice()
    }
  }
  function sync(){
    const count=active.size,night=s.cycle.night
    if(finished)return assign('done',7,'You escaped the labyrinth.')
    if(!campaign){
      if(endless)return assign(night?'endure':'prepare',0,night?'Stay alive until dawn':'Gather supplies for the next night')
      const t=closest(p,maze.terminals,o=>!active.has(maze.terminals.indexOf(o)))
      if(t)return assign('free'+maze.terminals.indexOf(t),0,
        peace?'Explore freely or restore the signals':'Restore the three signals',
        'Signal 0'+(maze.terminals.indexOf(t)+1),t)
      if(night)return assign('endure',0,'Stay alive until dawn')
      return assign('any-exit',0,'Reach any outer airlock','Airlock',closest(p,exits))
    }
    const inside=Math.max(Math.abs(p.x),Math.abs(p.z))<=maze.radius+3
    if(!inside||gates.some(g=>distance(p,g)<1.5))departed=true
    if(p.underground)return assign('hidden',night?4:[2,3,5,6][count],'Watch your air supply','Ladder',s.marker)
    if(night&&count===3)return assign('shelter',4,'Survive until the airlock reopens')
    const chapter=night?4:[2,3,5,6][count]
    if(count===3)return assign('north',6,'Escape through the north airlock','North airlock',exits[0])
    if(count===0&&inside&&!departed)return assign('gate',night?4:1,'Enter the maze through the north gate','North gate',gates[0])
    const c=s.challenge
    if(c)return assign('task'+count+c.label,chapter,c.objective,c.label,c.target)
    return assign('relay'+count,chapter,'Restore signal 0'+(count+1)+' in '+(count===2||count===1&&!quick?'the ':'')+signalPlaces[count],
      'Signal 0'+(count+1),maze.terminals[count])
  }

  function taskAdvice(){
    switch(goal){
      case 'gate':return 'Walk toward the north gate. The two doors open automatically when you approach.'
      case 'relay0':return 'Reach the first signal among the vines northeast of the clearing.'
      case 'relay1':return quick?'Follow the inner corridors east to the second signal.':'With the fuse recovered, return to the signal in the southwest ruins.'
      case 'relay2':return quick?'Follow the inner passages southeast. Use the third signal before leaving.':'Cross the drained section to the southeast signal. Save stamina for the run north.'
      case 'hidden':return 'This refuge holds 24 seconds of air. Return to the ladder and use it before the air runs out.'
      case 'shelter':case 'endure':return 'The exits are sealed. Move quietly between blue hatches. One tank of air lasts 24 seconds.'
      case 'prepare':return 'Collect green batteries and red medical kits. Scout a blue hatch before the siren.'
      case 'north':return 'Only the north airlock opens. Cross the outer gate and keep running into the passage beyond.'
      case 'any-exit':return 'All four airlocks respond to your signals. Cross the outer perimeter to finish.'
      case 'done':return m.ending
      default:return s.challenge?.hint||'Approach the numbered terminal. '+use+' when its signal prompt appears.'
    }
  }
  function urgency(){
    if(p.underground)return 'Return to the entry ladder before your air runs out. '+use+' to climb out.'
    if(s.press)return 'Keep moving along the channel toward the nearer open end. The panels will push you that way.'
    if(s.health<=45&&s.meds)return 'Use '+heal+' now to treat your injuries. Get behind a wall before checking the map.'
    if(s.enemies?.some(e=>e.state==='chase')&&s.durability&&s.guardCd<=0)
      return (mobile?'Pack → '+s.tool+' · Tap Item':'Q → '+s.tool+' · Left click')+' facing a Sentinel within '+(s.tool==='pipe'?4:5)+' m.'
    if(s.enemies?.some(e=>e.state==='chase')&&s.flares)
      return (mobile?'Pack → Flare':'Q → Flare')+' to cast a flare down a side lane. Leave quietly.'
    if(s.enemies?.some(e=>e.state==='chase'))return s.stones?
      'Break sight at a corner. Throw a stone down a side passage with '+stone+', then crouch away.':
      'Turn two corners, switch off your light and crouch. Leave the last place the hunter saw you.'
    if(s.cycle?.night&&goal==='shelter')return taskAdvice()
    if(s.preparing&&distance(p,s.preparing)<9)return 'Back away from the warning lights. Let the wall finish moving before you pass.'
    if(!peace&&s.battery===0&&!s.cells)return 'Green cases contain flashlight batteries. Your survey shows nearby supplies as crosses.'
    return ''
  }
  function mapAdvice(){
    if(!m.target)return taskAdvice()
    const d=distance(p,m.target)
    if(d<3.5&&['gate','north','any-exit'].includes(goal))return taskAdvice()
    if(d<3.5)return use+' at the prompt. If it does not appear, move closer to '+m.label.toLowerCase()+'.'
    return 'Open '+map+' to follow the route to '+m.label+'. Check the next turn after each wall moves.'
  }
  function failureAdvice(){
    if(s.press)return 'Avoid the narrowing lane during a chase. Take the longer route around the compression walls.'
    if(s.nest)return 'The nest attracts hunters. Keep a stone for the return trip and leave before they surround you.'
    if(campaign&&(goal==='north'||active.size===3))return 'Keep enough stamina for the final approach. Draw the hunter away from the north gate with a stone.'
    if(!s.meds)return 'Collect a red medical case in daylight. Use '+heal+' after a hit to restore health.'
    if(!s.cells&&!s.battery)return 'Collect green cases before dusk. Switch the light off while hiding.'
    if(s.cycle?.night)return 'Scout the blue hatches in daylight. At night, break sight before throwing a stone to distract the pack.'
    if(s.stones===0)return 'Save a stone for each signal. Lose sight around a corner, then throw one away from your route.'
    return 'Signals draw attention. Choose your next turn before touching a terminal, then move away immediately.'
  }
  function fieldGuide(){
    const area=goal.startsWith('task')?(active.size===0?' · North approach':active.size===1?' · Southwest ruins':
      s.challenge?.kind==='machine'?' · East machinery':' · Southeast flooded sector'):''
    const guide=[{title:(m.label||m.title)+area,text:taskAdvice()},
      {title:'Reading the map',text:'Open '+map+'. Orange walls move. The bright trail records your steps, even if a passage has since closed.'}]
    if(s.nav?.straight!=null&&m.target&&s.nav.label===m.label){
      guide.splice(1,0,{title:'Distance to '+m.label,text:(s.nav.distance==null?'Walking route unavailable':Math.ceil(s.nav.distance)+' m walk to the approach')+'.'})
    }
    if(s.cycle.night&&goal!=='hidden'&&goal!=='shelter')guide.unshift({
      title:'Until dawn',text:'The exit is sealed. You can keep working on the signals or take cover. Your progress survives the night.'})
    if(!peace)guide.push({title:'Pursuit',text:'Turn a corner, throw a stone with '+stone+' and crouch away. Blue hatches offer 24 seconds of cover.'})
    return guide
  }
  function help(){
    sync()
    const choices=[taskAdvice(),mapAdvice(),
      world.cfg?.guidance===false?'Enable guidance in Settings to see the next turn.':
        'Mark a junction with chalk. If a moving wall blocks the way, try the next opening along its edge.']
    m.hint=urgency()||choices[helpIndex++%choices.length]
    announce(m.hint,6)
    return m.hint
  }
  function update(dt){
    if(finished||s.film||s.ended)return
    quiet=Math.max(0,quiet-dt)
    if(lastPhase!==s.cycle.phase){
      lastPhase=s.cycle.phase
      quiet=Math.max(quiet,6)
      if(campaign&&s.cycle.night)record('dark','At dusk the locks slammed shut. All along the floor, the seams of the service lifts began to glow.')
    }
    sync()
    if(!campaign)return
    if(!tutorialGate&&departed){
      tutorialGate=true
      record('gate',quick?'The vines hide a passage east.':'Two beam pairs control the first relay. Green means the wall is still. Run along the channel, stripe to stripe.')
    }
    if(active.has(1))record('pipe','I traded the splintered spear for a pipe at the second relay. It has a shorter reach, but it buys me more time.')
    if(s.nest)record('nest','In the nest, the scratches run straight up the concrete. The hunters can climb.')
    if(p.underground)record('hatch','A blue ladder leads to a sealed air pocket. I count 24 seconds before the air gives out.')
    if(world.cfg?.hints===false||s.free||s.survey?.visible)return
    if(m.target){
      const d=distance(p,m.target)
      if(d<best-5){best=d;stalled=0}
    }
    stalled+=dt
    if(quiet>0||s.hit>0||s.briefing)return
    const once=(id,message)=>{
      if(prompts.has(id))return false
      prompts.add(id);m.hint=message;announce(message,4.5)
      return true
    }
    if(p.underground){once('hatch',urgency());return}
    if(s.enemies?.some(e=>e.state==='chase')){once('pursuit',urgency());return}
    if(s.preparing&&once('wall','Amber lights mean the wall is about to move. Stand clear of the track.'))return
    if(active.has(1)&&once('pipe','Pipe recovered · Repel a Sentinel within 4 m'))return
    if(s.press){once('press',urgency());return}
    if(s.nest&&once('nest','The nest attracts hunters. Keep your light low and leave a way out.'))return
    if(s.tunnel>.5&&once('tunnel','Watch your battery. Green cases carry spare cells.'))return
    if(stalled>=(active.size===0&&!departed?22:48)){
      stalled=0
      once('stalled-'+goal,urgency()||taskAdvice())
      quiet=35
    }
  }
  if(campaign)record('briefing','Surveyor Eight. You’re trapped inside the walls. Enter the maze. Restore three signals. Find the exit. Survive.')
  sync()
  return m
}
