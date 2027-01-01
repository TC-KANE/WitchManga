// Small, temporary grace window for strip rows that leave the preload area.
// Retain no more than four offscreen nodes or 24 MiB of decoded pixel estimates.
export function createPanelRetention({grace=1500,maxRows=4,maxBytes=24*1024*1024,release,setTimer=setTimeout,clearTimer=clearTimeout}={}){
 const items=new Map()
 let bytes=0
 const weight=img=>img.naturalWidth&&img.naturalHeight?img.naturalWidth*img.naturalHeight*4:8*1024*1024
 function trim(){while(items.size>maxRows||bytes>maxBytes)evict(items.keys().next().value)}
 function forget(row){
  const old=items.get(row)
  if(!old)return
  clearTimer(old.timer);bytes-=old.bytes;items.delete(row)
  return old
 }
 function evict(row){
  const old=forget(row)
  if(old)release(row,old.img)
 }
 return {
  retain(row,img){
   if(items.get(row)?.img===img)return
   forget(row)
   const item={img,bytes:weight(img)}
   item.timer=setTimer(()=>evict(row),grace)
   items.set(row,item);bytes+=item.bytes;trim()
  },
  update(row,img){const item=items.get(row);if(item?.img===img){bytes-=item.bytes;item.bytes=weight(img);bytes+=item.bytes;trim()}},
  reenter:forget,
  clear(){for(const row of items.keys())forget(row)}
 }
}
