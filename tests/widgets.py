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
    expect(widgets).to_have_count(4)
    initial = order()
    assert sorted(initial) == ['clock', 'course', 'study', 'timer'], initial
    check_widths()

    # Use the gallery once and reload immediately, before making other changes.
    find('[data-hub="widgets"]:visible').first.tap()
    find('[data-hub="widget-add:week"]:visible').first.tap()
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
    week.locator('[data-move="-1"]').tap()
    assert order() == expected, (expected, order())
    week.locator('[data-move="1"]').tap()
    assert order() == added
    week.locator('[data-move="-1"]').tap()
    assert order() == expected, (expected, order())
    week.locator('[data-resize]').tap()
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
    def add(kind):
        find('header [data-hub="widgets"]').tap()
        find(f'[data-hub="widget-add:{kind}"]').tap()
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
    toggle.tap()
    expect(find('#timerAdd')).to_be_visible()
    find('#timerAdd').tap()
    find('header .brand').tap()
    expect(find('.w-study strong')).to_contain_text('15分')

    # Home editing must not intercept launcher search or app navigation.
    query = find('#quick-query')
    query.fill('勉強タイマー')
    find('#quick-list [data-open="study-time"]').tap()
    expect(find('#timeSlider')).to_be_visible()
    find('header .brand').tap()
    expect(widgets).to_have_count(10)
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
