import {createServer} from 'node:http'
import {once} from 'node:events'
import {expect,test} from '@playwright/test'

test('recovers an isolated worker-controlled browser after a network transition',async({browser})=>{
  test.skip(process.env.E2E_BETA_RELEASE!=='true','Run in the focused release browser job.')
  test.setTimeout(35000)
  const app=createServer((req,res)=>{
    if(req.url==='/worker.js'){
      res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'})
      res.end("self.addEventListener('activate', e => e.waitUntil(self.clients.claim())); self.addEventListener('fetch', e => { if(e.request.mode==='navigate') e.respondWith(fetch(e.request)) });")
    }else if(req.url==='/probe'){
      res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'}).end('fresh response')
    }else{
      res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'})
      res.end('<h1>Network probe</h1><label>Start<input name="start"></label><label>End<input name="end"></label><script>navigator.serviceWorker.register("/worker.js")</script>')
    }
  })
  app.listen(0,'127.0.0.1')
  await once(app,'listening')
  const address=app.address()
  if(!address||typeof address==='string')throw new Error('Loopback probe not listening')
  const origin='http://127.0.0.1:'+address.port
  const first=await browser.newContext({viewport:{width:390,height:844}})
  const second=await browser.newContext()
  try {
    const page=await first.newPage()
    const peer=await second.newPage()
    await page.goto(origin)
    await peer.goto(origin)
    await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller))
    await first.setOffline(true)
    const fetchProbe=(p:typeof page)=>p.evaluate(()=>fetch('/probe',{cache:'no-store',signal:AbortSignal.timeout(5000)}).then(r=>r.text(),()=>null))
    expect(await fetchProbe(page)).toBeNull()
    expect(await fetchProbe(peer)).toBe('fresh response')
    await first.setOffline(false)
    expect(await fetchProbe(page)).toBe('fresh response')
    await page.reload()
    await expect(page.getByRole('heading',{name:'Network probe'})).toBeVisible()
    await page.bringToFront()
    await page.getByLabel('Start').pressSequentially('22:00',{timeout:5000})
    await page.getByLabel('End').pressSequentially('08:00',{timeout:5000})
    await expect(page.getByLabel('Start')).toHaveValue('22:00')
    await expect(page.getByLabel('End')).toHaveValue('08:00')
  } finally {
    app.closeAllConnections()
    app.close()
    await Promise.all([first.close(),second.close()])
  }
})
