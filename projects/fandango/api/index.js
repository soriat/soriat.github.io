import {parse, theaterDay, movieDuration, readMap, clean, Notice} from './provider.js';

const host = 'https://www.fandango.com';
const noStore = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply = (body,status=200)=>Response.json(body,{status,headers:noStore});
const validVenue = id=>/^[a-z0-9]{1,16}$/i.test(id||'');
const validDate = d=>/^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;

// Only these six read operations are available. Never forward caller headers or cookies.
async function load(path,html=false){
  const r=await fetch(host+(html?'':'/napi/')+path,{
    signal:AbortSignal.timeout(html?6000:16000),redirect:'manual',cache:'no-store',
    headers:html?{}:{'X-Requested-With':'XMLHttpRequest',Referer:host+'/'}
  });
  if([401,403,429].includes(r.status))throw new Notice('Fandango declined the request. Checks are paused for at least five minutes.');
  if(!r.ok||!r.body)throw Error('Upstream HTTP '+r.status);
  const reader=r.body.getReader(),decoder=new TextDecoder();
  let size=0,text='';
  while(true){
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.length;
    if(size>6000000){await reader.cancel();throw Error('Response too large')}
    text+=decoder.decode(value,{stream:true});
  }
  text+=decoder.decode();
  return html?text:JSON.parse(text);
}

export async function handle(request,fallback=false){
  const url=new URL(request.url);
  if(request.method!=='GET')return reply({error:'GET required'},405);
  if(request.headers.get('X-SeatScout')!=='1'||(!fallback&&request.headers.get('Sec-Fetch-Site')==='cross-site'))
    return reply({error:'Open SeatScout to search'},403);
  if(url.search.length>1500)return reply({error:'Query too long'},400);
  const {zip,date,movie,theater,title='',venue,id,path,page='1',q=''}=Object.fromEntries(url.searchParams);
  const byZip=/^\d{5}$/.test(zip)&&validDate(date);
  try{
    switch(url.pathname){
      case '/fandango/api/listings': {
        if(!byZip||!/^\d{1,10}$/.test(movie)||title.length>240)break;
        const data=await load('theaterShowtimeGroupings/'+movie+'/'+date+'?isdesktop=true&postalCode='+zip+'&zip='+zip+'&zipCode='+zip+'&isDesktopMOP=true');
        return reply(parse(data,{movie,title,date}));
      }
      case '/fandango/api/theater':
        if(!validVenue(theater)||!validDate(date))break;
        return reply(theaterDay(await load('theaterMovieShowtimes/'+theater+'?date='+date+'&isdesktop=true'),{theater,date}));
      case '/fandango/api/seat':
        if(!validVenue(venue)||!/^v2-[a-f0-9]{64}$/.test(id))break;
        return reply(await readMap({id,venue},load));
      case '/fandango/api/runtime':
        if(!/^\/[a-zA-Z0-9_-]+-\d+\/movie-overview$/.test(path))break;
        return reply({minutes:movieDuration(await load(path,true))});
      case '/fandango/api/theaters':
      case '/fandango/api/movies': {
        if(!q.trim()||q.length>100)break;
        const result=await load('home/autocompleteSearch?search='+encodeURIComponent(q.trim()));
        if(url.pathname.endsWith('/theaters'))return reply((result.data?.theaters||[]).map(t=>({id:t.id.toLowerCase(),name:clean(t.name),city:t.city,state:t.state,zip:t.zip,address:clean(t.address1)})));
        return reply((result.data?.movies||[]).map(m=>({movie:String(m.id),title:clean(m.title),poster:m.poster,starring:m.starring,path:m.url})));
      }
      case '/fandango/api/nearby': {
        if(!byZip||!/^[1-9]\d?$/.test(page))break;
        const data=await load('theaterswithshowtimes?postalCode='+zip+'&zip='+zip+'&zipCode='+zip+'&date='+date+'&isdesktop=true&page='+page+'&offset='+(Number(page)-1)*10);
        return reply({venues:(data.theaters||[]).map(t=>({id:t.id.toLowerCase(),name:clean(t.name),city:t.city,distance:Math.round(t.distance*10)/10})),more:!!data.pagination?.buttons?.moreBtn?.show});
      }
      default:return reply({error:'Unknown lookup'},404);
    }
    return reply({error:'Invalid search'},400);
  }catch(e){
    if(e instanceof Notice)return reply({error:e.message},e.message.includes('declined')?429:422);
    const reason=/^Upstream HTTP \d+$/.test(e.message)?e.message:e.name;
    console.warn({event:'lookup_failed',reason});
    return reply({error:'Fandango is temporarily unavailable.',reason},502);
  }
}
