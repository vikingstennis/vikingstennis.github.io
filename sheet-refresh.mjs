 
const text=value=>String(value??'');
const byMatch=(a,b)=>text(a.team).localeCompare(text(b.team))||text(a.date).localeCompare(text(b.date))||text(a.time).localeCompare(text(b.time))||text(a.opponent).localeCompare(text(b.opponent));
const byLine=(a,b)=>text(a.type).localeCompare(text(b.type))||Number(a.number)-Number(b.number);

export function snapshot(matches){
 return JSON.stringify([...matches].sort(byMatch),(key,value)=>{
  if(key==='matchId')return undefined;
  if(key==='lines'&&Array.isArray(value))return [...value].sort(byLine);
  if(value&&typeof value==='object'&&!Array.isArray(value)){
   return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)));
  }
  return value;
 });
}

 
export function createSheetRefresh(initialMatches,load,apply){
 let current=snapshot(initialMatches),inFlight=null;
 function check(){
  if(inFlight)return inFlight;
  inFlight=(async()=>{
   try{
    const matches=await load();
    if(!matches)return false;
    const next=snapshot(matches);
    if(next===current)return false;
    apply(matches);
    current=next;
    return true;
   }catch{return false;}
   finally{inFlight=null;}
  })();
  return inFlight;
 }
 return {check};
}
