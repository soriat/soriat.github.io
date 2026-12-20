export function calendar({$,p,day,pretty,dialog,submit,apply}){
  let start=p.date<day()?day():p.date, end=p.until>=start?p.until:start;
  let cursor=new Date(start+'T12:00'), pickingEnd=false;
  cursor.setDate(1);
  const fmt=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  dialog('Choose dates','<div class="calHead"><button id="prevMonth" aria-label="Previous month">‹</button><strong id="month"></strong><button id="nextMonth" aria-label="Next month">›</button></div>'+
    '<div id="calendar"></div><div class="quick"><button id="today">Today</button><button id="tomorrow">Tomorrow</button><button id="week">Next 7 days</button></div>'+
    '<p id="dateHint" aria-live="polite"></p>'+submit('Apply dates'));
  function render(){
    const year=cursor.getFullYear(),month=cursor.getMonth(),today=day();
    $('month').textContent=cursor.toLocaleDateString('en-US',{month:'long',year:'numeric'});
    $('prevMonth').disabled=fmt(cursor).slice(0,7)<=today.slice(0,7);
    $('calendar').innerHTML=['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=>'<span>'+d+'</span>').join('');
    for(let i=1;i<=new Date(year,month+1,0).getDate();i++){
      const iso=fmt(new Date(year,month,i)),button=document.createElement('button');
      if(i===1)button.style.gridColumnStart=cursor.getDay()+1;
      button.textContent=i;
      button.disabled=iso<today;
      button.setAttribute('aria-label',pretty(iso));
      if(iso===today)button.setAttribute('aria-current','date');
      button.className=(iso===start||iso===end)?'edge':iso>start&&iso<end?'between':'';
      button.setAttribute('aria-pressed',iso>=start&&iso<=end);
      button.onclick=()=>{
        if(!pickingEnd||Math.abs(Date.parse(iso)-Date.parse(start))>90*86400000){
          start=end=iso;pickingEnd=true;
        }else{
          [start,end]=[start,iso].sort();pickingEnd=false;
        }
        render();
      };
      $('calendar').append(button);
    }
    const count=1+(Date.parse(end)-Date.parse(start))/86400000;
    $('dateHint').textContent=count===1?pretty(start)+' · '+(pickingEnd?'Apply for one day or select the other end of your range.':'Select a date to start a range.') :pretty(start)+' – '+pretty(end)+' · '+count+' days';
  }
  $('prevMonth').onclick=()=>{cursor.setMonth(cursor.getMonth()-1);render()};
  $('nextMonth').onclick=()=>{cursor.setMonth(cursor.getMonth()+1);render()};
  for(const [id,a,b] of [['today',0,0],['tomorrow',1,1],['week',0,6]]){
    $(id).onclick=()=>{start=day(a);end=day(b);cursor=new Date(start+'T12:00');cursor.setDate(1);pickingEnd=a===b;render()};
  }
  $('submit').onclick=()=>apply({date:start<day()?day():start,until:end<day()?day():end});
  render();
}
