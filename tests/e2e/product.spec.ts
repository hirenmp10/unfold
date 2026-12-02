import {expect,test,type Page} from '@playwright/test'
import {createClient} from '@supabase/supabase-js'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {demoAccounts,demoPassword} from '../../src/lib/options'

const reportNote=process.env.GITHUB_RUN_ID
  ? `Browser verification of message reporting (run ${process.env.GITHUB_RUN_ID}, attempt ${process.env.GITHUB_RUN_ATTEMPT}, ${process.env.E2E_EVALUATOR_ONLY==='true'?'evaluator':'standard'}).`
  : 'Browser verification of message reporting.'

async function signIn(page:Page,name:'Aanya'|'Kabir'|'Meera') {
  await page.goto('/demo')
  await page.getByRole('button',{name:`Continue as ${name}`}).click()
  await expect(page).toHaveURL(name==='Meera'?/\/admin$/:/\/home$/)
}
async function rpc(page:Page,operation:string,data:Record<string,unknown>={}) {
  const origin=new URL(page.url()).origin
  return page.request.post(`/api/${operation}`,{headers:{Origin:origin,'Content-Type':'application/json'},data})
}
async function chooseScenario(page:Page,index:number) {
  await page.getByRole('radio').nth(index).check()
  await page.getByRole('button',{name:'Submit scenario'}).click()
  await expect(page.getByText('Scenario answer saved.')).toBeVisible()
}

test('mobile landing, theme and protected navigation',{tag:'@evaluator'},async({page})=>{
  await page.setViewportSize({width:390,height:844})
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'Dating with more depth.'})).toBeVisible()
  const response=await page.request.get('/')
  const headers=response.headers()
  expect(headers['x-content-type-options']).toBe('nosniff')
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(headers['content-security-policy']).toContain("connect-src")
  const output=process.env.E2E_SCREENSHOT_DIR
  if (output) {
    await page.locator('.hero-image').evaluate(image=>(image as HTMLImageElement).decode())
    await page.evaluate(()=>document.fonts.ready)
    await page.screenshot({path:join(output,'mobile.png')})
    await page.setViewportSize({width:1440,height:1000})
    await page.screenshot({path:join(output,'landing.png')})
    await page.setViewportSize({width:390,height:844})
  }
  const dimensions=await page.evaluate(()=>({viewport:innerWidth,page:document.documentElement.scrollWidth}))
  expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport)
  await page.getByRole('button',{name:'Use dark theme'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
  await page.getByRole('button',{name:'Use light theme'}).click()
  await page.getByRole('link',{name:'Try the demo'}).click()
  await expect(page.getByRole('heading',{name:'Try UNFOLD together.'})).toBeVisible()
  await page.goto('/discover')
  await expect(page).toHaveURL(/\/login$/)
  const cross=await page.request.post('/api/login',{headers:{Origin:'https://example.com'},data:{email:demoAccounts[0].email,password:demoPassword}})
  expect(cross.status()).toBe(403)
  await page.setViewportSize({width:320,height:800})
  await signIn(page,'Aanya')
  const navigation=page.getByRole('navigation',{name:'Your account'})
  for (const label of ['Discover','Connections','Messages','Settings','Plus']) {
    await expect(navigation.getByRole('link',{name:label,exact:true})).toBeInViewport({ratio:1})
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

test('registers an adult, completes onboarding and deletes the account',async({page})=>{
  await page.goto('/register')
  const payload={email:`unfold-test-${Date.now()}@example.com`,password:'LocalTestPassword24!',birth_date:'2020-01-01',adult:true,privacy:true}
  expect((await rpc(page,'register',payload)).status()).toBe(400)
  await page.getByLabel('Email address').fill(payload.email)
  await page.getByLabel('Password',{exact:true}).fill(payload.password)
  await page.getByLabel('Date of birth').fill('1997-02-01')
  await page.getByLabel('I declare').check()
  await page.getByLabel('I agree').check()
  await page.getByRole('button',{name:'Create account',exact:true}).click()
  await expect(page).toHaveURL(/\/onboarding$/)
  expect((await rpc(page,'reset',{password:'UnverifiedResetAttempt!'})).status()).toBe(403)
  await page.goto('/reset-password')
  await expect(page).toHaveURL(/\/forgot-password$/)
  await page.goto('/onboarding')
  await page.getByLabel('Display name').fill('Test Member')
  await page.getByRole('combobox',{name:'Gender',exact:true}).selectOption('Woman')
  await page.getByRole('button',{name:'Continue',exact:true}).click()
  await page.getByRole('checkbox',{name:'Man',exact:true}).check()
  await page.getByRole('button',{name:'Continue',exact:true}).click()
  await page.getByRole('checkbox',{name:'Coffee walks'}).check()
  await page.reload()
  await expect(page.getByRole('checkbox',{name:'Coffee walks'})).toBeChecked()
  await page.getByRole('checkbox',{name:'Kindness'}).check()
  await page.getByRole('button',{name:'Continue',exact:true}).click()
  await page.getByRole('checkbox',{name:'Sunday',exact:true}).check()
  await page.getByRole('button',{name:'Continue',exact:true}).click()
  await page.getByLabel('Your answer').fill('A quiet Sunday at the park with a book.')
  await page.getByRole('button',{name:'Continue',exact:true}).click()
  await page.getByLabel('Private profile photo').setInputFiles('public/cafe.webp')
  await expect(page.getByAltText('Your private profile photo')).toBeVisible()
  await page.getByRole('button',{name:'Continue',exact:true}).click()
  await page.getByRole('button',{name:'Finish setup'}).click()
  await expect(page.getByRole('heading',{name:'Hello, Test Member.'})).toBeVisible()
  await page.getByRole('button',{name:'Pause discovery'}).click()
  await expect(page.getByRole('heading',{name:'Discovery is paused',exact:true})).toHaveCount(2)
  await page.goto('/settings')
  const exported=await rpc(page,'export')
  expect(exported.ok()).toBe(true)
  const data=await exported.json()
  expect(data.email).toBe(payload.email)
  expect((await page.request.get(`/api/photo/${data.profile.id}`)).status()).toBe(200)
  expect((await rpc(page,'delete',{confirm:'yes'})).status()).toBe(400)
  await page.getByLabel('Type DELETE to confirm').fill('DELETE')
  await page.getByRole('button',{name:'Permanently delete account'}).click()
  await expect(page).toHaveURL(/\/$/)
  const login=await rpc(page,'login',{email:payload.email,password:payload.password})
  expect(login.status()).toBe(401)
})

test('two sessions complete the guided journey and enforce private media and blocking',{tag:'@evaluator'},async({page:a,browser,baseURL})=>{
  const context=await browser.newContext({colorScheme:'light',baseURL})
  const b=await context.newPage()
  const realtimeBodies:string[]=[]
  let realtimeReady=false
  b.on('websocket',socket=>socket.on('framereceived',frame=>{
    try {
      const decoded=JSON.parse(frame.payload.toString())
      const {event,payload}=Array.isArray(decoded)?{event:decoded[3],payload:decoded[4]}:decoded
      if (event==='system'&&payload?.extension==='postgres_changes'&&payload.status==='ok') realtimeReady=true
      if (event==='postgres_changes'&&typeof payload?.data?.record?.body==='string') realtimeBodies.push(payload.data.record.body)
    } catch {}
  }))
  await signIn(a,'Aanya')
  await signIn(b,'Kabir')
  await a.goto('/discover')
  await expect(a.getByRole('heading',{name:'A few people to meet.'})).toBeVisible()
  const cards=a.locator('.profile-card')
  expect(await cards.count()).toBeLessThanOrEqual(3)
  expect(await cards.count()).toBeGreaterThan(0)
  await cards.first().getByText('Why you might connect').click()
  await expect(cards.first().getByText('This score describes shared preferences')).toBeVisible()
  if (process.env.E2E_SCREENSHOT_DIR) {
    await a.evaluate(()=>document.fonts.ready)
    await a.screenshot({path:join(process.env.E2E_SCREENSHOT_DIR,'discover.png')})
  }
  const recommendation=a.getByRole('article',{name:'Kabir'})
  await expect(recommendation).toBeVisible()
  await recommendation.getByRole('button',{name:'Interested'}).click()
  await expect(a).toHaveURL(/\/journey\//)
  const journeyPath=new URL(a.url()).pathname
  const id=journeyPath.split('/').at(-1)
  if (process.env.E2E_SCREENSHOT_DIR) {
    for (const width of [360,390,768,1440]) {
      await a.setViewportSize({width,height:width<500?844:1000})
      await a.screenshot({path:join(process.env.E2E_SCREENSHOT_DIR,`journey-${width}.png`),animations:'disabled'})
    }
  }
  await b.goto(journeyPath)

  const bIdentity=await rpc(b,'me')
  const bId=(await bIdentity.json()).id
  expect((await b.request.delete('/api/photo',{headers:{Origin:new URL(b.url()).origin}})).status()).toBe(403)
  expect((await a.request.get(`/api/photo/${bId}?match=${id}`)).status()).toBe(404)
  expect((await rpc(a,'progress',{p_match:id,p_step:'scenario',p_value:'Made-up answer'})).status()).toBe(400)
  expect((await rpc(a,'admin')).status()).toBe(403)

  await b.getByLabel('Your icebreaker answer').fill('I found a great used book near work.')
  await b.getByRole('button',{name:'Submit icebreaker'}).click()
  await expect(b.getByText('Icebreaker answer saved.')).toBeVisible()
  await a.getByRole('button',{name:'Refresh journey'}).click()
  await expect(a.getByText('I found a great used book near work.')).toHaveCount(0)
  await a.getByLabel('Your icebreaker answer').fill('I had a long lunch with a colleague.')
  await a.getByRole('button',{name:'Submit icebreaker'}).click()
  await expect(a.getByText('I found a great used book near work.')).toBeVisible()
  await b.getByRole('button',{name:'Refresh journey'}).click()

  const choice=(await a.getByRole('radio').nth(0).getAttribute('value'))!
  await chooseScenario(a,0)
  await b.getByRole('button',{name:'Refresh journey'}).click()
  expect((await (await rpc(b,'journey',{p_match:id})).json()).their_answer).toBeNull()
  await chooseScenario(b,1)
  await expect(b.getByText(choice,{exact:true})).toBeVisible()
  await a.getByRole('button',{name:'Refresh journey'}).click()

  expect((await rpc(a,'progress',{p_match:id,p_step:'photo',p_value:'yes',p_photo_version:randomUUID()})).status()).toBe(400)
  await a.getByRole('button',{name:'Agree to reveal'}).click()
  await expect(a.getByText('Your permission is saved.')).toBeVisible()
  expect((await a.request.get(`/api/photo/${bId}?match=${id}`)).status()).toBe(404)
  await b.getByRole('button',{name:'Agree to reveal'}).click()
  await expect(b.getByAltText('Aanya’s shared photo')).toBeVisible()
  await a.getByRole('button',{name:'Refresh journey'}).click()
  await expect(a.getByAltText('Kabir’s shared photo')).toBeVisible()
  if (process.env.E2E_SCREENSHOT_DIR) {
    const photoPanel=a.locator('.photo-sharing')
    await a.getByAltText('Kabir’s shared photo').evaluate(photo=>(photo as HTMLImageElement).decode())
    await a.getByAltText('Your shared photo').evaluate(photo=>(photo as HTMLImageElement).decode())
    await photoPanel.screenshot({path:join(process.env.E2E_SCREENSHOT_DIR,'photo-reveal.png'),animations:'disabled'})
  }
  const revealed=await a.request.get(`/api/photo/${bId}?match=${id}`)
  expect(revealed.status()).toBe(200)
  expect(revealed.headers()['cache-control']).toContain('no-store')
  expect(await revealed.body()).toEqual(await (await b.request.get(`/api/photo/${bId}`)).body())
  const guest=await browser.newContext({baseURL})
  try {
    expect((await guest.request.get(`/api/photo/${bId}?match=${id}`)).status()).toBe(404)
  } finally { await guest.close() }
  if (process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    const direct=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
    const auth=await direct.auth.signInWithPassword({email:demoAccounts[1].email,password:demoPassword})
    expect(auth.error).toBeNull()
    if (process.env.E2E_EVALUATOR_ONLY!=='true') {
      expect((await direct.auth.updateUser({password:'FixtureChangesMustFail2026!'})).error).not.toBeNull()
      expect((await direct.auth.signInWithPassword({email:demoAccounts[1].email,password:demoPassword})).error).toBeNull()
    }
    const pointer=await direct.rpc('u_photo_key',{p_target:bId})
    expect(pointer.error).toBeNull()
    expect(typeof pointer.data).toBe('string')
    expect((await direct.storage.from('private-profile-media').download(pointer.data)).error).not.toBeNull()
    const publicUrl=direct.storage.from('private-profile-media').getPublicUrl(pointer.data).data.publicUrl
    expect((await b.request.get(publicUrl)).ok()).toBe(false)
    await direct.auth.signOut({scope:'local'})
  }

  // A response authorized before withdrawal must not redisplay a portrait
  // if network scheduling delivers it after the privacy action.
  const stale=Promise.withResolvers<boolean>()
  const release=Promise.withResolvers<void>()
  const delivered=Promise.withResolvers<void>()
  await a.route('**/api/journey',async route=>{
    const earlier=await route.fetch()
    stale.resolve((await earlier.json()).photos)
    await release.promise
    await route.fulfill({response:earlier})
    delivered.resolve()
  },{times:1})
  await a.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  expect(await stale.promise).toBe(true)
  try {
    await a.getByRole('button',{name:'Withdraw photo permission'}).click()
    await expect(a.getByText('Your photo will stay private.')).toBeVisible()
  } finally {
    release.resolve()
  }
  await delivered.promise
  expect((await a.request.get(`/api/photo/${bId}?match=${id}`)).status()).toBe(404)
  await expect(a.getByAltText('Kabir’s shared photo')).toHaveCount(0)

  const message='Shall we try the café near Cubbon Park?'
  if (process.env.E2E_ASSERT_REALTIME==='true') await expect.poll(()=>realtimeReady,{timeout:10_000}).toBe(true)
  await a.route('**/api/send',async route=>{
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('failed')
  },{times:1})
  await a.getByLabel('Message',{exact:true}).fill(message)
  await a.getByRole('button',{name:'Send message'}).click()
  await expect(a.getByText('Could not reach UNFOLD. Try again.')).toBeVisible()
  await expect(b.getByRole('log').getByText(message)).toBeVisible({timeout:9_000})
  if (process.env.E2E_ASSERT_REALTIME==='true') {
    await expect.poll(()=>realtimeBodies.includes(message),{timeout:10_000}).toBe(true)
  }
  await a.getByRole('button',{name:'Send message'}).click()
  await expect(a.getByLabel('Message',{exact:true})).toHaveValue('')
  const history=await (await rpc(b,'messages',{p_match:id})).json() as {body:string}[]
  expect(history.filter(item=>item.body===message)).toHaveLength(1)
  await b.getByRole('button',{name:'Report message'}).click()
  await b.getByRole('combobox',{name:'Concern'}).selectOption('Other')
  await b.getByLabel('Details (optional)').fill(reportNote)
  await b.getByRole('button',{name:'Send report'}).click()
  await expect(b.getByText('Report sent to the moderation queue.')).toBeVisible()

  await a.getByText('Safety options').click()
  await a.getByRole('button',{name:'Block',exact:true}).click()
  await a.getByRole('button',{name:'Confirm block'}).click()
  await expect(a).toHaveURL(/\/connections$/)
  expect((await rpc(b,'send',{p_match:id,p_body:'Must fail'})).status()).toBe(403)
  expect((await b.request.get(`/api/photo/${bId}?match=${id}`)).status()).toBe(404)
  expect((await b.request.get(`/api/photo/${bId}`)).status()).toBe(200)
  expect((await a.request.get(`/api/photo/${bId}?match=${id}`)).status()).toBe(404)
  await b.goto(`/messages?match=${id}`)
  await expect(b.getByRole('heading',{name:'This conversation is unavailable'})).toBeVisible()
  await context.close()
})

test('simulated pricing persists and moderator access is scoped',{tag:'@evaluator'},async({page})=>{
  await signIn(page,'Aanya')
  await page.goto('/premium')
  await page.getByRole('button',{name:'Simulate ₹199 monthly'}).click()
  await expect(page.getByText('No payment was collected.',{exact:false})).toBeVisible()
  await page.reload()
  await expect(page.getByText('Current demo selection: monthly.')).toBeVisible()
  await page.getByRole('button',{name:'Clear selection'}).click()
  await page.getByRole('button',{name:'Log out'}).click()
  await expect(page).toHaveURL(/\/login$/)
  await signIn(page,'Meera')
  await expect(page.getByRole('heading',{name:'Report queue'})).toBeVisible()
  const ticket=page.getByRole('article').filter({hasText:'Spam · Nikhil'})
  await expect(ticket).toBeVisible()
  if (process.env.E2E_EVALUATOR_ONLY==='true') {
    await expect(page.getByText(reportNote,{exact:true}).first()).toBeVisible()
    return
  }
  if (await ticket.getByText('resolved',{exact:true}).isVisible()) {
    await ticket.getByRole('button',{name:'Reopen'}).click()
    await expect(ticket.getByText('open',{exact:true})).toBeVisible()
  }
  await ticket.getByRole('button',{name:'Resolve report'}).click()
  await expect(ticket.getByText('resolved',{exact:true})).toBeVisible()
  await ticket.getByText('Action history').click()
  await expect(ticket.getByRole('listitem').first()).toContainText('resolved ·')
})

test('sends a recovery link and replaces a password through local email',async({page})=>{
  const mail=process.env.E2E_MAILPIT_URL
  test.skip(!mail,'Set E2E_MAILPIT_URL for the test mail service.')
  await page.goto('/register')
  const email=`unfold-reset-${Date.now()}@example.com`
  const password='OriginalLocalPassword24!'
  const nextPassword='UpdatedLocalPassword25!'
  const created=await rpc(page,'register',{email,password,birth_date:'1996-03-01',adult:true,privacy:true})
  expect(created.status()).toBe(200)
  await rpc(page,'logout')
  await page.goto('/forgot-password')
  await page.getByLabel('Email address').fill(email)
  await page.getByRole('button',{name:'Send reset link'}).click()
  await expect(page.getByText('a reset link is on its way',{exact:false})).toBeVisible()
  let messageId:string|undefined
  await expect.poll(async()=>{
    const inbox=await (await page.request.get(`${mail}/api/v1/messages`)).json()
    const messages=inbox.messages as {ID:string;To:{Address:string}[]}[]
    messageId=messages.find(item=>item.To.some(recipient=>recipient.Address===email))?.ID
    return Boolean(messageId)
  },{timeout:12_000}).toBe(true)
  const message=await (await page.request.get(`${mail}/api/v1/message/${messageId}`)).json()
  const match=(message.HTML as string).match(/href="([^"]*\/auth\/v1\/verify[^"]+)"/)
  expect(match).not.toBeNull()
  await page.goto(match![1].replaceAll('&amp;','&'))
  await expect(page).toHaveURL(/\/reset-password$/)
  await page.getByLabel('Password',{exact:true}).fill(nextPassword)
  await page.getByRole('button',{name:'Save password'}).click()
  await expect(page).toHaveURL(/\/login\?reset=success$/)
  await expect(page.getByText('Password updated. Sign in with the new password.')).toBeVisible()
  expect((await rpc(page,'reset',{password})).status()).toBe(403)
  expect((await rpc(page,'login',{email,password})).status()).toBe(401)
  expect((await rpc(page,'login',{email,password:nextPassword})).status()).toBe(200)
  expect((await rpc(page,'delete',{confirm:'DELETE'})).status()).toBe(200)
})


test('evaluator-only landing and registration boundary',{tag:'@evaluator'},async({page})=>{
  test.skip(process.env.E2E_EVALUATOR_ONLY!=='true','Build with NEXT_PUBLIC_EVALUATOR_ONLY=true for this test.')
  await page.goto('/')
  await expect(page.locator('.hero').getByRole('link',{name:'Try the demo'})).toHaveAttribute('href','/demo')
  const origin=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin
  const security=(await page.request.get('/')).headers()['content-security-policy']
  expect(security).toContain(origin)
  expect(security).toContain(origin.replace(/^http/,'ws'))
  await expect(page.locator('a[href="/register"]')).toHaveCount(0)
  await page.goto('/register')
  await expect(page).toHaveURL(/\/demo$/)
  const result=await rpc(page,'register',{email:'disabled-registration@example.com',password:'DemoTestOnly15!',birth_date:'1997-02-01',adult:true,privacy:true})
  expect(result.status()).toBe(403)
  await page.getByRole('link',{name:'Support',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Evaluator access'})).toBeVisible()
  await expect(page.getByRole('link',{name:'Reset your password'})).toHaveCount(0)
  await page.getByRole('main').getByRole('link',{name:'Evaluator demo'}).click()
  await expect(page.getByRole('heading',{name:'Try UNFOLD together.'})).toBeVisible()
})

test('reviews the responsive evaluator surfaces and keyboard access',{tag:'@evaluator'},async({page})=>{
  test.setTimeout(150_000)
  const capture=process.env.E2E_SCREENSHOT_DIR

  async function inspect(path:string,label:string) {
    const response=await page.goto(path)
    expect(response?.ok(),path).toBe(true)
    await expect(page.locator('main h1')).toBeVisible()
    for (const width of [360,390,768,1440]) {
      await page.setViewportSize({width,height:width<500?844:1000})
      expect(await page.evaluate(()=>document.documentElement.scrollWidth),`${path} at ${width}px`).toBeLessThanOrEqual(width)
      if (capture) {
        await page.evaluate(()=>document.fonts.ready)
        await page.screenshot({path:join(capture,`${label}-${width}.png`),animations:'disabled'})
      }
    }
  }

  await inspect('/','public')
  const feature=page.locator('summary').filter({hasText:'Start with something real'})
  await feature.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Each answer stays private until both people respond.')).toBeVisible()
  await inspect('/login','login')
  await inspect('/demo','evaluator')
  await signIn(page,'Aanya')
  for (const [path,label] of [
    ['/home','home'],['/discover','discover'],['/connections','connections'],['/messages','messages'],
    ['/profile','profile'],['/settings','settings'],['/premium','plus'],
  ]) await inspect(path,label)
  await page.getByRole('button',{name:'Log out'}).click()
  await signIn(page,'Meera')
  await inspect('/admin','moderation')
})
