import {expect,test,type Page} from '@playwright/test'
import {createClient} from '@supabase/supabase-js'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {createHmac} from 'node:crypto'

const password='BetaOnlyFixture2026!'
const adults={birth_date:'1994-05-02',adult:true,privacy:true}
const post=(page:Page,operation:string,data:unknown={})=>page.request.post('/api/'+operation,{
  headers:{Origin:new URL(page.url()).origin,'Content-Type':'application/json'},data,timeout:8000,
})

function totp(secret:string) {
  const digits='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bits=secret.toUpperCase().replace(/=+$/,'').split('').map(letter=>digits.indexOf(letter).toString(2).padStart(5,'0')).join('')
  const key=Buffer.from((bits.match(/.{8}/g)??[]).map(byte=>parseInt(byte,2)))
  const counter=Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30_000)))
  const bytes=createHmac('sha1',key).update(counter).digest()
  const offset=bytes[bytes.length-1]&15
  return String((bytes.readUInt32BE(offset)&0x7fff_ffff)%1_000_000).padStart(6,'0')
}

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
  for(const context of [contextA,contextB]) {
    context.setDefaultTimeout(10000)
    context.setDefaultNavigationTimeout(15000)
  }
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
    const backfillStarted=Date.now()
    await expect(a.getByRole('article',{name:'Avi'})).toBeVisible({timeout:28000})
    console.log('Synthetic discovery UI backfill ms:',Date.now()-backfillStarted)
    await a.getByRole('button',{name:'Explore',exact:true}).click()
    await expect(a.getByRole('article',{name:'Avi'})).toBeVisible()
    await a.getByRole('button',{name:'New Members',exact:true}).click()
    await expect(a.getByRole('article',{name:'Avi'})).toBeVisible()
    await a.getByRole('button',{name:'Search',exact:true}).click()
    await a.getByLabel('First name').fill('Avi')
    await a.getByRole('button',{name:'Search profiles'}).click()
    await expect(a.getByRole('article',{name:'Avi'})).toBeVisible()
    await a.getByLabel('Relationship intention').selectOption('Casual dating')
    await a.getByRole('button',{name:'Search profiles'}).click()
    await expect(a.getByText('No matching profiles')).toBeVisible()
    await a.getByRole('button',{name:'For You',exact:true}).click()
    await a.getByRole('button',{name:'Pass',exact:true}).click()
    await expect(a.getByRole('button',{name:'Undo pass'})).toBeVisible()
    await a.getByRole('button',{name:'Reconsider',exact:true}).click()
    await expect(a.getByRole('button',{name:'Reconsider profile'})).toBeVisible()
    await a.getByRole('button',{name:'Undo pass'}).click()
    await a.getByRole('button',{name:'For You',exact:true}).click()
    await expect(a.getByRole('article',{name:'Avi'})).toBeVisible()
    await a.getByRole('link',{name:'UNFOLD home'}).first().click()
    await expect(a).toHaveURL(/\/home$/)
    await expect(a.getByRole('heading',{name:'Hello, Ira.'})).toBeVisible()
    const startup=await a.request.get('/',{maxRedirects:0})
    expect(startup.status()).toBe(307)
    expect(new URL(startup.headers().location,origin).pathname).toBe('/home')
    const duplicate=await post(a,'register',{email:accounts[0].email,password,...adults,invitation:aCode})
    expect(duplicate.status()).toBe(400)
    expect((await post(a,'beta-admin')).status()).toBe(403)
    expect((await post(a,'beta-invite-create',{email:'unexpected@example.com'})).status()).toBe(403)
    await a.goto('/profile')
    await a.getByRole('button',{name:'Add bio',exact:true}).click()
    await a.getByRole('textbox',{name:'Private bio'}).fill('A private beta bio.')
    await expect(a.getByText('Unsaved changes')).toBeVisible()
    await a.getByRole('button',{name:'Save bio',exact:true}).click()
    await expect(a.getByText('Saved privately')).toBeVisible()
    expect(await (await post(b,'beta-bio')).json()).toBe('')
    await a.reload()
    await expect(a.getByText('A private beta bio.',{exact:true})).toBeVisible()
    await a.getByRole('button',{name:'Edit bio',exact:true}).click()
    await a.getByRole('textbox',{name:'Private bio'}).fill('Uncommitted draft.')
    await a.getByRole('button',{name:'Cancel',exact:true}).click()
    await expect(a.getByText('A private beta bio.',{exact:true})).toBeVisible()
    await a.getByRole('button',{name:'Remove bio',exact:true}).click()
    await a.getByRole('button',{name:'Confirm removal',exact:true}).click()
    await expect(a.getByRole('button',{name:'Add bio',exact:true})).toBeVisible()
    await a.goto('/settings')
    await a.getByRole('button',{name:'Use dark theme'}).click()
    await a.getByRole('button',{name:'Use monochrome theme'}).click()
    await expect(a.locator('html')).toHaveAttribute('data-theme','monochrome')
    await a.reload()
    await expect(a.locator('html')).toHaveAttribute('data-theme','monochrome')
    await a.getByRole('button',{name:'Use light theme'}).click()
    const syntheticFeedback='A synthetic UI assessment '+Date.now()+'.'
    await a.getByText('Share feedback',{exact:true}).click()
    await a.getByLabel('Topic').selectOption('Profile')
    await a.getByLabel('Your experience').selectOption('4')
    await a.getByLabel('What should we improve?').fill(syntheticFeedback)
    await a.getByRole('button',{name:'Send feedback'}).click()
    await expect(a.getByText('Thank you for helping us improve UNFOLD.')).toBeVisible()
    expect((await post(a,'beta-feedback-queue')).status()).toBe(403)
    await a.goto('/profile')

    const portrait=await readFile('public/cafe.webp')
    const galleryPicker=a.waitForEvent('filechooser')
    await a.getByRole('button',{name:'Add gallery photo',exact:true}).click()
    await (await galleryPicker).setFiles({name:'fixture.webp',mimeType:'image/webp',buffer:portrait})
    await expect(a.getByRole('img',{name:'Cropped photo preview'})).toBeVisible()
    await a.getByLabel('Zoom').fill('1.6')
    await a.getByRole('button',{name:'Rotate 90°'}).click()
    const editor=a.locator('.photo-edit-controls').filter({has:a.getByRole('img',{name:'Cropped photo preview'})})
    await contextA.setOffline(true)
    try {
      await a.getByRole('button',{name:'Save photo',exact:true}).click()
      await expect(a.getByText('Upload interrupted.',{exact:false})).toBeVisible({timeout:8000})
    } catch (error) {
      const feedback=await editor.getByRole('alert').allTextContents()
      const saved=await a.getByText('Photo saved privately.').count()
      console.log('Synthetic offline photo upload result',JSON.stringify({feedback,saved}))
      throw error
    } finally {
      await contextA.setOffline(false)
    }
    const galleryResponse=a.waitForResponse(response=>response.url().endsWith('/api/gallery')&&response.request().method()==='POST')
    await a.getByRole('button',{name:'Save photo',exact:true}).click()
    const upload=await galleryResponse
    expect(upload.status(),await upload.text()).toBe(201)
    const galleryId=(await upload.json()).id as string
    const ownPhoto=await a.request.get('/api/gallery/'+galleryId)
    expect(ownPhoto.status()).toBe(200)
    expect(ownPhoto.headers()['cache-control']).toContain('no-store')
    expect((await b.request.get('/api/gallery/'+galleryId)).status()).toBe(404)
    await a.goto('/profile')
    const galleryImage=a.getByRole('img',{name:'Private gallery photo 1'})
    const decoded=()=>galleryImage.evaluate((image:HTMLImageElement)=>image.complete&&image.naturalWidth>0)
    await a.getByRole('heading',{name:'Private gallery'}).scrollIntoViewIfNeeded()
    await expect.poll(decoded,{timeout:10000}).toBe(true)
    // Trigger the browser error handler, then verify the authorized retry decodes real media.
    await galleryImage.dispatchEvent('error')
    await expect(galleryImage).toHaveAttribute('src',/retry=1$/)
    await expect.poll(decoded,{timeout:10000}).toBe(true)
    expect((await a.request.delete('/api/gallery/'+galleryId,{headers:{Origin:origin}})).ok()).toBe(true)
    expect((await a.request.get('/api/gallery/'+galleryId)).status()).toBe(404)

    console.log('Synthetic profile persistence and media recovery verified.')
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

    console.log('Synthetic Studio fallback and free-tier request cap verified.')
    await b.goto('/connections')
    expect(await (await post(a,'decide',{p_target:bMe.id,p_decision:'interest'})).json()).toEqual({match_id:null})
    await expect(b.getByRole('article',{name:'Ira'})).toBeVisible({timeout:18000})
    const matched=await (await post(b,'decide',{p_target:aMe.id,p_decision:'interest'})).json()
    expect(matched.match_id).toEqual(expect.any(String))
    for(const person of [a,b]) expect((await post(person,'settings',{p_notifications:true})).ok()).toBe(true)
    await a.goto('/notifications')
    await expect(a.getByRole('heading',{name:'Background notifications'})).toBeVisible()
    const quietStart=a.locator('#quiet-hours-start')
    const quietEnd=a.locator('#quiet-hours-end')
    await expect(quietStart).toBeVisible()
    await quietStart.fill('22:00')
    await quietEnd.fill('08:00')
    await a.getByRole('button',{name:'Save notification preferences'}).click()
    await expect(a.getByText('Notification preferences saved.')).toBeVisible()
    await a.reload()
    await expect(quietStart).toHaveValue('22:00')
    const notices=await (await post(a,'beta-notices')).json()
    expect(notices).toContainEqual(expect.objectContaining({match:matched.match_id,kind:'match',seen:false}))
    expect((await post(a,'beta-notice-read',{p_match:matched.match_id,p_kind:'match'})).ok()).toBe(true)
    expect(await (await post(a,'beta-notices')).json()).toContainEqual(expect.objectContaining({match:matched.match_id,seen:true}))

    console.log('Synthetic mutual match and notification preferences verified.')
    for(const person of [a,b]) {
      const uploaded=await person.request.post('/api/photo',{headers:{Origin:origin,'Content-Type':'image/webp'},data:portrait})
      expect(uploaded.ok(),await uploaded.text()).toBe(true)
      expect((await post(person,'progress',{p_match:matched.match_id,p_step:'icebreaker',p_value:'I made time to read this week.'})).ok()).toBe(true)
    }
    await a.goto('/journey/'+matched.match_id)
    await a.getByRole('button',{name:'Open conversation cards'}).click()
    await a.getByRole('button',{name:'A long walk',exact:true}).click()
    await expect(a.getByText('Their choice appears after they answer.')).toBeVisible()
    const privateChoice=await (await post(b,'beta-activity',{p_match:matched.match_id,p_card:'this-or-that'})).json()
    expect(privateChoice).toEqual({mine:null,theirs:null})
    expect((await post(b,'beta-activity',{p_match:matched.match_id,p_card:'this-or-that',p_answer:1})).ok()).toBe(true)
    await expect(a.getByText('Their choice · A favourite song')).toBeVisible()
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
    await b.goto('/profile')
    await expect(b.getByRole('button',{name:'Change photo',exact:true})).toBeVisible()
    const replacementPicker=b.waitForEvent('filechooser')
    await b.getByRole('button',{name:'Change photo',exact:true}).click()
    await (await replacementPicker).setFiles({name:'replacement.webp',mimeType:'image/webp',buffer:portrait})
    await b.getByRole('button',{name:'Save photo',exact:true}).click()
    await expect(b.getByText('Photo saved privately.')).toBeVisible()
    expect((await a.request.get(partnerPortrait)).status()).toBe(404)
    expect((await post(a,'progress',{p_match:matched.match_id,p_step:'photo',p_value:'no'})).ok()).toBe(true)
    expect((await a.request.get(partnerPortrait)).status()).toBe(404)
    console.log('Synthetic independent answers and version-bound photo consent verified.')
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
    expect(await manifest.json()).toMatchObject({display:'standalone',start_url:'/home',scope:'/'})
    await a.goto('/install')
    await expect(a.getByRole('heading',{name:/install unfold/i})).toBeVisible()
    await a.goto('/home')
    await expect(a.getByRole('heading',{name:'Hello, Ira.'})).toBeVisible()
    await a.waitForFunction(async()=>Boolean((await navigator.serviceWorker?.getRegistration('/'))?.active),{},{timeout:10000})
    expect(await a.evaluate(async()=>{
      const clientCache=await caches.open('unfold-beta-public-v2')
      return (await clientCache.keys()).map(item=>new URL(item.url).pathname).sort()
    })).toEqual(['/beta-offline.html','/unfold-192.png'])

    console.log('Synthetic messaging, Realtime reconnect and public cache verified.')
    expect((await post(a,'beta-suspend',{p_member:bMe.id,p_suspended:true})).status()).toBe(403)
    expect((await post(admin,'beta-suspend',{p_member:bMe.id,p_suspended:true})).ok()).toBe(true)
    expect((await post(b,'beta-typing',{p_match:matched.match_id})).status()).toBe(403)
    await expect(b).toHaveURL(/\/settings$/,{timeout:22000})
    expect((await post(admin,'beta-suspend',{p_member:bMe.id,p_suspended:false})).ok()).toBe(true)
    expect((await post(admin,'beta-trust-queue')).status()).toBe(403)
    expect((await post(a,'report',{p_target:bMe.id,p_reason:'Harassment',p_notes:'Synthetic report for permission testing.'})).ok()).toBe(true)
    await admin.goto('/admin')
    await admin.getByRole('button',{name:'Check authenticator'}).click()
    const mfaEnrollment=admin.waitForResponse(response=>response.url().endsWith('/api/beta-admin-mfa')&&response.request().method()==='POST',{timeout:12000})
    await admin.getByRole('button',{name:'Set up an authenticator'}).click()
    expect((await mfaEnrollment).status(),'Synthetic authenticator enrollment status').toBe(200)
    const displayedKey=admin.locator('.prompt-box code')
    await expect(displayedKey).toBeVisible()
    const setupKey=await displayedKey.textContent()
    if(!setupKey)throw new Error('Missing synthetic authenticator fixture')
    await admin.getByLabel('Six-digit authenticator code').fill(totp(setupKey))
    await admin.getByRole('button',{name:'Verify code'}).click()
    await expect(admin.getByRole('heading',{name:'Trust and Safety Centre.'})).toBeVisible()
    await expect(admin.getByText(syntheticFeedback,{exact:true})).toBeVisible()
    await admin.getByRole('article').filter({hasText:'Avi ·'}).getByRole('button',{name:'Review evidence and actions'}).click()
    await admin.getByLabel('Review action').selectOption('restrict')
    await admin.getByLabel('Decision reason').fill('Synthetic discovery restriction for regression testing.')
    await admin.getByRole('button',{name:'Record decision'}).click()
    await expect(admin.getByText('Decision recorded.')).toBeVisible()
    await b.goto('/settings')
    await expect(b.getByRole('heading',{name:'Discovery restricted',exact:true})).toBeVisible()
    await b.getByRole('button',{name:'Appeal this decision',exact:true}).click()
    await b.getByLabel('Tell us why this decision should be reviewed').fill('A synthetic member appeal for regression testing.')
    await b.getByRole('button',{name:'Submit appeal'}).click()
    await expect(b.getByText('Appeal · pending',{exact:true})).toBeVisible()
    await admin.reload()
    await admin.getByLabel('Appeal decision').selectOption('approve')
    await admin.getByLabel('Review reason').fill('Restore discovery after a synthetic appeal.')
    await admin.getByRole('button',{name:'Review appeal',exact:true}).click()
    await expect(admin.getByText('Appeal reviewed.')).toBeVisible()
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
    await Promise.all([contextA.close(),contextB.close()])
  }
})
