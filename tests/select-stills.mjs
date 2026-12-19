import {copyFileSync,mkdirSync} from 'node:fs'
const base=process.env.OUTPUT||'../Labyrinth-delivery'
const selections=[
  ['Rings','The rings'],['01','Beyond the hills'],['Canopy','Crown of ivy'],['06','Over the parapet'],
  ['Receiver','The transmission'],['10','The threshold'],['12','Opening stroke'],['18','The rotor'],
  ['22','Compression'],['Capacitor','The capacitor'],['Valve','Drain controls'],['Nest','First contact'],
  ['Spear','Brace'],['Flare','Ignition'],['Dusk','Last light'],['40','In pursuit'],
  ['41','Strike'],['48','The airlock'],['52','Closing time'],['57','Array 09']
]
const dest=base+'/Final/Stills'
mkdirSync(dest,{recursive:true})
for(const [i,[source,title]] of selections.entries()){
  const name=/^\d+$/.test(source)?'master/Frame-'+source:'alternates/'+source
  copyFileSync(base+'/'+name+'.png',dest+'/'+String(i+1).padStart(2,'0')+' - '+title+'.png')
}
