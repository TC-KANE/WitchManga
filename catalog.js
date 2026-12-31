export const adultHost=h=>/(^|\.)(leermanhwas\.com|manhwa18\.com|manwha18\.com)\.?$/i.test(h)
export const retiredHost=h=>/(^|\.)(mangadex\.org|mangadex\.network|vermanwha\.com|manwhaweb\.com)$/i.test(h)
// Temporarily withdrawn on confirmed user-device failures (2026-12-29).
// Existing library entries and offline chapters are preserved.
export const pausedHost=h=>/(^|\.)(lectorxd\.com|olympusxyz\.com|olympusbiblioteca\.com)$/i.test(h)
export const autoSource=h=>!retiredHost(h)&&!pausedHost(h)
export const preferredHost=h=>/^(?:www\.)?(?:vermanhwa\.com|manhwaweb\.com|manwhas\.net)$/i.test(h)
export const sourcePriority=h=>preferredHost(h)?1:0
export const directSites=[
 ['VerManhwa','vermanhwa.com','es','/',/^\/(?:manga|manhwa|manhua|manwha|series|serie|obra|title|comic)\/[^/]+\/?$/],
 ['ManhwaWeb','www.manhwaweb.com','es','/library?buscar={q}',/^\/(?:manhwa|manga|manhua|manwha|series|serie|obra|title|comic)\/[^/]+\/?$/],
 ['Manwhas.net','manwhas.net','es','/',/^\/(?:manhwa|manwhas|manga|manhua|manwha|series|serie|obra|title|comic)\/[^/]+\/?$/],
 ['Olympus','olympusxyz.com','es','/',/^\/series\/[\w-]+\/?$/],
 ['Lector XD','lectorxd.com','es','/catalogo',/^\/(?:manga|manhwa|manhua|comic)\/[\w-]+\/?$/],
 ['Ragnarok Scanlation','ragnarokscanlation.org','en','/',/^\/series\/[\w-]+\/?$/],
 ['TMO · LectorTMO (alternativa)','lectortmo.online','es'],
 ['LeerManhwas','leermanhwas.com','es','/search/?s={q}',/^\/manhwa\/[\w-]+\/?$/],
 ['Manhwa18','manhwa18.com','en'],
 ['Asura Scans','asurascans.com','en','/',/^\/comics\/[\w-]+\/?$/],
 ['Tapas','tapas.io','en','/search?q={q}',/^\/series\/[\w-]+\/?$/],
 ['GlobalComix','globalcomix.com','en','/',/^\/c\/[\w-]+\/?$/],
 ['MangaToon','mangatoon.mobi','both','/{lang}/',/^\/(?:es|en)\/[^/]+$/],
 ['WEBTOON','www.webtoons.com','both','/{lang}/'],
 ['MANGA Plus','mangaplus.shueisha.co.jp','both','/',null,true],
 ['MoarManga','www.moarmanga.com','es','/es/'],
 ['Pepper & Carrot','www.peppercarrot.com','both','/{lang}/'],
 ['MANGA UP!','global.manga-up.com','en','/',/^\/manga\/\d+(?:\/\d+)?\/?$/,true],
 ['J-Novel Club · Manga','j-novel.club','en','/series?type=manga',/^\/series\/[\w-]+\/?$/,true],
 ['Tappytoon','www.tappytoon.com','en','/en/comics/home',null,true],
 ['VIZ · Shonen Jump','www.viz.com','en','/shonenjump',null,true],
 ['Manta','manta.net','en','/en',null,true],
 ['Comikey','comikey.com','en','/comics/',null,true],
 ['K MANGA','kmanga.kodansha.com','en','/',null,true],
 ['Pocket Comics','www.pocketcomics.com','en','/',null,true],
 ['Toomics','toomics.com','both','/',null,true,true],
 ['Lezhin Comics','www.lezhinus.com','en','/en',null,true,true]
].map(([name,host,lang,path='/',pattern,external=false,mature=false])=>({name,host,lang,path,pattern,external,domain:host.replace(/^www\./,''),adult:mature||adultHost(host)}))
export const enabled=(s,p)=>!s||(!s.adult||p.adult)&&(p.lang==='both'||s.lang==='both'||p.lang===s.lang)
export const siteFor=h=>directSites.find(s=>h===s.domain||h.endsWith('.'+s.domain))
export const catalogURL=(s,lang,q)=>'https://'+s.host+(s.path.includes('{q}')&&!q?'/':s.path.replace('{lang}',lang==='en'?'en':'es').replace('{q}',encodeURIComponent(q).replaceAll('%20','+')))

// A registry update may change relative search routes only on shipped hosts.
// Neither origin, language, mature rating nor parser code can be overridden.
const original=new Map(directSites.map(s=>[s.domain,s.path]))
export function configureCatalog(routes={}){
 if(!routes||typeof routes!=='object'||Array.isArray(routes))throw Error('Catálogo inválido')
 for(const [host,path] of Object.entries(routes)){
  if(!original.has(host)||typeof path!=='string'||path.length>256||!/^\/(?!\/)[\w.%/=?&+-]*$/.test(path.replaceAll('{q}','Q').replaceAll('{lang}','es'))||path.includes('..'))throw Error('Ruta no permitida')
  const u=new URL(path,'https://'+host)
  if(u.hostname!==host||u.protocol!=='https:')throw Error('Dominio no permitido')
 }
 for(const site of directSites)site.path=(site.domain==='manhwaweb.com'&&routes[site.domain]==='/'?undefined:routes[site.domain])??original.get(site.domain)
}

