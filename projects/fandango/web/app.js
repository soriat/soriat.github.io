import {inWindow,gracePeriod} from './time.js';
import {calendar} from './calendar.js';
import {readLink,shareState,newlyOpen,sameMap} from './state.js';
import {match,screenInfo,screenOrder,orderedRows,positionPenalty,defaultDepth} from './match.js';
const $=id=>document.getElementById(id);
const paths={
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 6v6l4 2',
 refresh:'M20 11A8 8 0 1 0 18 17 M20 4v7h-7',
 bell:'M18 9a6 6 0 1 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 21h4',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
 date:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4m8-4v4',
 venue:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 format:'M3 4h18v13H3zM8 21h8M12 17v4',
 down:'M6 9l6 6 6-6',plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 chair:'M5 10V7q0-4 4-4h6q4 0 4 4v3M6 19v2m12-2v2M7 15h10v-3a2.5 2.5 0 0 1 5 0v4q0 3-3 3H5q-3 0-3-3v-4a2.5 2.5 0 0 1 5 0Z',
 arrow:'M5 19 19 5M6 5h13v13',expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',x:'M6 6l12 12M18 6 6 18'
};
const icon=name=>'<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[name]+'"/></svg>';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const posterUrl=s=>String(s).startsWith('https://images.fandango.com/')?esc(s):'';
const pretty=d=>new Date(d+'T12:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
const hour=t=>new Date(t).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
function day(i=0){const d=new Date();d.setDate(d.getDate()+i);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
import {scan,lookup,getMap} from './scan.js';
const legend='<span><i class="pick"></i>Best pick</span><span><i class="avail"></i>Open</span><span><i class="access"></i>Wheelchair</span><span><i class="special"></i>Other special</span><span><i></i>Taken</span>';
$('legend').innerHTML=legend;
document.querySelectorAll('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon)));
$('refresh').title='Refresh all showtimes';
let p={adaptive:true,interval:5,mode:'movie',skip:0,windows:[],movies:[],until:'',movie:'237176',title:'Avengers: Doomsday (2026)',date:day(),zip:'95054',venues:['aadyn'],formats:[],no3d:true,gap:true,tickets:2,watch:0,
poster:'https://images.fandango.com/ImageRenderer/200/0/redesign/static/img/default_poster--dark-mode.png/0/images/masterrepository/Fandango/237176/AP_Payoff-DOOM_Vertical_KA-27x40_5077_FIN23_Mech17.jpg'};
let linked,invalidLink=false;
let landing=/^\/fandango\/?$/.test(location.pathname)&&!location.search&&!location.hash;
try{linked=await readLink(new URL(location.href),day(),lookup)}
catch{invalidLink=true}
if(linked){Object.assign(p,{screenSortAdded:true},linked);p.sort||='screen';}
else try{Object.assign(p,JSON.parse(localStorage.getItem('seatscout.prefs')||'{}'));if(p.date<day())p.date=day();p.watch=0}catch{}
if(!p.excluded)p.excluded=p.no3d?['3D']:[];
delete p.no3d;
if(p.until<p.date)p.until=p.date;
if(!p.path)p.path=p.movie==='237176'?'/avengers-doomsday-2026-237176/movie-overview':'/'+p.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'-'+p.movie+'/movie-overview';
let films=[],warning='',fetchingDay='';
let venues=[],formats=[],shows=[],busy=false,loading=true,only=!!linked?.only,last=0,next=0,error='',notice='',stream,active='',seen=new Set(),alerted=false;
if(!Number.isInteger(p.depth)||p.depth<40||p.depth>85)p.depth=defaultDepth;
if(!p.screenSortAdded){p.screenSortAdded=true;p.sort='screen'}
if(['screen','best','open','late','time'].includes(p.sort))$('sort').value=p.sort;
let target=linked?.show,selectedIds=linked?.seats,focusFilm=linked?.focus;
function syncLink(){
 if(landing)return;
 const url=shareState({...p,only,show:active||target,seats:selectedIds},day());
 if(location.pathname+location.search+location.hash!==url)history.replaceState(null,'',url);
}
function save(){
 syncLink();
 const {show,seats,focus,expanded:openFilms,only:matches,...prefs}=p;
 try{localStorage.setItem('seatscout.prefs',JSON.stringify({...prefs,watch:0}))}catch{}
}
window.addEventListener('hashchange',()=>location.reload());
function field(key,label,value,svg){
 return '<button id="'+key+'" class="field" title="'+esc(value)+'">'+icon(svg)+'<span><b>'+label+'</b>'+esc(value)+'</span>'+icon('down')+'</button>';
}
const byTheater=()=>p.mode==='theater';
const nowFilm=id=>films.find(m=>m.movie===id);
const duration=minutes=>minutes>0?[Math.floor(minutes/60)?Math.floor(minutes/60)+'h':'',minutes%60?minutes%60+'m':''].filter(Boolean).join(' '):'Runtime unavailable';
const timeText=t=>new Date('2000-01-01T'+t).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
const shortDate=d=>new Date(d+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});
const ranged=()=>p.until&&p.until!==p.date;
let counts=null;
const commonFormats=['IMAX','Premium Format','Dolby Cinema','Infinity Vision','Standard','PRIME at AMC','Cinemark XD','ScreenX','4DX','RPX','3D','D-Box'];
function quickFormats(){
 const host=$('quickFormats');
 const choices=[...new Set(['','IMAX',...commonFormats.filter(f=>formats.includes(f)),...p.formats])].filter(f=>!p.excluded.includes(f));
 const key=JSON.stringify([choices,p.formats,counts,p.excluded]);
 if(host.dataset.state===key)return;
 host.dataset.state=key;
 host.replaceChildren();
 for(const f of choices){
  const label=f||'All allowed',button=document.createElement('button');
  const on=f?p.formats.length===1&&p.formats[0]===f:!p.formats.length;
  const n=counts?.[f||'total']??0;
  button.setAttribute('aria-pressed',on);
  button.setAttribute('aria-label',f?'Only '+label:label);
  button.title=f?'Show only '+label+' screenings. Click again to clear.':'Remove format inclusions and keep your exclusions.';
  button.innerHTML=esc(label)+(counts?'<span>'+n+'</span>':'');
  if(counts&&!n)button.className='noneHere';
  button.onclick=()=>{
    const formats=f&&!on?[f]:[];
    if(!formats.length&&!p.formats.length)return;
    apply({formats,requireAll:false},true);
  };
  host.append(button);
 }
}
function screenHelp(){
 const measured=screenOrder(shows).measured;
 dialog('Screen size',
  '<p><b>Biggest screen</b> puts showtimes with matching seats first. '+(measured?'All current matches have a published IMAX width, so they’re sorted by feet.':'The current results use the number of seats in the widest row as an estimate of relative screen size.')+' Ties favor better seats.</p>'+
  '<p><b>Seats across</b> counts every mapped position in the widest row, including taken seats and skipped rows. Aisles, recliners and auditorium layouts vary, so a wider row doesn’t guarantee a wider screen.</p>'+
  '<p>Fandango’s seat previews don’t provide screen dimensions. For IMAX at AMC Mercado, Eastridge, Saratoga and Metreon, the app also shows historical widths from <a target="_blank" rel="noopener noreferrer" href="https://lfexaminer.com/theaters/">LF Examiner</a>. These figures may have changed. Mixed results use row counts so every room is compared in the same units.</p>');
}
$('widthInfo').onclick=screenHelp;
function widthBadge(s){
 const width=s.screen;
 if(!width?.across&&!width?.ft)return '';
 const text=width.ft?width.ft+' ft IMAX':width.across+' seats across';
 const tip=width.ft?'Historical IMAX width from LF Examiner. '+(width.across?width.across+' seats in the widest row.':''):'Screen size estimate based on the widest row, including occupied seats.';
 return '<button class="measure" title="'+esc(tip)+'" aria-label="'+esc(text)+'. How screen size is estimated">'+icon('format')+esc(text)+'</button>';
}
function featureLine(s){
 const labels=s.tags.filter(x=>x!==s.category&&!/^laser at/i.test(x));
 return labels.length?'<div class="features">'+labels.map(esc).join(' <span>+</span> ')+'</div>':'';
}


function controls(){
 quickFormats();
 const theater=byTheater(),selected=venues.filter(v=>p.venues.includes(v.id));
 const name=selected.length>1?selected.length+' theaters':selected[0]?.name||(p.venues[0]==='aadyn'?'AMC Mercado 20':'Choose theater');
 const movies=p.movies.length===0?'All movies':p.movies.length===1?nowFilm(p.movies[0])?.title||'1 movie':p.movies.length+' movies';
 const form=[p.formats.join(p.requireAll?' + ':', '),p.excluded.length?'No '+p.excluded.join(', '):''].filter(Boolean).join(' · ')||'All formats';
 const times=p.windows.length===0?'Any time':p.windows.length===1?p.windows[0].map(timeText).join(' – '):p.windows.length+' ranges';
 const datesText=ranged()?shortDate(p.date)+' – '+shortDate(p.until):pretty(p.date);
 const spacing=p.tickets===1?'Single seat':p.gap?'Up to 1 gap':'Together only';
 $('filters').innerHTML=field('date','Dates',datesText,'date')+field('time','Start time',times,'clock')+
  field('venue',theater?'Movies':'Theaters',theater?movies:name,theater?'format':'venue')+field('format','Formats',form,'format')+
  '<div class="step"><div><b>Tickets</b><div><button id="minus" aria-label="Remove ticket">'+icon('minus')+'</button><strong>'+p.tickets+'</strong><button id="plus" aria-label="Add ticket">'+icon('plus')+'</button></div></div></div>'+
  field('seating','Seating · '+p.depth+'% back',p.skip?'Skip '+p.skip+' front '+(p.skip===1?'row':'rows'):spacing,'chair');
 $('minus').disabled=p.tickets===1;$('plus').disabled=p.tickets===20;
 $('minus').onclick=()=>local({tickets:p.tickets-1});$('plus').onclick=()=>local({tickets:p.tickets+1});
 $('date').onclick=dates;$('time').onclick=timePicker;$('venue').onclick=theater?movieFilter:theaters;$('format').onclick=formatPicker;$('seating').onclick=seating;
 $('byMovie').setAttribute('aria-pressed',!theater);$('byTheater').setAttribute('aria-pressed',theater);
 $('eyebrow').textContent=theater?'FANDANGO   /   THEATER SCHEDULE':'FANDANGO   /   SEAT FINDER';
 $('title').innerHTML=esc(theater?p.theaterName||'Choose theater':p.title).replace(/ (\(\d{4}\))$/,' <span>$1</span>');
 $('runtime').innerHTML=theater?icon('venue')+esc(p.city||p.zip):icon('clock')+(loading&&!p.runtime?'Checking runtime…':duration(p.runtime));
 $('movie').innerHTML=icon('search')+(theater?'Change theater':'Change movie');
 $('poster').onerror=()=>{$('poster').hidden=true};
 $('poster').hidden=theater||!posterUrl(p.poster);
 if(!$('poster').hidden&&$('poster').src!==p.poster)$('poster').src=p.poster;
 $('watch').innerHTML=icon('bell')+(p.watch?'Watching · '+p.watch+'m':'Watch seats');
}
$('byMovie').onclick=()=>{if(byTheater())apply({mode:'movie'})};
$('byTheater').onclick=()=>{
 if(byTheater())return;
 const id=p.theater||p.venues[0]||venues[0]?.id;
 if(!id)return chooseTheater();
 const t=venues.find(v=>v.id===id);
 apply({mode:'theater',theater:id,theaterName:t?.name||p.theaterName||(id==='aadyn'?'AMC Mercado 20':''),city:t?.city||p.city});
};


let batch=0,completed=0,partial=false;
const withSeconds=t=>new Date(t).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',second:'2-digit'});
function tick(){
 $('now').textContent='Now '+hour(Date.now())+(last?' · Last check '+hour(last):'');
}
function status(){
 const done=completed;
 tick();
 $('sync').className=error?'bad':busy?'busy':'';
 $('sync').textContent=error?'Check incomplete':loading?fetchingDay?'Loading '+pretty(fetchingDay):'Loading showtimes':busy?(partial?'Starting soon · ':'')+'Checked '+done+' of '+batch:next?'Next check '+hour(next):'Up to date';
 $('refresh').disabled=busy;
 $('progress').innerHTML=busy?'<div style="width:'+Math.max(3,100*done/(batch||1))+'%"></div>':'';
 const msg=[error,notice||warning].filter(Boolean).join(' ');
 $('message').innerHTML=msg?esc(msg)+(error?'<button id="retry">Try again</button>':'<button id="dismiss">Dismiss</button>'):'';
 if($('retry'))$('retry').onclick=()=>run(true);
 if($('dismiss'))$('dismiss').onclick=()=>{notice=warning='';status()};
}
function draw(s,group=s.groups[0]){
 if(!s.map)return esc(s.problem||'Checking seats…');
 const seats=s.map.seats;
 const minX=Math.min(...seats.map(a=>a.x)),minY=Math.min(...seats.map(a=>a.y));
 const w=Math.max(...seats.map(a=>a.x+a.w))-minX,h=Math.max(...seats.map(a=>a.y+a.h))-minY;
 const scaleX=Math.min(310/w,21/Math.max(...seats.map(a=>a.w))),scaleY=182/h;
 const size=Math.min(...seats.map(a=>a.w))*scaleX;
 const height=Math.min(size,Math.min(...seats.map(a=>a.h))*scaleY*1.7,18);
 const codes=new Set(group?.ids);
 const f=n=>n.toFixed(2);
 let svg='<svg viewBox="0 0 340 234" role="img" aria-label="Seat map with screen at top"><path d="M52 21Q170 1 288 21" fill="none" stroke="#6a6e7a" stroke-width="2.5" stroke-linecap="round"/><text x="170" y="29" text-anchor="middle">SCREEN</text>';
 for(const a of seats){
   const x=170+(a.x+a.w/2-minX-w/2)*scaleX,y=43+(a.y+a.h/2-minY)*scaleY;
   const pick=codes.has(a.id),blocked=s.blocked?.has(a.row);
   const width=Math.min(size,a.w*scaleX)*.89,ht=Math.min(height,a.h*scaleY*1.7)*.88;
   const color=blocked?'#2b2d35':pick?'#ff704c':a.open?'#68debd':a.special?a.type==='wheelchair'?'#85acff':'#ae97df':'#454851';
   svg+='<rect class="seat" x="'+f(x-width/2)+'" y="'+f(y-ht/2)+'" rx="'+f(width*.21)+'" width="'+f(width)+'" height="'+f(ht)+'" fill="'+color+'" '+(nowOpen(s)&&s.fresh.has(a.id)?'stroke="#ffde63" stroke-width="2"':pick?'stroke="#ffd1c5" stroke-width="1"':'')+'><title>'+esc(a.id)+' · '+(blocked?'Excluded front row':a.open?'Open':a.special?esc(a.type)+' space':'Taken')+'</title></rect>';
   if(a.type==='wheelchair'){
     const scale=Math.min(width,ht)/22;
     svg+='<g aria-label="Wheelchair space" pointer-events="none" transform="translate('+f(x)+' '+f(y)+') scale('+scale+')" fill="none" stroke="'+(a.special&&!blocked?'#13274b':'#acb1bb')+'" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="-3" cy="-7" r="2" fill="currentColor"/><path d="M-3 -3L-2 2H4L7 8L9 7M-3 -1H3M-6 0A5 5 0 1 0 1 6"/></g>';
   }
 }
 return svg+'</svg>';
}
function tickets(s,primary){
 if(!s.url||['Sold out','Sales closed'].includes(s.problem)||!inWindow(s.start))return '';
 return '<a data-show="'+esc(s.id)+'" href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer" class="'+(primary?'hot':'')+'">'+(primary?'Buy tickets':'Fandango')+icon('arrow')+'</a>';
}
function card(s){
 const g=s.groups[0],label=g?(p.tickets===1?'Best seat':g.gap?'1 seat between':'Together'):s.problem||(!s.map?'Checking seats…':'No matching seats');
 const meta=(ranged()||s.date!==p.date?'<b>'+pretty(s.date)+'</b> · ':'')+(!byTheater()&&p.venues.length>1?esc(s.theater)+' · ':'')+(s.map?'<strong>'+s.open+' open</strong> · '+s.groups.length+' '+(s.groups.length===1?'match':'matches'):esc(s.problem||'Checking seats…'));
 const el=document.createElement('article');el.className='card';
 el.innerHTML='<div class="cardtop"><div class="row"><span class="time">'+esc(s.time).replace(/ (AM|PM)$/,' <small>$1</small>')+'</span><span title="'+esc(s.amenities)+'" class="tag '+(s.three?'three':/standard/i.test(s.category)?'':'premium')+'">'+esc(s.category)+'</span></div><button class="expand" aria-label="Expand seat map for '+esc(s.time)+'">'+icon('expand')+'</button></div>'+
 featureLine(s)+(s.map?'<div class="mapStamp">Checked <time>'+withSeconds(s.map.stamp)+'</time>'+(nowOpen(s)?'<strong>'+s.fresh.size+' new · gold outline</strong>':'')+'</div>':'')+'<div class="meta">'+meta+widthBadge(s)+'</div><button class="map" aria-label="View seats at '+esc(s.time)+'">'+draw(s)+'</button><div class="bottom"><div>'+(g?'<small>'+label+'</small><b>'+esc(g.ids.join(', '))+'</b>':'<span class="muted">'+esc(label)+'</span>')+'</div>'+tickets(s,!!g)+'</div>';
 el.querySelectorAll('.map,.expand').forEach(b=>{b.disabled=!s.map;b.onclick=()=>detail(s)});
 const badge=el.querySelector('.measure');if(badge)badge.onclick=screenHelp;
 return el;
}
// Recheck only the selected show. Hover and keyboard focus give the request a head start.
const verifying=new Map();
function verify(s){
 if(!verifying.has(s.id)){
   const check=getMap(s,stream.signal).then(map=>{
     if(shows.includes(s)&&updateMap(s,map))paint();
     return map;
   }).catch(()=>null).finally(()=>verifying.delete(s.id));
   verifying.set(s.id,check);
 }
 return verifying.get(s.id);
}
function choice(link,s){
 const index=link.closest('dialog')?Number($('group')?.value||0):0;
 return s.groups[index]?.ids||[];
}
for(const type of ['pointerover','focusin','pointerdown'])document.addEventListener(type,e=>{
 const link=e.target.closest('a[data-show].hot');if(!link)return;
 const s=shows.find(item=>item.id===link.dataset.show);
 if(s?.map&&Date.now()-s.map.stamp>8000)verify(s);
});
document.addEventListener('click',async e=>{
 const link=e.target.closest('a[data-show].hot');
 if(!link||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 const s=shows.find(item=>item.id===link.dataset.show);
 if(!s?.map||!inWindow(s.start)){e.preventDefault();return}
 if(Date.now()-s.map.stamp<=8000)return;
 e.preventDefault();
 const ids=choice(link,s);
 const tab=window.open('about:blank','_blank');
 if(tab){tab.opener=null;tab.document.title='Checking seats';tab.document.body.textContent='Checking your seats on the latest preview…'}
 const map=await Promise.race([verify(s),new Promise(resolve=>setTimeout(()=>resolve(null),1800))]);
 if(map&&!ids.every(id=>map.seats.some(a=>a.id===id&&a.open))){
   tab?.close();notice='Availability changed. Choose another group before buying.';status();
   if(shows.includes(s)){detail(s);$('big').insertAdjacentHTML('beforebegin','<p class="bad">'+esc(notice)+'</p>')}
   return;
 }
 if(!inWindow(s.start)){tab?.close();return}
 if(tab)tab.location.replace(link.href);else location.assign(link.href);
});
const expanded=new Set(linked?.expanded);
function filmElements(sorted){
 const result=[],groups=new Map();
 for(const s of sorted){
  if(!groups.has(s.movie))groups.set(s.movie,[]);
  groups.get(s.movie).push(s);
 }
 for(const m of films){
  const items=groups.get(m.movie);
  if(!items)continue;
  const all=expanded.has(m.movie);
  if(!m.header){
   const section=document.createElement('div');
   section.className='filmHead';section.id='film-'+m.movie;
   section.innerHTML=(posterUrl(m.poster)?'<img src="'+posterUrl(m.poster)+'" alt="">':'')+
    '<div class="filmName"><h3>'+esc(m.title)+'</h3><div class="filmFacts"><strong>'+icon('clock')+duration(m.runtime)+'</strong><span></span></div></div>'+
    '<button class="more"></button>';
   section.querySelector('button').onclick=()=>{
    if(expanded.has(m.movie))expanded.delete(m.movie);else expanded.add(m.movie);syncLink();
    paint();
   };
   m.header=section;
  }
  const button=m.header.querySelector('button');
  button.hidden=items.length<=4;
  button.textContent=all?'Show fewer':'Show all '+items.length;
  button.setAttribute('aria-expanded',all);
  m.header.querySelector('.filmFacts span').textContent=(m.rating?m.rating+' · ':'')+items.length+(items.length===1?' showtime':' showtimes');
  result.push(m.header);
  for(const s of all?items:items.slice(0,4))result.push(s.el??(s.el=card(s)));
 }
 return result;
}
function poster(m){
 const url=posterUrl(m.poster);
 return url?'<img loading="lazy" src="'+url+'" alt="">':'<i class="noPoster">'+icon('format')+'</i>';
}
function filmFacts(m){return [m.rating,duration(m.runtime),m.n+(m.n===1?' showtime':' showtimes')].filter(Boolean).join(' · ')}
function jumpMenu(){
 const ids=new Set(shows.map(s=>s.movie)),list=films.filter(m=>ids.has(m.movie));
 if(!byTheater()||list.length<2){$('jump').replaceChildren();return}
 $('jump').innerHTML='<button id="jumpMovie">'+icon('format')+'Jump to movie · '+list.length+icon('down')+'</button>';
 $('jumpMovie').onclick=()=>{
   dialog('Jump to movie','<input type="search" id="filmSearch" placeholder="Search the schedule" aria-label="Search the schedule"><div class="list filmList" id="jumpList">'+list.map(m=>'<button data-film="'+esc(m.movie)+'">'+poster(m)+'<div>'+esc(m.title)+'<span class="muted">'+esc(filmFacts(m))+'</span></div></button>').join('')+'</div>');
   $('filmSearch').oninput=()=>{for(const b of $('jumpList').children)b.hidden=!b.textContent.toLowerCase().includes($('filmSearch').value.toLowerCase())};
   for(const b of $('jumpList').children)b.onclick=()=>{
     const id=b.dataset.film;
     $('dialog').close();
     if(!$('film-'+id)&&only){only=false;paint()}
     focusFilm=id;syncLink();$('film-'+id)?.scrollIntoView({block:'start'});
   };
 };
}
function paint(){
 const valid=shows.filter(s=>inWindow(s.start)),hits=valid.filter(s=>s.groups.length);
 $('all').textContent='All '+valid.length;$('only').innerHTML='Matches <span>'+hits.length+'</span>';
 $('all').setAttribute('aria-pressed',!only);$('only').setAttribute('aria-pressed',only);
 const sorted=only?hits:valid;
 const score=s=>s.groups[0]?.score??100;
 sorted.sort($('sort').value==='screen'?screenOrder(sorted).compare:(a,b)=>({best:score(a)-score(b),open:b.open-a.open,late:b.start-a.start}[$('sort').value]||a.start-b.start));
 const grid=$('grid');
 if(!sorted.length){
  const absent=!byTheater()&&!venues.some(v=>p.venues.includes(v.id));
  const noFormat=!loading&&!only&&p.formats.length===1&&!error&&(counts?.[p.formats[0]]??0)===0;
  const title=noFormat?'No '+p.formats[0]+' showtimes for this search':loading?'Finding showtimes…':error?'Search incomplete':only&&busy?'Looking for matching seats…':only?'No matches yet':absent&&venues.length?'Choose a nearby theater':'No showtimes found';
  const hint=noFormat?'Try another day, theater or movie, or select All allowed to keep only your exclusions.':loading?'Fetching Fandango listings for '+p.zip:only?'Try a smaller group or allow one seat between you.':'Try a different theater, format or date.';
  grid.innerHTML='<div class="empty"><h2>'+esc(title)+'</h2><p>'+esc(hint)+'</p>'+(loading?'':only?'<button id="reset">Show all times</button>':'<button id="choose">Choose theater</button>')+'</div>';
  if($('choose'))$('choose').onclick=byTheater()?chooseTheater:theaters;if($('reset'))$('reset').onclick=$('all').onclick;
 }else{
  const elements=byTheater()?filmElements(sorted):sorted.map(s=>s.el??(s.el=card(s)));
  const wanted=new Set(elements);
  for(const child of [...grid.children])if(!wanted.has(child))child.remove();
  elements.forEach((el,i)=>{if(grid.children[i]!==el)grid.insertBefore(el,grid.children[i]||null)});
 }
 status();
}
function compute(s){
  s.el=null;s.screen=screenInfo(s);s.groups=s.map?match(s.map,p.tickets,p.gap,p.depth,p.skip):[];
 s.blocked=new Set(p.skip&&s.map?orderedRows(s.map.seats).slice(0,p.skip).map(r=>r.row[0].row):[]);
 s.open=s.map?.seats.filter(a=>a.open&&!s.blocked.has(a.row)).length||0;
 checkAlert(s);
}
function checkAlert(s){
 if(!p.watch||!s.map||!inWindow(s.start))return;
 if(!s.groups.length){seen.delete(s.id);return}
 if(seen.has(s.id))return;
 seen.add(s.id);
 if(alerted)return;
 alerted=true;
 const msg=(byTheater()?s.title+' · ':'')+s.theater+' · '+pretty(s.date)+' · '+s.time+' · '+s.format+' · '+s.groups[0].ids.join(', ');
 notice='Seats found! '+msg;document.title='Seats found · SeatScout';
 if(window.Notification?.permission==='granted'){
   const opts={body:msg,tag:'seatscout',icon:'/fandango/logo.svg',data:{id:s.id}};
   Promise.resolve(navigator.serviceWorker?.getRegistration('/fandango/')).then(reg=>{
    if(reg?.active)return reg.showNotification(s.title,opts);
    const n=new Notification(s.title,opts);n.onclick=()=>{window.focus();detail(s)};
   }).catch(()=>{notice+=' · Could not send a desktop notification.';status()});
 }
}
function local(change){
 landing=false;
 if(change.tickets!==undefined || (change.skip!==undefined&&change.skip!==p.skip) || (change.gap!==undefined&&change.gap!==p.gap)){
  seen.clear();alerted=false;notice='';
 }
 Object.assign(p,change);
 shows.forEach(compute);controls();paint();save();
}
function apply(change,quick=false){
 if(!('watch' in change))landing=false;
 $('dialog').close();focusFilm=target=selectedIds='';
 Object.assign(p,change);seen.clear();notice='';run('watch' in change,quick);
}
let focusPending=!!focusFilm;
const nowOpen=(s)=>s.fresh?.size&&s.newUntil>Date.now()?s.fresh.size:0;
function updateMap(s,map){
 if(s.map?.stamp>map.stamp)return false;
 const same=sameMap(s.map,map)&&!s.problem;
 const opened=newlyOpen(s.map,map);
 if(opened.size){s.fresh=opened;s.newUntil=Date.now()+120000}
 else if(!same||s.newUntil<Date.now())s.fresh=new Set();
 s.map=map;s.problem='';
 if(!same){compute(s)}
 else checkAlert(s);
 if(same&&s.el){
   const time=s.el.querySelector('time');if(time)time.textContent=withSeconds(map.stamp);
 }
 if(active===s.id&&$('dialog').open){
   if(!same)detail(s);
   else if($('mapTime'))$('mapTime').textContent=withSeconds(map.stamp);
 }
 if(target&&s.id.startsWith(target)&&!$('dialog').open){target='';detail(s)}
 return !same;
}
function processEvent(e){
 if(e.type==='batch'){batch=e.total;completed=0;loading=false;status();return}
 if(e.type==='progress'){fetchingDay=e.date;status();return}
 if(e.type==='start'){
  fetchingDay=warning='';
  busy=true;loading=!e.partial;partial=e.partial;completed=batch=0;error='';next=0;alerted=false;status();return;
 }
 if(e.type==='catalog'){
  if(e.theater){p.theaterName=e.theater.name;p.city=e.theater.city;films=(e.movies||[]).map(m=>{const old=films.find(x=>x.movie===m.movie);if(old&&old.title===m.title&&old.runtime===m.runtime)m.header=old.header;return m})}
  else {venues=e.venues;p.venues=e.selected;p.runtime=e.runtime||p.runtime||0}
  warning=e.skipped?.length?'Missing schedules for '+e.skipped.map(pretty).join(', '):'';
  counts=e.counts;formats=e.formats;
  const old=new Map(shows.map(s=>[s.id,s]));
  shows=e.shows.map(item=>{
   const prev=old.get(item.id);
   if(prev?.map&&!item.problem){
    if(prev.url!==item.url||prev.format!==item.format)prev.el=null;
    Object.assign(prev,item);return prev;
   }
   return {...item,groups:[],open:0,screen:screenInfo(item)};
  });
  jumpMenu();loading=false;controls();save();
  if(active&&$('dialog').open&&!shows.some(s=>s.id===active&&s.map))$('dialog').close();
 }else if(e.type==='map'){
  completed++;
  const s=shows.find(s=>s.id===e.id);
  if(s&&e.map){
    if(!updateMap(s,e.map)){status();return}
  }else if(s){
    s.problem=e.problem;s.map=null;s.fresh=null;compute(s);
    if(s.id===active)$('dialog').close();
  }
 }else if(e.type==='error'){
  if(active)$('dialog').close();
  error=e.message;
  if(loading&&shows.length)warning='Showing earlier previews.';
  for(const s of shows)if(!s.map&&!s.problem){s.problem='Map unavailable';s.el=null}
 }else if(e.type==='end'){
  busy=loading=false;if(!error)last=Date.now();next=e.next;
  if(target&&!error){target=selectedIds='';warning='The shared showing no longer has a seat map.';syncLink()}
 }
 paint();
 if(focusPending&&focusFilm&&$('film-'+focusFilm)){focusPending=false;$('film-'+focusFilm).scrollIntoView({block:'start'})}
}
async function run(fresh,quick=false){
 stream?.abort();
 const ctrl=stream=new AbortController();
 if(quick){
  if(p.formats.length)shows=shows.filter(s=>s.tags.includes(p.formats[0]));
 }else if(!fresh){shows=[];counts=null}
 error=warning=fetchingDay='';busy=loading=true;next=0;if(!fresh)$('jump').replaceChildren();
 controls();paint();save();
 try{
  await scan(structuredClone({...p,fresh}),e=>{if(!ctrl.signal.aborted&&e.type!=='ping')processEvent(e)},ctrl.signal);
 }catch{
  if(ctrl.signal.aborted)return;
  busy=loading=false;next=0;
  error='Seat check interrupted. '+(p.watch?'Reconnecting in 30 seconds.':'Please refresh.');
  status();if(p.watch)setTimeout(()=>{if(stream===ctrl)run(true)},30000);
 }
}
function dialog(title,body,wide=false){
 const d=$('dialog');d.className=wide?'wide':'';
 $('inside').innerHTML='<div class="dialoghead"><h2>'+esc(title)+'</h2><button aria-label="Close" class="x" id="close">'+icon('x')+'</button></div>'+body;
 $('close').onclick=()=>d.close();d.showModal();
}
$('dialog').onclick=e=>{if(e.target===$('dialog'))$('dialog').close()};
$('dialog').onclose=()=>{if(!$('dialog').open&&active){active=selectedIds='';syncLink()}};
function detail(s){
 if(!s?.map)return;
 landing=false;active=s.id;
 dialog(s.time+' · '+(s.category===s.format?s.format:s.category+' · '+s.format),'<div class="meta">'+esc(s.title)+' · '+esc(s.theater)+' · '+pretty(s.date)+' · Checked <time id="mapTime">'+withSeconds(s.map.stamp)+'</time>'+'</div><div class="widthNote">'+(s.screen.ft?'Historical IMAX width '+s.screen.ft+' ft · ':'')+'Widest row · '+s.screen.across+' seats across</div><div class="map" id="big"></div><div class="legend">'+legend.replace('Best pick','Selected')+'</div><div class="pair">'+
 (s.groups.length?'<select id="group" aria-label="Matching seats">'+s.groups.map((g,i)=>'<option value="'+i+'">'+esc(g.ids.join(', '))+' · Row '+g.row+' of '+g.rows+(g.gap?' · 1 gap':p.tickets>1?' · Together':'')+'</option>').join('')+'</select>':'No matching seats')+
 tickets(s,s.groups.length)+'</div><p>'+esc(s.amenities)+'</p><p>Gold outlines mark newly open seats for two minutes. Older previews get a quick recheck when you buy. Only checkout confirms availability. Verify the seat numbers there.</p>',true);
 if($('group')&&selectedIds){
   const index=s.groups.findIndex(g=>g.ids.join(',')===selectedIds);
   if(index>=0)$('group').value=index;
   else $('big').insertAdjacentHTML('beforebegin','<p class="bad">The selected seats are no longer available together. Review the updated map.</p>');
 }
 function update(){const g=s.groups[+$('group')?.value||0];selectedIds=g?.ids.join(',');syncLink();$('big').innerHTML=draw(s,g)}
 if($('group'))$('group').onchange=update;update();
}
const submit=label=>'<button id="submit" class="hot fill">'+label+'</button>';
const option=(id,label,on,desc='')=>'<label class="option"><input type="checkbox" value="'+esc(id)+'" '+(on?'checked':'')+'><div>'+esc(label)+(desc?'<span class="muted">'+esc(desc)+'</span>':'')+'</div></label>';
const checked=()=>Array.from(document.querySelectorAll('#items input:checked'),n=>n.value);
function dates(){calendar({$,p,day,pretty,dialog,submit,apply})}
function timePicker(){
 dialog('Show start times','<p>Use the theater’s local time. A show can start in any of the ranges you add. Shows stay visible for 30 minutes after their start time. Fandango may stop selling tickets earlier.</p>'+
 '<div id="windows"></div><button class="fill" id="addWindow">'+icon('plus')+'Add time range</button>'+
 '<div class="quick"><button id="allDay">Any time</button><button id="eve">Evenings</button><button id="matinee">Before 5 PM</button></div>'+
 '<p id="windowTip"></p>'+submit('Apply times'));
 const todayOnly=p.date===day()&&!ranged();
 const floor=()=>{
   const show=shows.find(s=>s.date===day()&&s.clock);
   if(!show){const d=new Date(Date.now()-gracePeriod);return d.getDate()===new Date().getDate()?d.toTimeString().slice(0,5):'00:00'}
   const local=Date.parse(show.date+'T'+show.clock+':00Z')+Date.now()-show.start;
   const earliest=new Date(local-gracePeriod).toISOString();
   return earliest.slice(0,10)<show.date?'00:00':earliest.slice(11,16);
 };
 const inputs=()=>[...$('windows').querySelectorAll('.slot')].map(el=>Array.from(el.querySelectorAll('input'),n=>n.value));
 const hint=()=>{
  const w=inputs();
  $('windowTip').textContent=!w.length?'All start times are included.':w.some(([a,b])=>b<a)?'A range crossing midnight includes late and early shows on each selected date.':'';
 };
 const add=(a='17:00',b='22:00')=>{
  const el=document.createElement('div');el.className='slot rangeFields';
  el.innerHTML='<label>From<input type="time" required value="'+a+'"></label><label>Through<input type="time" required value="'+b+'"></label><button aria-label="Remove range" class="x">'+icon('x')+'</button>';
  el.querySelector('button').onclick=()=>{el.remove();hint()};
  el.oninput=hint;$('windows').append(el);hint();
 };
 p.windows.forEach(w=>add(...w));hint();
 $('addWindow').onclick=()=>add();
 $('allDay').onclick=()=>{$('windows').replaceChildren();hint()};
 $('eve').onclick=()=>{$('windows').replaceChildren();add('17:00','23:59')};
 $('matinee').disabled=todayOnly&&floor()>='17:00';
 $('matinee').onclick=()=>{$('windows').replaceChildren();add(todayOnly?floor():'00:00','16:59')};
 $('submit').onclick=()=>{
   if(![...$('windows').querySelectorAll('input')].every(el=>el.reportValidity()))return;
   if(todayOnly&&inputs().some(([a,b])=>a<=b&&b<floor())){
     $('windowTip').textContent='That time range has passed today. Choose a later end time.';return;
   }
   apply({windows:inputs()});
 };
}
function theaters(){
 dialog('Choose theaters','<form class="pair" id="zipform"><input id="zip" aria-label="ZIP code" pattern="[0-9]{5}" maxlength="5" required inputmode="numeric" value="'+esc(p.zip)+'"><button>Find nearby</button></form><p>Choose up to eight theaters showing this movie, or browse a theater’s full schedule.</p><input id="filter" placeholder="Search all theaters by name or city" aria-label="Filter theaters"><div class="list" id="items">'+
 (venues.map(v=>option(v.id,v.name,p.venues.includes(v.id),[v.city,v.distance==null?'Outside search area':v.distance+' mi',...(v.imax?['IMAX']:[]),v.n+(v.n===1?' showtime':' showtimes')].join(' · '))).join('')||'<p>No theaters listed for this movie and date.</p>')+'</div><div id="hint" class="muted"></div><button id="browseAll">Browse by theater</button>'+submit('Apply theaters'));
 $('zipform').onsubmit=e=>{e.preventDefault();venues=[];formats=[];apply({zip:$('zip').value,venues:[],theater:'',movies:[]})};
 $('browseAll').onclick=chooseTheater;
 searchBeyond($('filter'),$('hint'),results=>{
  for(const el of $('items').children)el.hidden=!el.textContent.toLowerCase().includes($('filter').value.trim().toLowerCase());
  for(const v of results){
    const known=Array.from($('items').querySelectorAll('input')).find(e=>e.value===v.id);
    if(known){known.closest('label').hidden=false;continue}
    $('items').insertAdjacentHTML('beforeend',option(v.id,v.name,false,v.city+' · Check schedule on apply'));
  }
  if(!$('items').querySelector('label:not([hidden])'))$('hint').textContent='No matching theaters.';
 });
 $('submit').onclick=()=>{if($('zip').value!==p.zip)return $('zipform').requestSubmit();const ids=checked();if(!ids.length||ids.length>8){$('hint').textContent='Select one to eight theaters.';return}apply({venues:ids,theater:ids[0],movies:[]})};
}
function chooseTheater(){
 const starting=$('zip')?.value||p.zip;
 dialog('Browse by theater','<form class="pair" id="nearForm"><input required pattern="[0-9]{5}" aria-label="ZIP code" id="nearZip" value="'+esc(starting)+'" inputmode="numeric" maxlength="5"><button>Find nearby</button></form>'+
 '<input id="findVenue" type="search" aria-label="Filter theaters" placeholder="Search all theaters by name or city"><div id="nearList" class="list"></div><div id="nearStatus" class="muted"></div><button id="moreVenues" class="fill" hidden>Load more theaters</button>');
 const host=$('nearList'),query=$('findVenue'),zip=$('nearZip'),more=$('moreVenues');
 let page=0,items=[],remote=[],key='',seq=0;
 function draw(){
  const q=query.value.trim().toLowerCase();
  const results=new Map(items.filter(v=>(v.name+' '+v.city).toLowerCase().includes(q)).map(v=>[v.id,v]));
  for(const v of remote)results.set(v.id,{...results.get(v.id),...v});
  host.replaceChildren();
  for(const v of results.values()){
   const btn=document.createElement('button');
   const info=[v.city,v.state,v.distance==null?v.address:v.distance+' mi'].filter(Boolean).join(' · ');
   btn.innerHTML=icon('venue')+'<div>'+esc(v.name)+'<span class="muted">'+esc(info)+'</span></div>';
   btn.onclick=()=>{
    films=[];venues=[];apply({mode:'theater',theater:v.id,theaterName:v.name,city:v.city,zip:key,venues:[v.id],movies:[]});
   };
   host.append(btn);
  }
  $('nearStatus').textContent=results.size?results.size+' theaters'+(q?' found':' near '+key):'No theaters found. Try another name or city.';
 }
 async function load(reset){
  const n=++seq;
  if(reset){key=zip.value;page=0;items=[];host.replaceChildren()}
  more.hidden=true;$('nearStatus').textContent='Loading theaters…';
  try{
   for(let i=0;i<5;i++){
    const data=await lookup('nearby',{zip:key,date:p.date,page:page+1});
    if(host!==$('nearList')||n!==seq||!$('dialog').open)return;
    page++;items.push(...data.venues);draw();
    if(!data.more)return;
    if(i===4){more.hidden=false;return}
    await new Promise(r=>setTimeout(r,220));
    if(host!==$('nearList')||n!==seq||!$('dialog').open)return;
   }
  }catch{if(host===$('nearList')&&n===seq)$('nearStatus').textContent='Could not load more theaters. Check the ZIP and try again.'}
 }
 searchBeyond(query,$('nearStatus'),list=>{remote=list;draw()});
 more.onclick=()=>load(false);
 $('nearForm').onsubmit=e=>{e.preventDefault();load(true)};load(true);
}
function searchBeyond(input,hint,render){
 let timer,version=0;
 input.oninput=()=>{
   const q=input.value.trim(),n=++version;
   clearTimeout(timer);hint.textContent='';render([]);
   if(q.length<2)return;
   hint.textContent='Searching all theaters…';
   timer=setTimeout(async()=>{
    try{
      const results=await lookup('theaters',{q});
      if(n!==version||!input.isConnected)return;
      hint.textContent='';render(results);
    }catch{if(input.isConnected&&n===version)hint.textContent='Showing nearby results only.'}
   },260);
 };
}
function movieFilter(){
 dialog('Movies at '+p.theaterName,'<p>Choose movies from this theater’s schedule. Leave all unchecked to see every title.</p><input id="filmSearch" type="search" aria-label="Filter movies" placeholder="Filter by title"><div class="list" id="items">'+
 (films.map(m=>option(m.movie,m.title,p.movies.includes(m.movie),filmFacts(m)).replace('<div>',poster(m)+'<div>')).join('')||'<p>No movies listed for these dates.</p>')+'</div><button id="allFilms">All movies</button>'+submit('Apply movies'));
 $('filmSearch').oninput=()=>{for(const el of $('items').children)el.style.display=el.textContent.toLowerCase().includes($('filmSearch').value.toLowerCase())?'':'none'};
 $('allFilms').onclick=()=>apply({movies:[]});
 $('submit').onclick=()=>apply({movies:checked()});
}
function formatPicker(){
 const names=[...new Set(['IMAX','Premium Format','Dolby Cinema','Infinity Vision','3D','D-Box',...formats,...p.formats,...p.excluded])];
 dialog('Formats','<p>A screening can have several labels. Exclusions always win.</p><label class="option combine"><input id="requireAll" type="checkbox" '+(p.requireAll?'checked':'')+'>Require every included format</label><p class="prefHint">For example, include Dolby Cinema and Infinity Vision together. Unchecked matches either.</p>'+
  '<div id="formats" class="list">'+names.map((name,i)=>'<div class="formatRow"><b>'+esc(name)+'</b><div class="tabs" role="group" aria-label="'+esc(name)+'">'+['Any','Include','Exclude'].map((label,k)=>'<button data-id="'+i+'" data-value="'+k+'" aria-label="'+label+' '+esc(name)+'">'+label+'</button>').join('')+'</div></div>').join('')+'</div>'+
  '<button id="clear">Clear selections</button>'+submit('Apply formats'));
 const values=names.map(x=>p.excluded.includes(x)?2:p.formats.includes(x)?1:0);
 const buttons=$('formats').querySelectorAll('button');
 const sync=()=>buttons.forEach(b=>b.setAttribute('aria-pressed',values[b.dataset.id]===+b.dataset.value));
 buttons.forEach(b=>b.onclick=()=>{values[b.dataset.id]=Number(b.dataset.value);sync()});sync();
 $('clear').onclick=()=>{values.fill(0);sync()};
 $('submit').onclick=()=>apply({requireAll:$('requireAll').checked,formats:names.filter((_,i)=>values[i]===1),excluded:names.filter((_,i)=>values[i]===2)});
}


function seating(){
 dialog('Seat preferences',
  '<div class="pair"><label for="depth"><b>Ideal row</b></label><output id="depthValue" for="depth"></output></div>'+
  '<div class="preview"><svg id="heat" viewBox="0 0 280 164" role="img" aria-label="Example theater. Brighter seats rank higher."></svg>'+
  '<span class="muted">Brighter seats rank higher</span></div>'+
  '<input type="range" id="depth" min="40" max="85" step="1" value="'+p.depth+'">'+
  '<div class="ends muted"><span>Closer to screen</span><button id="resetDepth">Reset to '+defaultDepth+'%</button><span>Farther back</span></div>'+
  '<div class="pair skipInput"><label for="skip"><b>Skip front rows</b><span class="muted">Count from the screen. Enter 0 to allow all.</span></label><input type="number" id="skip" min="0" step="1" required value="'+p.skip+'"></div>'+
  '<label class="option"><input id="gap" type="checkbox" '+(p.gap?'checked':'')+'>Allow one seat between group members</label>'+
  '<p class="prefHint">Seats together always come first. Only standard seats in the same row qualify.</p>'+
  submit('Apply preferences'));
 const slider=$('depth');
 function preview(){
  const depth=Number(slider.value);
  $('depthValue').textContent=depth+'% back';
  slider.setAttribute('aria-valuetext',depth+' percent back from the screen');
  let svg='<path d="M31 11Q140 -5 249 11" fill="none" stroke="#737682" stroke-width="2"/><text x="140" y="19" text-anchor="middle">SCREEN</text>';
  for(let i=0;i<13;i++)for(let j=0;j<21;j++){
   const cost=positionPenalty((j+.5)/21,i/12,depth);
   const alpha=i<Number($('skip').value)?0:Math.exp(-4*cost);
   const x=18+j*11.8+(j>=4?5:0)+(j>=17?5:0);
   const y=26+i*10.4;
   svg+='<rect x="'+x+'" y="'+y+'" width="8" height="7" rx="2" fill="'+(i<Number($('skip').value)?'#202127':'#393c45')+'"/>'+
    '<rect x="'+x+'" y="'+y+'" width="8" height="7" rx="2" fill="#ff744f" opacity="'+alpha.toFixed(3)+'"/>';
  }
  $('heat').innerHTML=svg;
 }
 slider.oninput=preview;$('skip').oninput=preview;preview();
 $('resetDepth').onclick=()=>{slider.value=defaultDepth;preview()};
 $('submit').onclick=()=>{
  if(!$('skip').reportValidity())return;
  const skip=Number($('skip').value),depth=Number(slider.value),gap=$('gap').checked;
  $('dialog').close();
  if(depth!==p.depth&&$('sort').value!=='screen')$('sort').value='best';
  local({skip,depth,gap,sort:$('sort').value});
 };
}
$('movie').onclick=()=>{
 if(byTheater())return chooseTheater();
 dialog('Find a movie','<input id="query" type="search" maxlength="100" placeholder="Search Fandango by title" aria-label="Movie title"><div class="list" id="movies"></div>');
 const input=$('query');input.focus();let timer,seq=0;
 input.oninput=()=>{
  clearTimeout(timer);const q=input.value.trim(),n=++seq;
  $('movies').textContent=q?'Searching…':'';if(!q)return;
  timer=setTimeout(async()=>{
   try{
    const movies=await lookup('movies',{q});
    if(n!==seq||input!==$('query'))return;
    $('movies').innerHTML=movies.map((m,i)=>'<button data-i="'+i+'">'+(posterUrl(m.poster)?'<img src="'+posterUrl(m.poster)+'" alt="">':'')+'<div>'+esc(m.title)+'<span class="muted">'+esc(m.starring)+'</span></div></button>').join('')||'<p>No titles found.</p>';
    $('movies').querySelectorAll('button').forEach(b=>b.onclick=()=>{const m=movies[b.dataset.i];venues=[];formats=[];apply({movie:m.movie,title:m.title,poster:m.poster,runtime:0,path:m.path})});
   }catch{if(input===$('query'))$('movies').textContent='Movie search unavailable. Try again.'}
  },320);
 };
};
$('watch').onclick=()=>{
 dialog('Watch seats','<p>Check these filters while this tab is open. You can switch tabs or minimize the browser. Keep your device awake.</p>'+
 '<select id="interval" aria-label="Check interval">'+[2,5,10,15,30].map(i=>'<option value="'+i+'" '+((p.watch||p.interval||5)===i?'selected':'')+'>Every '+i+' minutes</option>').join('')+'</select>'+
 '<label class="option"><input type="checkbox" id="adaptive" '+(p.adaptive?'checked':'')+'><div>Check upcoming shows every minute<span class="muted">Only within an hour of showtime. Other shows use the interval above.</span></div></label>'+
 '<p>You’ll get one alert for the first match, then another when a new showtime qualifies. Closing or reloading this tab stops the watch.</p>'+
 submit(p.watch?'Update watch':'Start watching')+(p.watch?'<button id="stop" class="fill">Stop watching</button>':''));
 $('submit').onclick=async()=>{
  const watch=+$('interval').value;
  let granted=false;
  try{granted=(await Notification.requestPermission())==='granted'}catch{}
  if(!$('interval'))return;
  apply({watch,interval:watch,adaptive:$('adaptive').checked});
  if(!granted)notice='Desktop notifications are off. Matches will appear in this tab. Allow notifications in your browser for desktop alerts.';
  status();
 };
 if($('stop'))$('stop').onclick=()=>{apply({watch:0});document.title='SeatScout · Find movie seats'};
};
$('help').onclick=()=>dialog('How SeatScout works','<p>Browse by movie or by theater. Tap a format chip to see only those showtimes. Tap again to clear it. The counts overlap because one showing can support multiple formats. Choose one day or a date range and add start times in the theater’s local time. Exclusions always override included formats. SeatScout reads Fandango’s public previews one at a time. Filters may reuse maps for up to 90 seconds. Share copies your filters and selected showing. A shared link never turns on alerts. Refresh requests new maps.</p><p>Orange seats are the suggested group. Skipped front rows appear dimmed and never count toward matches or alerts. Click a map to compare other groups. The spacing calculation uses seat coordinates and row information, so always verify aisles and any selling restrictions in checkout.</p><p>Buy tickets opens the exact showing in a new Fandango tab. Your sign-in stays with Fandango. Seats are not held or automatically selected.</p><p>Search settings are stored in this browser. Movie, location and showtime requests pass through this site to Fandango. Watch seats uses browser notifications and stops when this tab closes. Background tabs may be suspended by power-saving settings.</p>');
$('refresh').onclick=()=>run(true);
$('sort').onchange=()=>{landing=false;p.sort=$('sort').value;save();paint()};
$('all').onclick=()=>{landing=false;only=false;save();paint()};$('only').onclick=()=>{landing=false;only=true;save();paint()};
if('serviceWorker' in navigator){
 navigator.serviceWorker.register('/fandango/sw.js').catch(()=>{});
 navigator.serviceWorker.addEventListener('message',e=>{const s=shows.find(x=>x.id===e.data?.id);if(s?.map)detail(s)});
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){document.title='SeatScout · Find movie seats';paint()}});
setInterval(()=>{
 tick();
 const now=Date.now();
 let changed=false;
 for(const s of shows)if(s.fresh?.size&&s.newUntil<=now){s.fresh.clear();s.el=null;changed=true}
 if(shows.some(s=>!inWindow(s.start,now))){
  shows=shows.filter(s=>inWindow(s.start,now));changed=true;
  if(active&&!shows.some(s=>s.id===active))$('dialog').close();
  jumpMenu();
 }
 if(changed)paint();
},1000);
$('share').onclick=async()=>{
 landing=false;syncLink();
 try{await navigator.clipboard.writeText(location.href);$('share').textContent='Copied';setTimeout(()=>$('share').textContent='Share',1600)}
 catch{dialog('Share this search','<input id="shareLink" readonly value="'+esc(location.href)+'">');$('shareLink').select()}
};
// Keep the project root until a view is chosen or shared.
if(invalidLink){
 $('sync').textContent='Link unavailable';
 $('message').innerHTML='This link could not be resolved. <a href="/fandango/">Open SeatScout</a>';
}else run(false);
