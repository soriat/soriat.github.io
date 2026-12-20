import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readState,shareState,newlyOpen,sameMap} from '../web/state.js'
import {nextCheck} from '../web/scan.js'
import {handle} from '../api/index.js'

test('round trip a theater, multiple formats, range, open map and selected seats without enabling watches',()=>{
  const state={mode:'theater',theater:'aanem',zip:'95054',theaterName:'AMC Metreon 16',date:'2027-01-03',until:'2027-01-05',
    venues:['aanem'],movies:['237176'],expanded:['237176'],formats:['Dolby Cinema','Infinity Vision'],
    excluded:['D-Box','3D'],windows:[['12:00','15:00'],['18:30','23:59']],tickets:2,skip:4,depth:67,sort:'screen',
    gap:false,requireAll:true,only:true,adaptive:true,interval:5,show:'v2-'+'f'.repeat(64),seats:'F16,F15'}
  assert.deepEqual(readState(shareState({...state,watch:5}),'2026-12-20'),state)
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
  assert.equal(nextCheck([{start:-1},{start:1,problem:'Sold out'},{start:90*minute}],0,full,true),full)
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
