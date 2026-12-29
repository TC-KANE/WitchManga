import {load} from '../transport'
import {publicLink} from '../../openweb'
const pc='https://www.peppercarrot.com'
export const pepper={source:'Pepper&Carrot',title:'Pepper & Carrot',description:'Pepper es una joven bruja que aprende a hacer magia junto a su gato Carrot en el mundo de Hereva.',original:'Pepper & Carrot',author:'David Revoy · CC BY 4.0',kind:'Cómic',ref:'pepper',url:pc,poster:pc+'/cache/gfx_Pepper-and-Carrot_by-David-Revoy_E39_480x399px_89q_330229.jpg'}

async function chapters(b,{lang,force}){
  const lists=await Promise.allSettled((lang==='both'?['es','en']:[lang]).map(async l=>{
   const url=pc+'/'+l+'/webcomics/peppercarrot.html'
   const root=document.createElement('template'),found=new Map()
   root.innerHTML=await load(url,false,undefined,{force})
   for(const a of root.content.querySelectorAll('a[href]')){
    const id=publicLink(a.getAttribute('href'),url)
    if(!id||!id.startsWith(pc+'/'+l+'/webcomic/'))continue
    const m=new URL(id).pathname.match(/\/ep(\d+)_[^/]+\.html$/)
    if(m)found.set(id,{id,num:Number(m[1]),label:a.textContent.trim()||a.title||'Ep. '+m[1],lang:l,credit:b.author})
   }
   return [...found.values()]
  }))
  const rows=lists.flatMap(x=>x.value||[]).sort((a,b)=>b.num-a.num)
  if(!rows.length)throw Error('No se pudo consultar Pepper & Carrot.')
  return rows

}
async function pages(b,c,ctx){
  const html=await load(c.id,false,undefined,{force:ctx.force})
  return [...new Set([...html.matchAll(/src="(https:\/\/www\.peppercarrot\.com\/0_sources\/[^"]+\/low-res\/[^"]+\.(?:jpg|png|webp))"/g)].map(x=>x[1]))]

}
export const pepperAdapter={id:'Pepper&Carrot',label:'Pepper & Carrot',mode:'open-license',
 match:hit=>['www.peppercarrot.com','peppercarrot.com'].includes(new URL(hit.url).hostname),
 resolve:async()=>[{...pepper}],chapters,pages}

