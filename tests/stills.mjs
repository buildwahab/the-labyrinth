import {launch} from './hardware.mjs'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
const {browser,page}=await launch(3840,2160)
const dest=(process.env.OUTPUT||'../Labyrinth-delivery')+'/alternates'
mkdirSync(dest,{recursive:true})
try{
  await page.goto((process.env.GAME_URL||'http://127.0.0.1:3000/')+'?capture&mode=story&api=gl&q=3&fast')
  await page.waitForFunction(()=>window.lab||window.loadError,null,{timeout:120000})
  await page.evaluate(async data=>{
    const {reviewer}=await import('./tests/reel.js')
    window.step=reviewer(lab,JSON.parse(data))
    window.shot=()=>{
      const canvas=lab.renderer.domElement
      if(canvas.width!==3840||canvas.height!==2160)throw Error('Resolution')
      return canvas.toDataURL().split(',')[1]
    }
  },readFileSync('tests/delta-inputs.json','utf8'))
  for(const [name,t] of Object.entries({Receiver:.3,Meadow:2.4,Spear:19.58,Relay:58.5,Flare:61.73,Nest:112.8,Fuse:173.85,Pipe:227.55,Capacitor:279.75,Valve:356.64})){
    const data=await page.evaluate(n=>{
      step(Math.max(0,n-59),1/60,false)
      for(let j=Math.max(1,n-58);j<n;j++)step(j,1/60,false)
      step(n,1/60,true)
      return shot()
    },Math.round(t*60))
    writeFileSync(dest+'/'+name+'.png',Buffer.from(data,'base64'))
    console.log(name)
  }
  for(const [name,pos,target,fov,dark] of [
    ['Dusk',[27,4.5,29],[-6,16,-48],56,.53],
    ['East',[6,32,298],[0,22,-48],55,.36],
    ['Rings',[0,918,8],[0,0,0],62,.05],
    ['Canopy',[-15,51,-64],[-17,29,76],54,.44]
  ]){
    const data=await page.evaluate(({pos,target,fov,dark})=>{
      const {camera,world}=lab
      camera.position.set(...pos);camera.lookAt(...target);camera.fov=fov;camera.updateProjectionMatrix()
      world.hands.root.visible=world.avatar.root.visible=false
      for(const r of world.rigs)r.root.visible=false
      world.props.update(camera)
      lab.draw(.016,lab.run.elapsed,dark,false)
      return shot()
    },{pos,target,fov,dark})
    writeFileSync(dest+'/'+name+'.png',Buffer.from(data,'base64'))
    console.log(name)
  }
}finally{await browser.close()}
