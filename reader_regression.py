"""Deterministic regression tests: no live source or third-party artwork required."""
import functools, http.server, json, os, subprocess, threading, urllib.parse
from io import BytesIO
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright, expect

server = http.server.ThreadingHTTPServer(('127.0.0.1', 8876), functools.partial(http.server.SimpleHTTPRequestHandler, directory='dist'))
threading.Thread(target=server.serve_forever, daemon=True).start()
raw=BytesIO()
Image.new('RGB',(400,800),'#987b89').save(raw,format='PNG')
picture=raw.getvalue()
base='https://reader.example/serie/atlas'
chapter=base+'/chapter-1'
seen=[]
fixed=False
def route(r):
    u=urllib.parse.parse_qs(urllib.parse.urlsplit(r.request.url).query).get('url',[''])[0]
    seen.append(u)
    if u==base:
        return r.fulfill(body='<html lang="es"><title>Atlas</title><a href="/serie/atlas/chapter-1">Capítulo 1</a></html>')
    if u==chapter:
        suffix='fresh' if fixed else 'old'
        return r.fulfill(body=f'<html lang="es"><title>Atlas Capítulo 1</title><main><article class="reader"><img alt="Página 3" src="/p3.png"><img alt="Página 1" src="/{suffix}.png"><img alt="Página 2" src="/placeholder.gif"><noscript><img alt="Página 1" src="/duplicate.png"><img alt="Página 2" src="/p2.png"></noscript><img src="/covers/spam.jpg"></article></main></html>')
    if u.endswith('/old.png'):
        return r.fulfill(status=404)
    if u.endswith(('/fresh.png','/p2.png','/p3.png')):
        # Some CDNs legitimately send a generic content type.
        return r.fulfill(body=picture,content_type='application/octet-stream')
    if u.endswith('/sources.json'):
        return r.fulfill(json=json.loads(Path('sources.json').read_text()))
    return r.fulfill(status=503)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--disable-gpu'])
    page=browser.new_page(viewport={'width':360,'height':800},has_touch=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/web?*',route)
    page.route('**/remote?*',route)
    page.add_init_script("""localStorage.setItem('wr-options',JSON.stringify({lang:'es',updates:false,fallback:false}))""")
    page.goto('http://127.0.0.1:8876/WitchManga.html')
    page.locator('[data-tab=all]').click()
    for width in [360,1440]:
        page.set_viewport_size({'width':width,'height':800})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),width
        if width==1440:
            assert page.locator('#tabs').evaluate("el=>getComputedStyle(el).flexDirection==='column' && getComputedStyle(el).display==='flex'")
            boxes=page.locator('#tabs button').evaluate_all('els=>els.map(el=>el.getBoundingClientRect().toJSON())')
            assert all(b['width']>130 and b['height']<70 for b in boxes)
            assert all(a['bottom']<=b['top'] for a,b in zip(boxes,boxes[1:]))
        if os.getenv('WM_SCREENSHOTS'):
            page.screenshot(path=f'/tmp/wm-layout-{width}.png')
    page.set_viewport_size({'width':360,'height':800})
    page.locator('#query').fill(base)
    page.locator('.netHit').first.click()
    page.locator('.episode button').first.click()
    expect(page.locator('#total')).to_have_text('de 3')
    expect(page.locator('#viewport img[data-page="1"]')).to_have_class('panelImage failed',timeout=6000)
    page.locator('#next').click()
    expect(page.locator('#viewport img[data-page="2"]')).to_have_js_property('naturalWidth',400)
    page.locator('#prev').click()
    expect(page.locator('#viewport img[data-page="1"]')).to_have_class('panelImage failed',timeout=6000)
    assert not any('covers/spam.jpg' in url for url in seen)
    assert not any('duplicate.png' in url or 'placeholder.gif' in url for url in seen)
    fixed=True
    page.locator('#viewport img[data-page="1"]').click()
    expect(page.locator('#viewport img[data-page="1"]')).to_have_js_property('naturalWidth',400)
    assert 'https://reader.example/fresh.png' in seen
    page.locator('#pos').fill('3')
    page.locator('#pos').dispatch_event('change')
    expect(page.locator('#viewport img[data-page="3"]')).to_have_js_property('naturalWidth',400)
    assert not errors,errors
    print('PASS · página inicial fallida, orden y recuento, nuevo enlace, recuperación por página, MIME genérico, 360/1440 px')
    # Exercise the parser directly on a clean document with inert HTML fixtures.
    bundle=subprocess.check_output(['node_modules/.bin/esbuild','--bundle','--global-name=check','--loader=js'],input=b"export {parseSite} from './openweb'").decode()
    fixture=browser.new_page()
    fixture.goto('about:blank')
    fixture.add_script_tag(content=bundle)
    def parse(html):
        return fixture.evaluate("(html)=>check.parseSite(html,'https://reader.example/chapter-2','es',false)",html)
    assert parse('<main><img src="/avatar.jpg"><img src="/unrelated.jpg"></main>')['pages']==[]
    opaque='<main><article><img data-src="https://cdn.example/opaque-a.webp"><img data-src="https://cdn.example/opaque-b.webp"><aside><img src="/ads/banner.png"></aside><img src="/cover.jpg"></article></main>'
    assert parse(opaque)['pages']==['web:https://cdn.example/opaque-a.webp','web:https://cdn.example/opaque-b.webp']
    assert parse(opaque.replace('<article>','<article class="paywall">'))['pages']==[]
    assert fixture.evaluate("(html)=>check.parseSite(html,'https://reader.example/serie/atlas','es',false)",opaque)['pages']==[]
    assert fixture.evaluate("(html)=>check.parseSite(html,'https://reader.example/read/opaque','es',false,{chapterRequest:true})",opaque)['pages']==['web:https://cdn.example/opaque-a.webp','web:https://cdn.example/opaque-b.webp']
    assert len(fixture.evaluate("(html)=>check.parseSite(html,'https://leermanhwas.com/manhwa/atlas','es',true)",'<a href="/manhwa/atlas/capitulo-2">Capítulo 2</a>')['chapters'])==1

    uncertain=parse('<div class="reader"><img alt="Page 2" src="/p2.png"><img alt="Page 3" src="/p3.png"></div>')
    assert uncertain['uncertain'] and uncertain['pages']==['web:https://reader.example/p2.png','web:https://reader.example/p3.png']
    assert parse('<meta name="description" content="3 pages"><div class="reader"><img alt="Page 2" src="/p2.png"><img alt="Page 3" src="/p3.png"></div>')['partial']
    assert parse('<div class="reader"><img alt="Page 2" src="/p2.png"><img alt="Page 1" srcset="/big.png 1000w, /small.png 100w" src="/placeholder.jpg"></div>')['pages']==['web:https://reader.example/big.png','web:https://reader.example/p2.png']
    assert parse('<script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"chapter":{"pages":["/p1.png","/p2.png"]}}}}</script>')['pages']==['web:https://reader.example/p1.png','web:https://reader.example/p2.png']
    data=fixture.evaluate("(html)=>check.parseSite(html,'https://vermanhwa.com/manhwa/atlas','es',false)",'<html><a href="https://www.vermanhwa.com/manhwa/atlas/leer/1">1</a><a class="locked" href="/manhwa/atlas/leer/2">Capítulo 2</a><a href="/manhwa/otra/leer/0">Capítulo 0</a><script type="application/json">{"chapters":[{"url":"/manhwa/otra/leer/3","number":3}]}</script></html>')
    assert [c['number'] for c in data['chapters']]==[1],data
    assert parse('<script type="application/json">{"chapter":{"chapterNumber":2,"images":["/1.png","/2.png"]}}</script>')['pages']==['web:https://reader.example/1.png','web:https://reader.example/2.png']
    def parse_lm(html):
        return fixture.evaluate("(html)=>check.parseSite(html,'https://leermanhwas.com/manhwa/atlas/capitulo-2','es',true,{chapterRequest:true})",html)
    lm_modern='<div class="chapter-reader"><img alt="Página 2" data-src="https://cdn.example/modern-second.webp"><img alt="Página 1" data-src="https://cdn.example/modern-first.webp"><aside><img src="https://cdn.example/ad.png"></aside></div>'
    assert parse_lm(lm_modern)['pages']==['web:https://cdn.example/modern-first.webp','web:https://cdn.example/modern-second.webp']
    repeated='<div class="reader">'+''.join(f'<img alt="Página 1" src="/panel-{i}.webp">' for i in range(48))+'</div>'
    detected=parse_lm(repeated)
    assert len(detected['pages'])==48 and detected['uncertain'] and not detected['partial'],detected
    assert detected['diagnostics']['uniqueOrdinals']==1
    assert parse_lm('<meta name="description" content="50 páginas">'+repeated)['partial']
    assert parse_lm(repeated.replace('class="reader"','class="reader paywall"'))['restricted'] and not parse_lm(repeated.replace('class="reader"','class="reader paywall"'))['pages']
    assert parse_lm(lm_modern.replace('chapter-reader','related'))['pages']==[]
    assert parse_lm(lm_modern.replace('chapter-reader','chapter-reader paywall'))['restricted']
    assert parse_lm(lm_modern.replace('chapter-reader','chapter-reader paywall'))['pages']==[]
    assert parse_lm('<div class="reader"><img src="/placeholder.gif"><noscript><img data-src="https://cdn.example/a.png" data-page-index="1"><img data-src="https://cdn.example/b.png" data-page-index="0"></noscript></div>')['pages']==['web:https://cdn.example/b.png','web:https://cdn.example/a.png']
    assert parse_lm('<div class="reader"><img src="/online/a.webp" alt="Page 1"><noscript><img src="/online/other-resolution.webp" alt="Page 1"></noscript></div>')['pages']==['web:https://leermanhwas.com/online/a.webp']
    assert parse_lm('<div class="reader"><img data-lazy="/modern/one.webp" alt="Página 1"><noscript><img src="/modern/alternative.webp" alt="Página 1"></noscript></div>')['pages']==['web:https://leermanhwas.com/modern/one.webp']
    mixed='<div class="reader"><img src="/panels/one.webp" alt="Página 1"><img src="/placeholder.gif" alt="Página 2"><noscript><img src="/alternate/one.webp" alt="Página 1"><picture><source srcset="/panels/small.webp 400w, /panels/two.webp 1200w"><img src="/placeholder.gif" alt="Página 2"></picture><img src="/panels/unexpected.webp" alt="Página 3"></noscript></div>'
    assert parse_lm(mixed)['pages']==['web:https://leermanhwas.com/panels/one.webp','web:https://leermanhwas.com/panels/two.webp']
    assert parse_lm(mixed.replace('alt="Página 1"','alt=""'))['pages']==['web:https://leermanhwas.com/panels/one.webp']
    assert parse_lm('<div class="reader"><noscript><aside><img src="/advert.webp" alt="Página 1"></aside><img data-lazy-src="/panels/good.webp" alt="Página 1"></noscript></div>')['pages']==['web:https://leermanhwas.com/panels/good.webp']
    assert parse_lm('<div class="reader paywall"><noscript><img src="/panels/locked.webp" alt="Página 1"></noscript></div>')['pages']==[]
    assert parse_lm('<main><img src="/online/a.webp" alt="Page 1"></main>')['pages']==['web:https://leermanhwas.com/online/a.webp']
    print('PASS · explicit reader markup, alternate CDN path, Spanish labels, noscript fallback; protected and unrelated content rejected')
    # Hydrated readers often expose an initial DOM subset and a complete
    # chapter list in inert public metadata. Preserve order and do not append
    # unrelated or ambiguous lists.
    prefix='<div class="reader"><img alt="Página 1" src="/p1.png"><img alt="Página 2" src="/p2.png"></div>'
    complete='<script type="application/json">{"chapter":{"pages":["/p1.png","/p2.png","/p3.png","/p4.png"]}}</script>'
    expanded=parse(prefix+complete)
    assert expanded['pages']==['web:https://reader.example/p'+str(i)+'.png' for i in range(1,5)] and not expanded['partial'],expanded
    assert parse(prefix+complete.replace('/p1.png','/other.png'))['pages']==['web:https://reader.example/p1.png','web:https://reader.example/p2.png']
    assert parse(prefix+complete.replace('"pages":','"locked":true,"pages":'))['pages']==['web:https://reader.example/p1.png','web:https://reader.example/p2.png']
    assert len(parse(prefix+complete+complete.replace('/p4.png','/different.png'))['pages'])==2
    assert len(parse(prefix+complete.replace('"/p1.png","/p2.png"','"/p2.png","/p1.png"'))['pages'])==2
    print('PASS · public structured metadata extends an exact DOM subset, unrelated, locked and ambiguous lists rejected')
    print('PASS · extracción inerte, imágenes ajenas excluidas, índices ausentes, srcset desordenado y JSON de capítulo')
    # Browser-level recovery: a transient CDN error on page two, an invalid
    # image on page three and a complete public list not fully rendered in HTML.
    recovery=browser.new_page(viewport={'width':360,'height':800})
    recovery_errors=[]
    recovery.on('pageerror',lambda e:recovery_errors.append(str(e)))
    work='https://reader.example/manhwa/recovery'
    ch=work+'/chapter-1'
    counts={}
    repaired=False
    def recovery_route(r):
        u=urllib.parse.parse_qs(urllib.parse.urlsplit(r.request.url).query).get('url',[''])[0]
        if u==work:return r.fulfill(body='<html lang="es"><title>Recovery Manhwa</title><a href="'+ch+'">Capítulo 1</a></html>')
        if u==ch:
            html='<html lang="es"><title>Recovery Manhwa</title><div class="reader"><img alt="Página 1" src="/r1.png"><img alt="Página 2" src="/r2.png"></div><script type="application/json">{"chapter":{"pages":["/r1.png","/r2.png","/r3.png","/r4.png","/r5.png"]}}</script></html>'
            return r.fulfill(body=html)
        path=urllib.parse.urlsplit(u).path
        if path in ['/r'+str(i)+'.png' for i in range(1,6)]:
            counts[path]=counts.get(path,0)+1
            if path=='/r2.png' and counts[path]==1:return r.fulfill(status=503)
            if path=='/r3.png' and not repaired:return r.fulfill(content_type='text/html',body='<p>Not a raster</p>')
            return r.fulfill(body=picture,content_type='image/png')
        return r.fulfill(status=503)
    recovery.route('**/web?*',recovery_route);recovery.route('**/remote?*',recovery_route)
    recovery.add_init_script("localStorage.setItem('wr-options',JSON.stringify({lang:'es',updates:false,fallback:false,saver:false}))")
    recovery.goto('http://127.0.0.1:8876/WitchManga.html')
    recovery.locator('[data-tab=all]').click()
    recovery.locator('#query').fill(work)
    recovery.locator('.netHit').first.click()
    recovery.locator('.episode button').first.click()
    expect(recovery.locator('#total')).to_have_text('de 5')
    # Explicitly select single page mode to make the recovery assertions
    # independent of browser intersection timing.
    recovery.locator('#theme').click()
    recovery.get_by_role('button',name='Cómic →',exact=True).click()
    def go(n):
        recovery.locator('#pos').fill(str(n));recovery.locator('#pos').dispatch_event('change')
    go(2)
    expect(recovery.locator('#viewport img[data-page="2"]')).to_have_js_property('naturalWidth',400,timeout=10000)
    assert counts['/r2.png']>=2,counts
    go(3)
    failed=recovery.locator('#viewport img[data-page="3"]')
    expect(failed).to_have_class('panelImage failed',timeout=10000)
    n=counts['/r3.png']
    go(4)
    expect(recovery.locator('#viewport img[data-page="4"]')).to_have_js_property('naturalWidth',400)
    go(3)
    expect(failed).to_have_class('panelImage failed')
    assert counts['/r3.png']==n,counts
    recovery.locator('#theme').click()
    expect(recovery.get_by_role('button',name='Copiar diagnóstico de páginas')).to_be_visible()
    expect(recovery.locator('#details')).to_contain_text('Páginas con error · 1')
    recovery.get_by_role('button',name='Listo',exact=True).click()
    repaired=True
    recovery.evaluate("""() => {const original=Date.now.bind(Date);Date.now=()=>original()+31000}""")
    failed.click()
    expect(failed).to_have_js_property('naturalWidth',400,timeout=10000)
    go(5)
    expect(recovery.locator('#viewport img[data-page="5"]')).to_have_js_property('naturalWidth',400)
    assert not recovery_errors,recovery_errors
    print('PASS · later pages stay readable, confirmed transient retry, unknown failed raster recovers on explicit retry, complete structured list')
    browser.close()
