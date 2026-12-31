"""Run python tests/apps.py [URL] with Playwright and Chromium."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
import sys
from threading import Thread

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, *_):
        pass


def center(locator):
    box = locator.bounding_box()
    return box['x']+box['width']/2, box['y']+box['height']/2


def check(browser, base):
    page = browser.new_page(viewport={'width': 390, 'height': 844},
                            has_touch=True, is_mobile=True, service_workers='block')
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.goto(base)
    find = page.locator
    dock = find('#quick-apps .launcher-icon')
    home = find('#home-apps .launcher-icon')
    expect(dock.first).to_be_visible()
    session = page.context.new_cdp_session(page)

    def touch(phase, xy=None):
        session.send('Input.dispatchTouchEvent', dict(type='touch'+phase,
                     touchPoints=[dict(x=xy[0], y=xy[1])] if xy else []))

    def hold(icon):
        touch('Start', center(icon))
        page.wait_for_timeout(580)

    def check_order(expected, on_home=()):
        expect(page).to_have_url(base)
        expect(find('[data-hub="layout"]')).to_have_attribute('aria-pressed', 'false')
        expect(dock.locator('.app-name')).to_have_text(expected)
        expect(home).to_have_count(len(on_home))
        if on_home:
            expect(home.locator('.app-name')).to_have_text(list(on_home))

    def saved():
        return page.evaluate("localStorage.getItem('myhome.launcher.v1')")

    # Touch must preview only. Commit on release, with no synthetic tap.
    initial = dock.locator('.app-name').all_text_contents()
    assert len(initial) == 5
    slots = [center(app) for app in dock.all()]
    original = saved()
    hold(dock.first)
    touch('Move', slots[3])
    assert saved() == original
    touch('End')
    moved = initial[1:4]+[initial[0], initial[4]]
    check_order(moved)
    page.reload()
    check_order(moved)

    committed = saved()
    hold(dock.first)
    touch('Move', slots[2])
    touch('Cancel')
    check_order(moved)
    assert saved() == committed

    # Move to the main home area, restore from disk, then return to the dock.
    hold(dock.nth(3))
    touch('Move', (195, find('#launcher-dock').bounding_box()['y'] - 100))
    touch('End')
    check_order(moved[:3]+moved[4:], [moved[3]])
    page.reload()
    check_order(moved[:3]+moved[4:], [moved[3]])
    hold(home.first)
    touch('Move', slots[0])
    touch('End')
    check_order(initial)

    # Taps in edit mode provide a no-drag alternative. Moving a second
    # time must preserve edit mode and must not implicitly pin the app.
    edit = find('[data-hub="layout"]')
    edit.tap()
    dock.last.tap()
    find('[data-hub="transfer"]').tap()
    expect(home.locator('.app-name')).to_have_text(initial[-1:])
    find('[data-hub="transfer"]').tap()
    find('[data-hub="shift:-1"]').tap()
    expect(dock.nth(3).locator('.app-name')).to_have_text(initial[-1])
    hold(dock.nth(3))
    touch('Move', slots[4])
    touch('End')
    expect(edit).to_have_attribute('aria-pressed', 'true')
    edit.tap()
    check_order(initial)

    # Swiping scrolls. Holding a dragged app at the edge turns the page
    # and lets the same finger finish a move across pages.
    extra = ['試験1', '試験2', '試験3']
    page.route(base+'catalog.js', lambda r: r.fulfill(content_type='text/javascript', body="""
        import catalog from './catalog.js?original'
        export default [...catalog, ...[1,2,3].map(n => ({
            id:'unit'+n, title:'試験'+n, type:'utility', icon:'book', color:1
        }))]
    """))
    page.reload()
    check_order(initial+extra)
    slots = [center(app) for app in dock.all()[:5]]
    touch('Start', slots[4])
    for x in (270, 215, 160, 100, 50):
        touch('Move', (x, slots[4][1]))
    touch('End')
    expect(dock.last).to_be_in_viewport(ratio=1)
    check_order(initial+extra)
    find('[data-hub="page:0"]').tap()
    expect(dock.first).to_be_in_viewport(ratio=1)
    hold(dock.first)
    touch('Move', (373, slots[4][1]))
    expect(find('[data-hub="page:1"]')).to_have_attribute('aria-current', 'true')
    touch('Move', center(dock.nth(6)))
    touch('End')
    cross = initial[1:]+extra[:2]+initial[:1]+extra[2:]
    check_order(cross)
    page.reload()
    check_order(cross)

    # The library keeps its own order and filter, even when the dock empties.
    find('.drawer-button').tap()
    place = find('[data-hub^="place:"]')
    expect(place).to_have_count(len(cross))
    positions = [center(btn) for btn in place.all()]
    place.first.tap()
    expect(place.first).to_have_attribute('aria-pressed', 'true')
    assert [center(btn) for btn in place.all()] == positions
    find('#app-query').fill('試験3')
    expect(place).to_have_count(1)
    place.tap()
    expect(find('#app-query')).to_have_value('試験3')
    find('#app-query').fill('')
    for btn in place.all()[1:-1]:
        btn.tap()
    page.goto(base)
    expect(find('.empty-dock')).to_be_visible()
    expect(home).to_have_count(len(cross))
    hold(home.first)
    touch('Move', center(home.nth(5)))
    touch('End')
    expect(home.nth(5).locator('.app-name')).to_have_text(initial[0])
    hold(home.nth(5))
    touch('Move', center(find('.empty-dock')))
    touch('End')
    expect(dock.locator('.app-name')).to_have_text(initial[:1])
    expect(home).to_have_count(len(cross)-1)
    page.reload()
    expect(dock.locator('.app-name')).to_have_text(initial[:1])
    expect(home).to_have_count(len(cross)-1)

    # Long shortcut names must not push a page outside the phone.
    page.set_viewport_size(dict(width=320, height=750))
    page.evaluate("""() => {
        const key = 'myhome.launcher.v1'
        const state = JSON.parse(localStorage.getItem(key))
        state.links = Array.from({length:4}, (_,i)=>({id:'test'+i, title:'W'.repeat(50),
            href:'https://example.org/', type:'app', icon:'link'}))
        localStorage.setItem(key,JSON.stringify(state))
    }""")
    page.reload()
    expect(dock).to_have_count(5)
    expect(dock.last).to_be_in_viewport(ratio=1)
    assert find('.app-rail').evaluate('el=>el.scrollWidth === el.clientWidth')
    session.detach()
    page.context.close()

    # A mouse drag needs no long hold. A subsequent click must still open.
    page = browser.new_page(viewport={'width': 1200, 'height': 850}, service_workers='block')
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.goto(base)
    dock = page.locator('#quick-apps .launcher-icon')
    expect(dock.first).to_be_visible()
    start, end = center(dock.last), center(dock.nth(1))
    page.mouse.move(*start)
    page.mouse.down()
    page.mouse.move(*end, steps=8)
    page.mouse.up()
    expect(dock.locator('.app-name')).to_have_text(initial[:1]+initial[-1:]+initial[1:-1])
    expect(page).to_have_url(base)
    dock.nth(1).click()
    expect(page.locator('#study-today')).to_be_visible()
    assert not errors, errors
    page.context.close()
    print('App drag, cancellation, persistence, paging and launch verified.')


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        try:
            check(browser, sys.argv[1].rstrip('/')+'/' if len(sys.argv)>1
                  else f'http://127.0.0.1:{server.server_port}/')
        finally:
            browser.close()
            server.shutdown()
