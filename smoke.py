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
 errors=[];requests=[]
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.on('console',lambda x:print(x.text[:120]) if x.type=='error' else None)
 t.set_default_timeout(3700)
 def fulfill(r):
  url=urllib.parse.parse_qs(urllib.parse.urlsplit(r.request.url).query)['url'][0]
  requests.append(url)
  if 'webtoons.com/' in url:return r.fulfill(body='<html></html>')
  if 'duckduckgo.com' in url:
   return r.fulfill(body='<a class="result__a" href="https://manga.test/manga/historia">Historia</a>')
  if 'bing.com/search?' in url:
   return r.fulfill(body='<rss><channel><item><title>Sample - Wikipedia</title><link>https://en.wikipedia.org/wiki/Sample</link></item><item><title>Sample online</title><link>https://store.example.com/product/sample</link></item><item><title>Serie distinta</title><link>https://comic.test/manga/otra</link></item>'+''.join('<item><title>Historia</title><link>https://'+host+'/serie</link></item>' for host in ['example.org','comic.test','other.test'])+'</channel></rss>')
  if url.endswith('/serie'):return r.fulfill(body='<html lang="en"><title>Historia</title><meta property="og:description" content="Sinopsis de '+urllib.parse.urlsplit(url).hostname+'"><meta property="og:image" content="/cover.webp"><a href="/chapter-1">Chapter 1</a><a href="/chapter-2">Chapter 2</a><a href="javascript:alert(1)">Chapter 3</a>')
  if url.endswith('/chapter-1'):return r.fulfill(body='<div class="reading-content"><img src="/3.webp"><img src="/4.webp"><img src="/5.webp"></div>')
  if url.endswith('/chapter-2'):return r.fulfill(body='<script>throw Error()</script><div class="reading-content"><img data-src="/1.webp"><img src="/2.webp"><img src="http://localhost/private"></div>')
  if r.request.resource_type=='image' or '/data/' in url or 'low-res/' in url or url.endswith('.webp'):
   return r.fulfill(content_type='image/png',body=picture('coral'))
  if 'sources.json' in url:return r.fulfill(json=json.loads(Path('sources.json').read_text()))
  if 'manga?' in url:
   return r.fulfill(json={'data':[{'id':rate,'attributes':{'title':{'en':'Sample '+rate},'originalLanguage':'ja','contentRating':rate,'tags':[]},'relationships':[]} for rate in ('safe','erotica')]})
  if '/feed?' in url:
   return r.fulfill(json={'total':2,'data':[{'id':str(i),'attributes':{'chapter':str(i),'translatedLanguage':'en'},'relationships':[{'type':'scanlation_group','attributes':{'name':'Test'}}]} for i in [2,1]]})
  if 'at-home' in url:return r.fulfill(json={'baseUrl':'https://uploads.mangadex.org','chapter':{'hash':'abc','data':['1.png','2.png']}})
  return r.fulfill(status=503)
 t.route('**/remote?*',fulfill)
 t.route('**/web?*',fulfill)
 t.goto('http://127.0.0.1:8862/WitchManga.html')
 t.wait_for_timeout(300)
 if errors:raise Exception(errors)
 t.screenshot(path=tmp.name+'/home.png')
 def click(s):t.click(s)
 def exact(s):t.get_by_text(s,exact=True).click()
 def select(s,v):t.locator(s).select_option(v)
 def check(s):expect(t.locator(s).first).to_be_visible()
 assert t.locator('input[type=file]').count()==0
 assert t.locator('#explore').count()==0
 click('#filters');select('#homeLang','en');click('#filters')
 t.fill('#query','Historia')
 expect(t.locator('.netHit')).to_have_count(4)
 assert set(t.locator('.netHit').evaluate_all('els=>els.map(el=>el.dataset.host)'))=={'example.org','comic.test','other.test','manga.test'}
 click('#chooseSite');click('#siteOptions button:has-text("comic.test")')
 expect(t.locator('.netHit')).to_have_count(1)
 expect(t.locator('.netHit')).to_have_attribute('data-host','comic.test')
 click('#resetSites');click('#filters')
 print('PASS · búsqueda unificada y selección de dominio')
 t.fill('#query','Sample');expect(t.locator('.netHit')).to_have_count(1)
 assert t.get_by_text('Sample erotica').count()==0
 assert 'availableTranslatedLanguage%5B%5D=en' in next(u for u in requests if 'manga?' in u)
 click('.netHit b:has-text("Sample safe")');check('.episode');t.locator('.download').first.click();check('button.download:has-text("✓")')
 t.locator('.episode button').first.click();check('#viewport .panelImage');click('#back')
 click('#appearance');exact('Contenido +18 · Desactivado');exact('Tengo 18 años o más · Activar');click('#close')
 t.fill('#query','Sample');check('.netHit b:has-text("Sample erotica")')
 click('#appearance');exact('Ocultar contenido +18');click('#close')
 t.reload();t.locator('.card').filter(has_text='Sample safe').click();exact('Continuar');check('#viewport .panelImage')
 assert t.locator('#viewport .panelImage').get_attribute('src').startswith('blob:')
 assert not errors,errors
 print('PASS · biblioteca, filtros, idioma, +18, descargas y reanudación')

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
 assert t.locator('#modal').bounding_box()['width']==390
 select('.chapterControls select[aria-label^="Orden"]','asc')
 expect(t.locator('.episode b').first).to_have_text('Chapter 1')
 exact('＋ Pendiente');click('#close');click('[data-tab=wish]');check('.card')
 click('.card');expect(t.locator('.episode b').first).to_have_text('Chapter 1')
 click('#close');click('.manage');select('#details select:first-of-type','drop');click('#close')
 click('[data-tab=all]');expect(t.locator('.card')).to_have_count(2)
 click('[data-tab=drop]');expect(t.locator('.card')).to_have_count(1)
 click('.card');expect(t.locator('.series .sourceHost')).to_have_text('comic.test')
 t.set_viewport_size({'width':1280,'height':800})
 assert t.locator('#modal').bounding_box()['width']==1280
 t.reload();click('[data-tab=drop]');expect(t.locator('.card')).to_have_count(1)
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
