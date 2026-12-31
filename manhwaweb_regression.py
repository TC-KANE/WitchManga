"""Public API contract fixture from upstream extension's DTO; all names/images invented."""
import functools,http.server,os,threading,urllib.parse,json
from io import BytesIO
from playwright.sync_api import sync_playwright,expect
from PIL import Image
server=http.server.ThreadingHTTPServer(('127.0.0.1',8882),functools.partial(http.server.SimpleHTTPRequestHandler,directory='dist'))
threading.Thread(target=server.serve_forever,daemon=True).start()
buf=BytesIO();Image.new('RGB',(600,900),'#713b51').save(buf,format='PNG')
calls=[]
def route(r):
    u=urllib.parse.urlsplit(urllib.parse.parse_qs(urllib.parse.urlsplit(r.request.url).query).get('url',[''])[0])
    calls.append((u.hostname,u.path,u.query))
    if u.hostname=='api.manhwaweb.com':
        if u.path=='/manhwa/library':
            q=urllib.parse.parse_qs(u.query)
            assert q.get('erotico')==['no'],q
            if q.get('buscar')==['Atlas']:
                return r.fulfill(json={'data':[{'real_id':'atlas-real','the_real_name':'Atlas','_imagen':'https://cdn.example.org/cover.png'}], 'next':False})
            return r.fulfill(json={'data':[], 'next':False})
        if u.path=='/manhwa/see/atlas-real':
            return r.fulfill(json={'_id':'internal-id','real_id':'atlas-real','name_esp':'Atlas','chapters':[{'chapter':3,'versions':[{'link':'/leer/internal-id/version-three','create':10}]},{'chapter':2,'versions':[{'link':'/leer/internal-id/version-two','create':10}]},{'chapter':1,'link':'/leer/internal-id/version-one','create':1,'versions':[{'link':'/leer/internal-id/unreleased'}]}]})
        if u.path=='/chapters/see/version-one':
            return r.fulfill(json={'chapter':{'img':['https://cdn.example.org/page-1.png','https://cdn.example.org/page-2.png']}})
        if u.path=='/chapters/see_new/version-two':
            return r.fulfill(json={'img':['https://cdn.example.org/denied.png']})
        if u.path=='/chapters/see_new/version-three':
            return r.fulfill(json={'img':['https://cdn.example.org/page-3.png','https://cdn.example.org/denied-later.png']})
    if u.hostname=='cdn.example.org':
        if u.path in ('/denied.png','/denied-later.png'):return r.fulfill(status=403)
        return r.fulfill(body=buf.getvalue(),content_type='image/png')
    if u.hostname=='www.bing.com':
        return r.fulfill(body='<rss><channel><item><title>Atlas</title><link>https://lectorxd.com/manhwa/atlas</link></item><item><title>Atlas</title><link>https://olympusxyz.com/series/atlas</link></item></channel></rss>')
    if u.hostname=='html.duckduckgo.com':return r.fulfill(body='<div class="no-results"></div>')
    return r.fulfill(status=503)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--disable-gpu'])
    page=browser.new_page(viewport={'width':360,'height':800})
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script("window.open=(url)=>{window.lastOpened=url};localStorage.setItem('wr-options',JSON.stringify({lang:'es',adult:false,updates:false,saver:false,manhwaReader:'site',readerWorks:{'https://www.manhwaweb.com/manhwa/atlas-real':'site'}}))")
    page.route('**/web?*',route);page.route('**/remote?*',route)
    page.goto('http://127.0.0.1:8882/WitchManga.html')
    page.locator('[data-tab=all]').click()
    page.locator('#query').fill('Atlas')
    expect(page.locator('.netHit[data-host="www.manhwaweb.com"]')).to_have_count(1,timeout=22000)
    result=page.locator('.netHit[data-host="www.manhwaweb.com"]')
    expect(result).to_be_visible()
    result.click()
    try:
        expect(page.locator('.episode')).to_have_count(3,timeout=20000)
    except AssertionError:
        print('DIAGNOSTIC ·',json.dumps({'modal':page.locator('#modal').evaluate('(d)=>({open:d.open,html:d.innerText})'),'errors':errors,'calls':calls,'status':page.locator('#online').inner_text()},ensure_ascii=False),flush=True)
        raise
    # A migration from 2.2.4 must not navigate externally, even if the
    # global and book-specific preferences explicitly selected the old viewer.
    assert page.evaluate("!('manhwaReader' in JSON.parse(localStorage.getItem('wr-options'))) && !('readerWorks' in JSON.parse(localStorage.getItem('wr-options')))")
    expect(page.get_by_role('button',name='Leer · Capítulo 1',exact=True)).to_be_visible()
    page.get_by_role('button',name='Leer · Capítulo 1',exact=True).click()
    assert page.evaluate('!window.lastOpened')
    expect(page.locator('#viewport img[data-page="1"]')).to_have_js_property('naturalWidth',600,timeout=18000)
    assert '/web?url=' in page.locator('#viewport img[data-page="1"]').get_attribute('src')
    assert page.evaluate("performance.getEntriesByType('resource').some(e=>e.initiatorType==='img'&&e.name.includes('page-1.png'))")
    assert not any(h in ('lectorxd.com','olympusxyz.com') for h,_,_ in calls),calls
    assert any(path=='/chapters/see/version-one' for _,path,_ in calls)
    assert not any('unreleased' in path for _,path,_ in calls)
    page.locator('#chapters').click()
    page.locator('.episode').filter(has_text='Capítulo 2').locator('button').first.click()
    expect(page.locator('#details')).to_contain_text('servidor de imágenes rechazó el acceso')
    expect(page.locator('#details')).to_contain_text('imagen · servidor cdn.example.org · 403')
    expect(page.get_by_role('button',name='Reintentar',exact=True)).to_have_count(0)
    expect(page.locator('#title')).to_contain_text('Capítulo 1')
    expect(page.get_by_role('button',name='Buscar otra fuente',exact=True)).to_be_visible()
    assert not page.locator('#details button').filter(has_text='visor del sitio').count()
    assert not page.locator('#details button').filter(has_text='navegador').count()
    assert page.evaluate('!window.lastOpened')
    before=sum(path=='/denied.png' for _,path,_ in calls)
    page.get_by_role('button',name='Ver capítulos',exact=True).click()
    expect(page.locator('.episode').filter(has_text='Capítulo 2')).to_contain_text('Último acceso rechazado')
    page.locator('.episode').filter(has_text='Capítulo 2').locator('button').first.click()
    expect(page.locator('#details')).to_contain_text('servidor de imágenes rechazó el acceso')
    assert sum(path=='/denied.png' for _,path,_ in calls)==before==1,calls
    # A later denied page must not refresh the list or offer an external viewer.
    page.get_by_role('button',name='Ver capítulos',exact=True).click()
    page.locator('.episode').filter(has_text='Capítulo 3').locator('button').first.click()
    expect(page.locator('#viewport img[data-page="1"]')).to_have_js_property('naturalWidth',600,timeout=18000)
    page.locator('#pos').fill('2')
    page.locator('#pos').dispatch_event('change')
    refused=page.locator('#viewport img[data-page="2"]')
    expect(refused).to_have_class('panelImage failed denied',timeout=12000)
    expect(refused).not_to_have_attribute('role','button')
    n=sum(path=='/denied-later.png' for _,path,_ in calls)
    refused.click(force=True)
    page.wait_for_timeout(300)
    assert sum(path=='/denied-later.png' for _,path,_ in calls)==n==1,calls
    assert page.evaluate('!window.lastOpened')
    assert not any(path=='/chapters/see/version-two' for _,path,_ in calls),calls
    print('PASS · 403 inicial y posterior, sin navegador, sin repetir acceso denegado, progreso anterior preservado')
    # Known publisher-only catalogue: no attempt to launch any external chapter.
    page.locator('#back').click()
    page.locator('[data-tab=all]').click()
    page.locator('#query').fill('https://mangaplus.shueisha.co.jp/titles/12345')
    page.locator('.netHit').first.click()
    expect(page.locator('#details')).to_contain_text('no ofrece capítulos compatibles con el lector interno')
    assert not page.locator('#details button').filter(has_text='visor').count()
    assert not page.locator('#details button').filter(has_text='Abrir fuente').count()
    assert page.evaluate('!window.lastOpened')
    assert not errors,errors
    print('PASS · internal-only profile migration, ordered native image decode and incompatible publisher reporting')
    browser.close()
