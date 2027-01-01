import http.server, threading, functools, os, json, tempfile, zipfile, urllib.parse
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from PIL import Image
from io import BytesIO
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8862),functools.partial(http.server.SimpleHTTPRequestHandler,directory='dist'))
threading.Thread(target=srv.serve_forever,daemon=True).start()
tmp=tempfile.TemporaryDirectory()
def picture(color):
 b=BytesIO();Image.new('RGB',(650,900),color).save(b,format='PNG');return b.getvalue()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--disable-gpu'])
 t=browser.new_page(has_touch=True,viewport={'width':390,'height':800})
 errors=[];requests=[];broken=True
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.on('console',lambda x:print(x.text[:120]) if x.type=='error' else None)
 t.set_default_timeout(3700)
 def fulfill(r):
  url=urllib.parse.parse_qs(urllib.parse.urlsplit(r.request.url).query)['url'][0]
  requests.append(url)
  if url=="https://primary.test/chapter-1":return r.fulfill(status=404)
  if url=='https://lectorxd.com/manga/el-hijo-de-la-familia-noble':return r.fulfill(status=403)
  if 'bing.com/search?' in url and 'Atlas' in url:
   return r.fulfill(body='<rss><channel>'+''.join('<item><title>Atlas</title><link>https://'+host+'.test/manga/atlas</link></item>' for host in ['abreviado','completo'])+'</channel></rss>')
  if url.endswith('/manga/atlas'):
   n=8 if 'completo.' in url else 2
   return r.fulfill(body='<html lang="en"><title>Atlas</title>'+''.join('<a href="/chapter-'+str(i)+'">Chapter '+str(i)+'</a>' for i in range(1,n+1))+'</html>')

  if 'bing.com/search?' in url and 'Orion' in url:
   return r.fulfill(body='<rss><channel>'+''.join('<item><title>Orion</title><link>https://'+host+'.test/manga/orion</link></item>' for host in ['castellano','english','unknown'])+'</channel></rss>')
  if url.endswith('/manga/orion'):
   hint=' lang="es-AR"' if 'castellano.' in url else ' lang="en-US"' if 'english.' in url else ''
   return r.fulfill(body='<html'+hint+'><title>Orion</title><a href="/chapter-3">Chapter 3</a><a href="/chapter-4">Chapter 4</a></html>')
  if url.endswith('/chapter-3'):
   return r.fulfill(headers={'X-Reader-URL':'https://images.test/dir/3'},body='<div id="readerarea"><img data-src="data:image/png," data-lazy-src="first.webp"><picture><source srcset="second.webp 800w"><img src="placeholder.jpg"></picture><img src="/covers/4.jpeg"></div>')
  if url.endswith('/chapter-4'):
   return r.fulfill(body='<script type="application/json">{"chapter":{"pages":[{"url":"/failed.webp"}]}}</script>')
  if url.endswith('/failed.webp') and broken:return r.fulfill(status=404)
  if 'webtoons.com/' in url:return r.fulfill(body='<html></html>')
  if 'duckduckgo.com' in url:
   return r.fulfill(body='<a class="result__a" href="https://manga.test/manga/historia">Historia</a>')
  if 'bing.com/search?' in url and 'Sample' in url:
   return r.fulfill(body='<rss><channel><item><title>Sample safe</title><link>https://safe.test/manga/sample-safe</link></item><item><title>Sample erotica +18</title><link>https://adult.test/manga/sample-erotica</link></item><item><title>Sample removed</title><link>https://mangadex.org/title/sample</link></item></channel></rss>')
  if url.endswith('/manga/sample-safe') or url.endswith('/manga/sample-erotica'):
   return r.fulfill(body='<html lang="en"><title>Sample '+('safe' if 'safe.test' in url else 'erotica')+'</title><a href="/chapter-1">Chapter 1</a><a href="/chapter-2">Chapter 2</a></html>')
  if 'bing.com/search?' in url:
   return r.fulfill(body='<rss><channel><item><title>Sample - Wikipedia</title><link>https://en.wikipedia.org/wiki/Sample</link></item><item><title>Sample online</title><link>https://store.example.com/product/sample</link></item><item><title>Serie distinta</title><link>https://comic.test/manga/otra</link></item>'+''.join('<item><title>Historia</title><link>https://'+host+'/serie</link></item>' for host in ['example.org','comic.test','other.test'])+'</channel></rss>')
  if url.endswith(('/serie','/manga/historia')):return r.fulfill(body='<html lang="en"><title>Historia</title><meta property="og:description" content="Sinopsis de '+urllib.parse.urlsplit(url).hostname+'"><meta property="og:image" content="/cover.webp"><a href="/chapter-1">Chapter 1</a><a href="/chapter-2">Chapter 2</a><a href="javascript:alert(1)">Chapter 3</a>')
  if url.endswith('/chapter-1'):return r.fulfill(body='<div class="reading-content"><img src="/3.webp"><img src="/4.webp"><img src="/5.webp"></div>')
  if url.endswith('/chapter-2'):return r.fulfill(body='<script>throw Error()</script><div class="reading-content"><img data-src="/1.webp"><img src="/2.webp"><img src="http://localhost/private"></div>')
  if r.request.resource_type=='image' or '/data/' in url or 'low-res/' in url or url.endswith('.webp'):
   return r.fulfill(content_type='image/png',body=picture('coral'))
  if 'sources.json' in url:return r.fulfill(json=json.loads(Path('sources.json').read_text()))
  return r.fulfill(status=503)
 t.route('**/remote?*',fulfill)
 t.route('**/web?*',fulfill)
 t.goto('http://127.0.0.1:8862/WitchManga.html')
 t.wait_for_timeout(300)
 if errors:raise Exception(errors)
 assert t.locator('#home .bar strong>svg>rect').count()==0
 assert t.locator('#home .bar strong>svg>path').count()==3
 t.screenshot(path=tmp.name+'/home.png')
 assert t.locator('#suggestions').is_visible()
 expect(t.locator('#suggestions')).to_contain_text('Pepper')
 assert all('manhwa18.com' not in x and 'leermanhwas.com' not in x for x in requests)
 t.click('#appearance')
 t.select_option('[aria-label="Género de Inicio"]','Fantasy')
 t.click('#close')
 expect(t.locator('#suggestions article')).to_have_count(1)
 expect(t.locator('#suggestions article .origin')).to_contain_text('peppercarrot.com')
 expect(t.locator('.feedMeta')).to_have_count(0)
 t.click('.hidePick')
 expect(t.locator('#suggestions article')).to_have_count(0)
 t.click('#appearance')
 t.click('button:text("Disponibilidad y obras ocultas")')
 t.click('button:text("Volver a mostrar ocultos")')
 t.click('#close')
 t.click('#appearance')
 t.select_option('[aria-label="Género de Inicio"]','all')
 t.click('#close')
 t.click('[data-tab=all]')
 requests.clear()
 def click(s):t.click(s)
 def exact(s):t.get_by_text(s,exact=True).click()
 def select(s,v):t.locator(s).select_option(v)
 def check(s):expect(t.locator(s).first).to_be_visible()
 assert t.locator('input[type=file]').count()==0
 assert t.locator('#explore').count()==0
 click('#filters')
 select('#homeLang','es')
 options=t.locator('#siteOptions')
 expect(options).not_to_contain_text('Olympus')
 expect(options).to_contain_text('ManhwaWeb')
 expect(options).not_to_contain_text('LeerManhwas')
 exact('ManhwaWeb')
 expect(t.locator('#domains')).to_have_value('manhwaweb.com')
 select('#homeLang','en')
 expect(t.locator('#domains')).to_have_value('')
 expect(options).not_to_contain_text('Olympus')
 expect(options).not_to_contain_text('Manhwa18')
 expect(options).to_contain_text('GlobalComix')
 assert t.evaluate('document.body.scrollWidth')<=390, t.evaluate("[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1 && e.getBoundingClientRect().width).slice(0,12).map(e=>[e.tagName,e.id,e.className?.baseVal||e.className,Math.round(e.getBoundingClientRect().right)])")
 click('#filters')
 t.fill('#query','Historia')
 expect(t.locator('.netHit')).to_have_count(4)
 assert set(t.locator('.netHit').evaluate_all('els=>els.map(el=>el.dataset.host)'))=={'example.org','comic.test','other.test','manga.test'}
 click('#chooseSite');click('#siteOptions button:has-text("comic.test")')
 expect(t.locator('.netHit')).to_have_count(1)
 expect(t.locator('.netHit')).to_have_attribute('data-host','comic.test')
 click('#resetSites');click('#filters')
 print('PASS · búsqueda unificada y selección de dominio')
 t.fill('#query','Atlas')
 expect(t.locator('.netHit')).to_have_count(2)
 expect(t.locator('.resultGroup > .netHit').first).to_have_attribute('data-host','completo.test')
 expect(t.locator('.resultGroup > .netHit').first).to_contain_text('8 cap. listados')
 click('#filters');select('#homeLang','es');click('#filters')
 t.fill('#query','https://lectorxd.com/manga/el-hijo-de-la-familia-noble')
 click('.netHit')
 expect(t.locator('.seriesHead h2')).to_have_text('El hijo de la familia noble')
 expect(t.locator('.chapterPane')).to_contain_text('Fuente suspendida')
 expect(t.locator('.synopsis')).to_be_hidden()
 expect(t.locator('.retrySource')).to_be_hidden()
 click('#close')
 click('#filters');select('#homeLang','en');click('#filters')
 print('PASS · prioridad por capítulos comprobados y ficha con acceso restringido')

 t.fill('#query','Sample');expect(t.locator('.netHit')).to_have_count(1)
 assert t.get_by_text('Sample erotica').count()==0
 assert not any('mangadex.org' in u for u in requests)
 click('.netHit b:has-text("Sample safe")');check('.episode');t.locator('.download').first.click();check('button.download:has-text("✓")')
 t.locator('.episode button').first.click();check('#viewport .panelImage');click('#back')
 click('#appearance');exact('Contenido y privacidad');exact('Contenido +18 · Desactivado');exact('Tengo 18 años o más · Activar');click('#close')
 t.fill('#query','Sample');check('.netHit b:has-text("Sample erotica")')
 click('#appearance');exact('Contenido y privacidad');exact('Ocultar contenido +18');click('#close')
 t.reload();click('[data-tab=all]');t.locator('.card').filter(has_text='Sample safe').click();exact('Continuar');check('#viewport .panelImage')
 assert t.locator('#viewport .panelImage').get_attribute('src').startswith('blob:')
 assert not errors,errors
 print('PASS · biblioteca, filtros, idioma, +18, descargas y reanudación')
 # Cold reload with persistent local metadata; no source requests in offline mode.
 click('#back')
 t.evaluate("localStorage.setItem('wr-options',JSON.stringify({...JSON.parse(localStorage.getItem('wr-options')),offline:true}))")
 requests.clear()
 t.reload()
 click('[data-tab=all]')
 t.locator('.card').filter(has_text='Sample safe').click()
 expect(t.locator('.chapterPane')).to_contain_text('Datos guardados · sin conexión')
 check('.download:has-text("✓")')
 exact('Continuar');check('#viewport .panelImage')
 assert t.locator('#viewport .panelImage').get_attribute('src').startswith('blob:')
 assert not requests,requests
 t.evaluate("localStorage.setItem('wr-options',JSON.stringify({...JSON.parse(localStorage.getItem('wr-options')),offline:false}))")
 # Keep the same reader state; re-enable live policy for the rest of the suite.
 print('PASS · caché persistente sin red y descarga intacta después de reiniciar')


 click('#back');t.fill('#query','https://example.org/serie');click('.netHit')
 expect(t.locator('.episode')).to_have_count(2)
 expect(t.locator('.episode b').first).to_have_text('Chapter 2')
 t.locator('.episode button').first.click();check('#viewport .panelImage')
 expect(t.locator('#pos')).to_have_attribute('max','2')
 assert not errors,errors
 print('PASS · sitio personalizado, capítulos, páginas y persistencia')

 click('#back');click('#chooseSite');t.fill('#domains','example.org, comic.test')
 t.fill('#query','Historia')
 expect(t.locator('.netHit')).to_have_count(2)
 click('.netHit[data-host="comic.test"]')
 expect(t.locator('.series .sourceHost')).to_have_text('comic.test')
 expect(t.locator('.synopsis')).to_have_text('Sinopsis de comic.test')
 expect(t.locator('.seriesHead img')).to_be_visible()
 assert abs(t.locator('#modal').bounding_box()['width']-390)<5
 select('.chapterControls select[aria-label^="Orden"]','asc')
 expect(t.locator('.episode b').first).to_have_text('Chapter 1')
 exact('＋ Pendiente');click('#close');click('[data-tab=wish]');check('.card')
 expect(t.locator('.card .origin')).to_have_text('comic.test')
 expect(t.locator('.card .chapterSummary em')).to_have_text('0%')
 click('.card');expect(t.locator('.episode b').first).to_have_text('Chapter 1')
 click('#close');click('.manage');select('#details select:first-of-type','drop');click('#close')
 assert t.locator('#tabs button').count()==5
 click('[data-tab=all]');expect(t.locator('.card')).to_have_count(2)
 t.locator('.manage').first.click();select('#details select:first-of-type','done');click('#close')
 expect(t.locator('.card')).to_have_count(1)
 t.reload();click('[data-tab=all]');expect(t.locator('.card')).to_have_count(1)
 click('#collectionToggle');click('#collectionList button:has-text("Terminadas")')
 expect(t.locator('#sectionTitle')).to_have_text('Terminadas')
 expect(t.locator('.card')).to_have_count(1)
 click('.manage');select('#details select:first-of-type','current');click('#close')
 expect(t.locator('.card')).to_have_count(0)
 click('[data-tab=profile]');check('#profile .journal')
 expect(t.locator('#discover')).to_be_hidden()
 expect(t.locator('#collectionToggle')).to_be_hidden()
 click('[data-tab=all]');expect(t.locator('.card')).to_have_count(2)
 click('#collectionToggle');click('#collectionList button:has-text("Abandonados")');expect(t.locator('.card')).to_have_count(1)
 click('.card');expect(t.locator('.series .sourceHost')).to_have_text('comic.test')
 t.set_viewport_size({'width':1280,'height':800})
 assert t.locator('#modal').bounding_box()['width']==1280
 t.reload();click('[data-tab=all]');click('#collectionToggle');click('#collectionList button:has-text("Abandonados")');expect(t.locator('.card')).to_have_count(1)
 assert not errors,errors
 print('PASS · búsqueda automática, dos dominios, ficha elegida, orden, Pendiente y Abandonados')
 t.set_viewport_size({'width':390,'height':800})
 click('[data-tab=all]');click('#filters');select('#filter','Manhwa')
 t.fill('#query','https://scroll.test/serie');click('.netHit')
 click('.episode b:has-text("Chapter 1")')
 check('.strip img')
 expect(t.locator(".strip>div:last-child img")).to_have_js_property("naturalWidth",650)
 t.eval_on_selector('#viewport','v=>v.scrollTop=v.scrollHeight')
 t.wait_for_timeout(180)
 expect(t.locator('#title')).to_contain_text('Chapter 1')
 t.mouse.move(185,440);t.mouse.wheel(0,200)
 expect(t.locator('#title')).to_contain_text('Chapter 2')
 assert requests.count('https://scroll.test/chapter-2')==1
 assert requests.count('https://scroll.test/1.webp')==1
 click('#back');click('#closeNet');click('.card:has-text("scroll.test")')
 click('.episode b:has-text("Chapter 1")')
 expect(t.locator(".strip>div:last-child img")).to_have_js_property("naturalWidth",650)
 t.eval_on_selector('#viewport','v=>v.scrollTop=v.scrollHeight')
 t.wait_for_timeout(750)
 t.eval_on_selector('#viewport',"""v=>{
  const point=y=>new Touch({identifier:1,target:v,clientX:155,clientY:y})
  v.dispatchEvent(new TouchEvent('touchstart',{touches:[point(480)]}))
  v.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[point(325)]}))
 }""")
 expect(t.locator('#title')).to_contain_text('Chapter 2')
 assert not errors,errors
 print('PASS · avance con rueda y gesto táctil, sin repetir la primera imagen')
 click('#back')
 t.fill('#query','Orion')
 expect(t.locator('.netHit')).to_have_count(2)
 assert set(t.locator('.netHit').evaluate_all('els=>els.map(el=>el.dataset.host)'))=={'english.test','unknown.test'}
 if not t.locator('#homeLang').is_visible():click('#filters')
 select('#homeLang','both')
 expect(t.locator('.netHit')).to_have_count(3)
 select('#homeLang','es')
 expect(t.locator('.netHit')).to_have_count(2)
 assert set(t.locator('.netHit').evaluate_all('els=>els.map(el=>el.dataset.host)'))=={'castellano.test','unknown.test'}
 click('.netHit[data-host="castellano.test"]');click('.episode b:has-text("Chapter 3")')
 expect(t.locator('#total')).to_have_text('de 2')
 # The current page now mounts synchronously and the observer mounts
 # neighbors afterwards. Assert the actual second page, not the last of a
 # briefly incomplete list of mounted elements.
 expect(t.locator('.strip img[data-page="1"]')).to_have_js_property('naturalWidth',650)
 expect(t.locator('.strip img[data-page="2"]')).to_have_js_property('naturalWidth',650)
 assert 'https://images.test/dir/first.webp' in requests and 'https://images.test/dir/second.webp' in requests
 click('#chapters');click('.episode b:has-text("Chapter 4")')
 check('#details button:has-text("Reintentar")')
 expect(t.locator('#title')).to_contain_text('Chapter 3')
 broken=False;exact('Reintentar')
 expect(t.locator('#title')).to_contain_text('Chapter 4')
 click('#chapters');exact('Buscar otra fuente')
 expect(t.locator('#query')).to_have_value('Orion')
 expect(t.locator('#domains')).to_have_value('')
 assert not errors,errors
 print('PASS · idioma confirmado, ambos, imágenes diferidas, base redirigida, fallo sin perder progreso, reintento y otra fuente')

 # Connectivity is simulated here. The native shells provide the same signal.
 t.evaluate("""()=>{localStorage.clear();localStorage.setItem('wr-options',JSON.stringify({lang:'en',wifi:true,updates:false,alerts:true}))}""")
 t.add_init_script("""window.testWifi=false;window.notices=[];window.DeviceBooks={wifi:()=>window.testWifi,chapter:(title,label)=>window.notices.push([title,label])}""")
 t.reload();click('[data-tab=all]');t.wait_for_timeout(200)
 click('#filters');select('#filter','Manhwa');click('#filters')
 def series(host):
  t.fill('#query','https://'+host+'.test/serie');click('.netHit');check('.episode')
 series('backup');exact('＋ Pendiente');click('#close')
 series('primary');click('.episode b:has-text("Chapter 1")')
 expect(t.locator('#title')).to_contain_text('backup.test')
 check('.strip img')
 t.eval_on_selector('#viewport','e=>e.scrollTop=e.scrollHeight')
 t.wait_for_timeout(300);click('#back');click('#closeNet')
 def series_data():
  return t.evaluate("""()=>Object.keys(localStorage).filter(k=>k.startsWith('witchmanga:')).map(k=>JSON.parse(localStorage[k])).find(b=>b.url.includes('primary.test'))""")
 assert not series_data().get('offline')
 click('#activity');check('#details button:has-text("Leído")');click('#close')
 t.locator('.card:has-text("primary.test") .manage').click()
 t.get_by_text('Agregar a favoritos',exact=False).click();exact('Organizar colecciones')
 t.fill('[placeholder="Nueva colección"]','Acción');exact('Guardar cambios')
 assert not t.locator('.shelfBar').count()
 click('#collectionToggle');click('#collectionList button:has-text("Acción")')
 expect(t.locator('#collectionList')).to_be_hidden()
 expect(t.locator('#collectionToggle')).to_have_attribute('aria-label','Colecciones · Acción')
 expect(t.locator('.card')).to_have_count(1)
 t.evaluate('window.testWifi=true')
 click('.card');exact('Continuar');check('.strip img')
 for i in range(25):
  if series_data().get('offline'):break
  t.wait_for_timeout(120)
 assert series_data()['offline']['https://primary.test/chapter-2']
 click('#back')
 click('#appearance')
 t.fill('[aria-label="Buscar en configuración"]','copia')
 expect(t.locator('.prefSection:visible')).to_have_count(1)
 with t.expect_download() as dl:exact('Guardar copia JSON')
 path=tmp.name+'/journal.json';dl.value.save_as(path)
 assert 'offline' not in json.loads(Path(path).read_text())['books'][0]
 t.evaluate("""()=>Object.keys(localStorage).filter(k=>k.startsWith('witchmanga:')).forEach(k=>localStorage.removeItem(k))""")
 t.reload();click('[data-tab=all]');t.wait_for_timeout(250);click('#appearance')
 exact('Perfil y copias')
 with t.expect_file_chooser() as chooser:exact('Restaurar copia JSON')
 chooser.value.set_files(path);exact('Restaurar')
 expect(t.locator('.card')).to_have_count(2)
 assert series_data()['favorite'] and series_data()['groups']==['Acción'] and series_data()['history']
 t.evaluate("""()=>{for(const k of Object.keys(localStorage).filter(k=>k.startsWith('witchmanga:'))){const b=JSON.parse(localStorage[k]);b.latest={en:'old'};b.latestNum={en:0};localStorage[k]=JSON.stringify(b)}}""")
 t.reload();click('[data-tab=all]');t.wait_for_timeout(200);click('#refresh')
 expect(t.locator('#activity')).to_contain_text('2')
 assert len(t.evaluate('window.notices'))==2
 click('#activity');check('#details h3:has-text("Capítulos nuevos")')
 assert not errors,errors
 print('PASS · fuente alternativa, historial, bloqueo sin wifi, descarga wifi, colecciones, respaldo y avisos')

