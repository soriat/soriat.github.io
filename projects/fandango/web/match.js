function adjacent(a,b){
  if(a.row!==b.row || a.area!==b.area || !(b.x>a.x))return false;
  if(b.x-a.x>1.8*(a.w+b.w)/2 || Math.abs(b.y-a.y)>Math.max(a.h,b.h)*.72)return false;
  // Recliner pairs can have a small break in the neighbor links between pairs.
  return a.right===b.id||b.left===a.id||[1,2].includes(Math.abs(a.column-b.column));
}
export const defaultDepth=67;

// Published IMAX widths in feet, not measurements of the other rooms at these venues.
// Source: https://lfexaminer.com/theaters/ (historical directory, H x W)
const imaxWidths=new Map([
  ['aadyn',57.1], // AMC Mercado 20
  ['aatul',51.8], // AMC Eastridge 15
  ['aaecu',55.4], // AMC Saratoga 14
  ['aanem',97.6]  // AMC Metreon 16
]);
export function screenInfo(show){
  const ft=show.tags?.includes('IMAX')?imaxWidths.get(show.venue):undefined;
  const rows=new Map();
  for(const s of show.map?.seats??[]){
    if(s.row==null)continue;
    if(!rows.has(s.row))rows.set(s.row,new Set());
    rows.get(s.row).add(s.id);
  }
  const across=Math.max(0,...Array.from(rows.values(),row=>row.size));
  return {ft,across};
}
// Keep the comparison in one unit. Never compare a seat count with a width in feet.
export function screenOrder(results){
  const qualified=results.filter(s=>s.groups.length);
  const measured=qualified.length>0&&qualified.every(s=>s.screen?.ft);
  const size=s=>(measured?s.screen?.ft:s.screen?.across)||0;
  return {measured,compare:(a,b)=>
    Number(!!b.groups.length)-Number(!!a.groups.length) ||
    size(b)-size(a) ||
    (a.groups[0]?.score??100)-(b.groups[0]?.score??100) ||
    a.start-b.start};
}

// Both coordinates run from 0 to 1. Smaller penalties rank higher.
export function positionPenalty(x,depth,preferred=defaultDepth){
  const target=(Number.isFinite(preferred)?Math.max(40,Math.min(85,preferred)):defaultDepth)/100;
  const rowCost=depth<target
    ? 2.45*((target-depth)/target)**2
    : .55*((depth-target)/(1-target))**2;
  return rowCost+.9*Math.abs(2*x-1)**1.5;
}

export function orderedRows(seats){
  const rows=new Map();
  for(const s of seats){
    if(!rows.has(s.row))rows.set(s.row,[]);
    rows.get(s.row).push(s);
  }
  // Count all rows, even sold-out ones. A wide aisle must not count as extra rows.
  return [...rows.values()].map(row=>({
    row,y:row.reduce((sum,s)=>sum+s.y,0)/row.length
  })).sort((a,b)=>a.y-b.y);
}
export function match({seats,limit},n,allowGap,preferred=defaultDepth,skip=0){
  const out=[];
  if(!seats.length||n<1||n>limit)return out;
  const left=Math.min(...seats.map(s=>s.x));
  const width=Math.max(...seats.map(s=>s.x+s.w))-left;
  const ordered=orderedRows(seats);
  for(const [index,{row}] of ordered.entries()){
    if(index<skip)continue;
    const depth=ordered.length===1?.5:index/(ordered.length-1);
    row.sort((a,b)=>a.x-b.x);
    for(let i=0;i<row.length;i++){
      if(!row[i].open)continue;
      const take=[];let gap=0;
      for(let j=i;j<row.length;j++){
        const s=row[j];
        if(j>i&&!adjacent(row[j-1],s))break;
        if(!s.open){
          if(!allowGap||gap||s.type!=='standard')break;
          gap++;continue;
        }
        take.push(s);
        if(take.length===n){
          const x=(take.reduce((sum,s)=>sum+s.x+s.w/2,0)/n-left)/width;
          // Preserve the user's spacing preference before comparing positions.
          const score=gap*5+positionPenalty(x,depth,preferred);
          out.push({ids:take.map(a=>a.id),gap,score,row:index+1,rows:ordered.length});break;
        }
      }
    }
  }
  return out.sort((a,b)=>a.score-b.score);
}
