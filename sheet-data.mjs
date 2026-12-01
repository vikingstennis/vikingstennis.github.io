import {seasonMatches,validateFixture} from './schedule.mjs';
import {validateMatchResult} from './match-result.mjs';
import {startUTC} from './calendar.mjs';

const headers={
 fixtures:['match_id','date','start_time','time_status','opponent','home_away','venue_name','address','location_status','status','new_date','reason','last_updated'],
 results:['match_id','team','northwest_score','opponent_score','status','approved','recap_text','recap_approved','last_updated'],
 lines:['match_id','team','line_type','line_number','set_scores','result','approved']
};
const maxBytes=512000,maxRows=300,maxCell=3000;
const dateOK=s=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T12:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;};
const stampOK=s=>!s||(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(s)&&Number.isFinite(Date.parse(s)));
// Every sheet string is HTML-escaped or URL-encoded when rendered (match-markup.mjs), so text that merely starts with = + - @ is harmless.
// Still refuse hidden characters, oversized cells and script-like prefixes.
const safe=s=>typeof s==='string'&&s.length<=maxCell&&!/[\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/u.test(s)&&!/^(?:javascript:|data:)/i.test(s.trim());
const small=(s,n)=>safe(s)&&s.length<=n;
const score=s=>/^\d{1,2}$/.test(s)&&Number(s)<=20;
const key=s=>/^20\d{2}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)&&s.length<=80;
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const districtIds=new Set(seasonMatches.filter(match=>match.matchType==='district').map(match=>`${match.date}-${slug(match.opponent)}`));

export function parseCSV(text){
 if(typeof text!=='string'||text.length>maxBytes||!text.trim())throw new Error('CSV unavailable');
 const rows=[];let row=[],cell='',quoted=false,afterQuote=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){
   if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;afterQuote=true;}}
   else cell+=c;
  }else if(afterQuote){
   if(c===','){row.push(cell);cell='';afterQuote=false;}
   else if(c==='\n'||c==='\r'){row.push(cell);rows.push(row);row=[];cell='';afterQuote=false;if(c==='\r'&&text[i+1]==='\n')i++;}
   else throw new Error('Malformed CSV');
  }else if(c==='"'){
   if(cell)throw new Error('Malformed CSV');
   quoted=true;
  }else if(c===','){row.push(cell);cell='';}
  else if(c==='\n'||c==='\r'){row.push(cell);rows.push(row);row=[];cell='';if(c==='\r'&&text[i+1]==='\n')i++;}
  else cell+=c;
  // Keep parsing a bounded file so one oversized cell drops only its row.
 }
 if(quoted)throw new Error('Malformed CSV');
 if(cell||row.length||afterQuote){row.push(cell);rows.push(row);}
 if(rows.length>maxRows+1)throw new Error('Too many rows');
 return rows;
}
export function csvObjects(text,kind,stats){
 const rows=parseCSV(text),head=rows.shift()?.map((x,i)=>i===0?x.replace(/^\uFEFF/,'').trim():x.trim());
 if(!head||new Set(head).size!==head.length||!headers[kind]?.every(x=>head.includes(x)))throw new Error('Missing CSV columns');
 const out=[];
 for(const row of rows){
  if(row.every(x=>!x))continue;
  if(row.length!==head.length||row.some(x=>!safe(x.trim()))){if(stats)stats.skipped++;continue;}
  out.push(Object.fromEntries(head.map((h,i)=>[h,row[i].trim()])));
 }
 return out;
}
const stampMs=v=>{const t=Date.parse(v||'');return Number.isFinite(t)?t:0;};
// A repeated key keeps ONE row: the newest last_updated, otherwise the LAST row in the file.
function unique(rows,makeKey,stampOf,stats){
 const seen=new Map();
 for(const row of rows){
  const k=makeKey(row),prev=seen.get(k);
  if(prev===undefined){seen.set(k,row);continue;}
  if(stats){stats.duplicates++;if(stats.duplicateKeys.length<10)stats.duplicateKeys.push(k);}
  if(stampMs(stampOf(row))>=stampMs(stampOf(prev)))seen.set(k,row);
 }
 return [...seen.values()];
}
function fixture(row){
 if(!key(row.match_id)||!dateOK(row.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(row.start_time)||!small(row.opponent,80)||!row.opponent.trim()||!small(row.venue_name,100)||!row.venue_name.trim()||!small(row.address,180)||!row.address.trim()||!small(row.reason,240)||!stampOK(row.last_updated)||!['scheduled','postponed','canceled'].includes(row.status)||!['Home','Away'].includes(row.home_away)||!['tentative','confirmed'].includes(row.time_status)||!['tentative','confirmed'].includes(row.location_status)||(row.match_type&&!['district','non-district'].includes(row.match_type))||row.new_date&&!dateOK(row.new_date))return null;
 const base={matchId:row.match_id,opponent:row.opponent,venue:row.home_away,date:row.date,time:row.start_time,timeZone:'America/Chicago',timeStatus:row.time_status,locationStatus:row.location_status,matchType:row.match_type|| (districtIds.has(row.match_id)?'district':'non-district'),venueName:row.venue_name,address:row.address,status:row.status};
 if(row.new_date)base.rescheduledDate=row.new_date;
 if(row.reason)base.statusReason=row.reason;
 if(row.last_updated)base.lastModified=row.last_updated;
 try{return validateFixture({...base,team:'boys'}),startUTC(base),base;}catch{return null;}
}
function result(row,fixtureIDs){
 if(!key(row.match_id)||!fixtureIDs.has(row.match_id)||!['boys','girls'].includes(row.team)||row.status!=='final'||!score(row.northwest_score)||!score(row.opponent_score)||Number(row.northwest_score)===Number(row.opponent_score)||!['TRUE','FALSE',''].includes(row.approved)||!['TRUE','FALSE',''].includes(row.recap_approved)||!small(row.recap_text,3000)||!stampOK(row.last_updated))return null;
 return row;
}
function line(row,fixtureIDs){
 if(!key(row.match_id)||!fixtureIDs.has(row.match_id)||!['boys','girls'].includes(row.team)||!['singles','doubles'].includes(row.line_type)||!/^\d+$/.test(row.line_number)||Number(row.line_number)<1||Number(row.line_number)>(row.line_type==='singles'?6:3)||!/^\d{1,2}[-–]\d{1,2}(?:,\s*\d{1,2}[-–]\d{1,2}){1,2}$/.test(row.set_scores)||!['W','L'].includes(row.result)||!['TRUE','FALSE',''].includes(row.approved))return null;
 return row;
}
const blankStats=()=>({rows:0,invalid:0,duplicates:0,duplicateKeys:[],skipped:0});
export function buildSheetMatches(csv,report){
 const info={fixtures:blankStats(),results:blankStats(),lines:blankStats()};
 const fixtureObjects=csvObjects(csv.fixtures,'fixtures',info.fixtures);
 const fixtureValid=fixtureObjects.map(fixture).filter(Boolean);
 info.fixtures.rows=fixtureObjects.length;info.fixtures.invalid=fixtureObjects.length-fixtureValid.length;
 const fixtureRows=unique(fixtureValid,x=>x.matchId,x=>x.lastModified,info.fixtures);
 if(!fixtureRows.length)throw new Error('No valid fixtures');
 const ids=new Set(fixtureRows.map(x=>x.matchId));
 const resultObjects=csvObjects(csv.results,'results',info.results);
 const resultValid=resultObjects.filter(x=>result(x,ids));
 info.results.rows=resultObjects.length;info.results.invalid=resultObjects.length-resultValid.length;
 const results=unique(resultValid,x=>x.match_id+'|'+x.team,x=>x.last_updated,info.results);
 const lineObjects=csvObjects(csv.lines,'lines',info.lines);
 const lineValid=lineObjects.filter(x=>line(x,ids));
 info.lines.rows=lineObjects.length;info.lines.invalid=lineObjects.length-lineValid.length;
 const lines=unique(lineValid,x=>x.match_id+'|'+x.team+'|'+x.line_type+'|'+x.line_number,()=>'',info.lines);
 if(report)Object.assign(report,info);
 return ['boys','girls'].flatMap(team=>fixtureRows.map(base=>{
  const m={...base,team},approvedResults={};
  for(const t of ['boys','girls']){
   const r=results.find(x=>x.match_id===m.matchId&&x.team===t&&x.approved==='TRUE');
   if(!r)continue;
   const detail={approved:true,teamScore:Number(r.northwest_score),opponentScore:Number(r.opponent_score),lines:lines.filter(x=>x.match_id===m.matchId&&x.team===t&&x.approved==='TRUE').map(x=>({type:x.line_type,number:Number(x.line_number),setScores:x.set_scores,outcome:x.result}))};
   if(r.recap_approved==='TRUE'&&r.recap_text)detail.recap=r.recap_text;
   if(r.last_updated)detail.lastUpdated=r.last_updated;
   try{validateMatchResult({...m,status:'final',result:detail});approvedResults[t]=detail;}catch{/* Drop invalid result only. */}
  }
  if(Object.keys(approvedResults).length){m.teamResults=approvedResults;m.status='final';}
  return m;
 }));
}
export function configuredURLs(urls){
 if(typeof urls?.fixtures!=='string'||!urls.fixtures.trim())return false;
 return ['fixtures','results','lines'].every(kind=>{
  const value=urls[kind];
  if(typeof value!=='string')return false;
  if(kind!=='fixtures'&&!value.trim())return true;
  try{return new URL(value).protocol==='https:';}catch{return false;}
 });
}

// ---- Loading: per-tab fetch, last-good copy, never go backwards -------------------------------------------
const KINDS=['fixtures','results','lines'];
const storeKey=kind=>`nwtennis.sheet.v1.${kind}`;
const emptyCSV=kind=>headers[kind].join(',')+'\n';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// Order-independent fingerprint of a tab's rows, and the newest last_updated in it (0 when the tab has none).
const fingerprint=rows=>JSON.stringify(rows.map(r=>JSON.stringify(Object.entries(r).sort(([a],[b])=>a<b?-1:1))).sort());
const newestStamp=rows=>rows.reduce((max,r)=>Math.max(max,stampMs(r.last_updated)),0);
const describe=(kind,text)=>{const rows=csvObjects(text,kind);return {text,sig:fingerprint(rows),stamp:newestStamp(rows)};};

// Decide whether a freshly fetched copy of one tab replaces the accepted one.
//  - nothing accepted yet: take it; same content: nothing to do
//  - strictly newer last_updated: take it at once
//  - anything else that differs (older, equal or no timestamps): only after two consecutive identical fetches
export function decideTab(prev,fresh,pending){
 if(!prev)return {accept:true,pending:null};
 if(prev.sig===fresh.sig)return {accept:false,same:true,pending:null};
 if(fresh.stamp>prev.stamp)return {accept:true,pending:null};
 const count=pending&&pending.sig===fresh.sig?pending.count+1:1;
 return count>=2?{accept:true,pending:null}:{accept:false,pending:{sig:fresh.sig,count}};
}

export function browserStorage(){
 try{const s=globalThis.localStorage,probe='nwtennis.sheet.v1.probe';s.setItem(probe,'1');s.removeItem(probe);return s;}catch{return null;}
}

export function createSheetLoader(urls,{fetcher=globalThis.fetch,storage=null,timeoutMs=10000,retryDelayMs=800,onReport=null}={}){
 const accepted={},pending={};
 let hydrated=false;
 const store=(op,...args)=>{try{return storage?.[op](...args)??null;}catch{return null;}};
 function hydrate(){
  if(hydrated)return;hydrated=true;
  for(const kind of KINDS){
   const raw=store('getItem',storeKey(kind));
   if(!raw)continue;
   try{const saved=JSON.parse(raw);if(typeof saved?.text==='string')accepted[kind]=describe(kind,saved.text);}catch{/* ignore a corrupted copy */}
  }
 }
 const textsFrom=set=>Object.fromEntries(KINDS.map(kind=>[kind,set[kind]?.text??emptyCSV(kind)]));
 async function fetchText(url){
  let lastError;
  for(let attempt=0;attempt<2;attempt++){
   if(attempt)await sleep(retryDelayMs);
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
   try{
    const response=await fetcher(url,{mode:'cors',signal:controller.signal,cache:'no-store'});
    if(!response.ok){const error=new Error('CSV request failed');error.retry=response.status>=500;throw error;}
    const text=await response.text();
    if(text.length>maxBytes){const error=new Error('CSV too large');error.retry=false;throw error;}
    return text;
   }catch(error){lastError=error;if(error?.retry===false)break;}
   finally{clearTimeout(timer);}
  }
  throw lastError;
 }
 return {
  // Matches built from the saved last-good copy (synchronous), or null when there is none.
  cached(){
   hydrate();
   if(!accepted.fixtures)return null;
   try{return buildSheetMatches(textsFrom(accepted));}catch{return null;}
  },
  async load(){
   try{
    if(!configuredURLs(urls)||typeof fetcher!=='function')return null;
    hydrate();
    const report={sources:{}};
    const active=KINDS.filter(kind=>typeof urls[kind]==='string'&&urls[kind].trim());
    const settled=await Promise.allSettled(active.map(kind=>fetchText(urls[kind].trim())));
    const next={...accepted};
    active.forEach((kind,i)=>{
     const outcome=settled[i];
     let fresh=null;
     if(outcome.status==='fulfilled'){try{fresh=describe(kind,outcome.value);}catch{fresh=null;}}
     if(!fresh){report.sources[kind]=accepted[kind]?'last-good (fetch failed or invalid)':'none (fetch failed or invalid)';return;}
     const decision=decideTab(accepted[kind],fresh,pending[kind]);
     pending[kind]=decision.pending;
     if(decision.accept){next[kind]=fresh;report.sources[kind]='network';}
     else report.sources[kind]=decision.same?'network (unchanged)':'last-good (waiting for a second matching fetch)';
    });
    let matches=null;
    if(next.fixtures){
     try{matches=buildSheetMatches(textsFrom(next),report);
      for(const kind of KINDS){
       if(next[kind]&&next[kind]!==accepted[kind]){accepted[kind]=next[kind];store('setItem',storeKey(kind),JSON.stringify({text:next[kind].text,at:Date.now()}));}
      }
     }catch{
      report.rejected='new data did not validate; kept last-good';
      if(accepted.fixtures){try{matches=buildSheetMatches(textsFrom(accepted),report);}catch{matches=null;}}
     }
    }
    try{onReport?.(report);}catch{/* diagnostics must never break the page */}
    return matches;
   }catch{return null;}
  }
 };
}

export function reportToConsole(report,debug=false){
 const tabs=KINDS.map(kind=>({kind,...report[kind],source:report.sources?.[kind]}));
 const trouble=tabs.some(t=>t.invalid||t.skipped||t.duplicates||/last-good|none/.test(t.source||''))||report.rejected;
 if(debug)console.info('[sheet]',Object.fromEntries(tabs.map(t=>[t.kind,t.source??'not fetched'])));
 if(trouble)console.warn('[sheet] '+tabs.map(t=>`${t.kind}: ${t.invalid??0} invalid, ${t.skipped??0} skipped, ${t.duplicates??0} duplicate${t.duplicateKeys?.length?' ('+t.duplicateKeys.join(', ')+')':''}, source ${t.source??'n/a'}`).join(' | ')+(report.rejected?` | ${report.rejected}`:''));
}

// Backwards-compatible one-shot loader (no saved copy between calls).
export function loadSheetMatches(urls,fetcher=globalThis.fetch,options={}){
 return createSheetLoader(urls,{fetcher,...options}).load();
}