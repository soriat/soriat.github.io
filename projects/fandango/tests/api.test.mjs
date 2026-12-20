import {test} from 'node:test'
import assert from 'node:assert/strict'
import {handle} from '../api/index.js'

const headers={'X-SeatScout':'1'}
const req=(path,init={headers})=>new Request('https://tsoria.com/fandango/api/'+path,init)
test('only project-scoped same-site GET lookups are accepted',async()=>{
  assert.equal((await handle(req('movies?q=test',{}))).status,403)
  assert.equal((await handle(req('movies?q=test',{headers,method:'POST'}))).status,405)
  assert.equal((await handle(req('movies?q=test',{headers:{...headers,'Sec-Fetch-Site':'cross-site'}}))).status,403)
  assert.equal((await handle(req('unknown'))).status,404)
})
test('rejects malformed identifiers, arbitrary URLs and invalid dates before making requests', async t=>{
  const upstream=t.mock.method(globalThis,'fetch',()=>{throw new Error('Unexpected request')})
  for(const query of ['seat?id=bad&venue=abc','nearby?zip=12345&date=2026-02-30','runtime?path=https://example.com/','theater?date=2027-01-01&theater=../','movies?q=']){
    assert.equal((await handle(req(query))).status,400)
  }
  assert.equal(upstream.mock.callCount(),0)
})
test('movie search escapes query values and keeps cookies out of requests',async t=>{
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.equal(url,'https://www.fandango.com/napi/home/autocompleteSearch?search=A%26B')
    assert.equal(init.headers.Cookie,undefined)
    assert.equal(init.redirect,'manual')
    return Response.json({data:{movies:[{id:1,title:'A&amp;B'}]}})
  })
  const result=await handle(req('movies?q=A%26B',{headers:{...headers,Cookie:'foo=bar'}}))
  assert.deepEqual(await result.json(),[{movie:'1',title:'A&B'}])
})
test('an upstream refusal pauses the watch',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('',{status:403}))
  assert.equal((await handle(req('movies?q=film'))).status,429)
})
