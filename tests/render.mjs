import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {launch} from './hardware.mjs'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
const mode=process.argv[2]||'preview',preview=mode==='preview',gameplay=mode==='gameplay'
if(!['preview','master','gameplay'].includes(mode))throw Error('Use preview, master or gameplay')
const dir=process.env.OUTPUT||'../Labyrinth-delivery'
const width=preview?640:gameplay?1920:3840,height=width*9/16
const {browser,page}=await launch(width,height)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
try{
 await page.goto((process.env.GAME_URL||'http://127.0.0.1:3000/')+'?capture&record&fast&api=gl&mode=story&q='+(preview?2:3))
 await page.waitForFunction(()=>window.lab||window.loadError,null,{timeout:180000})
 console.log(await page.evaluate(async ({data,gameplay})=>{
   const {sequence}=await import('./tests/sequence.js')
   window.frame=sequence(lab,JSON.parse(data),gameplay)
   const gl=lab.renderer.getContext()
   return [gl.drawingBufferWidth,gl.drawingBufferHeight,lab.world.quality]
 },{data:readFileSync(process.env.TAPE||'tests/delta-inputs.json','utf8'),gameplay}))
 if(preview){
   const sheet=await page.evaluate(()=>{
     const sheet=document.createElement('canvas')
     sheet.width=1440;sheet.height=2592
     const ctx=sheet.getContext('2d')
     for(let f=0;f<3600;f++){
       const show=f%45===20
       frame(f,show)
       if(!show)continue
       const i=Math.floor(f/45),x=i%5*288,y=Math.floor(i/5)*162
       ctx.drawImage(lab.renderer.domElement,x,y,288,162)
       ctx.font='bold 14px Arial';ctx.fillStyle='#fff';ctx.fillText((f/60).toFixed(1),x+4,y+18)
     }
     return sheet.toDataURL('image/jpeg',.94).split(',')[1]
   })
   writeFileSync(dir+'/proof.jpg',Buffer.from(sheet,'base64'))
 }
 if(!preview){
   const dest=dir+'/'+mode,seconds=gameplay?24:60
   mkdirSync(dest,{recursive:true})
   const stills=[1,4,6,8,10,12,14,16,18,19,22,25,28,32,38,40,41,48,52,57]
   const ff=spawn(process.env.FFMPEG||'ffmpeg',['-loglevel','error','-f','image2pipe','-framerate','60','-c:v','mjpeg','-i','pipe:0',
     '-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
     '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-c:v','h264_nvenc','-preset','p5',
     '-rc','constqp','-qp','16','-bf','0','-g','60','-forced-idr','1','-force_key_frames','expr:gte(t,n_forced*1)',
     '-f','segment','-segment_time','1','-segment_format','h264','-y',dest+'/%02d.h264'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
   const done=once(ff,'close')
   ff.stdin.on('error',console.error)
   const path='/'+randomUUID(),origin=new URL(page.url()).origin
   let received=0
   const server=createServer(async(req,res)=>{
     if(req.headers.origin!==origin||req.method!=='POST'||req.url!==path){res.writeHead(403).end();return}
     res.setHeader('Access-Control-Allow-Origin',origin)
     const bytes=[]
     for await(const chunk of req)bytes.push(chunk)
     if(ff.exitCode!==null){res.writeHead(500).end();return}
     if(!ff.stdin.write(Buffer.concat(bytes)))await once(ff.stdin,'drain')
     received++
     res.end()
   })
   server.listen(0,'127.0.0.1')
   await once(server,'listening')
   const url='http://127.0.0.1:'+server.address().port+path
   try{
     await page.evaluate(({width,height,url})=>{
       const canvas=lab.renderer.domElement
       if(canvas.width!==width||canvas.height!==height)throw Error('Wrong resolution')
       window.base64=async blob=>(await new Promise((resolve,reject)=>{
         const fr=new FileReader()
         fr.onload=()=>resolve(fr.result);fr.onerror=reject;fr.readAsDataURL(blob)
       })).split(',')[1]
       window.batch=async({sec,still})=>{
         let shot,report,pending
         const capture=(type,q)=>new Promise(r=>canvas.toBlob(r,type,q))
         for(let i=0;i<60;i++){
           report=frame(sec*60+i)
           if(i===24&&still)shot=await base64(await capture('image/png'))
           const jpg=await capture('image/jpeg',.99)
           if(!jpg)throw Error('Canvas unavailable')
           await pending
           pending=fetch(url,{method:'POST',body:jpg.slice(0,jpg.size,'application/x-www-form-urlencoded')}).then(r=>{if(!r.ok)throw Error('Encoder stopped')})
         }
         await pending
         return {shot,report}
       }
     },{width,height,url})
     const start=Date.now()
     for(let sec=0;sec<seconds;sec++){
       const {shot,report}=await page.evaluate(args=>batch(args),{sec,still:!gameplay&&stills.includes(sec)})
       if(shot)writeFileSync(dest+'/Frame-'+String(sec).padStart(2,'0')+'.png',Buffer.from(shot,'base64'))
       console.log(sec+1,received,Math.round((Date.now()-start)/100)/10,JSON.stringify(report))
     }
   }finally{server.close();ff.stdin.end()}
   if((await done)[0]!==0||received!==seconds*60)throw Error('Incomplete render')
   const audio=await page.evaluate(async()=>base64(new Blob([await lab.world.audio.wav()])))
   writeFileSync(dest+'/audio.wav',Buffer.from(audio,'base64'))
 }
}finally{await browser.close()}
if(errors.length)throw Error(errors.join(','))
