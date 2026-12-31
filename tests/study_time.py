"""Run python tests/study_time.py [URL] with Playwright and Chromium.

Use a fresh browser profile, a synthetic Study Ledger backup and a fixed
Japanese study day. The optional URL can point at a staged copy of MyHome.
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from shutil import which
import sys
from threading import Thread

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
KEY = 'study-ledger-v1'
TODAY, PREVIOUS = '2026-12-30', '2026-12-29'


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, *_):
        pass


def check(browser, base):
    page = browser.new_page(timezone_id='Asia/Tokyo', has_touch=True,
                            viewport={'width': 390, 'height': 850},
                            service_workers='block')
    page.set_default_timeout(5000)
    page.clock.install(time='2026-12-30T12:00:00+09:00')
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    find = page.locator
    slider = find('#timeSlider')
    add = find('#timerAdd')

    def ledger():
        return page.evaluate('k => JSON.parse(localStorage.getItem(k))', KEY)

    def layout():
        for width in (1280, 820, 320, 390):
            page.set_viewport_size({'width': width, 'height': 850})
            actual = page.evaluate('document.documentElement.scrollWidth')
            assert actual <= width, (page.url, width, actual)

    def toggle(running):
        find('#timerToggle').click()
        page.wait_for_function("""([key,running]) => {
            const t = JSON.parse(localStorage.getItem(key)).timer
            return t?.day && (t.startedAt !== null) === running
        }""", arg=[KEY, running])
        return ledger()['timer']

    page.goto(base)
    seed = dict(days={TODAY: 60, PREVIOUS: 45}, books=[],
                winter={'start': PREVIOUS, 'end': TODAY})
    page.evaluate('([k,v]) => localStorage.setItem(k, JSON.stringify(v))', [KEY, seed])
    find('.launcher-icon[data-open="study-time"]').click()
    expect(slider).to_be_visible()
    assert '/tools/study-time/index.html' in page.url
    expect(slider).to_have_value('60')
    layout()

    for step, minutes in [(-30, 30), (15, 45), (30, 75), (60, 135)]:
        find(f'[data-add="{step}"]').click()
        expect(slider).to_have_value(str(minutes))
    slider.press('ArrowRight')
    expect(slider).to_have_value('150')
    find('[data-day="-1"]').click()
    expect(slider).to_have_value('45')
    find('[data-add="15"]').click()
    find('[data-day="1"]').click()
    expect(slider).to_have_value('150')
    days = {TODAY: 150, PREVIOUS: 60}
    assert ledger()['days'] == days

    find('[data-page="calendar"]:visible').first.click()
    expect(find(f'[data-date="{PREVIOUS}"]')).to_be_visible()
    layout()
    find(f'[data-date="{PREVIOUS}"]').click()
    expect(slider).to_have_value('60')
    find('[data-page="stats"]:visible').first.click()
    expect(find('[data-export]')).to_be_visible()
    expect(find('.chart > *')).to_have_count(7)
    assert PREVIOUS in find('.chart > *').last.get_attribute('title')
    layout()
    with page.expect_download() as download:
        find('[data-export]').click()
    backup = json.loads(download.value.path().read_text())
    assert backup['days'] == days and backup['winter'] == seed['winter']
    find('[data-page="home"]:visible').first.click()
    page.reload()
    expect(slider).to_have_value('150')

    find('.dial').tap()
    find('#timerMinutes').fill('15')
    layout()
    first = toggle(True)
    assert first['duration'] == 900 and first['day'] == TODAY
    page.clock.fast_forward(120_000)
    paused = toggle(False)
    assert 120_000 <= paused['elapsed'] < 130_000
    page.clock.fast_forward(950_000)
    assert ledger()['timer'] == paused
    expect(add).not_to_be_visible()
    resumed = toggle(True)
    assert resumed['firstStartedAt'] == first['startedAt']
    assert resumed['elapsed'] == paused['elapsed']

    # The timer stays active even if the user leaves the record face open.
    find('.dial').tap()
    page.reload()
    expect(slider).to_be_visible()
    assert ledger()['timer'] == resumed
    find('.dial').tap()
    page.reload()
    expect(find('#timerToggle')).to_be_visible()
    expect(add).not_to_be_visible()
    page.clock.fast_forward(790_000)
    expect(add).to_be_visible()
    assert ledger()['days'] == days
    add.dblclick()
    expect(slider).to_be_visible()
    page.reload()
    expect(slider).to_have_value('165')
    days[TODAY] = 165
    assert ledger()['days'] == days and not ledger()['timer'].get('day')

    # Zero minutes starts a stopwatch and never offers countdown credit.
    find('.dial').tap()
    find('#timerMinutes').fill('0')
    assert toggle(True)['duration'] == 0
    page.clock.fast_forward(65_000)
    expect(add).not_to_be_visible()
    assert toggle(False)['elapsed'] >= 65_000
    find('#timerReset').click()
    find('#confirmReset').click()
    expect(find('#timerMinutes')).to_be_visible()
    assert ledger()['days'] == days and not ledger()['timer'].get('day')
    # Continue a countdown across the launcher, a lesson and the history screen.
    find('#timerMinutes').fill('15')
    toggle(True)
    find('header .brand').click()
    badge = find('.study-live')
    expect(badge).to_be_visible()
    layout()
    find('.launcher-icon[data-open="adjectives"]').click()
    expect(find('.course-bar .study-live')).to_be_visible()
    layout()
    page.clock.fast_forward(905_000)
    expect(badge).to_have_class('study-live done')
    layout()
    badge.click()
    panel = find('dialog[open] .quick-session')
    expect(panel.locator('[data-quick="credit"]')).to_have_text('15分を記録')
    panel.locator('a.text').click()
    expect(add).to_be_visible()
    add.click()
    expect(slider).to_have_value('180')
    page.goto(base+'#/history')
    expect(find('#study-today')).to_have_text('3時間')
    find('#study-today').click()
    expect(slider).to_have_value('180')
    find('nav [data-page="stats"]').click()
    find('[data-clear]').click()
    assert not ledger()['winter']
    for target, date in [('start', PREVIOUS), ('end', TODAY)]:
        find(f'[data-bound="{target}"]').click()
        find(f'dialog [data-pick="{date}"]').click()
    assert ledger()['winter'] == seed['winter']
    # Restoration needs confirmation and does not overwrite course progress.
    for action in ('cancel', 'restore'):
        find('#importfile').set_input_files(dict(name='study.json',
            mimeType='application/json', buffer=json.dumps(seed).encode()))
        find(f'dialog[open] button[value="{action}"]').click()
        if action=='cancel':
            assert ledger()['days'][TODAY] == 180
    expect(find('#notice')).to_have_text('時間記録を復元しました')
    assert ledger()['days'] == seed['days']

    # A learner can work on the timer without leaving a half-typed answer.
    page.set_viewport_size({'width': 360, 'height': 740})
    page.goto(base+'#adjectives/edit')
    find('[data-do="type:英作文"]').tap()
    find('[data-do="start"]').tap()
    answer = find('#answer')
    answer.fill('My unfinished answer')
    exercise = page.url
    badge.tap()
    toggle_quick = panel.locator('[data-quick="toggle"]')
    toggle_quick.tap()
    expect(toggle_quick).to_have_text('一時停止')
    page.clock.fast_forward(30_000)
    toggle_quick.tap()
    expect(toggle_quick).to_have_text('再開')
    paused = ledger()['timer']
    assert paused['startedAt'] is None and paused['elapsed'] >= 30_000
    panel.locator('[data-log="15"]').tap()
    expect(panel.locator('.w-study strong')).to_have_text('1時間15分')
    assert ledger()['timer'] == paused
    toggle_quick.tap()
    expect(toggle_quick).to_have_text('一時停止')
    panel.locator('[data-do="close"]').tap()
    expect(panel).to_be_hidden()
    expect(answer).to_have_value('My unfinished answer')
    assert page.url == exercise and ledger()['timer']['startedAt'] is not None
    assert ledger()['days'] == {TODAY: 75, PREVIOUS: 45}

    # Cancelling a reset keeps elapsed time; discarding it should leave the
    # recorded minutes and the unfinished answer intact.
    badge.tap()
    toggle_quick.tap()
    expect(toggle_quick).to_have_text('再開')
    paused = ledger()['timer']
    reset = panel.locator('[data-quick="reset"]')
    reset.tap()
    panel.locator('[data-quick="cancel"]').tap()
    expect(toggle_quick).to_have_text('再開')
    assert ledger()['timer'] == paused
    reset.tap()
    panel.locator('[data-quick="discard"]').tap()
    expect(panel.locator('[data-quick="more"]')).to_be_visible()
    assert not ledger()['timer'].get('day')
    assert ledger()['days'] == {TODAY: 75, PREVIOUS: 45}
    panel.locator('[data-do="close"]').tap()
    expect(answer).to_have_value('My unfinished answer')
    assert not errors, errors
    page.context.close()
    print('Records, calendar, backup, timer, stopwatch, in-lesson controls and layout verified.')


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
