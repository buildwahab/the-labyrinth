import {chromium} from 'playwright'
const executablePath=process.env.CHROME||chromium.executablePath()
export async function launch(width=1280,height=720){
 const browser=await chromium.launch({executablePath,args:['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']})
 const page=await browser.newPage({viewport:{width,height}})
 page.on('pageerror',e=>console.error(e))
 page.on('console',m=>{if(m.type()==='error') console.error(m.text().slice(0,300))})
 const info=await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo')
 console.log(info.gpu.auxAttributes.glRenderer,info.gpu.devices.map(d=>d.deviceString))
 return {browser,page}
}
