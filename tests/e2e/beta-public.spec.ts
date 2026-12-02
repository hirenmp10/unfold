import {expect,test,type APIRequestContext,type Page} from '@playwright/test'

test('deployed beta supports mobile navigation and an installable public shell',async({playwright,request,baseURL},testInfo)=>{
  test.skip(process.env.E2E_BETA_PUBLIC!=='true','Run against the public beta deployment.')
  test.setTimeout(200_000)
  const origin='https://unfold-v2-beta.vercel.app'
  expect(baseURL).toBe(origin)
  await expect.poll(async()=>(await request.get('/')).text(),{
    intervals:[5000,8000,10000],timeout:120_000,
  }).toContain('>Join beta<')
  // Chromium only evaluates PWA installation in a regular browser profile.
  const context=await playwright.chromium.launchPersistentContext('',{
    channel:'chromium',...testInfo.project.use.launchOptions,proxy:testInfo.project.use.proxy,
  })
  try {
    const page=context.pages()[0]??await context.newPage()
    await verifyPublicShell(page,origin,request)
  } finally {await context.close()}
})

async function verifyPublicShell(page:Page,origin:string,request:APIRequestContext) {
  const context=page.context()
  for(const width of [360,390,768,1440]) {
    await page.setViewportSize({width,height:width<500?844:1000})
    await page.goto('/')
    await expect(page.getByRole('heading',{name:'Dating with more depth.'})).toBeVisible()
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.getByRole('main').getByRole('link',{name:'Use an invitation',exact:true}).click()
    await expect(page.getByLabel('Invitation code')).toBeVisible()
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    if(width===390&&process.env.E2E_BETA_PUBLIC_SCREENSHOTS) {
      await page.screenshot({path:process.env.E2E_BETA_PUBLIC_SCREENSHOTS+'/registration-mobile.png'})
    }
  }

  const manifest=await (await request.get('/manifest.webmanifest')).json()
  expect(manifest.display).toBe('standalone')
  const cdp=await context.newCDPSession(page)
  const installability=await cdp.send('Page.getInstallabilityErrors')
  expect(installability.installabilityErrors).toEqual([])
  const browser=context.browser()
  if(!browser) throw new Error('No browser-level DevTools session')
  const desktop=await browser.newBrowserCDPSession()
  const manifestId=new URL(manifest.id,origin).href
  try {
    await desktop.send('PWA.install',{manifestId,installUrlOrBundleUrl:origin})
    await desktop.send('PWA.getOsAppState',{manifestId})
    await desktop.send('PWA.uninstall',{manifestId})
  } finally {
    await desktop.detach()
  }
  await page.evaluate(async()=>{await navigator.serviceWorker.ready})
  await page.reload()
  await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)
  try {
    await page.goto('/register')
    await expect(page.getByRole('heading',{name:'You’re offline.'})).toBeVisible()
    expect(await page.evaluate(async()=>{
      const store=await caches.open('unfold-beta-public-v1')
      return (await store.keys()).map(entry=>new URL(entry.url).pathname).sort()
    })).toEqual(['/beta-offline.html','/unfold-192.png'])
  } finally {await context.setOffline(false)}
}
