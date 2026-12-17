// Estimate margins with a small, bounded sample. Only clip uniform, neutral
// borders; keep a safety row and never modify the original bytes.
export function marginBox(image){
 const w=160,h=Math.min(1200,Math.max(100,Math.round(w*image.naturalHeight/image.naturalWidth)))
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d')
 if(!ctx)return
 try{
  ctx.drawImage(image,0,0,w,h)
  const data=ctx.getImageData(0,0,w,h).data
  function scan(edge,line,step,advance){
   for(let i=0;i<edge*.12;i++){
    let black=true,white=true
    for(let j=0;j<line;j++){
     const p=4*(advance(i)+j*step)
     if(data[p+3]<16)continue
     if(Math.max(data[p],data[p+1],data[p+2])>7)black=false
     if(Math.min(data[p],data[p+1],data[p+2])<248)white=false
     if(!black&&!white)return Math.max(0,i-1)/edge
    }
   }
   return 0
  }
  return {top:scan(h,w,1,i=>i*w),bottom:scan(h,w,1,i=>(h-i-1)*w),left:scan(w,h,w,i=>i),right:scan(w,h,w,i=>w-i-1)}
 }catch{return null}
}
export function fitPanel(target,img,trim){
 let width=img.naturalWidth,height=img.naturalHeight
 const box=trim&&marginBox(img)
 if(box){
  const scale=1-box.left-box.right
  target.style.overflow='hidden'
  img.style.width=100/scale+'%'
  img.style.transform='translate(-'+box.left*100+'%,-'+box.top*100+'%)'
  width*=scale
  height*=1-box.top-box.bottom
 }
 target.style.aspectRatio=width+'/'+height
}
export function autoReader({view,active,canMove,atEnd,follow,toast}){
 let frame=0
 function stop(){
  cancelAnimationFrame(frame);frame=0
 }
 function start(){
  stop()
  let last=0,remainder=0,waiting=0
  function draw(now){
   const b=active()
   if(!b||!canMove()||document.hidden)return stop()
   const delta=Math.min(80,now-(last||now));last=now
   const page=view.querySelector('.strip>div[data-index="'+(b.page-1)+'"] img')
   if(page?.classList.contains('failed')){stop();toast('Tocá la página para reintentar.');return}
   if(page?.naturalWidth){
    remainder+=delta*(Number(b.speed)||46)/1000
    if(remainder>=1){
     const amount=Math.floor(remainder)
     remainder-=amount;view.scrollTop+=amount
    }
   }
   if(view.scrollTop+view.clientHeight>=view.scrollHeight-2){
    if(!waiting)waiting=now
    if(now-waiting>1100&&atEnd()){follow();stop();return}
    if(now-waiting>4000){stop();toast('Fin del capítulo.');return}
   }else waiting=0
   frame=requestAnimationFrame(draw)
  }
  frame=requestAnimationFrame(draw)
 }
 for(const name of ['wheel','pointerdown','touchstart'])view.addEventListener(name,stop,{passive:true})
 document.addEventListener('visibilitychange',stop)
 document.addEventListener('keydown',stop,true)
 return {start,stop,running:()=>!!frame}
}
