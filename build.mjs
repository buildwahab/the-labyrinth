// Export the existing static production files without modifying the working tree.
import {cp, mkdir, readFile, writeFile, rm} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
const root=fileURLToPath(new URL('.',import.meta.url))
const out=join(root,'dist')
await mkdir(out,{recursive:true})
for(const name of ['index.html','boot.js','style.css','mobile.css','inventory.css','survey.css','mark.svg','src','assets','vendor','ATTRIBUTION.md','docs/nature.md','docs/decay.md','docs/architecture.md','docs/render.md']){
  await cp(join(root,name),join(out,name),{recursive:true})
}
// The public entry point accepts only player-facing run settings.
const boot=join(out,'boot.js')
const code=await readFile(boot,'utf8')
await writeFile(boot,code.replace('const query=new URLSearchParams(location.search)',`const query=new URLSearchParams(location.search)
for(const key of [...query.keys()])if(!['mode','seed'].includes(key))query.delete(key)`))
await rm(join(out,'src','study.js'),{force:true})
await rm(join(out,'launch.py'),{force:true})
console.log('Static game exported to',out)
