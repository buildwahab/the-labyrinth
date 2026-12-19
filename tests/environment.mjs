// Isolated visual fixtures. The separate campaign replay never relocates the player.
import {launch} from './hardware.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {browser,page}=await launch(960,540)
try{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
  await page.goto((process.env.GAME_URL||'http://127.0.0.1:3000/')+'?capture&api=gl&mode=story&fast&q=2')
  await page.waitForFunction(()=>window.lab||window.loadError,null,{timeout:120000})
  const {sheet,...result}=await page.evaluate(async()=>{
    const {names}=await import('./src/sectors.js')
    const s=lab.start(),{maze,scene}=lab.world,{p}=s
    s.skip()
    const sheet=document.createElement('canvas')
    sheet.width=1200;sheet.height=675
    const ctx=sheet.getContext('2d')
    const take=(i,name)=>{
      lab.paint(1/60)
      const x=i%3*400,y=Math.floor(i/3)*225
      ctx.drawImage(lab.renderer.domElement,x,y,400,225)
      ctx.fillStyle='white';ctx.font='bold 15px Arial'
      ctx.fillText(name,x+10,y+20)
    }
    const materials=new Set(),textures=new Set()
    for(let i=0;i<8;i++){
      const spot=maze.cells.find(c=>c.sector===i&&c.band>=7&&Math.cos(c.angle-i*Math.PI/4)>.996&&maze.clear(c,c,1.4))
      if(!spot)throw Error('No clear fixture in '+names[i])
      const target=maze.cells.filter(c=>c!==spot&&c.sector===i&&Math.hypot(c.x-spot.x,c.z-spot.z)<65&&maze.clear(c,spot,.4))
        .sort((a,b)=>Math.hypot(b.x-spot.x,b.z-spot.z)-Math.hypot(a.x-spot.x,a.z-spot.z))[0]||maze.spawn
      Object.assign(p,{x:spot.x,z:spot.z,yaw:Math.atan2(spot.x-target.x,spot.z-target.z),pitch:.07})
      s.tick(1/60,{})
      if(s.zone!==names[i])throw Error('Unexpected zone '+s.zone)
      take(i,names[i])
      scene.traverse(o=>{
        if(!o.matrixWorld.elements.every(Number.isFinite))throw Error('Invalid transform on '+o.name)
        if(!o.material)return
        for(const m of [o.material].flat())materials.add(m)
      })
    }
    for(const m of materials)for(const [name,v] of Object.entries(m)){
      if(!v?.isTexture||v.isRenderTargetTexture)continue
      if(!(v.image?.width>0&&v.image?.height>0))throw Error('Missing '+name+' on '+m.name)
      textures.add(v)
    }
    const hatch=maze.hides.find(h=>maze.clear(h,h,.36))
    p.x=hatch.x;p.z=hatch.z
    s.action('KeyE')
    if(!p.underground)throw Error('Refuge entry')
    s.action('KeyF')
    for(let j=0;j<90;j++)s.tick(1/60,{forward:1})
    take(8,'Refuge')
    const health=s.health
    for(let j=0;j<1360;j++)s.tick(1/60,{})
    if(p.underground||s.health!==health||p.y<0)throw Error('Refuge timeout')
    return {materials:materials.size,textures:textures.size,sectors:names.length,health,sheet:sheet.toDataURL('image/jpeg',.94).split(',')[1]}
  })
  writeFileSync((process.env.OUTPUT||'../Labyrinth-delivery')+'/environment.jpg',Buffer.from(sheet,'base64'))
  console.log(result)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
