// Shared, device-local policy. No adapter is allowed to override it.
export const languages=lang=>lang==='es'?['es','es-la']:lang==='en'?['en']:['es','es-la','en']
export const acceptLanguage=(lang,code)=>languages(lang).includes(code)||code==='und'
let offlineOptions,offlineSetting=false
export const isOffline=()=>{
 if(globalThis.navigator?.onLine===false)return true
 try{const raw=localStorage.getItem('wr-options')||'{}';if(raw!==offlineOptions){offlineSetting=JSON.parse(raw).offline===true;offlineOptions=raw}return offlineSetting}catch{return false}
}
export const category=lang=>/^ja/.test(lang)?'Manga':/^ko/.test(lang)?'Manhwa':/^zh/.test(lang)?'Manhua':'Cómic'
export function restriction(message=''){
 return /contenido restringido|restringido por los ajustes|restringió el acceso|acceso restringido|visor oficial|no está disponible|demasiadas consultas|limitó las consultas/i.test(message)
}
export const offlineError=()=>Object.assign(new Error('Modo sin conexión · solo datos de este dispositivo.'),{code:'OFFLINE'})
export function useContext(lang,adult,options={}){
 return {...options,lang:['es','en','both'].includes(lang)?lang:'es',adult:adult===true}
}
