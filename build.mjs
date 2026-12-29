import {build} from 'esbuild'
import {readFileSync as read,writeFileSync,mkdirSync} from 'node:fs'
const js=(await build({entryPoints:['start.js'],inject:['./scoped.js'],bundle:true,write:false,minify:true,format:'iife',target:'chrome110',define:{'import.meta.url':'"file:///reader.js"'}})).outputFiles[0].text
let fonts=''
for(const [name,weight] of [['montserrat',500],['montserrat',700],['lora',400]]){
 const src=read('node_modules/@fontsource/'+name+'/files/'+name+'-latin-'+weight+'-normal.woff2','base64')
 fonts+='@font-face{font-family:'+name+';font-weight:'+weight+';src:url(data:font/woff2;base64,'+src+')}'
}
mkdirSync('dist',{recursive:true})
writeFileSync('dist/WitchManga.html',read('index.html','utf8').replace('/*STYLE*/',()=>fonts+read('style.css','utf8')).replace('/*SCRIPT*/',()=>js.replace(/<\/script/gi,'<\\/script')))
writeFileSync('dist/licenses.txt',read('THIRD_PARTY.txt','utf8')+'\n\n'+read('LICENSE','utf8'))
