"""Run with python tests/flow.py [URL] after python -m http.server 8163.
Requires Playwright and Chromium. Uses a fresh profile and discards downloads.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import shutil
import sys

from playwright.sync_api import sync_playwright

url = (sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8163').rstrip('/')+'/'
key = 'myhome.v1.adjectives'
errors = []

def page_for(browser):
    page = browser.new_page(viewport={'width':393,'height':851}, has_touch=True)
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.set_default_timeout(5000)
    page.goto(url+'#adjectives/home')
    page.wait_for_selector('a[href="#adjectives/edit"]')
    return page

# Use the public lesson data to exercise every rendered answer control,
# leaving storage writes, scoring and routing to the actual app.
solve = """async ({exam, stopAfter})=>{
 const data=await (await fetch('english/adjectives/course.json')).json()
 const bank=Object.fromEntries(data.flatMap(k=>k.questions.map(q=>[q.id,q])))
 const draft=()=>JSON.parse(localStorage.getItem('myhome.v1.adjectives')).draft
 const click=action=>{
   const b=document.querySelector('[data-do="'+action+'"]')
   if(!b||b.disabled)throw new Error('Missing or disabled '+action+' at '+draft().i)
   b.click()
 }
 let n=0, self=0
 while(draft()&&n<stopAfter){
   const d=draft(), item=d.items[d.i], q=bank[item.id]
   if(d.grading){
     if(!['英作文','説明'].includes(q.type))throw new Error('Unexpected self grade')
     click('grade:1')
     self++
     continue
   }
   if(item.dir){
     click('submit');click('grade:1')
     n++
     continue
   }
   if(q.parts){
     let left=q.answer.toLowerCase()
     while(left){
       const next=draft().items[d.i]
       const i=item.parts.findIndex((s,j)=>!next.picks.includes(j)&&(left+' ').startsWith(s.toLowerCase()+' '))
       if(i<0)throw new Error('No matching part in '+JSON.stringify(q))
       click('word:'+i)
       left=left.slice(item.parts[i].length).trim()
     }
   }else if(q.choices){
     click('pick:'+item.choices.indexOf(q.answer))
   }else{
     const input=document.querySelector('#answer')
     input.value=q.answer
     input.dispatchEvent(new Event('input',{bubbles:true}))
   }
   if(exam){
     click('examNext')
     if(d.i===d.items.length-1)click('finish')
   }else{
     click('submit')
     if(['英作文','説明'].includes(q.type)){
       if(!document.querySelector('.solution'))throw new Error('Missing solution')
       click('grade:1')
       self++
     }
     if(!draft().items[d.i].ok)throw new Error('Incorrect scoring: '+JSON.stringify(q))
     click('next')
   }
   n++
 }
 return {n,self}
}"""

def check(browser):
    p=page_for(browser)
    def link(route):
        p.locator(f'a[href="#adjectives/{route}"]').first.click()
    def tap(action):
        p.locator(f'[data-do="{action}"]').first.click()
    def db():
        return p.evaluate('key=>JSON.parse(localStorage.getItem(key))',key)
    def complete(exam=False,limit=10000):
        return p.evaluate(solve,dict(exam=exam,stopAfter=limit))
    def result():
        p.wait_for_selector('.score')
        log=db()['log'][0]
        assert log['ok']==log['n'] and not db()['miss']
        return log
    link('edit')
    tap('size:すべて')
    tap('order:掲載順')
    tap('start')
    p.wait_for_selector('.session')
    lessons=p.request.get(url+'english/adjectives/course.json').json()
    questions=[q for lesson in lessons for q in lesson['questions']]
    assert sum(bool(q.get('ref')) for q in questions)==77
    total=len(questions)
    assert {q['id'] for q in questions} == {q['id'] for q in db()['draft']['items']}
    assert len(set(q['id'] for q in questions))==total
    stats=complete()
    assert stats['n']==total==result()['n'] and stats['self']==24
    print('Full question set:',stats,flush=True)

    link('home')
    link('cards')
    tap('dir:ミックス')
    tap('start')
    tap('submit')
    tap('grade:0')
    complete()
    p.wait_for_selector('.score')
    assert db()['log'][0]['ok']==9 and len(db()['miss'])==1
    link('home')
    link('review')
    tap('review')
    p.wait_for_selector('.session')
    complete()
    assert result()['n']>=2
    print('Flashcards and review verified',flush=True)

    link('home')
    link('exam')
    tap('minutes:10分')
    tap('start')
    p.wait_for_selector('#time')
    complete(True,3)
    old=db()['draft']
    assert old['i']==3
    p.locator('a.back').click()
    p.reload()
    link('run')
    p.wait_for_selector('#time')
    assert db()['draft']==old
    tap('overview')
    tap('jump:3')
    complete(True)
    assert result()['n']==20
    print('Exam restart and submission verified',flush=True)

    link('history')
    with TemporaryDirectory() as tmp:
        with p.expect_download() as download:
            tap('export')
        out=Path(tmp)/'progress.json'
        download.value.save_as(out)
        assert json.loads(out.read_text())['log']==db()['log']
        another=page_for(browser)
        another.locator('a[href="#adjectives/history"]').click()
        another.locator('#file').set_input_files(str(out))
        another.locator('dialog [data-do="replace"]').click()
        restored=another.evaluate('key=>JSON.parse(localStorage.getItem(key))',key)
        assert all(restored[k]==v for k,v in db().items())
        another.close()
    print('Progress export/import verified')
    # Jump the browser clock forward without sleeping for ten minutes.
    p.clock.install()
    link('home')
    link('exam')
    tap('minutes:10分')
    tap('start')
    p.wait_for_selector('#time')
    p.clock.fast_forward(605000)
    p.wait_for_selector('.score')
    expired=db()['log'][0]
    assert expired['expired'] and expired['ok']==0
    print('Time limit verified')
    assert not errors,errors
    p.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        try:
            check(browser)
        finally:
            browser.close()
