import {expect,test} from '@playwright/test'

test('deployed beta supports mobile navigation and an installable public shell',async({page,browser,context,request,baseURL})=>{
  test.skip(process.env.E2E_BETA_PUBLIC!=='true','Run against the public beta deployment.')
  test.setTimeout(200_000)
  const origin='https://unfold-v2-beta.vercel.app'
  expect(baseURL).toBe(origin)
  await expect.poll(async()=>(await request.get('/')).text(),{
    intervals:[5000,8000,10000],timeout:120_000,
  }).toContain('Complimentary during the private beta.')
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
  // Chromium for Testing may omit native application management in headless mode.
  const desktop=await browser.newBrowserCDPSession()
  try {
    await desktop.send('PWA.install',{manifestId:new URL(manifest.id,origin).href,installUrlOrBundleUrl:origin})
    await desktop.send('PWA.getOsAppState',{manifestId:new URL(manifest.id,origin).href})
    console.log('Chromium desktop PWA installation and OS app-state query passed.')
  } catch(error) {
    // Record the capability result separately from Chromium's installability verdict.
    console.log('Native PWA installation unavailable in this runner: '+(error instanceof Error?error.message:'unsupported'))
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
})
