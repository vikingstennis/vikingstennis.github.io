import {startUTC} from './calendar.mjs';

const slug=value=>String(value).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export function matchSlug(match){return slug(`${match.team}-${match.date}-${match.opponent}`);}

export function seasonRecord(matches){
 const seen=new Set(),counts={boys:{w:0,l:0,dw:0,dl:0},girls:{w:0,l:0,dw:0,dl:0}};
 for(const match of matches){
  const results=match.teamResults??{[match.team]:match.result};
  for(const team of ['boys','girls']){
   const result=results?.[team];
   if(result?.approved!==true||!Number.isInteger(result.teamScore)||!Number.isInteger(result.opponentScore)||result.teamScore===result.opponentScore)continue;
   const key=`${team}|${match.matchId??slug(`${match.date}-${match.opponent}`)}`;
   if(seen.has(key))continue;
   seen.add(key);
   const won=result.teamScore>result.opponentScore;
   counts[team][won?'w':'l']++;
   if(match.matchType==='district')counts[team][won?'dw':'dl']++;
  }
 }
 return ['boys','girls'].filter(team=>counts[team].w+counts[team].l).map(team=>{
  const c=counts[team];
  return `${team==='boys'?'Boys':'Girls'} ${c.w}–${c.l}${c.dw+c.dl?` · District ${c.dw}–${c.dl}`:''}`;
 }).join(' · ');
}

const chicagoDate=now=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
export function matchDayState(match,now=new Date()){
 if(!match||match.status!=='scheduled'||!match.time||!match.date||match.timeZone!=='America/Chicago'||chicagoDate(now)!==match.date)return null;
 let start;
 try{start=startUTC(match).getTime();}catch{return null;}
 const elapsed=now.getTime()-start;
 if(elapsed>=0&&elapsed<3*60*60*1000)return 'in-progress';
 if(elapsed<0)return 'today';
 return null;
}
export function matchDayFixture(matches,team,now=new Date()){
 return matches.find(match=>match.team===team&&matchDayState(match,now)==='in-progress')??null;
}
