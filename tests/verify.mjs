import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const cards=JSON.parse(readFileSync('cards.js','utf8').split('= ')[1].trim().slice(0,-1))
assert.equal(cards.length,286)
assert.equal(new Set(cards.map(c=>JSON.stringify(c))).size,286)
for(const c of cards)assert(c.length===4&&c.every(Boolean))
if(process.argv.includes('--stage')){
 mkdirSync('_site',{recursive:true})
 for(const f of ['index.html','app.js','cards.js','style.css','sw.js','manifest.webmanifest','land.svg','icon.svg'])
 writeFileSync('_site/'+f,readFileSync(f,'utf8').replace('dev-build',process.env.GITHUB_SHA||'local'))
}
