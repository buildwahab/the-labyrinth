import {execFileSync} from 'node:child_process'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const dir=(process.env.OUTPUT||'../Labyrinth-delivery')+'/Final'
const checks=process.argv.includes('--gameplay')?[['Gameplay',24,1920]]:[['60',60,3840],['30',30,3840]]
for(const [name,seconds,width] of checks){
  const file=dir+'/Labyrinth-'+name+'.mp4'
  const opts={maxBuffer:32*1024*1024,windowsHide:true}
  const data=JSON.parse(execFileSync(process.env.FFPROBE||'ffprobe',['-v','error','-show_streams','-show_format','-of','json',file],opts))
  const [v,a]=data.streams
  assert.equal(v.codec_name,'h264')
  assert.equal(v.width,width)
  assert.equal(v.height,width*9/16)
  assert.equal(v.avg_frame_rate,'60/1')
  const decoded=execFileSync(process.env.FFMPEG||'ffmpeg',['-v','error','-xerror','-hwaccel','cuda','-hwaccel_output_format','cuda','-i',file,'-map','0:v','-fps_mode','passthrough','-progress','pipe:1','-f','null','-'],opts).toString()
  const frames=Number([...decoded.matchAll(/^frame=(\d+)/gm)].at(-1)?.[1])
  assert.equal(frames,seconds*60)
  assert.equal(+v.nb_frames,frames)
  assert.equal(+v.duration,seconds)
  assert.equal(+v.start_time,0)
  assert.equal(a.codec_name,'aac')
  assert.equal(a.channels,2)
  assert.equal(+a.sample_rate,44100)
  assert(Math.abs(+a.start_time)<.001&&Math.abs(+a.duration-seconds)<.025)
  const raw=execFileSync(process.env.FFMPEG||'ffmpeg',['-v','error','-xerror','-i',file,'-map','0:a','-f','s16le','pipe:1'],opts)
  const samples=new Int16Array(raw.buffer,raw.byteOffset,raw.length/2)
  let peak=0,diff=0,rms=0
  for(let i=0;i<samples.length;i+=2){
    peak=Math.max(peak,Math.abs(samples[i]),Math.abs(samples[i+1]))
    diff+=Math.abs(samples[i]-samples[i+1])
    rms+=samples[i]**2+samples[i+1]**2
  }
  assert(diff>samples.length*2&&peak>1000)
  console.log(JSON.stringify({name,width,height:v.height,rate:v.avg_frame_rate,frames,
    seconds:+v.duration,container:+data.format.duration,audioSeconds:+a.duration,channels:a.channels,hz:+a.sample_rate,
    bytes:+data.format.size,bitrate:+v.bit_rate,peak,channelDifference:diff*2/samples.length,
    rmsDb:10*Math.log10(rms/samples.length/32768**2)}))
}
if(!process.argv.includes('--gameplay')){
  const path=dir+'/Stills',images=readdirSync(path).filter(n=>n.endsWith('.png'))
  assert.equal(images.length,20)
  for(const name of images){
    const data=readFileSync(path+'/'+name)
    assert.equal(data.toString('ascii',1,4),'PNG')
    assert.equal(data.readUInt32BE(16),3840)
    assert.equal(data.readUInt32BE(20),2160)
  }
  console.log(images.length,'native 3840 x 2160 PNG files')
}
