// Offline and incompatible-module transitions. No remote hosts or live data.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const pw = require('playwright')
const engine = process.argv[2]
const origin = 'http://127.0.0.1:3000'
const start = Date.parse('2026-12-16T23:59:59.999+09:00')
async function run() {
  const browser = await pw[engine].launch(engine === 'webkit' && process.env.WK ? {executablePath:process.env.WK} : {})
  try {
    const p = await browser.newPage()
    p.setDefaultTimeout(6000)
    let state = 'old'
    const modules = new Set()
    await p.route('**/*', r => {
      const u = new URL(r.request().url())
      if (u.origin !== origin) throw Error('Unexpected origin')
      const js = body => r.fulfill({contentType:'text/javascript',body})
      if (u.pathname === '/src/starts.js')
        return js(fs.readFileSync('src/starts.js','utf8').replace('https://chameleonjp.com',origin))
      if (u.pathname === '/chameleonjp_lab/play-start.js') {
        modules.add(u.search)
        return js(`
          export function recordPlayStart(){throw Error('single')}
          recordPlayStart.batchOnlyProtocol=1
          ${state==='old' ? '' : 'recordPlayStart.spinnerSince='+ (state==='paused'?'null':start)}
          recordPlayStart.durable=async (slug,{id,startedAt})=>{
            calls.push([id,startedAt])
            if(window.fail) throw Error('offline')
            return !blocked.has(id)
          }
          window.loaded='${state}'
        `)
      }
      return r.fulfill({contentType:'text/html',body:'<!doctype html>'})
    })
    await p.addInitScript(start=>{
      window.calls=[]
      window.blocked=new Set()
      window.now=start+2000
      window.up=false
      Date.now=()=>now+Math.floor(performance.now())
      Object.defineProperty(navigator,'onLine',{get:()=>up})
      window.addEventListener('storageunavailable',()=>window.warned=true)
      window.add=(at=start,deny=false)=>{
        const id=crypto.randomUUID()
        if(deny) blocked.add(id)
        count(id,at)
        return id
      }
      window.wake=()=>{
        window.up=true
        window.now+=1000000
        dispatchEvent(new Event('online'))
      }
      window.keys=()=>Object.keys(localStorage).filter(x=>x.startsWith('head-spinner.pending.'))
    },start)
    const open=async()=>{
      await p.goto(origin+'/test')
      await p.evaluate(async()=>{window.count=(await import('/src/starts.js')).countStart})
    }
    await open()
    const ids=await p.evaluate(t=>{
      const ids=[add(t-1),add(t+3600000),add(t,true),add(t),add(t,true),add(t+1),add(t,true)]
      wake()
      return ids
    },start)
    await p.waitForFunction(()=>window.loaded==='old')
    state='paused'
    await p.evaluate(()=>wake())
    await p.waitForFunction(()=>loaded==='paused')
    assert.equal(await p.evaluate(()=>calls.length),0)
    state='ready'
    await p.evaluate(()=>wake())
    await p.waitForFunction(()=>calls.length===5 && keys().length===5)
    assert.deepEqual(await p.evaluate(()=>calls),ids.slice(2).map((id,i)=>[id,start+Number(i===3)]))
    assert.equal(modules.size,3)
    await p.evaluate(()=>{window.fail=true;for(let i=0;i<104;i++)add();wake()})
    await p.waitForFunction(()=>calls.length>5)
    await p.waitForTimeout(150)
    assert.equal(await p.evaluate(()=>calls.length),6)
    await p.evaluate(()=>{window.fail=false;blocked.clear();wake()})
    await p.waitForFunction(()=>keys().length===1)
    assert((await p.evaluate(()=>keys()[0])).endsWith(ids[0]))
    const deny=()=>{Storage.prototype.setItem=()=>{throw Error('quota')}}
    await p.evaluate(deny)
    const id=await p.evaluate(()=>{window.up=false;return add()})
    await p.evaluate(()=>new Promise(resolve=>{
      const db=indexedDB.open('head-spinner-starts')
      db.onsuccess=()=>{
        db.result.transaction('pending','readwrite').objectStore('pending').getAll().onsuccess=e=>resolve(e.target.result)
      }
    })).then(rows=>assert.deepEqual(rows,[{id,at:start}]))
    await open()
    await p.evaluate(()=>wake())
    await p.waitForFunction(()=>calls.length===1)
    assert.deepEqual(await p.evaluate(()=>calls),[[id,start]])
    await p.addInitScript(()=>{Object.defineProperty(window,'indexedDB',{value:undefined})})
    await open()
    await p.evaluate(deny)
    await p.evaluate(()=>add())
    await p.waitForFunction(()=>window.warned)
    assert.equal(await p.evaluate(()=>calls.length),0)
    console.log(engine,'old → paused → active, invalid/valid, outage, >100, journal, both denied PASS')
  } finally { await browser.close() }
}
run()
