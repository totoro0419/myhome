"""Run python tests/widgets.py [URL] with Playwright and Chromium.

Test the phone launcher in a fresh browser context. No changes are made to
the catalog or to any existing user's home screen.
"""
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


def check(browser, base):
    page = browser.new_page(timezone_id='Asia/Tokyo', has_touch=True,
                            viewport={'width': 390, 'height': 844},
                            reduced_motion='reduce', service_workers='block')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(5000)
    find = page.locator
    widgets = find('.home-widget[data-kind]')
    week = find('.home-widget[data-kind="week"]')
    layout = find('[data-hub="layout"]:visible').first

    def order():
        return widgets.evaluate_all('els => els.map(el => el.dataset.kind)')

    def add(kind):
        find('header [data-hub="widgets"]').tap()
        find(f'[data-hub="widget-add:{kind}"]').tap()

    def home_layout():
        # Capture the home underneath overlays, including offscreen widgets.
        return page.evaluate("""() => {
            const main = document.querySelector('main')
            const result = {scroll: [main.scrollTop, main.scrollHeight,
                document.querySelector('.app-rail').scrollLeft]}
            for (const selector of ['header', 'main', '.home-widget', '.w-body',
                    '.w-timer [data-quick]:not([hidden])', '#launcher-dock',
                    '#quick-apps', '.launcher-icon']) {
                result[selector] = Array.from(document.querySelectorAll(selector), el => {
                    const {x, y, width, height} = el.getBoundingClientRect()
                    return [x, y, width, height]
                })
            }
            return result
        }""")

    def check_stable_edit():
        before = home_layout()
        assert len(before['.w-timer [data-quick]:not([hidden])']) == 3

        def unchanged(step):
            after = home_layout()
            for key in before:
                assert after[key] == before[key], (
                    step, page.viewport_size, key, before[key], after[key])

        layout.tap()
        expect(find('.w-timer .w-body')).to_have_js_property('inert', True)
        unchanged('edit')
        find('header [data-hub="widgets"]').tap()
        expect(find('dialog[open] .widget-options')).to_be_visible()
        unchanged('open gallery')
        find('dialog[open] [data-do="close"]').first.tap()
        expect(find('dialog[open]')).to_have_count(0)
        unchanged('dismiss gallery')
        if before['scroll'][0] == 0:
            find('.w-timer [data-select-widget]').tap()
            expect(find('#launcher-dock [data-resize]')).to_be_visible()
            unchanged('select widget')
        layout.tap()
        expect(find('.w-timer .w-body')).to_have_js_property('inert', False)
        unchanged('done')

    def check_widths():
        for width, height in [(1280, 768), (820, 1180), (320, 600), (390, 844)]:
            page.set_viewport_size({'width': width, 'height': height})
            actual = page.evaluate('document.documentElement.scrollWidth')
            assert actual <= width, (page.url, width, actual)
            outside = widgets.evaluate_all("""els => els.filter(el => {
                const r = el.getBoundingClientRect()
                return r.left < -1 || r.right > window.innerWidth + 1 || !r.width
            }).map(el => el.dataset.kind)""")
            assert not outside, (width, outside)

    page.goto(base)
    expect(widgets).to_have_count(3)
    assert order() == ['clock', 'study', 'timer'], order()
    for width, height in [(320, 600), (1280, 768), (390, 844)]:
        page.set_viewport_size({'width': width, 'height': height})
        check_stable_edit()

    # A single touch can enter editing and move a widget without following
    # its link. Pulling down the sheet dismisses only the gallery.
    session = page.context.new_cdp_session(page)

    def touch(phase, xy=None):
        points = [] if xy is None else [dict(x=xy[0], y=xy[1])]
        session.send('Input.dispatchTouchEvent',
                     dict(type='touch' + phase, touchPoints=points))

    def center(selector):
        box = find(selector).bounding_box()
        return box['x']+box['width']/2, box['y']+box['height']/2

    touch('Start', center('.w-timer-link'))
    expect(find('.w-timer.selected')).to_be_visible()
    touch('Move', center('.w-study'))
    touch('End')
    assert order() == ['clock', 'timer', 'study']
    find('#launcher-dock [data-move="1"]').tap()
    assert order() == ['clock', 'study', 'timer']
    snapshot = home_layout()
    find('header [data-hub="widgets"]').tap()
    x, y = center('dialog[open] #dialogTitle')
    touch('Start', (x, y))
    touch('Move', (x, y + 145))
    touch('End')
    expect(find('dialog[open]')).to_have_count(0)
    assert home_layout() == snapshot
    expect(find('.w-timer.selected')).to_be_visible()
    layout.tap()
    session.detach()

    # The course shortcut is opt-in and stays on the home after a reload.
    add('course')
    expect(widgets).to_have_count(4)
    initial = order()
    assert initial == ['clock', 'study', 'timer', 'course'], initial
    check_widths()

    add('week')
    expect(week).to_be_visible()
    added = order()
    assert added == initial + ['week'], added
    page.reload()
    expect(week).to_be_visible()
    assert order() == added
    before = week.bounding_box()['width']

    # Move the newly added widget one slot and resize it. Verify the public
    # layout after leaving edit mode, and again after a full reload.
    layout.tap()
    check_widths()
    i = added.index('week')
    expected = added.copy()
    expected[i], expected[i-1] = expected[i-1], expected[i]
    week.locator('[data-select-widget]').tap()
    find('#launcher-dock [data-move="-1"]').tap()
    assert order() == expected, (expected, order())
    find('#launcher-dock [data-move="1"]').tap()
    assert order() == added
    find('#launcher-dock [data-move="-1"]').tap()
    assert order() == expected, (expected, order())
    find('#launcher-dock [data-resize]').tap()
    layout.tap()
    after = week.bounding_box()['width']
    assert before > after * 1.5, (before, after)
    page.reload()
    expect(week).to_be_visible()
    assert order() == expected
    assert abs(week.bounding_box()['width'] - after) < 2
    check_widths()

    layout.tap()
    week.locator('[data-remove]').tap()
    expect(week).to_have_count(0)
    page.reload()
    expect(widgets).to_have_count(4)
    assert order() == initial

    # Check actual drag controls and undo, and keep independent editable notes.
    layout.tap()
    def drag(start, target):
        a, b = start.bounding_box(), target.bounding_box()
        page.mouse.move(a['x']+10, a['y']+10)
        page.mouse.down()
        page.mouse.move(b['x']+b['width']/2, b['y']+b['height']/2, steps=6)
        page.mouse.up()
    drag(find('.w-study [data-handle]'),find('.w-timer'))
    assert order()[1:3] == ['timer', 'study'], order()
    find('.w-clock [data-remove]').click()
    find('[data-undo]').click()
    assert order()[0] == 'clock'
    layout.tap()

    for text in ['English', '<b>Math</b>']:
        add('memo')
        find('.w-config textarea').fill(text)
        find('.w-config .primary').click()
    add('countdown')
    find('.w-config [name="event"]').fill('模試')
    for i, part in enumerate(['2027','2','29']):
        find('.w-config [name="date"]').nth(i).fill(part)
    find('.w-config .primary').click()
    expect(find('.w-config .fail')).not_to_be_empty()
    find('.w-config [name="date"]').nth(2).fill('28')
    find('.w-config .primary').click()
    for kind in ('review', 'calendar', 'stars'):
        add(kind)
    page.reload()
    expect(find('.memo-body')).to_have_text(['English', '<b>Math</b>'])
    expect(find('.w-countdown')).to_contain_text('模試')
    expect(find('.month-days [aria-current="date"]')).to_have_count(1)
    check_widths()

    # With a long home screen, the dock stays in reach. Visiting an app must
    # not shift the shortcuts under the user's fingers. Only edits change order.
    page.set_viewport_size({'width': 360, 'height': 740})
    icons = find('.launcher-icon[data-open]')
    def apps():
        return icons.evaluate_all('els => els.map(el => el.dataset.open)')
    page.set_viewport_size({'width': 640, 'height': 320})
    assert find('main').bounding_box()['y'] >= find('header').bounding_box()['height']
    expect(icons.nth(4)).to_be_in_viewport(ratio=1)
    page.set_viewport_size({'width': 360, 'height': 740})
    original = apps()
    assert len(original) >= 5
    for position in ('0', 'el.scrollHeight'):
        find('main').evaluate(f'el => el.scrollTop = {position}')
        expect(icons.first).to_be_in_viewport(ratio=1)
        expect(icons.nth(4)).to_be_in_viewport(ratio=1)
    assert find('main').evaluate('el => el.scrollTop') > 0
    check_stable_edit()
    find('.launcher-icon[data-open="history"]').tap()
    expect(find('#study-today')).to_be_visible()
    find('header .brand').tap()
    expect(widgets).to_have_count(10)
    assert apps() == original
    layout.tap()
    find('[data-hub="order"]').tap()
    find('[data-hub="move-up:1"]').tap()
    find('dialog[open] [data-do="close"]').first.tap()
    layout.tap()
    page.reload()
    expect(icons).to_have_count(len(original))
    assert apps() == [original[1], original[0], *original[2:]]

    # The timer widget actually controls the original session and shares credit.
    page.clock.install(time='2026-12-30T10:00:00+09:00')
    toggle = find('[data-quick="toggle"]')
    find('[data-quick="less"]').tap()
    expect(find('.w-timer-link strong')).to_have_text('15:00')
    toggle.tap()
    expect(find('[data-quick="more"]')).to_be_hidden()
    page.clock.fast_forward(120_000)
    toggle.tap()
    expect(find('.w-timer-link')).to_contain_text('一時停止')
    page.reload()
    expect(find('.w-timer-link')).to_contain_text('一時停止')
    toggle.tap()
    expect(find(".w-timer-link")).to_contain_text("残り")
    page.clock.fast_forward(800_000)
    expect(find('.w-timer-link')).to_contain_text('タイマー終了')
    credit = find('[data-quick="credit"]')
    expect(toggle).to_be_hidden()
    expect(credit).to_have_text('15分を記録')
    credit.dblclick()
    expect(credit).to_be_hidden()
    expect(find('.w-study strong')).to_contain_text('15分')
    expect(find('.study-live')).to_be_hidden()
    for delta, total in [(30, 45), (-15, 30), (15, 45)]:
        find(f'.w-study [data-log="{delta}"]').tap()
        expect(find('.w-study strong')).to_contain_text(f'{total}分')

    find('#toast [data-log-undo]').tap()
    expect(find('.w-study strong')).to_contain_text('30分')
    find('.w-study [data-log="15"]').tap()
    expect(find('.w-study strong')).to_contain_text('45分')

    # Home editing must not intercept launcher search or app navigation.
    query = find('#quick-query')
    query.fill('勉強タイマー')
    find('#quick-list [data-open="study-time"]').tap()
    expect(find('#timeSlider')).to_have_value('45')
    find('header .brand').tap()
    expect(widgets).to_have_count(10)
    # New shortcuts have a place on the dock without hiding the old ones.
    find('header [data-hub="widgets"]').tap()
    find('dialog[open] [data-hub="add"]').tap()
    find('#link-editor [name="title"]').fill('練習用リンク')
    find('#link-editor [name="href"]').fill('https://example.org/')
    find('#link-editor [type="submit"]').tap()
    expect(icons).to_have_count(len(original)+1)
    expect(icons.first).to_have_attribute('href', 'https://example.org/')
    expect(icons.nth(5)).not_to_be_in_viewport()
    find('[data-hub="page:1"]').tap()
    expect(icons.nth(5)).to_be_in_viewport(ratio=1)
    check_stable_edit()
    find('[data-hub="page:0"]').tap()
    expect(icons.first).to_be_in_viewport(ratio=1)
    find('.launcher-icon[data-open="adjectives"]').tap()
    expect(find('main a[href="#adjectives/book"]').first).to_be_visible()
    assert not errors, errors
    page.context.close()
    print('Widgets, editing, persistence, responsive layout and app navigation verified.')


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
