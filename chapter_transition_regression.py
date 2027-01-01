"""Performance/transition regression: synthetic chapter images and controlled requests."""
import functools,http.server,json,os,threading,urllib.parse
from io import BytesIO
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright,expect
server=http.server.ThreadingHTTPServer(('127.0.0.1',8888),functools.partial(http.server.SimpleHTTPRequestHandler,directory='dist'))
threading.Thread(target=server.serve_forever,daemon=True).start()
buf=BytesIO();Image.new('RGB',(480,780),'#7a3e5b').save(buf,format='PNG');picture=buf.getvalue()
base='https://transition.example/manhwa/atlas'
requests=[];held=[];hold_three=True
def route(r):
    u=urllib.parse.parse_qs(urllib.parse.urlsplit(r.request.url).query).get('url',[''])[0]
    requests.append(u)
    if u==base:
        return r.fulfill(body='<html lang="es"><title>Atlas Manhwa</title>'+''.join(f'<a href="{base}/chapter-{i}">Capítulo {i}</a>' for i in [1,2,3])+'</html>')
    if u.startswith(base+'/chapter-'):
        n=int(u[-1])
        return r.fulfill(body='<html lang="es"><title>Atlas Manhwa</title><div class="reader">'+''.join(f'<img alt="Página {i}" src="/c{n}p{i}.png">' for i in range(1,(8 if n==2 else 3)+1))+'</div></html>')
    if u=='https://transition.example/c3p1.png' and hold_three:
        held.append(r)
        return
    if u.startswith('https://transition.example/c') and u.endswith('.png'):
        return r.fulfill(content_type='image/png',body=picture)
    if u.endswith('/sources.json'):
        return r.fulfill(body=Path('sources.json').read_text())
    return r.fulfill(status=503)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--disable-gpu'])
    page=browser.new_page(viewport={'width':360,'height':800},has_touch=True)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script("localStorage.setItem('wr-options',JSON.stringify({lang:'es',updates:false,fallback:false,saver:false,wifi:false}))")
    page.route('**/web?*',route);page.route('**/remote?*',route)
    page.goto('http://127.0.0.1:8888/WitchManga.html')
    page.locator('[data-tab=all]').click()
    page.locator('#query').fill(base)
    page.locator('.netHit').first.click()
    page.locator('.episode').filter(has_text='Capítulo 1').locator('button').first.click()
    expect(page.locator('#title')).to_contain_text('Capítulo 1')
    # The first decoded image is mounted without waiting for an observer.
    expect(page.locator('#viewport img[data-page="1"]')).to_have_js_property('naturalWidth',480)
    page.wait_for_function("""performance.getEntriesByType('resource').some(x=>x.initiatorType==='img'&&x.name.includes('c2p1.png')&&x.responseEnd>0)""",timeout=15000)
    assert requests.count(base+'/chapter-2')==1 and requests.count('https://transition.example/c2p1.png')==1
    def go(n):
        page.locator('#pos').fill(str(n));page.locator('#pos').dispatch_event('change')
    go(3)
    expect(page.locator('#viewport img[data-page="3"]')).to_have_js_property('naturalWidth',480)
    page.locator('#next').click()
    expect(page.locator('#title')).to_contain_text('Capítulo 2')
    expect(page.locator('#viewport img[data-page="1"]')).to_have_js_property('naturalWidth',480)
    assert requests.count(base+'/chapter-2')==1 and requests.count('https://transition.example/c2p1.png')==1,requests
    expect(page.locator('#modal')).to_be_hidden()
    expect(page.locator('#chapterTransition')).to_be_hidden()
    print('PASS · next chapter metadata and first raster preloaded, no duplicate request, no modal on explicit chapter switch')
    # Disable preload for the cold transition; simulate a slow network image.
    page.locator('#theme').click()
    page.get_by_role('button',name='Precargar · Sí',exact=True).click()
    page.get_by_role('button',name='Listo',exact=True).click()
    go(8)
    expect(page.locator('#viewport img[data-page="8"]')).to_have_js_property('naturalWidth',480)
    assert not any(u==base+'/chapter-3' for u in requests),requests
    page.locator('#next').click()
    expect(page.locator('#chapterTransition')).to_be_visible(timeout=15000)
    expect(page.locator('#title')).to_contain_text('Capítulo 2')
    expect(page.locator('#viewport img[data-page="8"]')).to_have_js_property('naturalWidth',480)
    expect(page.locator('#modal')).to_be_hidden()
    page.locator('#cancelChapterTransition').click()
    expect(page.locator('#chapterTransition')).to_be_hidden()
    expect(page.locator('#title')).to_contain_text('Capítulo 2')
    hold_three=False
    for r in held:
        try:r.abort()
        except Exception:pass
    page.locator('#next').click()
    expect(page.locator('#title')).to_contain_text('Capítulo 3',timeout=15000)
    expect(page.locator('#viewport img[data-page="1"]')).to_have_js_property('naturalWidth',480)
    expect(page.locator('#modal')).to_be_hidden()
    page.wait_for_function("""Object.keys(localStorage).filter(k=>k.startsWith('witchmanga:')).map(k=>JSON.parse(localStorage[k])).some(b=>b.chapter?.id?.endsWith('/chapter-3')&&b.positions?.[b.url+'/chapter-2']?.page===8)""")
    assert not errors,errors
    print('PASS · cold switch keeps previous chapter visible, cancel + retry, last reading position preserved')
    browser.close()
