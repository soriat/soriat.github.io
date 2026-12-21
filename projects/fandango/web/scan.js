import {inWindow} from './time.js';
const cache=new Map();
let cooldown=0, queue=Promise.resolve();
const unique=a=>[...new Set(a.filter(Boolean))];
class Notice extends Error{}
// Hold only public listings and previews in memory. Each tab paces its own checks.
function schedule(key,task,signal,force=false,ms=800){
  if(!force&&cache.has(key)&&Date.now()-cache.get(key).at<90000)
    return Promise.resolve(cache.get(key).value);
  let requested=false;
  const run=queue.then(async()=>{
    signal.throwIfAborted();
    const now=Date.now();
    for(const [k,v] of cache)if(now-v.at>90000)cache.delete(k);
    if(!force && cache.has(key))return cache.get(key).value;
    requested=true;
    const value=await task();
    cache.set(key,{at:Date.now(),value});
    return value;
  });
  queue=run.catch(()=>{}).then(()=>requested?pause(ms):undefined);
  return run;
}
export function accepts(s,p){
  const excluded=p.excluded??(p.no3d?['3D']:[]);
  if(s.tags.some(x=>excluded.includes(x)))return false;
  if(p.formats?.length&&!(p.requireAll?p.formats.every(x=>s.tags.includes(x)):p.formats.some(x=>s.tags.includes(x))))return false;
  if(p.mode==='theater'&&p.movies?.length&&!p.movies.includes(s.movie))return false;
  if(p.windows?.length&&!p.windows.some(([from,to])=>from<=to?s.clock>=from&&s.clock<=to:s.clock>=from||s.clock<=to))return false;
  return true;
}
const durations=new Map();
async function runtime(p,signal){
  if(durations.has(p.movie))return durations.get(p.movie);
  if(!/^\/[a-zA-Z0-9_-]+-\d+\/movie-overview$/.test(p.path)||!p.path.endsWith('-'+p.movie+'/movie-overview'))return 0;
  try{
    const {minutes}=await lookup('runtime',{path:p.path},signal);
    if(minutes)durations.set(p.movie,minutes);
    return minutes;
  }catch{return 0}
}
const isoDay=d=>new Date(d).toISOString().slice(0,10);
function validDay(d){
  return /^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&isoDay(d)===d;
}
export function days(first,last=first){
  if(!validDay(first)||!validDay(last)||first>last)throw new Notice('Choose a valid start and end date.');
  const dates=[];
  for(let i=Date.parse(first);i<=Date.parse(last);i+=86400000)dates.push(isoDay(i));
  return dates;
}
async function catalog(p,send,signal,fresh){
  const byTheater=p.mode==='theater',dates=days(p.date,p.until||p.date);
  const metadata=byTheater?null:runtime(p,signal);
  const films=new Map(),locations=new Map(),all=new Map(),skipped=[];
  let theater;
  for(const date of dates){
    signal.throwIfAborted();
    if(dates.length>1)send({type:'progress',date});
    const zip=p.zip;
    const params=byTheater?{date,theater:p.theater}:{date,movie:p.movie,zip,title:p.title};
    const endpoint=byTheater?'theater':'listings';
    const path=endpoint+'?'+new URLSearchParams(params);
    try{
      let data;
      try{
        data=await schedule(path,()=>lookup(endpoint,params,signal),signal,fresh,150);
      }catch(e){
        // A movie's area listing can be missing while the selected theaters have schedules.
        if(byTheater||!p.venues.length||signal.aborted||Date.now()<cooldown)throw e;
        data={venues:[],list:[]};
      }
      if(data.theater)theater=data.theater;
      // A theater found by name can fall outside the ZIP-based movie listing.
      if(!byTheater)for(const id of p.venues){
        if(data.venues.some(v=>v.id===id))continue;
        try{
          const params={theater:id,date};
          const remote=await schedule('theater?'+new URLSearchParams(params),()=>lookup('theater',params,signal),signal,fresh,180);
          const matching=remote.list.filter(s=>s.movie===p.movie);
          const minutes=remote.movies?.find(m=>m.movie===p.movie)?.runtime;
          if(minutes)durations.set(p.movie,minutes);
          locations.set(id,{...remote.theater,n:matching.length+(locations.get(id)?.n||0)});
          for(const s of matching)if(inWindow(s.start))all.set(s.id,s);
        }catch(e){if(signal.aborted||Date.now()<cooldown)throw e;skipped.push(date)}
      }
      for(const m of data.movies??[]){
        const old=films.get(m.movie);
        films.set(m.movie,{...m,runtime:m.runtime||old?.runtime||0,n:m.n+(old?.n||0)});
        if(m.runtime)durations.set(m.movie,m.runtime);
      }
      for(const v of data.venues??[])locations.set(v.id,{...v,n:v.n+(locations.get(v.id)?.n||0)});
      for(const s of data.list)if(inWindow(s.start))all.set(s.id,s);
    }catch(e){
      if(signal.aborted||cooldown>Date.now()||dates.length===1)throw e;
      skipped.push(date);
    }
  }
  if(!locations.size&&!films.size&&skipped.length>=dates.length)throw new Notice('Fandango did not return this schedule. Try a different date.');
  const venues=[...locations.values()].sort((a,b)=>(a.distance??Infinity)-(b.distance??Infinity));
  if(!byTheater&&!p.venues.length&&venues.length)p.venues=[venues[0].id];
  const local=[...all.values()].filter(s=>byTheater||p.venues.includes(s.venue));
  const formats=unique(local.flatMap(s=>s.tags)).sort();
  const broad={...p,formats:[]};
  const allowed=local.filter(s=>accepts(s,broad));
  const counts=Object.fromEntries(formats.map(tag=>[tag,allowed.filter(s=>s.tags.includes(tag)).length]));
  counts.total=allowed.length;
  if(!byTheater){
    const imax=new Set([...all.values()].filter(s=>s.tags.includes('IMAX')&&accepts(s,broad)).map(s=>s.venue));
    for(const venue of venues)venue.imax=imax.has(venue.id);
  }
  const shows=local.filter(s=>accepts(s,p)).sort((a,b)=>a.start-b.start);
  const movies=[...films.values()].sort((a,b)=>a.title.localeCompare(b.title));
  send({type:'catalog',venues,formats,counts,selected:p.venues,shows,theater,movies,skipped,runtime:await metadata||durations.get(p.movie)});
  return shows;
}

export async function scan(p,send,signal,wait=pause){
  let fresh=!!p.fresh,fullAt=0,shows=[];
  while(!signal.aborted){
    const partial=fullAt>Date.now()&&p.adaptive;
    send({type:'start',partial});
    let failed=false;
    try{
      if(!partial)shows=await catalog(p,send,signal,fresh);
      const selected=shows.filter(s=>!s.problem&&inWindow(s.start)&&(!partial||soon(s)));
      send({type:'batch',total:selected.length,partial});
      const counts=new Map();
      const todo=selected.map(s=>{
        const k=s.movie+s.date+s.venue+s.format, i=counts.get(k)||0;
        counts.set(k,i+1);return {s,i};
      }).sort((a,b)=>Number(soon(b.s))-Number(soon(a.s))||a.i-b.i);
      let failures=0;
      for(const {s} of todo){
        if(signal.aborted)return;
        try{
          if(!inWindow(s.start))continue;
          const map=await getMap(s,signal,fresh);
          failures=0;
          send({type:'map',id:s.id,map});
        }catch(e){
          if(signal.aborted)return;
          if(e instanceof Notice)throw e;
          send({type:'map',id:s.id,problem:'Map unavailable'});
          if(++failures>=4)throw new Notice('Several seat maps were unavailable. Try refreshing later.');
        }
      }
    }catch(e){
      if(signal.aborted)return;
      failed=true;
      send({type:'error',message:e instanceof Notice?e.message:'Could not reach Fandango. Check your connection and refresh.'});
    }
    const now=Date.now();
    if(!partial||failed)fullAt=now+p.watch*60000;
    const next=p.watch?Math.max(cooldown,nextCheck(shows,now,fullAt,p.adaptive&&!failed)):0;
    send({type:'end',next});
    if(!next)return;
    fresh=true;
    while(!signal.aborted&&Date.now()<next){
      await wait(Math.min(25000,next-Date.now()),null,{signal});
      if(!signal.aborted && Date.now()<next)send({type:'ping'});
    }
  }
}

const soon=s=>inWindow(s.start)&&s.start-Date.now()<=3600000;
export function nextCheck(shows,now,full,adaptive){
  if(!adaptive)return full;
  return shows.reduce((due,s)=>{
    if(s.problem||!inWindow(s.start,now))return due;
    return Math.min(due,Math.max(now+60000,s.start-3600000));
  },full);
}
export function getMap(s,signal,fresh=true){
  return schedule(s.id,()=>lookup('seat',{id:s.id,venue:s.venue},signal),signal,fresh);
}
function pause(ms,_,{signal}={}){
  return new Promise((resolve,reject)=>{
    const abort=()=>{clearTimeout(timer);reject(signal.reason)};
    const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve()},ms);
    signal?.addEventListener('abort',abort,{once:true});
    if(signal?.aborted)abort();
  });
}
const api = ['https://tsoria.com','https://www.tsoria.com'].some(origin=>
  import.meta.url.startsWith(origin+'/projects/fandango/web/'))
  ? 'https://tsoria-com.tsoria.workers.dev/fandango/api/' : '/fandango/api/';
export async function lookup(endpoint,params,signal){
  if(Date.now()<cooldown)throw new Notice('Fandango paused requests. Please wait a few minutes.');
  const r=await fetch(api+endpoint+'?'+new URLSearchParams(params),{headers:{'X-SeatScout':'1'},cache:'no-store',signal});
  const data=await r.json();
  if(r.status===429)cooldown=Date.now()+300000;
  if(r.status===429||r.status===422)throw new Notice(data.error);
  if(!r.ok)throw Error('Unavailable');
  return data;
}
