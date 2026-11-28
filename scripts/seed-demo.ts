import { randomBytes, randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { Client } from 'pg'
import sharp from 'sharp'
import { demoAccounts,demoPassword,interests,values,communications,availability } from '../src/lib/options'

const fiction=[
  ['Aanya','Woman',27,'A slow coffee and a walk through Cubbon Park are my favourite kind of reset.'],
  ['Kabir','Man',29,'I always keep a book and a list of good cafés in my bag.'],
  ['Meera','Woman',31,'Demo moderator'],
  ['Riya','Woman',26,'I will happily go out of my way for a small art exhibition.'],
  ['Dev','Man',28,'I take pictures of old Bengaluru signs before they disappear.'],
  ['Sana','Woman',25,'I make pasta from scratch when my week needs a better ending.'],
  ['Ishaan','Man',30,'I try to leave each city knowing one neighbourhood well.'],
  ['Veda','Nonbinary',27,'My friends know I will always say yes to a board game.'],
  ['Nikhil','Man',31,'A long morning hike makes everything else feel a little easier.'],
  ['Roshni','Woman',29,'I like live music in rooms where you can still hear the lyrics.'],
  ['Tara','Woman',24,'I am learning how to keep a balcony herb garden alive.'],
  ['Arjun','Man',32,'Give me an unplanned day and a good public library.'],
  ['Aadi','Nonbinary',28,'I love cooking for people and letting someone else pick the playlist.'],
  ['Neha','Woman',28,'I have a soft spot for cinema screenings followed by long conversations.'],
  ['Kiran','Self-described',30,'On a Saturday I might be sketching buildings or trying a new route home.'],
  ['Samir','Man',26,'I look for the funny details in everyday life and share them with friends.'],
  ['Pooja','Woman',33,'I spend a few hours a month volunteering with a local community garden.'],
  ['Ira','Nonbinary',25,'My ideal break includes an old camera and a long, familiar walk.'],
  ['Maya','Woman',27,'I am about as serious about breakfast as I am about any work deadline.'],
  ['Rahul','Man',28,'I am slowly learning to be the person who plans the weekend picnic.'],
  ['Leena','Woman',31,'After a long workday I prefer a thoughtful message to a surprise phone call.'],
  ['Rohan','Man',29,'My shelves are half graphic novels and half borrowed books I should return.'],
  ['Zoya','Woman',26,'I keep a short list of places I want to try with good company.'],
] as const

function cycle<T>(list:readonly T[],i:number,count:number) {
  return Array.from({length:count},(_,step)=>list[(i+step)%list.length])
}

function portrait(index:number) {
  const background=['#cba2ad','#78938a','#d1b388','#b795aa'][index%4]
  const skin=['#ab6b43','#9a5e42','#b97c52','#86543f'][index%4]
  const shirt=['#f6e2cf','#e1b9a5','#eadac4','#c2cabb'][index%4]
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <rect width="256" height="256" fill="${background}"/>
    <circle cx="128" cy="112" r="89" fill="#fff8ed" opacity=".24"/>
    <path d="M43 256c5-47 39-76 85-76s80 29 85 76Z" fill="${shirt}"/>
    <path d="M105 166h46v29c-8 17-38 17-46 0Z" fill="${skin}"/>
    <path d="M73 117c-5-61 21-79 55-79 42 0 58 28 55 77l-12 45H86Z" fill="#332629"/>
    <ellipse cx="128" cy="120" rx="45" ry="58" fill="${skin}"/>
    <path d="M82 109c2-38 16-62 45-62 30 0 48 19 49 53-12-3-31-21-34-33-14 20-38 36-60 42Z" fill="#332629"/>
    <circle cx="111" cy="121" r="3" fill="#30252b"/><circle cx="145" cy="121" r="3" fill="#30252b"/>
    <path d="M120 146q8 5 16 0" stroke="#512d31" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M105 194q24 18 46 0" stroke="#fff8ed" stroke-width="3" fill="none" opacity=".62"/>
  </svg>`)).webp({quality:82}).toBuffer()
}

async function main() {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY
  const dbUrl=process.env.SUPABASE_DB_URL
  if (!url||!key||!dbUrl) throw new Error('Set the Supabase API URL, service role key and SUPABASE_DB_URL in .env.local.')
  const remote=!['localhost','127.0.0.1'].includes(new URL(url).hostname)
  if (remote&&process.env.ALLOW_DEMO_SEED!=='true') throw new Error('Set ALLOW_DEMO_SEED=true for a dedicated remote evaluation project.')

  const service=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})
  const database=new Client({connectionString:dbUrl})
  await database.connect()
  const bucket=service.storage.from('private-profile-media')
  try {
    const existing=await database.query<{id:string}>("select id from auth.users where raw_app_meta_data->>'unfold_seed'='v1' order by id")
    if (existing.rows.length&&!process.argv.includes('--reset')) throw new Error('Seed fixtures exist. Use --reset to replace only versioned fictional fixtures.')
    for (const identity of existing.rows) {
      for (;;) {
        const files=await bucket.list(identity.id,{limit:100})
        if (files.error) throw new Error('Unable to list old fixture photos.')
        if (!files.data.length) break
        const removed=await bucket.remove(files.data.map(file=>`${identity.id}/${file.name}`))
        if (removed.error) throw new Error('Unable to remove old fixture photos.')
      }
      const removed=await service.auth.admin.deleteUser(identity.id)
      if (removed.error) throw new Error('Unable to reset a fictional identity.')
    }
    // Demo reports use only seeded identities in this versioned fixture cohort.
    await database.query('delete from reports where is_demo and reporter is null and target is null')
    const ids:Record<string,string>={}
    for (const [index,entry] of fiction.entries()) {
      const [name,gender,age,prompt]=entry
      const account=demoAccounts[index]
      const email=account?.email ?? `${name.toLowerCase()}.fixture@example.com`
      const dob=`${2026-age}-04-12`
      const created=await service.auth.admin.createUser({email,password:account?demoPassword:randomBytes(24).toString('hex'),email_confirm:true,
        user_metadata:{birth_date:dob,adult:true,privacy:true},app_metadata:{unfold_demo:true,unfold_moderator:index===2,unfold_seed:'v1',unfold_public_login:Boolean(account)}})
      if (created.error||!created.data.user) throw new Error(`Could not create fixture ${name}: ${created.error?.message ?? 'no identity'}`)
      const who=created.data.user.id
      ids[name]=who
      await database.query(`with member as (
        update profiles set name=$2,gender=$3,prompt=$4,completed=$5,is_demo=true,moderator=not $5 where id=$1 returning id
      ) update product_events set is_demo=true where actor in (select id from member)`,[who,name,gender,prompt,index!==2])
      if (index===2) continue

      const offset=index<=1?0:index%interests.length
      await database.query(`insert into preferences (user_id,looking_for,min_age,max_age,intention,strict_intention,interests,personal_values,lifestyle,communication,availability)
        values($1,$2,22,39,$3,false,$4,$5,$6,$7,$8)`,[who,['Woman','Man','Nonbinary','Self-described'],
        index<2||index%4===0?'Long-term relationship':index%4===1?'Casual dating':'Open to exploring',
        cycle(interests,offset,3),cycle(values,index<=1?0:index%values.length,3),index<=1?2:1+index%5,communications[index<=1?1:index%3],cycle(availability,index<=1?1:index%3,2)])
      const version=randomUUID()
      const uploaded=await bucket.upload(`${who}/${version}.webp`,await portrait(index),{contentType:'image/webp',cacheControl:'0'})
      if (uploaded.error) throw new Error(`Unable to store the fictional portrait for ${name}: ${uploaded.error.message}`)
      await database.query('insert into profile_media(user_id,version) values($1,$2)',[who,version])
    }

    async function createMatch(a:string,b:string,stage:'ice'|'scenario'|'chat') {
      await database.query(`insert into recommendation_actions(viewer,candidate,decision) values ($1,$2,'interest'),($2,$1,'interest')`,[ids[a],ids[b]])
      const {rows}=await database.query<{id:string}>(`insert into matches(low_id,high_id,scenario_id) values(least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid),1) returning id`,[ids[a],ids[b]])
      const match=rows[0].id
      const ready=stage!=='ice'
      await database.query(`insert into journey_participants (match_id,user_id,icebreaker,scenario_answer) values ($1,$2,$3,$4),($1,$5,$6,$7)`,
        [match,ids[a],ready?'I read in the park on Saturday.':null,stage==='chat'?'Explore a neighbourhood café':null,
        ids[b],ready?'I finally got to catch up with an old friend.':null,stage==='chat'?'Spend a quiet day at home':null])
      if (stage==='chat') await database.query(`insert into messages (match_id,sender,body) values ($1,$2,$3),($1,$4,$5)`,
        [match,ids[a],'The neighbourhood café sounds lovely. Where do you usually go?',ids[b],'I like the little one near the park. It has a quiet patio.'])
    }
    await database.query("insert into recommendation_actions(viewer,candidate,decision) values ($1,$2,'interest')",[ids.Kabir,ids.Aanya])
    await createMatch('Aanya','Dev','chat')
    await createMatch('Aanya','Riya','scenario')
    await createMatch('Kabir','Veda','ice')
    await database.query(`insert into reports(reporter,target,is_demo,reason,notes,status) values
      ($1,$2,true,'Spam','Fictional example of repeated promotional messages.','open'),
      ($3,$4,true,'Impersonation','Fictional example awaiting review of the display name.','reviewing')`,[ids.Neha,ids.Nikhil,ids.Sana,ids.Arjun])
    console.log(`Seeded ${fiction.length-1} fictional dating profiles and one restricted moderator.`)
  } finally {
    await database.end()
  }
}

main().catch(error=>{ console.error(error instanceof Error?error.message:'Could not seed the demo.');process.exitCode=1 })
