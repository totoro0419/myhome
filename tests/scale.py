"""Run python tests/scale.py with Playwright and Chromium available.

Serve the working tree on loopback, inserting synthetic catalog records only
inside a fresh Playwright context. No demo data is written to the site.
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SOURCE = (ROOT / 'english/adjectives/course.json').read_bytes()
FIXTURE = """
import catalog from './catalog.js?original'
const seed = catalog.find(c=>c.id==='adjectives')
const examples = Array.from({length:50}, (_, i) => {
  const n = String(i+1).padStart(2, '0')
  const [subject,category] = [
    ['数学','数学Ⅲ'], ['物理','力学'], ['日本史','近世'],
    ['化学','平衡'], ['国語','古文']
  ][i % 5]
  return {...seed, id:'math'+n, type:'course', title:subject+'の演習'+n,
    subject, category, dir:'math/unit'+n, count:102, questions:305}
})
export default [...catalog, ...examples, {id:'timer', title:'時計',
  subject:'ツール', category:'時間管理', type:'app', href:'https://example.org/'}]
"""


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, *_):
        pass


def check(browser, base):
    ctx = browser.new_context(viewport={'width': 390, 'height': 850},
                              has_touch=True, service_workers='block')
    page = ctx.new_page()
    errors, fetched = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(5000)
    page.route(base + 'catalog.js', lambda route: route.fulfill(
        content_type='text/javascript', body=FIXTURE))

    def course(route):
        fetched.append(route.request.url)
        route.fulfill(content_type='application/json', body=SOURCE)

    page.route(base + '**/course.json', course)

    def layout(width):
        page.set_viewport_size({'width': width, 'height': 850})
        size = page.evaluate('document.documentElement.scrollWidth')
        assert size <= width, (page.url, width, size)

    def link(target):
        return page.locator(f'main a[href="{target}"]:visible').first

    def state(course_id):
        return page.evaluate(
            'id => JSON.parse(localStorage.getItem("myhome.v1."+id)) || {}',
            course_id)

    def deck(course_id, grade):
        # Use identical lesson/flashcard IDs in the two courses. The same
        # identifiers must not leak results from one storage key to another.
        link(f'#{course_id}/book').click()
        page.locator(f'main a[href^="#{course_id}/read/"]').first.click()
        page.locator('main [data-do^="deck:"]').click()
        page.wait_for_selector('.session')
        items = state(course_id)['draft']['items']
        for _ in items:
            page.locator('main [data-do="submit"]').click()
            page.locator(f'main [data-do="grade:{grade}"]').click()
        page.wait_for_selector('.score')
        saved = state(course_id)
        assert saved['log'][0]['ok'] == grade * len(items)
        assert len(saved['miss']) == (1-grade) * len(items)
        return saved

    page.goto(base+'#/apps')
    query = page.locator('#app-query')
    query.wait_for()
    for width in (1280, 820, 390, 320):
        layout(width)
    assert not fetched, f'Catalog opened course data unnecessarily: {fetched}'
    for term, target in [('時計','https://example.org/'),
                         ('国語の演習50','#math50/home'),
                         ('数学の演習01','#math01/home')]:
        query.fill(term)
        link(target).wait_for()
        assert not link('#adjectives/home').count(), f'Filter failed for {term}'
        layout(320)

    link('#math01/home').click()
    link('#math01/book').wait_for()
    layout(320)
    assert fetched == [base+'math/unit01/course.json'], fetched
    math = deck('math01', 0)
    assert not state('adjectives').get('log')

    page.goto(base+'#/apps')
    query.fill('形容詞')
    link('#adjectives/home').click()
    link('#adjectives/book').wait_for()
    layout(390)
    english = deck('adjectives', 1)
    assert base+'english/adjectives/course.json' in fetched
    assert state('math01')['log'] == math['log']

    for course_id, saved in [('math01', math), ('adjectives', english)]:
        page.goto(base+'#'+course_id+'/home')
        link(f'#{course_id}/book').wait_for()
        page.reload()
        link(f'#{course_id}/book').wait_for()
        layout(320)
        for field in ('skills', 'miss', 'log'):
            assert state(course_id)[field] == saved[field], (course_id, field)
    assert not errors, errors
    ctx.close()
    print('Catalog, lazy loading, filtering, responsive layout and independent progress verified.')


if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        try:
            check(browser, f'http://127.0.0.1:{server.server_port}/')
        finally:
            browser.close()
            server.shutdown()
