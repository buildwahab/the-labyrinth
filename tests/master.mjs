// Assemble integer-second closed GOPs and their matching game audio.
// Use the same FFmpeg/NVENC installation for rendering and mastering.
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,appendFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'

const base=process.env.OUTPUT||'../Labyrinth-delivery'
const dest=base+'/Final'
mkdirSync(dest,{recursive:true})
const ff=(...args)=>execFileSync(process.env.FFMPEG||'ffmpeg',['-loglevel','error','-y',...args],{windowsHide:true})
const rate=44100
const short=[[0,3],[6,8],[10,12],[14,16],[17,20],[22,23],[25,26],[27,29],[31,33],[38,42],[47,49],[50,53],[56,59]]
// Original score. Soft beating fifths and harmonics in the opening,
// then plucked strings, low drum transients and a two-octave final lift.
function score(duration){
  const frames=duration*rate,mix=new Float32Array(frames*2),k=2*Math.PI
  const {sin,exp,min,max}=Math
  function voice(start,length,frequency,gain,pan,kind){
    const offset=Math.round(start*rate)
    for(let i=0;i<length*rate&&i+offset<frames;i++){
      const t=i/rate,phase=t*k*frequency
      let v
      if(kind==='drum')v=exp(-4*t)*(sin(phase+13*(1-exp(-32*t)))+.37*sin(phase*2.004)*exp(-6*t))
      else if(kind==='bell')v=exp(-2.4*t)*(sin(phase)+.34*sin(phase*2.004)+.14*sin(phase*3.01))
      else v=min(1,t/.78)*min(1,(length-t)/1.5)*(.63+.22*sin(1.7*t+pan))*
        (sin(phase+.25*sin(3*t))+.31*sin(phase*2.001)+.16*sin(phase*3.003)+.09*sin(phase*5))
      v*=gain*min(1,t*240,(length-t)*12)
      mix[2*(offset+i)]+=v*(1-pan)
      mix[2*(offset+i)+1]+=v*(1+pan)
    }
  }
  const fast=duration===30
  const roots=[36.71,36.71,29.14,32.7,36.71,43.65,38.89,36.71,29.14,32.7,27.5,36.71]
  for(let bar=0;bar<12;bar++){
    const len=duration/12,at=bar*len,f=roots[bar]
    const end=bar===11
    for(const side of [-1,1]){
      voice(at,len+1.25,f*2*(1+side*.002),.047,.44*side)
      voice(at+.15,len+1.2,f*3*(1+side*.003),.025,-.55*side)
      if(end||bar<3)voice(at+.35,len+.7,f*8*(1+side*.0015),.013,.7*side)
    }
    if(bar===7)continue
    const steps=bar<2||end?1:bar<6?5:10
    for(let j=0;j<steps;j++){
      const time=at+j*len/steps
      if(!j||j%4===0)voice(time,1.45,f*1.22,.14,0,'drum')
      if(bar>0&&bar!==6){
        const note=f*[4,6,8,9,6][j%5],pan=(j%2?1:-1)*.35
        voice(time,1.7,note,(end?.05:.025),pan,'bell')
        voice(time+(fast?.1875:.375),1.5,note,.009,-pan,'bell')
      }
    }
  }
  for(const beat of fast?[5,11,20,26]:[9,19.6,30,41.45,44,52.8,58.6])voice(beat,1.8,49,.19,0,'drum')
  return mix
}
function assemble(name,ranges,seconds,game=false){
  const input=base+(game?'/gameplay':'/master'),raw=input+'/'+name+'.h264'
  // The segment muxer leaves global SPS/PPS outside the elementary streams.
  // Generate only these two parameter sets from the matching encoder profile.
  const config=ff('-f','lavfi','-i','color=s='+(game?'1920x1080':'3840x2160')+':r=60','-frames:v','1',
    '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-c:v','h264_nvenc','-preset','p5',
    '-rc','constqp','-qp','16','-bf','0','-g','60','-forced-idr','1','-force_key_frames','expr:gte(t,n_forced*1)','-f','h264','pipe:1')
  const sei=config.indexOf(Buffer.from([0,0,0,1,6]))
  assert(sei>0&&(config[4]&31)===7)
  writeFileSync(raw,config.subarray(0,sei))
  const wav=readFileSync(input+'/audio.wav')
  assert.equal(wav.length,44+rate*4*(game?24:60))
  const track=Buffer.alloc(44+rate*4*seconds)
  wav.copy(track,0,0,44)
  track.writeUInt32LE(track.length-8,4)
  track.writeUInt32LE(track.length-44,40)
  const bed=game?null:score(seconds)
  let out=0
  for(const [a,b] of ranges){
    for(let sec=a;sec<b;sec++)appendFileSync(raw,readFileSync(input+'/'+String(sec).padStart(2,'0')+'.h264'))
    const length=(b-a)*rate
    for(let i=0;i<length;i++,out++){
      const edge=Math.min(1,i/400,(length-1-i)/400)
      const fade=Math.min(1,out/3000,(rate*seconds-1-out)/(game?4000:33075))
      for(let c=0;c<2;c++){
        const sample=wav.readInt16LE(44+(a*rate+i)*4+c*2)/32768
        const mixed=game?sample:Math.tanh(1.2*edge*sample+bed[out*2+c])*.96
        track.writeInt16LE(Math.round(32767*mixed*fade),44+out*4+c*2)
      }
    }
  }
  assert.equal(out,rate*seconds)
  const audio=input+'/'+name+'.wav'
  writeFileSync(audio,track)
  ff('-hwaccel','cuda','-hwaccel_output_format','cuda','-r','60','-i',raw,'-i',audio,'-map','0:v','-map','1:a','-c:v','h264_nvenc','-preset','p5','-rc','vbr','-cq','17',
     '-b:v',game?'28M':'100M','-maxrate',game?'42M':'145M','-bufsize',game?'56M':'200M','-spatial-aq','1',
     '-video_track_timescale','60000',
     '-c:a','aac','-b:a','320k','-movflags','+faststart',dest+'/'+name+'.mp4')
  console.log(name,seconds,'seconds')
}
if(process.argv.includes('--gameplay'))assemble('Labyrinth-Gameplay',[[0,24]],24,true)
else{
  assemble('Labyrinth-60',[[0,60]],60)
  assemble('Labyrinth-30',short,30)
}
