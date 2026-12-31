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
            return r.fulfill(json={'_id':'internal-id','real_id':'atlas-real','name_esp':'Atlas','chapters':[{'chapter':2,'versions':[{'link':'/leer/internal-id/version-two','create':10}]},{'chapter':1,'link':'/leer/internal-id/version-one','create':1,'versions':[{'link':'/leer/internal-id/unreleased'}]}]})
        if u.path=='/chapters/see/version-one':
            return r.fulfill(json={'chapter':{'img':['https://cdn.example.org/page-1.png','https://cdn.example.org/page-2.png']}})
        if u.path=='/chapters/see_new/version-two':
            return r.fulfill(json={'img':['https://cdn.example.org/denied.png']})
    if u.hostname=='cdn.example.org':
        if u.path=='/denied.png':return r.fulfill(status=403)
        return r.fulfill(body=buf.getvalue(),content_type='image/png')
    if u.hostname=='www.bing.com':
        return r.fulfill(body='<rss><channel><item><title>Atlas</title><link>https://lectorxd.com/manhwa/atlas</link></item><item><title>Atlas</title><link>https://olympusxyz.com/series/atlas</link></item></channel></rss>')
    if u.hostname=='html.duckduckgo.com':return r.fulfill(body='<div class="no-results"></div>')
    return r.fulfill(status=503)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--disable-gpu'])
    page=browser.new_page(viewport={'width':360,'height':800})
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script("window.open=(url)=>{window.lastOpened=url};localStorage.setItem('wr-options',JSON.stringify({lang:'es',adult:false,updates:false,saver:false}))")
    page.route('**/web?*',route);page.route('**/remote?*',route)
    page.goto('http://127.0.0.1:8882/WitchManga.html')
    page.locator('[data-tab=all]').click()
    page.locator('#query').fill('Atlas')
    expect(page.locator('.netHit[data-host="www.manhwaweb.com"]')).to_have_count(1,timeout=22000)
    result=page.locator('.netHit[data-host="www.manhwaweb.com"]')
    expect(result).to_be_visible()
    result.click()
    try:
        expect(page.locator('.episode')).to_have_count(2,timeout=20000)
    except AssertionError:
        print('DIAGNOSTIC ·',json.dumps({'modal':page.locator('#modal').evaluate('(d)=>({open:d.open,html:d.innerText})'),'errors':errors,'calls':calls,'status':page.locator('#online').inner_text()},ensure_ascii=False),flush=True)
        raise
    # The default follows the user's confirmed normal browser access.
    expect(page.get_by_role('button',name='Leer en visor · Capítulo 1',exact=True)).to_be_visible()
    page.get_by_role('button',name='Leer en visor · Capítulo 1',exact=True).click()
    assert page.evaluate('window.lastOpened')=='https://www.manhwaweb.com/leer/atlas-real/version-one'
    assert not any('/chapters/see' in path or path=='/page-1.png' for _,path,_ in calls),calls
    page.get_by_role('button',name='Usar lector interno',exact=True).click()
    expect(page.get_by_role('button',name='Leer · Capítulo 1',exact=True)).to_be_visible()
    page.get_by_role('button',name='Leer · Capítulo 1',exact=True).click()
    expect(page.locator('#viewport img[data-page="1"]')).to_have_js_property('naturalWidth',600,timeout=18000)
    assert not any(h in ('lectorxd.com','olympusxyz.com') for h,_,_ in calls),calls
    assert any(path=='/chapters/see/version-one' for _,path,_ in calls)
    assert not any('unreleased' in path for _,path,_ in calls)
    page.locator('#chapters').click()
    page.locator('.episode').filter(has_text='Capítulo 2').locator('button').first.click()
    expect(page.locator('#details')).to_contain_text('servidor de imágenes rechazó el acceso')
    expect(page.locator('#details')).to_contain_text('imagen · servidor cdn.example.org · 403')
    expect(page.get_by_role('button',name='Reintentar',exact=True)).to_have_count(0)
    expect(page.locator('#title')).to_contain_text('Capítulo 1')
    page.get_by_role('button',name='Abrir visor del sitio ↗').click()
    assert page.evaluate('window.lastOpened')=='https://www.manhwaweb.com/leer/atlas-real/version-two'
    before=sum(path=='/denied.png' for _,path,_ in calls)
    page.get_by_role('button',name='Ver capítulos',exact=True).click()
    expect(page.locator('.episode').filter(has_text='Capítulo 2')).to_contain_text('Último acceso rechazado')
    page.locator('.episode').filter(has_text='Capítulo 2').locator('button').first.click()
    expect(page.locator('#details')).to_contain_text('servidor de imágenes rechazó el acceso')
    assert sum(path=='/denied.png' for _,path,_ in calls)==before==1,calls
    # Exercise the Android bridge branch without navigating off the test page.
    page.evaluate("window.DeviceBooks={siteViewer:(url)=>{window.siteViewerURL=url}}")
    page.get_by_role('button',name='Usar visor para esta obra').click()
    assert page.evaluate('window.siteViewerURL')=='https://www.manhwaweb.com/leer/atlas-real/version-two'
    page.get_by_role('button',name='Ver capítulos',exact=True).click()
    page.locator('.episode').filter(has_text='Capítulo 2').locator('button').first.click()
    assert page.evaluate('window.siteViewerURL')=='https://www.manhwaweb.com/leer/atlas-real/version-two'
    assert sum(path=='/denied.png' for _,path,_ in calls)==before==1,calls
    page.get_by_role('button',name='Usar lector interno',exact=True).click()
    assert page.get_by_role('button',name='Preferir visor del sitio',exact=True).count()==1
    assert page.evaluate("JSON.parse(localStorage.getItem('wr-options')).readerWorks['https://www.manhwaweb.com/manhwa/atlas-real']")=='internal'
    assert not any(path=='/chapters/see/version-two' for _,path,_ in calls),calls
    print('PASS · 403 de imagen diferenciado del API, sin reintento de acceso denegado, enlace real, progreso preservado')
    assert not errors,errors
    print('PASS · Chapter versions, optional DTO fields, ordered native reader image decode, suspended sources')
    browser.close()
