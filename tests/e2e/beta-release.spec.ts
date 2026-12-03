import {expect,request,test,type APIRequestContext} from '@playwright/test'
import {readFile} from 'node:fs/promises'

const adult={birth_date:'1994-05-02',adult:true,privacy:true}
const password='DisposableBrowserFixture51!'
const pair=[
  {email:'release-a@example.com',name:'Rhea',gender:'Woman',seeks:'Man'},
  {email:'release-b@example.com',name:'Dev',gender:'Man',seeks:'Woman'},
]
function api(origin:string,client:APIRequestContext,action:string,data:unknown={}) {
  return client.post('/api/'+action,{headers:{Origin:origin},data,timeout:10000})
}
test('starts clean and verifies matching, quiet hours, consent, messages and session reopening',async({browser,baseURL})=>{
  test.skip(process.env.E2E_BETA_RELEASE!=='true','Requires the disposable release stack.')
  test.setTimeout(90_000)
  const origin=new URL(baseURL!).origin
  expect(['localhost','127.0.0.1']).toContain(new URL(origin).hostname)
  expect(['localhost','127.0.0.1']).toContain(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname)
  const admin=await request.newContext({baseURL})
  const first=await browser.newContext({baseURL,viewport:{width:390,height:844}})
  const second=await browser.newContext({baseURL})
  for(const context of [first,second]){
    context.setDefaultTimeout(10_000)
    context.setDefaultNavigationTimeout(15_000)
  }
  try {
    const invitation=(await readFile(process.env.E2E_BETA_ADMIN_CODE_FILE!,'utf8')).trim()
    expect((await api(origin,admin,'register',{email:'beta-admin@example.com',password,...adult,invitation})).status()).toBe(200)
    for(const [index,context] of [first,second].entries()){
      const member=pair[index]
      const issued=await api(origin,admin,'beta-invite-create',{email:member.email})
      expect(issued.ok()).toBe(true)
      expect((await api(origin,context.request,'register',{email:member.email,password,...adult,invitation:(await issued.json()).code})).status()).toBe(200)
      expect((await api(origin,context.request,'save-profile',{
        name:member.name,city:'Bengaluru',gender:member.gender,pronouns:'',looking_for:[member.seeks],min_age:18,max_age:45,
        intention:'Long-term relationship',strict_intention:false,interests:['Coffee walks','Reading'],personal_values:['Curiosity'],
        lifestyle:2,communication:'Thoughtful messages',availability:['Saturday'],prompt_kind:'My ideal Sunday',
        prompt:'A morning reading somewhere quiet.',discovery:true,photo_enabled:true,
      })).status()).toBe(200)
    }
    const a=await first.newPage(),b=await second.newPage()
    a.on('crash',()=>console.log('Release browser page crashed'))
    a.on('framenavigated',frame=>{
      if(frame===a.mainFrame())console.log('Release browser route:',new URL(frame.url()).pathname)
    })
    a.on('requestfailed',req=>console.log('Release browser network failure:',new URL(req.url()).pathname,req.failure()?.errorText))
    await a.goto('/discover')
    await expect(a.getByRole('article',{name:'Dev'})).toBeVisible()
    const dev=(await (await api(origin,second.request,'me')).json()).id as string
    const rhea=(await (await api(origin,first.request,'me')).json()).id as string
    await b.goto('/connections')
    expect(await (await api(origin,first.request,'decide',{p_target:dev,p_decision:'interest'})).json()).toEqual({match_id:null})
    await expect(b.getByRole('article',{name:'Rhea'})).toBeVisible({timeout:18000})
    const {match_id:match}=await (await api(origin,second.request,'decide',{p_target:rhea,p_decision:'interest'})).json()
    expect(match).toEqual(expect.any(String))
    console.log('Release checkpoint passed: mutual match')
    expect((await api(origin,first.request,'settings',{p_notifications:true})).ok()).toBe(true)
    await a.bringToFront()
    await a.goto('/notifications',{waitUntil:'domcontentloaded'})
    const start=a.locator('#quiet-hours-start')
    const end=a.locator('#quiet-hours-end')
    await expect(start).toBeVisible()
    await expect(end).toBeVisible()
    console.log('Release checkpoint reached: notification preferences rendered')
    await start.pressSequentially('22:00')
    await end.pressSequentially('08:00')
    await expect(start).toHaveValue('22:00')
    await expect(end).toHaveValue('08:00')
    await a.getByRole('button',{name:'Save notification preferences'}).click()
    await expect(a.getByText('Notification preferences saved.')).toBeVisible()
    await a.reload({waitUntil:'domcontentloaded'})
    await expect(start).toHaveValue('22:00')
    expect(await (await api(origin,first.request,'beta-push-preferences')).json()).toMatchObject({start:1320,end:480})
    console.log('Release checkpoint passed: persisted notification preferences')

    const portrait=await readFile('public/cafe.webp')
    for(const context of [first,second]){
      const uploaded=await context.request.post('/api/photo',{headers:{Origin:origin,'Content-Type':'image/webp'},data:portrait,timeout:10000})
      expect(uploaded.ok()).toBe(true)
      expect((await api(origin,context.request,'progress',{p_match:match,p_step:'icebreaker',p_value:'I found time to read this week.'})).ok()).toBe(true)
    }
    const initial=await (await api(origin,first.request,'journey',{p_match:match})).json()
    expect((await api(origin,first.request,'progress',{p_match:match,p_step:'scenario',p_value:initial.options[0]})).ok()).toBe(true)
    const partner=await (await api(origin,second.request,'journey',{p_match:match})).json()
    expect(partner.their_answer).toBeNull()
    expect((await api(origin,second.request,'progress',{p_match:match,p_step:'scenario',p_value:initial.options[1]})).ok()).toBe(true)
    const photo='/api/photo/'+dev+'?match='+match
    expect((await a.request.get(photo)).status()).toBe(404)
    expect((await api(origin,first.request,'progress',{p_match:match,p_step:'photo',p_value:'yes',p_photo_version:initial.own_photo_version})).ok()).toBe(true)
    expect((await a.request.get(photo)).status()).toBe(404)
    expect((await api(origin,second.request,'progress',{p_match:match,p_step:'photo',p_value:'yes',p_photo_version:partner.own_photo_version})).ok()).toBe(true)
    expect((await a.request.get(photo)).status()).toBe(200)
    expect((await api(origin,second.request,'progress',{p_match:match,p_step:'photo',p_value:'no'})).ok()).toBe(true)
    expect((await a.request.get(photo)).status()).toBe(404)
    console.log('Release checkpoint passed: private answers, photo consent and revocation')

    await a.goto('/messages?match='+match)
    await b.goto('/messages?match='+match)
    await a.getByLabel('Message',{exact:true}).fill('A synthetic release checkpoint.')
    await expect(b.getByText('Rhea is typing…')).toBeVisible({timeout:18000})
    await a.getByRole('button',{name:'Send message'}).click()
    await expect(b.getByRole('log').getByText('A synthetic release checkpoint.')).toBeVisible()
    await b.reload()
    await expect(b.getByRole('log').getByText('A synthetic release checkpoint.')).toBeVisible()
    console.log('Release checkpoint passed: live typing, message delivery and persistence')

    expect((await api(origin,first.request,'logout')).ok()).toBe(true)
    expect((await api(origin,first.request,'login',{email:pair[0].email,password,remember:true})).ok()).toBe(true)
    const saved=await first.storageState()
    expect(saved.cookies.some(c=>c.name.includes('-auth-token')&&c.httpOnly&&c.expires>Date.now()/1000)).toBe(true)
    const reopened=await browser.newContext({baseURL,storageState:saved})
    try {
      const page=await reopened.newPage()
      await page.goto('/home')
      await expect(page.getByRole('heading',{name:'Hello, Rhea.'})).toBeVisible()
    } finally {await reopened.close()}
    console.log('Release checkpoint passed: authenticated reopening with persisted cookies')
  } finally {await Promise.all([admin.dispose(),first.close(),second.close()])}
})
