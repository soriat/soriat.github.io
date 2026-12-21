import {inWindow} from '../web/time.js';
import tzLookup from 'tz-lookup';
const unique=a=>[...new Set(a.filter(Boolean))];
const clean=s=>String(s??'').replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"');
const validLink=s=>{
  try{const url=new URL(s);
    if(url.protocol==='https:' && ['www.fandango.com','tickets.fandango.com'].includes(url.host))return url.href;
  }catch{}
  return '';
};
class Notice extends Error{}
// Fandango supplies the category, badges and available formats in separate fields.
// Only look at this screening, never the theater name or venue-wide amenities.
export function showFormats(s,v,a,title){
  const header=clean(v.filmFormatHeader)||'Standard';
  const category=/^premium( format)?s?$/i.test(header)?'Premium Format':header;
  const features=(s.filmFormat||[]).map(f=>clean(f.filterName));
  const extras=[...(a.amenities||[]),...(a.amenitiesWithImage||[])].map(f=>clean(f.name));
  const labels=unique([...features,...extras,...clean(a.amenityString).split(/, */)]);
  const info=[category,...labels].join(' | ');
  const tags=[category];
  const add=x=>{if(x&&!tags.includes(x))tags.push(x)};
  if(/\bIMAX\b/i.test(info))add('IMAX');
  if(/Dolby Cinema/i.test(info)||a.isDolby===true)add('Dolby Cinema');
  if(/Infinity Vision/i.test(info))add('Infinity Vision');
  if(/\bD[-‐‑– ]?BOX\b/i.test(info))add('D-Box');
  if(/3[ -]?D\b/i.test(info+' | '+title))add('3D');
  for(const label of labels){
    if(/^(?:imax|dolby cinema|infinity vision|d[-‐‑– ]?box|3D)\b/i.test(label))continue;
    if(features.includes(label)||/PRIME|Cinemark XD|ScreenX|4DX|70mm|Open caption|Laser at|Big Show|RPX|UltraAVX|MX4D|Subtitled|Giant Screen|Dolby Atmos/i.test(label))add(label);
  }
  const specifics=tags.filter(x=>x!==category&&!/^laser at/i.test(x));
  const format=specifics.length?specifics.join(' + '):category;
  return {tags,category,format,three:tags.includes('3D')};
}
// Listings include UTC (sometimes as a US date without a timezone suffix).
// Theater schedules supply only the local wall clock and venue coordinates.
function utcTime(value){
  if(!value)return NaN;
  return Date.parse(/(?:Z|[+-]\d\d:?\d\d)$/i.test(value)?value:value+(/AM|PM/i.test(value)?' UTC':'Z'));
}
function theaterClock(geo){
  if(!Number.isFinite(geo?.latitude)||!Number.isFinite(geo?.longitude))return utcTime;
  const timeZone=tzLookup(geo.latitude,geo.longitude);
  const formatter=new Intl.DateTimeFormat('en-US',{timeZone,timeZoneName:'longOffset'});
  const offset=stamp=>{
    const zone=formatter.formatToParts(stamp).find(part=>part.type==='timeZoneName').value;
    return zone==='GMT'?0:Date.parse('1970-01-01T00:00:00'+zone.slice(3));
  };
  return local=>{
    const stamp=utcTime(local);
    if(!Number.isFinite(stamp))return NaN;
    // Recheck at the resolved instant in case a daylight-saving transition intervened.
    return stamp+offset(stamp+offset(stamp));
  };
}
function show(s,v,a,t,p){
  const local=s.ticketingDate?.replace('+','T')||s.dateLocal;
  const start=s.dateUtc?utcTime(s.dateUtc):(t.clockToUTC||utcTime)(local);
  if(!inWindow(start)||(s.expired&&start>Date.now()))return;
  const wall=utcTime(local);
  const iso=new Date(Number.isFinite(wall)?wall:start).toISOString();
  const date=local?iso.slice(0,10):p.date;
  const clock=iso.slice(11,16);
  const id=s.showtimeHashCode||[t.id,p.movie,start,a.movieVariantId].join('-');
  const amenities=clean(a.amenityString);
  const formats=showFormats(s,v,a,p.title);
  const url=validLink(s.ticketingJumpPageURL);
  const problem=s.expired&&s.type!=='available'?'Sales closed':(s.isSoldOut||s.type==='soldout')?'Sold out':
    (!s.showtimeHashCode||s.type!=='available'||!a.hasReservedSeating||!url)?'No reserved map':'';
  return {id,venue:t.id,theater:clean(t.name),movie:String(p.movie),title:p.title,date,clock,...formats,amenities,start,
    time:(s.screenReaderTime||s.date||clock).replace(/ o'clock/,':00'),url,problem};
}
function performances(t,p){
  const result=[];
  for(const v of t.variants??[])for(const a of v.amenityGroups??[])for(const s of a.showtimes??[]){
    const item=show(s,v,a,t,p);
    if(item)result.push(item);
  }
  return result;
}
export function parse(data,p){
  if(data.error || data.date!==p.date || (!data.theaterShowtimes && data.hasShowtimes!==false))
    throw new Notice('No listing data returned for this date. Try another movie, ZIP code or day.');
  const venues=[],list=[];
  for(const t of data.theaterShowtimes?.theaters??[]){
    const items=performances(t,p);
    venues.push({id:t.id,name:clean(t.name),city:t.city,distance:Math.round(t.distance*10)/10,n:items.length});
    list.push(...items);
  }
  return {venues,list};
}
export function theaterDay(data,p){
  const model=data.viewModel,t=model?.theater?.details;
  if(!t||model.date!==p.date||t.id.toLowerCase()!==p.theater)
    throw new Notice('This theater did not return its schedule for the requested day.');
  const movies=[],list=[],clockToUTC=theaterClock(t.geo);
  for(const m of model.movies??[]){
    const movie=String(m.id),title=clean(m.title);
    const items=performances({id:p.theater,name:t.name,variants:m.variants,clockToUTC},{movie,title,date:p.date});
    movies.push({movie,title,runtime:Number(m.runtime)||0,poster:m.darkPoster?.size?.[200]||m.poster?.size?.[200],rating:m.rating,n:items.length,path:m.mopURI});
    list.push(...items);
  }
  return {theater:{id:p.theater,name:clean(t.name),city:t.city,address:clean(t.fullAddress)},movies,list};
}
export function movieDuration(html){
  for(const [,json] of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    try{
      const m=JSON.parse(json);
      if(m['@type']!=='Movie')continue;
      if(Number(m.duration)>0)return Number(m.duration);
      const iso=/^PT(?:(\d+)H)?(?:(\d+)M)?$/i.exec(m.duration);
      if(iso)return Number(iso[1]||0)*60+Number(iso[2]||0);
    }catch{}
  }
  return 0;
}
export async function readMap(s,get){
  const m=await get('seatMap/'+encodeURIComponent(s.id));
  if(!m.seats?.length || m.seats.some(x=>!x.id||!(x.width>0)||!Number.isFinite(x.x)||!Number.isFinite(x.y)) ||
     (m.tmsId&&m.tmsId.toLowerCase()!==s.venue.toLowerCase()))throw Error('Unavailable');
  return {stamp:Date.now(),limit:m.maxTicketLimit,seats:m.seats.map(x=>({
    id:x.id,row:x.row,column:x.column,x:x.x,y:x.y,w:x.width,h:x.height,area:x.areaId,
    left:x.leftNeighbor,right:x.rightNeighbor,type:x.type,
    open:x.status==='A'&&x.type==='standard'&&!x.fanSeat,special:x.status==='A'&&(x.type!=='standard'||x.fanSeat)
  }))};
}

export {clean, Notice};
