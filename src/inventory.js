// Equipment only chooses the action. The simulation owns its timing, cost and effects.
const slots={
  tool:{key:'KeyB',stock:'durability',name:'Spear',help:'Face a hunter within 5 m to repel it.',
    icon:'M4 28 21 11m-5 2 5-8 8-2-2 8-8 5zm-5 5 3 3m-6 0 3 3'},
  stone:{key:'KeyQ',stock:'stones',name:'Stone',help:'Throw to draw hunters toward the sound.',
    icon:'M3 23l4-6 7 1 3 7-5 4-7-1zM7 17l4 6 6 2m-6-2-6 5M7 12Q15-3 28 10m-6 1 6-1-1-6'},
  flare:{key:'KeyL',stock:'flares',name:'Flare',help:'Throw a burning decoy for 9 seconds.',
    icon:'M4 25 15 14l4 4L8 29zM7 22l4 4m3-13 6 6m-2-4 3-3m-2-4V3m5 6 4-4m-3 9h5M13 6l2 2m10 10 2 2'},
  kit:{key:'KeyG',stock:'meds',name:'Medical kit',help:'Restore up to 40 HP when injured.',
    icon:'M3 9h26v18H3zM11 9V5h10v4m-7 4h4v3h3v4h-3v3h-4v-3h-3v-4h3z'}
}
const pipe={...slots.tool,name:'Pipe',help:'Face a hunter within 4 m to repel it.',
  icon:'M4 24 20 8l4 4L8 28zm15-17 4-4 6 6-4 4zM7 21l4 4'}
const item=(s,id)=>id==='tool'&&s.tool==='pipe'?pipe:slots[id]

export function equippedIcon(s){
  return item(s,s.equipped).icon
}

export function equippedLabel(s,mobile){
  const slot=item(s,s.equipped)
  const count=s[slot.stock]
  const wait=s.equipped==='tool'?s.guardCd:s.equipped==='flare'?s.flareCd:
    s.equipped==='stone'?s.stoneReadyAt-s.elapsed:0
  const status=count===0?(mobile?'Pack':'Q · Pack'):wait>0?Math.ceil(wait)+' s':mobile?'Item':'Left click'
  return slot.name+' × '+count+'   ·   '+status
}

export function useEquipped(s){
  if(!s||s.film||s.ended||s.free||s.survey.visible)return
  s.action(item(s,s.equipped).key)
}

export function createInventory(mobile,close){
  const dialog=document.createElement('dialog')
  dialog.id='inventory'
  dialog.setAttribute('aria-labelledby','packTitle')
  dialog.innerHTML=`
    <header><h2 id="packTitle">Quick inventory</h2>
      <button id="packClose" aria-label="Close inventory">×</button></header>
    <div id="packStatus"></div>
    <div id="packSlots"></div>
    <p>Select to equip. ${mobile?'Tap Item':'Left click'} to use.</p>
    <footer><button id="packJournal">Field journal</button>
      <button id="packChalk">Mark ground</button>
      <button id="packTime">Change light</button></footer>`
  document.body.append(dialog)
  const get=id=>dialog.querySelector('#'+id)
  const grid=get('packSlots')
  dialog.oncancel=e=>{e.preventDefault();close()}
  get('packClose').onclick=()=>close()
  get('packJournal').onclick=()=>close('journal')
  get('packChalk').onclick=()=>close('KeyX')
  get('packTime').onclick=()=>close('KeyT')
  return {
    open(s){
      const ids=s.peaceful?['stone']:Object.keys(slots)
      grid.replaceChildren()
      for(const id of ids){
        const slot=item(s,id)
        const button=document.createElement('button')
        button.dataset.item=id
        button.setAttribute('aria-pressed',String(id===s.equipped))
        button.disabled=!s[slot.stock]
        button.innerHTML=`<svg aria-hidden="true" viewBox="0 0 32 32"><path d="${slot.icon}"/></svg>
          <strong>${slot.name}</strong><b>× ${s[slot.stock]}</b><span>${slot.help}</span>`
        button.onclick=()=>{s.equipped=id;close()}
        grid.append(button)
      }
      get('packStatus').textContent=s.peaceful?'Exploration':
        s.health+' HP   ·   Light '+Math.ceil(s.battery)+'%   ·   '+s.cells+' spare '+(s.cells===1?'cell':'cells')
      get('packChalk').disabled=!s.p.grounded||s.p.underground||s.p.climbing
      get('packTime').hidden=!s.peaceful
      dialog.showModal()
      const focus=grid.querySelector('[aria-pressed=true]:enabled')||grid.querySelector(':enabled')
      focus?.focus({preventScroll:true})
    },
    close(){dialog.close()}
  }
}
