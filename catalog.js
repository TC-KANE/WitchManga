export const adultHost=h=>/(^|\.)(leermanhwas\.com|manhwa18\.com|manwha18\.com)\.?$/i.test(h)
export const directSites=[
 ['Olympus','olympusxyz.com','es','/',/^\/series\/[\w-]+\/?$/],
 ['ManhwaWeb','manhwaweb.com','es'],
 ['TMO · LectorTMO (alternativa)','lectortmo.online','es'],
 ['LeerManhwas','leermanhwas.com','es','/search/?s={q}',/^\/manhwa\/[\w-]+\/?$/],
 ['Manhwa18','manhwa18.com','en'],
 ['Asura Scans','asurascans.com','en','/',/^\/comics\/[\w-]+\/?$/],
 ['Tapas','tapas.io','en','/search?q={q}',/^\/series\/[\w-]+\/?$/],
 ['GlobalComix','globalcomix.com','en','/',/^\/c\/[\w-]+\/?$/],
 ['MangaToon','mangatoon.mobi','both','/{lang}/',/^\/(?:es|en)\/[^/]+$/],
 ['WEBTOON','www.webtoons.com','both','/{lang}/'],
 ['MangaDex','mangadex.org','both'],
 ['MANGA Plus','mangaplus.shueisha.co.jp','both'],
 ['MoarManga','www.moarmanga.com','es','/es/'],
 ['Pepper & Carrot','www.peppercarrot.com','both','/{lang}/']
].map(([name,host,lang,path='/',pattern])=>({name,host,lang,path,pattern,domain:host.replace(/^www\./,''),adult:adultHost(host)}))
export const enabled=(s,p)=>!s||(!s.adult||p.adult)&&(p.lang==='both'||s.lang==='both'||p.lang===s.lang)
export const siteFor=h=>directSites.find(s=>h===s.domain||h.endsWith('.'+s.domain))
export const catalogURL=(s,lang,q)=>'https://'+s.host+(s.path.includes('{q}')&&!q?'/':s.path.replace('{lang}',lang==='en'?'en':'es').replace('{q}',encodeURIComponent(q).replaceAll('%20','+')))
