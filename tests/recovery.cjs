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
    const lab = { state:'old', reads:0, scenario:0 }
    const modules = new Set()
    await p.route('**/*', r => {
      const u = new URL(r.request().url())
      if (u.origin !== origin) throw Error('Unexpected origin')
      const js = (body,headers) => r.fulfill({contentType:'text/javascript',body,headers})
      if (u.pathname === '/src/starts.js')
        return js(fs.readFileSync('src/starts.js','utf8').replace('https://chameleonjp.com',origin))
      if (u.pathname === '/chameleonjp_lab/play-start.js') {
        const state = lab.state==='mismatch' ? (u.search?'wrong':'paused') : lab.state
        if (u.search) modules.add(u.search)
        else lab.reads++
        return js(`
          // Isolate scenario ${lab.scenario} from WebKit's cross-navigation cache.
          if(window.holdImport) await window.holdImport()
          export function recordPlayStart(){throw Error('single')}
          recordPlayStart.batchOnlyProtocol=1
          ${state==='old' ? '' : 'recordPlayStart.spinnerSince='+ (state==='paused'?'null':state==='later'?start+1:start)}
          recordPlayStart.durable=async (slug,{id,startedAt})=>{
            calls.push([id,startedAt])
            if(window.holdReceipt) return window.holdReceipt()
            if(window.fail) throw Error('offline')
            return !blocked.has(id)
          }
          window.loaded='${state}'
        `,state==='stale'?{age:'7200'}:undefined)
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
    const open=async(path='/test')=>{
      await p.goto(origin+path)
      await p.evaluate(async()=>{window.count=(await import('/src/starts.js')).countStart})
    }
    await open()
    const ids=await p.evaluate(t=>{
      const ids=[add(t-1),add(t+3600000),add(t,true),add(t),add(t,true),add(t+1),add(t,true)]
      wake()
      return ids
    },start)
    await p.waitForFunction(()=>window.loaded==='old')
    lab.state='paused'
    await p.evaluate(()=>wake())
    await p.waitForFunction(()=>loaded==='paused')
    assert.equal(await p.evaluate(()=>calls.length),0)
    lab.state='ready'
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
    await p.addInitScript(()=>{
      if(location.pathname==='/deny') Object.defineProperty(window,'indexedDB',{value:undefined})
    })
    await open('/deny')
    await p.evaluate(deny)
    await p.evaluate(()=>add())
    await p.waitForFunction(()=>window.warned)
    assert.equal(await p.evaluate(()=>calls.length),0)
    console.log(engine,'old → paused → active, invalid/valid, outage, >100, journal, both denied PASS')
    await transitions(p, open, lab, modules)
  } finally { await browser.close() }
}

async function transitions(p, open, lab, modules) {
  await p.clock.install({time:start})
  await p.clock.pauseAt(start+10000)
  const failures=[]
  async function check(name, test) {
    lab.state='ready'
    lab.scenario++
    modules.clear()
    await p.evaluate(()=>localStorage.clear())
    await open()
    await p.evaluate(()=>{
      Date.now=()=>now+Math.floor(performance.now())
      window.up=true
    })
    try {
      await test()
      console.log(engine,name,'PASS')
    } catch (error) {
      console.error(engine,name,'FAIL',error.stack)
      failures.push(name)
    }
  }
  const until=predicate=>p.waitForFunction(predicate,null,{timeout:4000})
  const stored=id=>p.evaluate(id=>localStorage.getItem('head-spinner.pending.'+id),id)
  for (const event of ['hour','online','pageshow','visibilitychange']) {
    await check('active → paused on '+event,async()=>{
      await p.evaluate(()=>add())
      await until(()=>calls.length===1 && !keys().length)
      const reads=lab.reads
      await p.evaluate(()=>{window.now+=3599999;add()})
      await until(()=>calls.length===2 && !keys().length)
      assert.equal(lab.reads,reads)
      lab.state='paused'
      const id=await p.evaluate(event=>{
        if(event==='hour') window.now++
        else (event==='visibilitychange'?document:window).dispatchEvent(new Event(event))
        return add()
      },event)
      await until(()=>loaded==='paused'||calls.length>2)
      assert.equal(await stored(id),String(start))
      assert.equal(await p.evaluate(()=>calls.length),2)
      lab.state='later'
      const accepted=await p.evaluate(t=>{wake();return add(t+1)},start)
      await until(()=>calls.length===3 && keys().length===1)
      assert.deepEqual(await p.evaluate(()=>calls[2]),[accepted,start+1])
      assert.equal(await stored(id),String(start))
      lab.state='ready'
      await p.evaluate(()=>wake())
      await until(()=>calls.length===4 && !keys().length)
      assert.deepEqual(await p.evaluate(()=>calls[3]),[id,start])
      assert.equal(modules.size,3)
    })
  }

  await check('same revision across repeated wakes uses one module',async()=>{
    const reads=lab.reads
    for(let i=0;i<8;i++) {
      await p.evaluate(()=>{wake();add()})
      await until(()=>!keys().length)
    }
    assert.equal(await p.evaluate(()=>calls.length),8)
    assert.equal(lab.reads,reads+8)
    assert.equal(modules.size,1)
  })

  for (const bad of ['mismatch','stale']) {
    await check(bad+' response cannot enable starts',async()=>{
      lab.state=bad
      const reads=lab.reads
      const response=p.waitForResponse(origin+'/chameleonjp_lab/play-start.js')
      const id=await p.evaluate(()=>{
        window.addEventListener('error',e=>{
          if(e.target instanceof HTMLScriptElement) window.scriptFailed=true
        },true)
        return add()
      })
      await response
      if(bad==='mismatch') await until(()=>window.scriptFailed||window.loaded)
      assert.equal(lab.reads,reads+1)
      assert.equal(await p.evaluate(()=>window.loaded),undefined)
      assert.deepEqual(await p.evaluate(()=>calls),[])
      assert.equal(await stored(id),String(start))
      lab.state='ready'
      await p.evaluate(()=>wake())
      await until(()=>!keys().length)
      assert.deepEqual(await p.evaluate(()=>calls),[[id,start]])
    })
  }

  await check('pageshow during import rejects obsolete receiver',async()=>{
    const id=await p.evaluate(()=>{
      window.holdImport=()=>new Promise(resolve=>{window.release=resolve})
      return add()
    })
    await until(()=>!!window.release)
    lab.state='paused'
    await p.evaluate(()=>{
      window.holdImport=null
      dispatchEvent(new Event('pageshow'))
      release()
    })
    await until(()=>window.loaded==='paused'||calls.length)
    assert.deepEqual(await p.evaluate(()=>calls),[])
    assert.equal(await stored(id),String(start))
  })

  await check('stop in flight keeps receipt and remaining starts',async()=>{
    const ids=await p.evaluate(()=>{
      window.holdReceipt=()=>new Promise(resolve=>{window.release=resolve})
      return [add(),add()]
    })
    await until(()=>!!window.release)
    lab.state='paused'
    await p.evaluate(()=>{
      window.holdReceipt=null
      dispatchEvent(new Event('online'))
      release(true)
    })
    await until(()=>window.loaded==='paused'||calls.length>1)
    assert.deepEqual(await p.evaluate(()=>calls),[[ids[0],start]])
    for(const id of ids) assert.equal(await stored(id),String(start))
  })

  await check('50 refusals do not starve later starts or loop',async()=>{
    const ids=await p.evaluate(t=>{
      window.up=false
      const ids=Array.from({length:103},(_,i)=>add(t,i<50))
      wake()
      return ids
    },start)
    await until(()=>calls.length>=50)
    assert.equal(await p.evaluate(()=>calls.length),50)
    await p.clock.fastForward(1100)
    await until(()=>calls.length>=100 && keys().length<=53)
    // Wait for the last journal transaction before advancing the slice timer.
    await p.evaluate(()=>new Promise(resolve=>{
      const db=indexedDB.open('head-spinner-starts')
      db.onsuccess=()=>{
        db.result.transaction('pending').oncomplete=()=>{db.result.close();resolve()}
      }
    }))
    await p.clock.fastForward(1100)
    await until(()=>keys().length===50)
    await p.clock.fastForward(5000)
    assert.deepEqual(await p.evaluate(()=>calls),ids.map(id=>[id,start]))
  })

  for (const phase of ['import','body','receipt']) {
    await check('hung '+phase+' → backoff → same ID',async()=>{
      if (phase==='body') {
        lab.state='old'
        await p.evaluate(()=>add())
        await until(()=>window.loaded==='old')
        lab.state='ready'
      }
      const id=await p.evaluate(phase=>{
        const hang=()=>new Promise(resolve=>{window.release=resolve})
        if(phase==='import') window.holdImport=hang
        if(phase==='receipt') window.holdReceipt=hang
        if(phase==='body') {
          const read=Response.prototype.arrayBuffer
          Response.prototype.arrayBuffer=function(){
            Response.prototype.arrayBuffer=read
            return hang().then(()=>read.call(this))
          }
          wake()
          return keys()[0].split('.').at(-1)
        }
        return add()
      },phase)
      await until(()=>!!window.release)
      await p.clock.fastForward(10000)
      await p.evaluate(()=>{
        window.holdImport=window.holdReceipt=null
        for(let i=0;i<12;i++) dispatchEvent(new Event('online'))
      })
      await p.clock.fastForward(15000)
      if(phase==='receipt') await p.evaluate(()=>release(true))
      assert.equal(await stored(id),String(start))
      assert.equal(await p.evaluate(()=>calls.length),phase==='receipt'?1:0)
      await p.clock.fastForward(60000)
      await until(()=>!keys().length)
      assert.deepEqual(await p.evaluate(()=>calls),Array(phase==='receipt'?2:1).fill([id,start]))
      if(phase!=='receipt') await p.evaluate(()=>release(true))
      await p.waitForTimeout(50)
      assert.equal(await p.evaluate(()=>calls.length),phase==='receipt'?2:1)
    })
  }
  assert.deepEqual(failures,[])
}
run()
