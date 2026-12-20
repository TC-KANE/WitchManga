"""Check real source availability separately from deterministic reader tests.
Only static markup is parsed in inert templates. No third-party JavaScript runs.
"""
import os, subprocess
from playwright.sync_api import sync_playwright

bundle=subprocess.check_output(['node_modules/.bin/esbuild','--bundle','--global-name=check','--loader=js','--inject:./scoped.js'],input=b"export {parseSite} from './openweb';export {entries} from './discoveryFeed';export {siteFor} from './catalog';").decode()
def fetch(path):
    return subprocess.run(['curl','--max-time','12','--fail','-s','https://lectorxd.com'+path],capture_output=True).stdout.decode('utf8','ignore')

with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    page=browser.new_page()
    page.route('**/*',lambda r:r.fulfill(body='<html></html>',content_type='text/html'))
    page.goto('http://localhost/')
    page.add_script_tag(content=bundle)
    for path in ['/','/catalogo','/manhwa/lector-omnisciente-99214996766','/manhwa/lector-omnisciente-99214996766/leer/99']:
        html=fetch(path)
        if not html:
            print('LXD',path,'HTTP unavailable')
            continue
        print('LXD',path,page.evaluate("""([html,url])=>{
            const site=check.siteFor('lectorxd.com')
            const cards=check.entries(html,site,'es',url,false)
            const d=check.parseSite(html,url,'es',false)
            return {works:cards.length,covers:cards.filter(x=>x.poster).length,chapters:d.chapters.length,pages:d.pages.length,current:d.chapters[0]?.id===url}
        }""",[html,'https://lectorxd.com'+path]))
    browser.close()
