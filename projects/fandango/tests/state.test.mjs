import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readLink,readState,shareState,newlyOpen,sameMap} from '../web/state.js'
import {nextCheck,scan} from '../web/scan.js'
import {handle} from '../api/index.js'

test('clean paths omit defaults and transient state, retaining active filters',async()=>{
  const today='2027-01-03'
  const p={mode:'movie',movie:'237176',title:'Avengers: Doomsday (2026)',zip:'95054',venues:['aadyn'],
    tickets:2,date:today,until:today,depth:67,skip:0,sort:'screen',gap:true,excluded:['3D'],
    interval:5,focus:'237176',expanded:['237176'],watch:5,adaptive:true}
  const movie='/fandango/movie/avengers-doomsday'
  assert.equal(shareState(p,today),movie)
  const theater=shareState({...p,mode:'theater',theater:'aadyn',theaterName:'AMC Mercado 20'},today)
  assert.equal(theater,'/fandango/theater/amc-mercado-20')
  assert.equal((await readLink(new URL(theater,'https://tsoria.com'),today)).theater,'aadyn')
  const link=shareState({...p,formats:['IMAX'],tickets:3},today)
  assert.equal(link,movie+'?format=imax&tickets=3')
  const result=await readLink(new URL(link,'https://tsoria.com'),today)
  assert.equal(result.tickets,3)
  assert.deepEqual(result.formats,['IMAX'])
  assert.deepEqual(result.excluded,['3D'])
})
test('movie IDs distinguish remakes and theater names resolve outside the default ZIP',async()=>{
  const today='2027-01-03'
  const record={movie:'213',title:'A New Day (2027)'}
  const link=shareState({...record,mode:'movie'},today)
  assert.equal(link,'/fandango/movie/a-new-day?id=213')
  const lookup=async name=>name==='movies'?[{movie:'212',title:'A New Day (1997)'},record]:[{id:'xyz',name:'Cinéma Park'}]
  const movie=await readLink(new URL(link,'https://tsoria.com'),today,lookup)
  assert.equal(movie.title,record.title)
  const theater=await readLink(new URL('https://tsoria.com/fandango/theater/cinema-park'),today,lookup)
  assert.equal(theater.theater,'xyz')
  const legacy=await readLink(new URL('https://tsoria.com/fandango/#v=1&movie=213&tickets=4'),today)
  assert.equal(legacy.tickets,4)
})

test('round trip a theater, multiple formats, range, open map and selected seats without enabling watches',async()=>{
  const state={mode:'theater',theater:'aanem',zip:'95054',theaterName:'AMC Metreon 16',date:'2027-01-03',until:'2027-01-05',
    venues:['aanem'],movies:['237176'],expanded:['237176'],formats:['Dolby Cinema','Infinity Vision'],
    excluded:['D-Box','3D'],windows:[['12:00','15:00'],['18:30','23:59']],tickets:2,skip:4,depth:67,sort:'screen',
    gap:false,requireAll:true,only:true,adaptive:true,interval:5,show:'v2-'+'f'.repeat(64),seats:'F16,F15'}
  const link=shareState({...state,watch:5},'2026-12-20')
  const result=await readLink(new URL(link,'https://tsoria.com'),'2026-12-20')
  for(const k of ['mode','theater','date','until','movies','formats','excluded','tickets','skip','depth','gap','requireAll','only','windows','seats'])assert.deepEqual(result[k],state[k],k)
  assert.equal(result.watch,undefined)
  assert.ok(state.show.startsWith(result.show))
  assert.doesNotMatch(link,/expanded|adaptive|focus|interval|poster|title|watch/)
})
test('links drop unsafe values and move expired dates to today',()=>{
  const p=readState('#v=1&date=2020-01-01&until=2020-01-01&watch=2&tickets=0&depth=999&time=25:20-12:10&poster=https://evil.test&venues=../','2026-12-20')
  assert.equal(p.date,p.until)
  assert.equal(p.date,'2026-12-20')
  for(const k of ['watch','poster','tickets','depth'])assert.equal(p[k],undefined)
  assert.deepEqual(p.venues,[])
  assert.deepEqual(p.windows,[])
})
test('newly available seats require a prior unavailable observation',()=>{
  const old={stamp:1,seats:[{id:'A',open:false},{id:'B',open:true}]}
  const current={stamp:2,seats:[{id:'A',open:true},{id:'B',open:true},{id:'C',open:true}]}
  assert.deepEqual([...newlyOpen(old,current)],['A'])
  assert.equal(newlyOpen(null,current).size,0)
  assert.equal(sameMap(old,{...old,stamp:2}),true)
  assert.equal(sameMap(old,current),false)
})
test('accelerate only upcoming shows while preserving the normal refresh deadline',()=>{
  const minute=60000,full=5*minute
  assert.equal(nextCheck([{start:10*minute}],0,full,true),minute)
  assert.equal(nextCheck([{start:10*minute}],0,full,false),full)
  assert.equal(nextCheck([{start:62*minute}],0,full,true),2*minute)
  assert.equal(nextCheck([{start:-31*minute},{start:1,problem:'Sold out'},{start:90*minute}],0,full,true),full)
})
test('nearby pages include a real offset and searches return remote theaters',async t=>{
  const headers={'X-SeatScout':'1'}
  const get=q=>handle(new Request('https://example.org/fandango/api/'+q,{headers}))
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.includes('autocompleteSearch'))return Response.json({data:{theaters:[{name:'AMC Metreon 16',id:'AANEM',city:'San Francisco'}]}})
    assert.equal(new URL(url).searchParams.get('offset'),'40')
    return Response.json({theaters:[]})
  })
  assert.equal((await get('nearby?zip=95054&date=2026-12-21&page=5')).status,200)
  const [theater]=await (await get('theaters?q=Metreon')).json()
  assert.equal(theater.id,'aanem')
})
test('a shared movie search uses its selected theater if the ZIP listing is missing',async t=>{
  const p={movie:'42',zip:'95054',date:'2099-02-01',venues:['abc'],formats:[],watch:0}
  const slot={id:'show',start:Date.parse(p.date),movie:p.movie,venue:'abc',tags:[],problem:'Sold out'}
  t.mock.method(globalThis,'fetch',async path=>{
    if(path.includes('/listings?'))return Response.json({error:'No listings'},{status:422})
    assert.match(path,/\/theater\?.*theater=abc/)
    return Response.json({theater:{id:'abc'},list:[slot],movies:[{movie:p.movie,runtime:99}]})
  })
  const events=[]
  await scan(p,e=>events.push(e),new AbortController().signal)
  const catalog=events.find(e=>e.type==='catalog')
  assert.deepEqual(catalog.shows,[slot])
  assert.equal(catalog.runtime,99)
})
