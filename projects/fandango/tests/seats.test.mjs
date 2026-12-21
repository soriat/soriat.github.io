import {test} from 'node:test';
import assert from 'node:assert/strict';
import {match} from '../web/match.js';
import {parse,theaterDay,movieDuration} from '../api/provider.js';
test('front row cutoff counts sold out rows and retains depth',()=>{
 const m=auditorium(8);
 for(const seat of m.seats)if(seat.row===100)seat.open=false;
 const groups=match(m,2,true,50,3);
 assert.ok(groups.length>0&&groups.every(g=>g.row>=4&&g.rows===8));
 assert.equal(match(m,1,false,67,8).length,0);
});
test('inclusive dates across year boundaries',()=>{
 assert.deepEqual(days('2026-12-31','2027-01-02'),['2026-12-31','2027-01-01','2027-01-02']);
 assert.deepEqual(days('2026-12-20'),['2026-12-20']);
 assert.throws(()=>days('2026-12-21','2026-12-20'));
 assert.throws(()=>days('2026-02-30'));
});
test('multiple time windows and crossing midnight',()=>{
 const options={windows:[['11:30','14:00'],['22:00','01:30']]};
 for(const clock of ['11:30','14:00','22:15','00:10','01:30'])assert.ok(accepts({tags:[],clock},options));
 for(const clock of ['14:01','08:30','21:59'])assert.ok(!accepts({tags:[],clock},options));
});
test('multi-exclusion beats positive format selection',()=>{
 const p={excluded:['3D','D-Box'],formats:['Cinemark XD','IMAX']};
 assert.ok(accepts({tags:['Cinemark XD']},p));
 for(const tags of [['IMAX','3D'],['Cinemark XD','D-Box'],['Standard'],['D-Box','3D']])assert.ok(!accepts({tags},p));
});
test('theater mode preserves local start time, runtime, movie and format tags',()=>{
 const p={mode:'theater',theater:'abc',date:'2099-12-15',movies:['2']};
 const slot={ticketingDate:p.date+'+19:45',screenReaderTime:'7:45 PM',showtimeHashCode:'A'};
 const movie={id:1,title:'Example',runtime:130,variants:[{filmFormatHeader:'3D',amenityGroups:[{amenityString:'D-BOX, Cinemark XD',showtimes:[slot]}]}]};
 const out=theaterDay({viewModel:{theater:{details:{id:'ABC',name:'Example'}},movies:[movie],date:p.date}},p);
 const s=out.list[0];
 assert.equal(s.movie,'1');assert.equal(s.clock,'19:45');assert.equal(s.date,p.date);
 assert.ok(s.tags.includes('D-Box')&&s.tags.includes('3D'));
 assert.equal(out.movies[0].runtime,130);
 assert.ok(!accepts(s,p));assert.ok(accepts(s,{...p,movies:['1']}));
});
test('movie details support minutes and duration strings',()=>{
 const markup=d=>'<script type="application/ld+json">'+JSON.stringify({'@type':'Movie',duration:d})+'</script>';
 assert.equal(movieDuration(markup('PT2H15M')),135);
 assert.equal(movieDuration(markup(150)),150);
 assert.equal(movieDuration(markup(0)),0);
});
function layout(str){
 return {limit:12,seats:[...str].map((v,i)=>({id:'A'+(i+1),row:1,column:i+1,x:i*11,y:0,w:10,h:10,area:1,type:v==='W'?'wheelchair':'standard',open:v==='.'}))};
}
test('prefers adjacent seats to a single gap',()=>{
 const out=match(layout('..X.X.'),2,true);
 assert.deepEqual(out.map(g=>g.gap),[0,1,1]);
 assert.deepEqual(out[0].ids,['A1','A2']);
 assert.equal(match(layout('.X.'),2,false).length,0);
 assert.equal(match(layout('.X.X.'),3,true).length,0);
 assert.equal(match(layout('..X.'),3,true).length,1);
});
test('never counts special seating or crosses an aisle, row or area',()=>{
 assert.equal(match(layout('.W.'),2,true).length,0);
 for(const edit of [{x:25},{row:2},{area:3}]){
  const m=layout('..');
  Object.assign(m.seats[1],edit);
  assert.equal(match(m,2,true).length,0);
 }
});
test('respects ticket limits and single seats',()=>{
 const m=layout('.X.');
 assert.equal(match(m,1,false).length,2);
 m.limit=1;assert.equal(match(m,2,true).length,0);
});
test('theater wall clocks agree with movie UTC listings in winter and summer',t=>{
 let now;
 t.mock.method(Date,'now',()=>now);
 const details={id:'ABC',name:'Example',geo:{latitude:37.39,longitude:-121.99}};
 for(const [date,utc] of [['2027-01-10','22:45'],['2027-07-10','21:45']]){
  const stamp=Date.parse(date+'T'+utc+':00Z');
  now=stamp+15*60000;
  const slot={ticketingDate:date+'+14:45',screenReaderTime:'2:45 PM',showtimeHashCode:'A'};
  const variants=[{amenityGroups:[{showtimes:[slot]}]}];
  const movies=[{id:1,title:'Film',variants}];
  const model={date,theater:{details},movies};
  const p={date,theater:'abc'};
  const [show]=theaterDay({viewModel:model},p).list;
  assert.equal(show.start,stamp);
  assert.equal(show.clock,'14:45');
  now=stamp+30*60000+1;
  assert.equal(theaterDay({viewModel:model},p).list.length,0);
  now=stamp+15*60000;
  slot.dateLocal=date.slice(5,7)+'/10/2027 2:45:00 PM';
  slot.dateUtc=slot.dateLocal.replace('2:45',utc==='22:45'?'10:45':'9:45');
  const [movieShow]=parse({date,theaterShowtimes:{theaters:[{...details,variants}]}},p).list;
  assert.equal(movieShow.start,stamp);
  assert.equal(movieShow.date,date);
  assert.equal(movieShow.clock,'14:45');
 }
});
test('at 3 PM a 2:45 show and the exact 2:30 cutoff remain, with closed sales labeled',t=>{
 const date='2027-01-10';
 t.mock.method(Date,'now',()=>Date.parse(date+'T15:00:00Z'));
 const show=(time,type='available')=>({
  dateUtc:date+'T'+time+'Z',showtimeHashCode:time,expired:true,type,
  ticketingJumpPageURL:'https://tickets.fandango.com/test'
 });
 const group={hasReservedSeating:true,showtimes:[
  show('14:29:59'),show('14:30:00'),show('14:45:00'),show('14:50:00','closed')
 ]};
 const theater={id:'abc',name:'Example',variants:[{amenityGroups:[group]}]};
 const out=parse({date,theaterShowtimes:{theaters:[theater]}},{date,movie:'123',title:'Film'});
 assert.deepEqual(out.list.map(s=>[s.id,s.problem]),[
  ['14:30:00',''],['14:45:00',''],['14:50:00','Sales closed']
 ]);
});
test('handles premium 3D, expired shows and invalid destinations',()=>{
 const show={dateUtc:'2099-01-01T12:00:00Z',screenReaderTime:'4:00 AM',showtimeHashCode:'one',ticketingJumpPageURL:'https://tickets.fandango.com/test',type:'available',filmFormat:[{filterName:'Infinity Vision'},{filterName:'3D'}]};
 const p={date:'2099-01-01',title:'Example'};
 const group={amenityString:'PRIME 3D at AMC',hasReservedSeating:true,showtimes:[show,{...show,expired:true,showtimeHashCode:'old'},{...show,showtimeHashCode:'bad',ticketingJumpPageURL:'https://example.org/'}]};
 const data={date:p.date,theaterShowtimes:{theaters:[{name:'Test',id:'t',distance:1,variants:[{filmFormatHeader:'Premium Format',amenityGroups:[group]}]}]}};
 const out=parse(data,p);
 assert.equal(out.list.length,2);assert.equal(out.list[0].three,true);assert.equal(out.list[1].url,'');
});
import {scan,days,accepts} from '../web/scan.js';
import {handle} from '../api/index.js';
test('watch rechecks live data, respects filters and stops on disconnect',async t=>{
 let time=Date.now(),requested=0,checks=0;
 t.mock.method(Date,'now',()=>time);
 const controller=new AbortController();
 const p={movie:'123',zip:'95054',date:'2099-01-01',venues:['abc'],formats:[],no3d:true,watch:2};
 const s={dateUtc:'2099-01-01T12:00:00Z',screenReaderTime:'4:00 AM',showtimeHashCode:'v2-'+'a'.repeat(64),ticketingJumpPageURL:'https://tickets.fandango.com/test',type:'available',filmFormat:[]};
 const data={date:p.date,theaterShowtimes:{theaters:[{id:'abc',name:'Test',variants:[{filmFormatHeader:'Standard',amenityGroups:[{hasReservedSeating:true,showtimes:[s,{...s,showtimeHashCode:'other',filmFormat:[{filterName:'3D'}]}]}]}]}]}};
 t.mock.method(globalThis,'fetch',async path=>{
  if(path.startsWith('/fandango/api/'))return handle(new Request(new URL(path,'https://example.org/fandango/'),{headers:{'X-SeatScout':'1'}}));
  if(path.includes('theaterShowtime'))return Response.json(data);
  requested++;
  return Response.json({tmsId:'ABC',seats:[{id:'A1',type:'standard',width:10,height:10,row:1,x:0,y:0,status:requested===1?'R':'A'}]});
 });
 const events=[];
 await scan(p,e=>{
  events.push(e);
  if(e.type==='end'&&++checks===2)controller.abort();
 },controller.signal,async ms=>{time+=ms});
 assert.equal(requested,2);
 assert.equal(events.filter(e=>e.type==='catalog')[0].shows.length,1);
 assert.deepEqual(events.filter(e=>e.type==='map').map(e=>e.map.seats[0].open),[false,true]);
 assert.equal(events.filter(e=>e.type==='end')[1].next-events.filter(e=>e.type==='end')[0].next,120000);
});
function auditorium(n=13){
 const seats=[];
 for(let i=0;i<n;i++){
  const row=layout('.........').seats;
  for(const seat of row)seats.push({...seat,row:100-i,id:i+'-'+seat.column,y:i*14+(i>4?500:0)});
 }
 return {seats:seats.reverse()};
}
test('best seats peak two thirds back, then decline gently to the rear',()=>{
 const matches=match(auditorium(),1,false);
 const centers=matches.filter(g=>g.ids[0].endsWith('-5'));
 assert.equal(centers[0].row,9);
 assert.equal(matches[0].ids[0],'8-5');
 const cost=r=>centers.find(g=>g.row===r).score;
 for(let i=1;i<9;i++)assert.ok(cost(i)>cost(i+1));
 for(let i=9;i<13;i++)assert.ok(cost(i)<cost(i+1));
 assert.ok(cost(1)>4*cost(13));
 assert.ok(cost(1)>matches.find(g=>g.ids[0]==='8-1').score);
});
test('user preference, nonuniform aisles and sold-out rows',()=>{
 const m=auditorium();
 for(const s of m.seats)if(s.y<70)s.open=false;
 const middle=match(m,1,true,50)[0];
 assert.equal(middle.row,7);
 assert.equal(middle.rows,13);
 assert.equal(match(m,2,true,83)[0].row,11);
 assert.equal(match(m,2,false,67)[0].row,9);
});
test('groups are ranked symmetrically by their midpoint',()=>{
 const m=auditorium(1);
 const g=match(m,2,false);
 assert.deepEqual(g.slice(0,2).map(x=>x.ids),[['0-4','0-5'],['0-5','0-6']]);
 assert.ok(Math.abs(g[0].score-g[1].score)<1e-10);
 assert.ok(g[0].score<g[2].score);
 assert.ok(g.every(x=>Number.isFinite(x.score)));
});
import {showFormats} from '../api/provider.js';
import {screenInfo,screenOrder} from '../web/match.js';
test('Premium Format retains both Dolby Cinema and Infinity Vision',()=>{
 const s=showFormats({filmFormat:[{filterName:'Infinity Vision'},{filterName:'Dolby Cinema'}]},
 {filmFormatHeader:'Premium Format'},{amenitiesWithImage:[{name:'Dolby Cinema @ AMC'}]},'Example');
 assert.deepEqual(s.tags,['Premium Format','Dolby Cinema','Infinity Vision']);
 assert.equal(s.format,'Dolby Cinema + Infinity Vision');
 const filter={formats:['Infinity Vision','Dolby Cinema'],requireAll:true};
 assert.ok(accepts(s,filter));
 assert.ok(!accepts({tags:['Infinity Vision']},filter));
 assert.ok(accepts({tags:['Infinity Vision']},{...filter,requireAll:false}));
 assert.ok(!accepts(s,{...filter,excluded:['Premium Format']}));
});
test('IMAX is a screening tag, including when supplied only as a badge',()=>{
 const s=showFormats({},{filmFormatHeader:'Premium Format'},{amenitiesWithImage:[{name:'IMAX with Laser'}]},'Example');
 assert.ok(accepts(s,{formats:['IMAX']}));
 assert.ok(!accepts({tags:['Premium Format','Dolby Cinema']},{formats:['IMAX']}));
});
test('screen width includes unavailable positions and survives changing inventory',()=>{
 const map=layout('..X.WX');
 map.seats.push({...map.seats[0]},{...map.seats[0],row:2,id:'B1'});
 const s={map,venue:'aadyn',tags:['Dolby Cinema']};
 assert.equal(screenInfo(s).across,6);
 assert.equal(screenInfo(s).ft,undefined);
 map.seats.forEach(a=>a.open=false);
 assert.equal(screenInfo(s).across,6);
 assert.equal(screenInfo({...s,tags:['IMAX']}).ft,57.1);
});
test('size orders matching rooms before unmatched, seat quality breaks ties',()=>{
 const rooms=[{screen:{across:20},groups:[{score:.01}]},{screen:{across:28},groups:[{score:.3}]},{screen:{across:28},groups:[{score:.1}]},{screen:{across:36},groups:[]}];
 const order=screenOrder(rooms);
 assert.equal(order.measured,false);
 assert.deepEqual([...rooms].sort(order.compare),[rooms[2],rooms[1],rooms[0],rooms[3]]);
 const measured=[{screen:{ft:90,across:20},groups:[{score:.7}]},{screen:{ft:50,across:25},groups:[{score:.1}]}];
 assert.ok(screenOrder(measured).measured);
 assert.ok(screenOrder(measured).compare(...measured)<0);
 assert.equal(screenOrder([...rooms,...measured]).measured,false);
});
