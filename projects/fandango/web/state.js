const dateOK=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const code=/^[a-z0-9]{1,16}$/i, movie=/^\d{1,10}$/, clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
const arrays={venues:code,movies:movie,formats:/^.{1,100}$/,excluded:/^.{1,100}$/,expanded:movie};
const numbers={skip:[0,100],tickets:[1,20],depth:[40,85]};
const tests={movie,zip:/^\d{5}$/,theater:code,mode:/^(movie|theater)$/,sort:/^(screen|best|open|late|time)$/,
  path:/^\/[a-zA-Z0-9_-]+-\d+\/movie-overview$/,poster:/^https:\/\/images\.fandango\.com\/.{1,650}$/,
  title:/^.{1,240}$/,theaterName:/^.{1,180}$/,city:/^.{1,120}$/,show:/^v2-[a-f0-9]{64}$/,focus:movie,seats:/^[\w ,.-]{1,160}$/};
const flags=['gap','requireAll','only','adaptive'];
// Defaults are implicit. A slug identifies the view; only active filters travel with it.
const featured = {
  movie: {'avengers-doomsday':'237176'},
  theater: {'amc-mercado-20':'aadyn','amc-metreon-16':'aanem'}
};
const formats=['IMAX','Premium Format','Infinity Vision','Dolby Cinema','3D','D-Box','Standard','4DX','ScreenX','Dolby Atmos','PRIME at AMC','Cinemark XD','RPX'];
export function slug(text){
  return String(text||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
    .replace(/\s*\(\d{4}\)\s*$/,'').replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
}
const formatName=s=>formats.find(f=>slug(f)===s)||s;
const formatKey=f=>formats.includes(f)?slug(f):f;

export function shareState(p,today){
  const theater=p.mode==='theater',mode=theater?'theater':'movie';
  const id=theater?p.theater:p.movie;
  const label=slug(theater?p.theaterName:p.title)||id;
  const q=new URLSearchParams();
  // Keep a short provider key for ambiguous titles and venues with the same name.
  if(id&&featured[mode][label]!==id)q.set('id',id);
  if(p.zip&&p.zip!=='95054')q.set('zip',p.zip);
  if(theater){
    for(const m of p.movies||[])q.append('movie',m);
  }else if(p.venues?.join()!=='aadyn'){
    for(const v of p.venues||[])q.append('venue',v);
  }
  if(p.date&&(p.date!==today||p.show||p.until>p.date))q.set('date',p.date);
  if(p.until>p.date)q.set('until',p.until);
  for(const w of p.windows||[])q.append('time',w.join('-').replaceAll(':',''));
  for(const f of p.formats||[])q.append('format',formatKey(f));
  if(p.excluded?.length===0)q.set('exclude','none');
  else if(p.excluded?.join()!=='3D')for(const f of p.excluded||[])q.append('exclude',formatKey(f));
  if(p.requireAll&&p.formats?.length>1)q.set('all','1');
  for(const [k,d] of Object.entries({tickets:2,skip:0,depth:67,sort:'screen'})){
    if(p[k]!=null&&p[k]!==d)q.set(k,p[k]);
  }
  if(p.gap===false)q.set('gap','0');
  if(p.only)q.set('matches','1');
  if(p.show){
    q.set('show',p.show.replace(/^v2-/,'').slice(0,12));
    if(p.seats)q.set('seats',p.seats);
  }
  return '/fandango/'+mode+'/'+label+(q.size?'?'+q.toString().replaceAll('%2C',','):'');
}

export async function readLink(url,today,lookup){
  if(url.hash.startsWith('#v=1'))return readState(url.hash,today);
  const path=/^\/fandango\/(movie|theater)\/([a-z0-9-]{1,250})\/?$/.exec(url.pathname);
  if(!path&&!url.search)return;
  const [,mode,label]=path||[null,'movie','avengers-doomsday'];
  const q=url.searchParams,byTheater=mode==='theater';
  const wanted=q.get('id')||(Object.hasOwn(featured[mode],label)?featured[mode][label]:null);
  if(wanted&&!(byTheater?code:movie).test(wanted))throw Error('Invalid link');
  const params=new URLSearchParams({v:'1',mode});
  for(const k of ['date','until','zip','sort','tickets','depth','skip','gap','seats']){
    if(q.has(k))params.set(k,q.get(k));
  }
  if(q.get('all')==='1')params.set('requireAll','1');
  if(q.get('matches')==='1')params.set('only','1');
  for(const t of q.getAll('time'))params.append('time',t.replace(/(\d\d)(\d\d)/g,'$1:$2'));
  for(const f of q.getAll('format'))params.append('formats',formatName(f));
  if(!q.has('exclude'))params.set('excluded','3D');
  for(const f of q.getAll('exclude'))if(f!=='none')params.append('excluded',formatName(f));
  for(const v of q.getAll('venue'))params.append('venues',v);
  if(byTheater)for(const m of q.getAll('movie'))params.append('movies',m);
  const out={tickets:2,depth:67,gap:true,skip:0,sort:'screen',...readState('#'+params,today)};
  if(/^[a-f0-9]{12}$/.test(q.get('show')))out.show='v2-'+q.get('show');
  if(!out.venues.length)out.venues=out.zip&&out.zip!=='95054'?[]:['aadyn'];
  const name=label.replaceAll('-',' ');
  if(byTheater){
    let id=wanted;
    if(!id){
      const items=await lookup('theaters',{q:name});
      id=items.find(x=>slug(x.name)===label)?.id;
    }
    if(!id)throw Error('Theater not found');
    Object.assign(out,{theater:id,theaterName:name,venues:[id]});
  }else if(wanted==='237176'){
    out.movie=wanted;
  }else{
    let matches;
    try{matches=await lookup('movies',{q:name.slice(0,100)})}
    catch(e){if(!wanted)throw e;matches=[]}
    const record=matches.find(x=>wanted?x.movie===wanted:slug(x.title)===label);
    if(record)Object.assign(out,record);
    else if(wanted)Object.assign(out,{movie:wanted,title:name,poster:''});
    else throw Error('Movie not found');
  }
  return out;
}


// Decode existing fragment bookmarks and validate filters in one place.
export function readState(hash,today){
  if(hash.length>24000)return;
  const q=new URLSearchParams(hash.slice(1));
  if(q.get('v')!=='1')return;
  const out={};
  for(const [k,test] of Object.entries(tests))if(q.has(k)&&test.test(q.get(k)))out[k]=q.get(k);
  for(const [k,[min,max]] of Object.entries(numbers)){
    const n=Number(q.get(k));if(q.has(k)&&Number.isInteger(n)&&n>=min&&n<=max)out[k]=n;
  }
  for(const k of flags)if(q.has(k))out[k]=q.get(k)==='1';
  for(const [k,re] of Object.entries(arrays))out[k]=[...new Set(q.getAll(k).filter(s=>re.test(s)))].slice(0,k==='venues'?8:100);
  out.windows=q.getAll('time').map(x=>x.split('-')).filter(w=>w.length===2&&w.every(t=>clock.test(t))).slice(0,24);
  out.date=dateOK(q.get('date'))&&q.get('date')>=today?q.get('date'):today;
  out.until=dateOK(q.get('until'))&&q.get('until')>=out.date&&Date.parse(q.get('until'))-Date.parse(out.date)<=90*86400000?q.get('until'):out.date;
  if([2,5,10,15,30].includes(+q.get('interval')))out.interval=+q.get('interval');
  // A link may share the interval but cannot start a watch or request permission.
  return out;
}

export function newlyOpen(before,after){
  const old=new Map((before?.seats||[]).map(s=>[s.id,s.open]));
  return new Set(after.seats.filter(s=>s.open&&old.get(s.id)===false).map(s=>s.id));
}
export function sameMap(a,b){
  if(!a||!b||a.limit!==b.limit||a.seats.length!==b.seats.length)return false;
  return a.seats.every((s,i)=>{
    const t=b.seats[i];
    return Object.keys(s).every(k=>s[k]===t[k]);
  });
}
