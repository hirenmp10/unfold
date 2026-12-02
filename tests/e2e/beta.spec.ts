import {expect,test,type Page} from '@playwright/test'
import {createClient} from '@supabase/supabase-js'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'

const password='BetaOnlyFixture2026!'
const adults={birth_date:'1994-05-02',adult:true,privacy:true}
const post=(page:Page,operation:string,data:unknown={})=>page.request.post('/api/'+operation,{
  headers:{Origin:new URL(page.url()).origin,'Content-Type':'application/json'},data,
})

test('tests private admission, independent matching and beta boundaries',async({page:admin,browser,baseURL})=>{
  test.skip(process.env.E2E_BETA!=='true','Use the dedicated beta browser job.')
  test.setTimeout(150_000)
  const authUrl=process.env.NEXT_PUBLIC_SUPABASE_URL!
  const publicKey=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  const service=createClient(authUrl,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}})
  const code=(await readFile(process.env.E2E_BETA_ADMIN_CODE_FILE!,'utf8')).trim()
  const direct=createClient(authUrl,publicKey,{auth:{persistSession:false,autoRefreshToken:false}})
  const origin=new URL(baseURL!).origin
  const capture=process.env.E2E_BETA_SCREENSHOTS
  expect(['localhost','127.0.0.1'].includes(new URL(authUrl).hostname)).toBe(true)
  expect(['localhost','127.0.0.1'].includes(new URL(origin).hostname)).toBe(true)

  // Even a provider accidentally permitting signups cannot create an uninvited identity.
  const denied=await direct.auth.signUp({email:'uninvited.beta@example.com',password,options:{data:adults}})
  expect(denied.error).not.toBeNull()

  await admin.goto('/register')
  if (capture) {
    await admin.evaluate(()=>document.fonts.ready)
    await admin.screenshot({path:join(capture,'invite-registration.png')})
  }
  const registration=await post(admin,'register',{email:'beta-admin@example.com',password,...adults,invitation:code})
  expect(registration.ok(),await registration.text()).toBe(true)
  await admin.goto('/admin')
  await expect(admin.getByRole('heading',{name:'Beta invitations'})).toBeVisible()

  async function issue(email:string) {
    const invite=await post(admin,'beta-invite-create',{email})
    expect(invite.ok(),String(invite.status())).toBe(true)
    return (await invite.json()).code as string
  }

  const contextA=await browser.newContext({baseURL,viewport:{width:390,height:844}})
  const contextB=await browser.newContext({baseURL})
  const a=await contextA.newPage()
  const b=await contextB.newPage()
  try {
    await a.goto('/register')
    await b.goto('/register')
    await expect(a.getByLabel('Invitation code')).toBeVisible()
    const aCode=await issue('first.beta@example.com')
    const bCode=await issue('second.beta@example.com')
    const wrong=await post(a,'register',{email:'different.beta@example.com',password,...adults,invitation:aCode})
    expect(wrong.status()).toBe(400)
    const youth=await post(a,'register',{email:'first.beta@example.com',password,...adults,birth_date:'2020-05-02',invitation:aCode})
    expect(youth.status()).toBe(400)

    const accounts=[
      {page:a,email:'first.beta@example.com',name:'Ira',gender:'Woman',seeks:'Man',invitation:aCode},
      {page:b,email:'second.beta@example.com',name:'Avi',gender:'Man',seeks:'Woman',invitation:bCode},
    ]
    for (const person of accounts) {
      const created=await post(person.page,'register',{email:person.email,password,...adults,invitation:person.invitation})
      expect(created.ok(),await created.text()).toBe(true)
      await person.page.goto('/onboarding')
      await expect(person.page.getByRole('heading',{name:'Tell us about yourself.'})).toBeVisible()
      const saved=await post(person.page,'save-profile',{
        name:person.name,city:'Bengaluru',gender:person.gender,pronouns:'',looking_for:[person.seeks],min_age:18,max_age:45,
        intention:'Long-term relationship',strict_intention:false,interests:['Coffee walks','Reading'],personal_values:['Curiosity'],
        lifestyle:2,communication:'Thoughtful messages',availability:['Saturday'],prompt_kind:'My ideal Sunday',
        prompt:'I would spend the morning reading somewhere quiet.',discovery:true,photo_enabled:true,
      })
      expect(saved.ok(),await saved.text()).toBe(true)
      if (person.page===a) {
        await a.goto('/discover')
        await expect(a.getByText('You’re caught up for today')).toBeVisible()
      }
    }
    // The second user's newly eligible profile fills an empty daily slot automatically.
    await expect(a.getByRole('article',{name:'Avi'})).toBeVisible({timeout:28000})
    await a.getByRole('link',{name:'UNFOLD home'}).first().click()
    await expect(a).toHaveURL(/\/home$/)
    await a.goto('/')
    await expect(a).toHaveURL(/\/home$/)
    const duplicate=await post(a,'register',{email:accounts[0].email,password,...adults,invitation:aCode})
    expect(duplicate.status()).toBe(400)
    expect((await post(a,'beta-admin')).status()).toBe(403)
    expect((await post(a,'beta-invite-create',{email:'unexpected@example.com'})).status()).toBe(403)
    expect((await post(a,'beta-bio',{p_body:'A private beta bio.'})).ok()).toBe(true)
    expect(await (await post(a,'beta-bio')).json()).toBe('A private beta bio.')
    expect(await (await post(b,'beta-bio')).json()).toBe('')
    await a.goto('/profile')
    await expect(a.getByRole('textbox',{name:'Private bio'})).toHaveValue('A private beta bio.')
    await a.reload()
    await expect(a.getByRole('textbox',{name:'Private bio'})).toHaveValue('A private beta bio.')

    const portrait=await readFile('public/cafe.webp')
    const upload=await a.request.post('/api/gallery',{headers:{Origin:origin,'Content-Type':'image/webp'},data:portrait})
    expect(upload.status(),await upload.text()).toBe(201)
    const galleryId=(await upload.json()).id as string
    const ownPhoto=await a.request.get('/api/gallery/'+galleryId)
    expect(ownPhoto.status()).toBe(200)
    expect(ownPhoto.headers()['cache-control']).toContain('no-store')
    expect((await b.request.get('/api/gallery/'+galleryId)).status()).toBe(404)
    await a.goto('/profile')
    let interrupted=false
    await a.route('**/api/gallery/'+galleryId+'*',async route=>{
      if (!interrupted) {interrupted=true;await route.abort()}
      else await route.continue()
    })
    await a.reload()
    await a.getByRole('heading',{name:'Private gallery'}).scrollIntoViewIfNeeded()
    await expect.poll(()=>a.getByRole('img',{name:'Private gallery photo 1'}).evaluate((image:HTMLImageElement)=>image.complete&&image.naturalWidth>0),{timeout:10000}).toBe(true)
    expect(interrupted).toBe(true)
    await a.unroute('**/api/gallery/'+galleryId+'*')
    expect((await a.request.delete('/api/gallery/'+galleryId,{headers:{Origin:origin}})).ok()).toBe(true)
    expect((await a.request.get('/api/gallery/'+galleryId)).status()).toBe(404)

    const aMe=await (await post(a,'me')).json()
    const bMe=await (await post(b,'me')).json()
    const [aSet,bSet]=await Promise.all([post(a,'discover').then(r=>r.json()),post(b,'discover').then(r=>r.json())])
    expect(aSet.map((member:{id:string})=>member.id)).toEqual([bMe.id])
    expect(bSet.map((member:{id:string})=>member.id)).toEqual([aMe.id])
    const scopedSearch=await (await post(a,'beta-discovery',{p_mode:'search',p_search:'Avi'})).json()
    expect(scopedSearch.cards.map((member:{id:string})=>member.id)).toEqual([bMe.id])
    const deniedRank=await post(a,'beta-rank')
    expect(deniedRank.status()).toBe(400)
    if (capture) {
      await b.goto('/discover')
      await expect(b.getByRole('article',{name:'Ira'})).toBeVisible()
      await b.evaluate(()=>document.fonts.ready)
      await b.screenshot({path:join(capture,'compatibility-desktop.png')})
    }
    await a.goto('/studio')
    expect(await a.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await a.getByRole('button',{name:'Get suggestions'}).click()
    await expect(a.getByRole('heading',{name:'Rule-based suggestions'})).toBeVisible()
    if (capture) await a.screenshot({path:join(capture,'studio-mobile.png')})
    const connection=await post(a,'beta-assistant',{tool:'connect',recommendation:bMe.id,useProvider:false})
    expect(connection.ok(),await connection.text()).toBe(true)
    const reserve=await Promise.all(Array.from({length:6},()=>service.rpc('u_beta_ai_reserve',{p_member:aMe.id})))
    expect(reserve.filter(result=>!result.error)).toHaveLength(4)
    expect(reserve.filter(result=>result.error?.code==='P0429')).toHaveLength(2)
    await post(admin,'beta-entitlement',{p_member:aMe.id,p_enabled:false})
    expect((await service.rpc('u_beta_ai_reserve',{p_member:aMe.id})).error?.code).toBe('42501')

    await b.goto('/connections')
    expect(await (await post(a,'decide',{p_target:bMe.id,p_decision:'interest'})).json()).toEqual({match_id:null})
    await expect(b.getByRole('article',{name:'Ira'})).toBeVisible({timeout:18000})
    const matched=await (await post(b,'decide',{p_target:aMe.id,p_decision:'interest'})).json()
    expect(matched.match_id).toEqual(expect.any(String))
    for(const person of [a,b]) expect((await post(person,'settings',{p_notifications:true})).ok()).toBe(true)
    const notices=await (await post(a,'beta-notices')).json()
    expect(notices).toContainEqual(expect.objectContaining({match:matched.match_id,kind:'match',seen:false}))
    expect((await post(a,'beta-notice-read',{p_match:matched.match_id,p_kind:'match'})).ok()).toBe(true)
    expect(await (await post(a,'beta-notices')).json()).toContainEqual(expect.objectContaining({match:matched.match_id,seen:true}))

    for(const person of [a,b]) {
      const uploaded=await person.request.post('/api/photo',{headers:{Origin:origin,'Content-Type':'image/webp'},data:portrait})
      expect(uploaded.ok(),await uploaded.text()).toBe(true)
      expect((await post(person,'progress',{p_match:matched.match_id,p_step:'icebreaker',p_value:'I made time to read this week.'})).ok()).toBe(true)
    }
    const aJourney=await (await post(a,'journey',{p_match:matched.match_id})).json()
    expect((await post(a,'progress',{p_match:matched.match_id,p_step:'scenario',p_value:aJourney.options[0]})).ok()).toBe(true)
    const bProgress=await (await post(b,'journey',{p_match:matched.match_id})).json()
    expect(bProgress.their_answer).toBeNull()
    expect((await post(b,'progress',{p_match:matched.match_id,p_step:'scenario',p_value:aJourney.options[1]})).ok()).toBe(true)
    const scenarioNotices=await (await post(a,'beta-notices')).json()
    expect(scenarioNotices[0]).toMatchObject({kind:'scenario',match:matched.match_id})
    const partnerPortrait='/api/photo/'+bMe.id+'?match='+matched.match_id
    expect((await a.request.get(partnerPortrait)).status()).toBe(404)
    expect((await post(a,'progress',{p_match:matched.match_id,p_step:'photo',p_value:'yes',p_photo_version:aJourney.own_photo_version})).ok()).toBe(true)
    expect((await a.request.get(partnerPortrait)).status()).toBe(404)
    expect((await post(b,'progress',{p_match:matched.match_id,p_step:'photo',p_value:'yes',p_photo_version:bProgress.own_photo_version})).ok()).toBe(true)
    expect((await a.request.get(partnerPortrait)).status()).toBe(200)
    expect((await post(a,'progress',{p_match:matched.match_id,p_step:'photo',p_value:'no'})).ok()).toBe(true)
    expect((await a.request.get(partnerPortrait)).status()).toBe(404)
    let subscribed=false
    b.on('websocket',socket=>socket.on('framereceived',frame=>{
      if (frame.payload.toString().includes('postgres_changes')&&frame.payload.toString().includes('"status":"ok"')) subscribed=true
    }))
    await a.goto('/messages?match='+matched.match_id)
    await b.goto('/messages?match='+matched.match_id)
    await expect.poll(()=>subscribed).toBe(true)
    await a.getByLabel('Message',{exact:true}).fill('A delivery test from the private beta.')
    await expect(b.getByText('Ira is typing…')).toBeVisible()
    await a.getByRole('button',{name:'Send message'}).click()
    await expect(b.getByRole('log').getByText('A delivery test from the private beta.')).toBeVisible()
    await contextB.setOffline(true)
    expect((await post(a,'send',{p_match:matched.match_id,p_body:'A message sent during the reconnect test.'})).ok()).toBe(true)
    await contextB.setOffline(false)
    await expect(b.getByRole('log').getByText('A message sent during the reconnect test.')).toBeVisible({timeout:18000})

    const manifest=await a.request.get('/manifest.webmanifest')
    expect((await manifest.json()).display).toBe('standalone')
    await a.evaluate(async()=>{await navigator.serviceWorker.ready})
    expect(await a.evaluate(async()=>{
      const clientCache=await caches.open('unfold-beta-public-v1')
      return (await clientCache.keys()).map(item=>new URL(item.url).pathname).sort()
    })).toEqual(['/beta-offline.html','/unfold-192.png'])

    expect((await post(a,'beta-suspend',{p_member:bMe.id,p_suspended:true})).status()).toBe(403)
    expect((await post(admin,'beta-suspend',{p_member:bMe.id,p_suspended:true})).ok()).toBe(true)
    expect((await post(b,'beta-typing',{p_match:matched.match_id})).status()).toBe(403)
    await expect(b).toHaveURL(/\/settings$/,{timeout:22000})
    expect((await post(admin,'beta-suspend',{p_member:bMe.id,p_suspended:false})).ok()).toBe(true)
    expect((await post(a,'logout')).ok()).toBe(true)
    const signed=await post(a,'login',{email:accounts[0].email,password,remember:false})
    expect(signed.ok()).toBe(true)
    const temporary=(await contextA.cookies()).filter(cookie=>cookie.name.startsWith('sb-')&&cookie.name.includes('-auth-token'))
    expect(temporary.length).toBeGreaterThan(0)
    expect(temporary.every(cookie=>cookie.httpOnly&&cookie.expires===-1)).toBe(true)
    expect((await post(a,'logout')).ok()).toBe(true)
    const retained=await post(a,'login',{email:accounts[0].email,password,remember:true})
    expect(retained.ok()).toBe(true)
    const persisted=(await contextA.cookies()).filter(cookie=>cookie.name.startsWith('sb-')&&cookie.name.includes('-auth-token'))
    expect(persisted.length).toBeGreaterThan(0)
    expect(persisted.every(cookie=>cookie.httpOnly&&cookie.expires>Date.now()/1000)).toBe(true)
    expect((await post(a,'delete',{confirm:'DELETE'})).ok()).toBe(true)
    expect((await post(a,'login',{email:accounts[0].email,password})).status()).toBe(401)
  } finally {
    await contextA.close()
    await contextB.close()
  }
})
