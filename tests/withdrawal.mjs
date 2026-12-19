// Campaign daylight-to-night transfers, hiding and safe dawn. Time jumps are
// limited to the middle of the night to isolate lift and withdrawal behavior.
import assert from 'node:assert/strict'
import {createPack} from '../src/pack.js'
import {createMaze} from '../src/maze.js'
import {createPlayer} from '../src/survival.js'
import {cycleAt} from '../src/cycle.js'
const dt=1/20
for(const [mode,start,dawn,target] of [['story',1020,1320,6],['nightmare',600,1020,8]]){
  let longest=0
  for(let i=0;i<4;i++){
    const maze=createMaze('DELTA',mode),p=createPlayer(maze),pack=createPack(maze,mode)
    const post=maze.terminals[i]||{x:0,z:-67}
    p.x=post.x;p.z=post.z
    let retired=0,peak=0
    const s={active:new Set(),nest:false}
    for(let j=-100;j<2600;j++){
      const t=j*dt, c=cycleAt(t<65?start+t:dawn+t-65,mode)
      maze.update(dt,false,p,c.closing,c)
      if(t>10)p.hidden=true
      const hit=pack.update(dt,p,false,c,s)
      if(p.hidden||t>=65)assert.equal(hit,null,'protected player took damage')
      const hunters=pack.enemies.filter(e=>!['retreat','submerge'].includes(e.state))
      if(t>=65)assert.equal(hunters.length,0,'dawn must prevent new attacks')
      if(t>65&&pack.enemies.length===0){retired=t-65;break}
      peak=Math.max(peak,hunters.length)
      assert.ok(pack.enemies.length<=8)
    }
    assert.equal(peak,target)
    assert.ok(retired>0&&retired<65)
    longest=Math.max(longest,retired)
  }
  console.log(mode,target,'active hunters; longest physical withdrawal',longest.toFixed(2),'seconds')
}
