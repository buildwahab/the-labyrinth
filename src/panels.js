import {assess} from './assessment.js'
import {$,fmt,names,view} from './interface.js'

const num=n=>String(n).padStart(2,'0')
const clamp=t=>Math.max(0,Math.min(1,t))
const locationName=s=>s.p.underground?'Refuge':s.zone||'The clearing'
const set=(key,text)=>{if($(key).textContent!==text)$(key).textContent=text}
function add(parent,tag,text){
  const node=document.createElement(tag)
  node.textContent=text
  parent.append(node)
  return node
}
const explored=(s,w)=>Math.min(100,100*(s.survey?.visited.size||0)/Math.max(1,w.maze.cells.length)).toFixed(1)+'%'
const survival=[
 ['Before lockdown','Sirens warn that the exits are sealing. Save flashlight power for dark passages. Spare cells load automatically.'],
 ['Lose a hunter','Crouch to move quietly. Throw a stone away from your route, then break line of sight. A blue refuge gives you a short window to recover.'],
 ['Last resort','Equip the spear and face a Sentinel within 5 m. A miss costs a use. Signal 02 replaces the spear with a pipe, effective within 4 m. Throw a flare down a side lane to draw the pack away.'],
 ['Moving walls','Amber lights warn of motion. Leave the tracks before the gears engage. If the pressure alarm rises, run along the passage to the nearest opening.'],
 ['Field supplies','Walk close to a case to collect supplies. Full slots leave the case for later. Equip a medical kit to heal or open your pack to mark a junction with chalk.']
]
function film(s,w){
  const overlay=$('filmMatte'),k=s.ended?null:s.film
  if(!k){
    if(!overlay.hidden){
      overlay.hidden=true
      delete document.documentElement.dataset.film
    }
    return
  }
  const t=s.filmTime||0, start=k==='intro',finish=k==='escape'
  const words=$('filmTitle')
  if(overlay.hidden||document.documentElement.dataset.film!==k){
    document.documentElement.dataset.film=k
    overlay.hidden=false
    words.firstChild.textContent=start?'Surveyor 08   /   Day 01':finish?'Surveyor 08   /   Field trial complete':''
    words.lastChild.textContent=start?'The Labyrinth':finish?'Beyond the Walls':''
    $('skipFilm').hidden=k==='death'
  }
  words.style.opacity=start?clamp((t-.8)*2)*clamp((3.7-t)*2):
    finish?clamp((t-7.5)*1.6)*clamp((11.6-t)*2):0
  $('shutter').style.opacity=start?clamp(1-t/.6):finish?clamp((t-11.6)/.4):clamp((t-1.5)/.7)
}
function hud(s,w){
  film(s,w)
  if(s.film||s.ended||$('hud').hidden||s.survey?.visible)return
  const m=s.mission
  if(m){
    set('chapter',w.mode==='endless'?'Relays   ·   '+s.active.size:'Signals   ·   '+s.active.size+' / 3')
    set('task',m.objective||s.challenge?.objective)
  }
  const night=s.cycle?.night
  const warning=s.p.underground&&s.hideTime<=6?'Leave refuge soon':
    s.health<=30?(s.meds?(w.mobile?'Critical · Pack → Medical kit':'Critical · Q → Medical kit'):'Critical · Find first aid'):
    s.torch&&s.battery<15&&!s.cells?'Light fading · Find a battery':
    s.cycle?.phase==='sunset'&&s.cycle.remaining<30?'Lockdown imminent':
    night&&s.nest?'Nest · Move quietly':''
  set('context',warning||(w.cfg?.hints!==false?s.nav?.advice:'')||'')
  const sub=$('subtitles')
  sub.hidden=!s.briefing
  if(s.briefing){
    const t=s.elapsed
    set('subtitles',t<3.2?'Surveyor Eight. You’re trapped inside the walls.':t<4.72?'Enter the maze.':
      t<6.72?'Restore three signals.':t<8.58?'Find the exit.':'Survive.')
  }
}
function journal(s,w,open){
  if(!open){$('journal').hidden=true;return}
  view('journal')
  const m=s.mission||{}, page=$('journalPage'), tabs=[...$('journalTabs').children]
  const title=(m.chapter?'Chapter '+num(m.chapter)+'  /  ':'')+(m.title||names[w.mode])
  set('journalFoot',locationName(s)+'   ·   '+explored(s,w)+' explored')
  function write(key){
    for(const b of tabs)b.setAttribute('aria-pressed',String(b.dataset.page===key))
    page.replaceChildren()
    $('hint').hidden=key!=='mission'||w.cfg?.hints===false||!m.help
    if(key==='controls'){
      for(const row of $('keys').children)page.append(row.cloneNode(true))
    }else if(key==='clues'){
      if(!m.clues?.length)add(page,'p',m.campaign?'No entries yet. Clues you uncover will appear here.':'Story clues are available in Story Survival, Quick Escape, Nightmare and Daily Challenge.')
      else m.clues.slice().reverse().forEach((clue,i)=>{
        const line=add(page,'div','')
        add(line,'small',num(m.clues.length-i))
        add(line,'span',clue)
      })
    }else if(key==='survival'){
      for(const [name,text] of survival){
        add(page,'h3',name)
        add(page,'p',text)
      }
    }else{
      add(page,'small',names[w.mode]+'   /   Day '+num(s.cycle?.day||1))
      add(page,'h3',title)
      add(page,'p',m.objective||s.challenge?.objective||'Explore the labyrinth.')
      for(const o of (m.guide||[]).slice(w.cfg?.hints===false?1:0)){
        add(page,'h4',o.title)
        add(page,'p',o.text)
      }
      if(m.history?.length&&m.chapter){
        add(page,'h4','Mission history')
        for(const {number,title,status} of m.history){
          const line=add(page,'div','')
          add(line,'span',num(number)+'   '+title)
          add(line,'small',status)
        }
      }
    }
    page.scrollTop=0
  }
  for(const b of tabs)b.onclick=()=>write(b.dataset.page)
  write('mission')
  tabs[0].focus({preventScroll:true})
}
function results(s,w,reason){
  const win=!!s.escaped, daily=w.mode==='daily', day=s.cycle?.day||1
  const signals=s.active.size, nights=day-1
  const rank=s.rank??assess(s).rank
  const mode=names[w.mode]||w.mode
  const clock=fmt(s.elapsed)+(win?'.'+num(Math.floor((s.elapsed%1)*100)):'')
  const stats=[[win?'Escape time':'Time survived',clock],['Days survived',num(win?day:nights+Number(!!s.cycle?.night))],
    ['Nights survived',num(nights)],['Signals',signals+' / 3'],['Explored',explored(s,w)],['Rank',rank]]
  $('end').dataset.won=String(win)
  const difficulty={story:'Normal',daily:'Normal',endless:'Escalating',quick:'Short course',exploration:'Peaceful'}[w.mode]
  set('reportMode',mode+(difficulty?'   /   '+difficulty:'')+'   /   Seed '+w.seed)
  set('outcome',win?'Beyond the Walls':reason==='Taken'?'Taken by a Sentinel':reason||'Lost in the maze')
  const note=win?s.mission?.ending||'The perimeter is behind you.':
    s.mission?.retry||'Break line of sight. Throw a stone down a side passage, then crouch and change direction.'
  set('reportNote',note)
  const statsBox=$('results')
  statsBox.replaceChildren()
  for(const [label,value] of stats){
    const item=add(statsBox,'div','')
    add(item,'dt',label)
    add(item,'dd',value)
  }
  const a=s.stats
  const tally=a&&w.mode!=='exploration'?' · '+a.damage+' damage · '+a.encounters+' encounters · '+a.kits+' kits':''
  set('score',(s.score||0).toLocaleString('en-US')+' points'+tally)
  set('newRun',daily?'Random story':'New seed')
  set('copyResult','Copy result')
  const field=$('scoreText')
  field.hidden=true
  const summary=['THE LABYRINTH', $('reportMode').textContent, $('outcome').textContent,
    ...stats.map(([l,v])=>l+' '+v), $('score').textContent,
    ...(a&&w.mode!=='exploration'?['Repels '+a.repels+'/'+a.strikes,'Stones '+a.stones,'Flares '+a.flares,'Cells '+a.cells,'Chase '+Math.round(a.chase)+' s','Trials '+(s.sectors?.completed.size||0)]:[])].join(' · ')
  $('copyResult').onclick=async()=>{
    try{
      await navigator.clipboard.writeText(summary)
      set('copyResult','Copied')
    }catch{
      field.value=summary
      field.hidden=false
      field.focus()
      field.select()
      set('copyResult','Select & copy')
    }
  }
  view('end')
}
export function createPanels(){return {hud,journal,results}}
