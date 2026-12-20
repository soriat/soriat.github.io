// Keep shareable state in the fragment, out of HTTP requests and server logs.
const dateOK=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const code=/^[a-z0-9]{1,16}$/i, movie=/^\d{1,10}$/, clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
const arrays={venues:code,movies:movie,formats:/^.{1,100}$/,excluded:/^.{1,100}$/,expanded:movie};
const numbers={skip:[0,100],tickets:[1,20],depth:[40,85]};
const tests={movie,zip:/^\d{5}$/,theater:code,mode:/^(movie|theater)$/,sort:/^(screen|best|open|late|time)$/,
  path:/^\/[a-zA-Z0-9_-]+-\d+\/movie-overview$/,poster:/^https:\/\/images\.fandango\.com\/.{1,650}$/,
  title:/^.{1,240}$/,theaterName:/^.{1,180}$/,city:/^.{1,120}$/,show:/^v2-[a-f0-9]{64}$/,focus:movie,seats:/^[\w ,.-]{1,160}$/};
const flags=['gap','requireAll','only','adaptive'];
export function shareState(p){
  const q=new URLSearchParams({v:'1'});
  for(const k of [...Object.keys(tests),'date','until',...Object.keys(numbers),'interval'])
    if(p[k]!==undefined&&p[k]!=='')q.set(k,p[k]);
  for(const k of flags)q.set(k,p[k]?'1':'0');
  for(const k of Object.keys(arrays))for(const v of p[k]||[])q.append(k,v);
  for(const w of p.windows||[])q.append('time',w.join('-'));
  return '#'+q;
}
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
