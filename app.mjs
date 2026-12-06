import { seasonMatches, schedulesIdentical } from './schedule.mjs';
import { calendarPlatform, SEASON_FEED } from './calendar.mjs';
import { players } from './players.mjs';
import { nextMatch, sharedMatchLabel, matchDetails, tickerMarkup, escapeHTML as e, scheduleOrder } from './model.mjs';
import {nextMarkup,scheduleMarkup,recapMarkup} from './match-markup.mjs';
import {initScrollEffects} from './scroll-effects.mjs';
import {initTickerMotion} from './ticker-motion.mjs';
import {initDetailsMotion} from './details-motion.mjs';
import {SHEET_CSV_URLS} from './sheet-config.mjs';
import {configuredURLs,createSheetLoader,browserStorage,reportToConsole} from './sheet-data.mjs';
import {createSheetRefresh} from './sheet-refresh.mjs';
import {SHOW_SCORES} from './approval-runtime.mjs';
import {seasonRecord,matchDayFixture,matchSlug} from './season-features.mjs';
import {refreshMatchWeather} from './matchday-weather.mjs';
const KEY='northwest-tennis-2027-v2';
const PUBLIC=true;
const headingExtra=null;
const defaults={matches:seasonMatches};
let data=structuredClone(defaults),rosterTeam='boys',scheduleTeam='boys';

const debug=new URLSearchParams(location.search).get('debug')==='1';
// Show the saved last-good copy first. In the public build with none, leave the pre-rendered match HTML alone instead of rewriting it (the private preview has empty containers, so it always renders).
const sheetLoader=configuredURLs(SHEET_CSV_URLS)?createSheetLoader(SHEET_CSV_URLS,{storage:browserStorage(),onReport:report=>reportToConsole(report,debug)}):null;
const cachedMatches=PUBLIC?(sheetLoader?.cached()??null):null;
let keepStaticMatches=PUBLIC&&!cachedMatches;
function prepareMatches(matches){
 if(SHOW_SCORES)return matches;
 return matches.map(match=>{const {teamResults,result,...fixture}=match;return fixture.status==='final'?{...fixture,status:'scheduled'}:fixture;});
}
data.matches=prepareMatches(cachedMatches??data.matches);
const fmt=(date,options)=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',...options}).format(new Date(/^\d{4}-\d{2}-\d{2}$/.test(date)?date+'T12:00:00Z':date));

function render({updateRoster=true}={}){
 const shared=schedulesIdentical(data.matches);
 document.querySelector('#schedule-tabs').hidden=shared;


 document.querySelectorAll('[data-schedule-team]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.scheduleTeam===scheduleTeam));
 document.querySelectorAll('[data-roster-team]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.rosterTeam===rosterTeam));
 const now=new Date();
 const next=matchDayFixture(data.matches,shared?'boys':scheduleTeam,now)??nextMatch(data.matches,shared?'boys':scheduleTeam,now);
 const record=SHOW_SCORES?seasonRecord(data.matches):'';
 const recordLine=document.querySelector('#season-record');
 recordLine.textContent=record;
 recordLine.hidden=!record;
 const rows=data.matches.filter(m=>m.team===(shared?'boys':scheduleTeam));
 if(!keepStaticMatches){
  const nextNode=document.querySelector('#next-match');
  const markup=nextMarkup(next,data.matches,now);
  if(nextNode.dataset.matchdayMarkup!==markup){
   nextNode.innerHTML=markup;
   nextNode.dataset.matchdayMarkup=markup;
  }
  document.querySelector('#match-list').innerHTML=scheduleMarkup(rows,now,{headingExtra,shareHeadingForAll:PUBLIC});
  document.querySelector('.ticker-track').innerHTML=tickerMarkup(data.matches);
  document.querySelector('.ticker-announcement').textContent=[...document.querySelectorAll('.ticker-group:first-child span')].map(item=>item.textContent).join(' · ');
 }
 void refreshMatchWeather(document.querySelector('[data-match-weather]'),next,now);
 updateScheduleVisibility();
 revealLinkedMatch();
 renderRecaps();
 if(updateRoster)document.querySelector('#player-list').innerHTML=players.filter(p=>p.team===rosterTeam).sort((first,second)=>Number(second.captain)-Number(first.captain)).map(p=>`<article class="player-card reveal"><div class="player-photo"><span class="player-placeholder" aria-hidden="true">${p.initials}</span>${p.image?`<picture><source srcset="${e(p.image.replace(/\.jpg$/,'.webp'))}" type="image/webp"><img class="athlete-image" src="${e(p.image)}" width="${p.width??1200}" height="${p.height??800}" loading="lazy" alt="${e(p.name)} playing tennis" style="object-position:${e(p.focus)}"></picture>`:''}<span class="pill">${p.captain?'TEAM CAPTAIN':'VARSITY'}</span></div><div class="player-info"><div><h3>${e(p.name.toUpperCase())}</h3><p>${rosterTeam==='boys'?'BOYS TENNIS':'GIRLS TENNIS'}</p></div></div></article>`).join('');
 if(updateRoster){
  const roster=document.querySelector('#player-list');
  roster.setAttribute('aria-label',rosterTeam==='boys'?'Boys tennis roster':'Girls tennis roster');
  roster.scrollLeft=0;
 }
 const appleOnly=calendarPlatform(navigator.userAgent,navigator.userAgentData?.platform??navigator.platform??'')==='google';
 document.querySelectorAll('[data-calendar-apple]').forEach(link=>link.hidden=appleOnly);
 if(updateRoster)document.querySelectorAll('.athlete-image').forEach(img=>img.addEventListener('error',()=>{img.hidden=true;},{once:true}));
 observe();
 window.dispatchEvent(new Event('northwest:layout'));
}
function renderRecaps(){
 const section=document.querySelector('#stories .stories');
 const list=document.querySelector('#recap-list');
 const markup=recapMarkup(data.matches,SHOW_SCORES);
 const visible=Boolean(markup);
 const links=[...document.querySelectorAll('a[href="#stories"]')];
 const focus=document.activeElement;
 if(!visible&&(section.contains(focus)||links.includes(focus))){
  document.querySelector('#nav a[href="#schedule"]').focus({preventScroll:true});
 }
 if(list.innerHTML!==markup)list.innerHTML=markup;
 section.hidden=!visible;
 for(const link of links){
  link.hidden=!visible;
  if(!visible)link.removeAttribute('aria-current');
 }
}
let showAllMatches=false,showPlayedMatches=false,scheduleColumns=1;
function revealLinkedMatch(){
 const id=decodeURIComponent(location.hash.slice(1));
 if(!id.startsWith('match-'))return;
 const team=id.startsWith('match-girls-')?'girls':'boys';
 const shared=schedulesIdentical(data.matches);
 if(!shared&&scheduleTeam!==team){
  scheduleTeam=team;
  render({updateRoster:false});
  return;
 }
 const card=document.getElementById(id)??(shared?document.getElementById(id.replace(/^match-girls-/,'match-boys-')):null);
 if(!card)return;
 if(card.dataset.scheduleKind==='played')showPlayedMatches=true;
 else showAllMatches=true;
 updateScheduleVisibility();
 for(const previous of document.querySelectorAll('.match-card.is-linked'))previous.classList.remove('is-linked');
 if(!card.open)card.querySelector(':scope > summary').click();
 card.classList.add('is-linked');
 requestAnimationFrame(()=>card.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));
}
window.addEventListener('hashchange',revealLinkedMatch);
function scheduleColumnCount(list){return Math.max(1,getComputedStyle(list).gridTemplateColumns.split(' ').filter(Boolean).length);}
// Keep two independent card stacks. The compact desktop shelf is
// measured from the closed summaries, not from the changing panel heights.
function positionSchedule(){
 const list=document.querySelector('#match-list');
 if(!matchMedia('(min-width:1024px)').matches)return;
 const compact=!showAllMatches&&Boolean(list.querySelector('.match-card.is-peek'));
 const items=[...list.children].filter(item=>item.getClientRects().length);
 const measures=items.map(item=>{
  const card=item.classList.contains('match-card'),peek=item.classList.contains('is-peek');
  const height=Math.max(1,Math.ceil(item.getBoundingClientRect().height));
  let closed=height;
  if(compact&&card&&!peek&&item.open){
   const style=getComputedStyle(item),summary=item.querySelector(':scope > summary');
   closed=Math.ceil(summary.getBoundingClientRect().height+parseFloat(style.borderTopWidth)+parseFloat(style.borderBottomWidth));
  }
  return {item,card,peek,height,closed};
 });
 const clearance=Math.max(0,parseFloat(getComputedStyle(list.closest('.schedule')).paddingBottom)-16);
 const toggleIndex=measures.findIndex(({item})=>item.hasAttribute('data-schedule-more'));
 const previews=compact&&toggleIndex>=0?measures.slice(0,toggleIndex).filter(m=>m.peek):[];
 let shelf=0,peekBottom=0;
 if(previews.length){
  const resting=[1,1];let col=0;
  for(const m of measures.slice(0,toggleIndex)){
   if(m.card){
    if(!m.peek)resting[col]+=m.closed+10;
    col=1-col;
   }else{resting.fill(Math.max(...resting)+m.height+10);col=0;}
  }
  shelf=Math.max(...resting);
  peekBottom=shelf+Math.max(...previews.map(m=>m.height));
 }
 const next=[1,1],visibleEnd=[1,1],covered=[false,false],placements=[];
 let col=0,borrow=0;
 for(const [i,m] of measures.entries()){
  const {item,card,peek,height}=m;
  if(card){
   const onShelf=Boolean(shelf&&i<toggleIndex);
   const row=next[col];
   if(onShelf&&peek){
    placements.push([item,String(col+1),shelf,height,covered[col]]);
    visibleEnd[col]=Math.max(visibleEnd[col],peekBottom+10);
   }else{
    const tucked=onShelf&&!item.open&&row+height>shelf;
    if(onShelf&&(tucked||row+height>shelf))covered[col]=true;
    // Keep hidden cards in column order for measurements but don't let their
    // rows enlarge the layout or let their text paint through the faded peek.
    placements.push([item,String(col+1),tucked?shelf:row,tucked?1:height,tucked]);
    next[col]+=height+10;
    if(!tucked)visibleEnd[col]=Math.max(visibleEnd[col],next[col]);
   }
   col=1-col;continue;
  }
  const atShelf=Boolean(shelf&&i===toggleIndex);
  const row=atShelf?peekBottom+10:Math.max(...next);
  if(atShelf&&i===measures.length-1)borrow=Math.min(clearance,Math.max(0,Math.max(...visibleEnd)-10-row-height));
  placements.push([item,'1 / -1',row,height,false]);
  next.fill(Math.max(row+height+10,...(atShelf?visibleEnd:next)));
  visibleEnd.fill(next[0]);col=0;
 }
 list.classList.toggle('has-schedule-shelf',Boolean(shelf));
 list.style.setProperty('--schedule-gutter-use',-borrow+'px');
 for(const [item,gridColumn,row,height,tucked] of placements){
  item.style.setProperty('--schedule-column',gridColumn);
  item.style.setProperty('--schedule-row',row+' / span '+height);
  item.classList.toggle('is-schedule-tucked',tucked);
 }
}
const scheduleObserver=new ResizeObserver(positionSchedule);
function updateScheduleVisibility(){
 const list=document.querySelector('#match-list');
 const cards=[...list.querySelectorAll(':scope > .match-card')];
 const active=cards.filter(card=>card.dataset.scheduleKind!=='played');
 const upcoming=active.filter(card=>card.dataset.scheduleKind==='upcoming');
 // Show a few cards in full and let the start of the next row peek out, faded,
 // underneath. When none remain upcoming, keep changed fixtures accessible
 // rather than displaying a completely empty schedule.
 const base=upcoming.length?upcoming:active;
 scheduleColumns=scheduleColumnCount(list);
 const full=scheduleColumns>1?6:5;
 const collapsible=base.length>full+1;
 const preview=new Set(collapsible?base.slice(0,full):base);
 const peek=new Set(collapsible&&!showAllMatches?base.slice(full,full+scheduleColumns):[]);
 for(const card of cards){
  const played=card.dataset.scheduleKind==='played';
  const peeking=peek.has(card)&&!card.open;
  card.hidden=!(card.open||peeking||(played?showPlayedMatches:showAllMatches||preview.has(card)));
  card.querySelector(':scope > summary').setAttribute('aria-expanded',String(card.open));
  card.classList.toggle('is-peek',peeking);
  card.toggleAttribute('inert',peeking);
  if(peeking)card.setAttribute('aria-hidden','true');else card.removeAttribute('aria-hidden');
 }
 const more=list.querySelector('[data-schedule-more]');
 if(more){
  more.hidden=active.length<=preview.size;
  more.textContent=showAllMatches?'Show fewer matches':`Show all ${active.length} matches`;
  more.setAttribute('aria-expanded',String(showAllMatches));
 }
 const played=list.querySelector('[data-schedule-played]');
 if(played){
  played.hidden=false;
  played.setAttribute('aria-expanded',String(showPlayedMatches));
  const heading=list.querySelector('[data-schedule-heading="played"]');
  if(heading)heading.hidden=true;
 }
 for(const heading of list.querySelectorAll('[data-schedule-heading]:not([data-schedule-heading="played"])')){
  heading.hidden=!cards.some(card=>card.dataset.scheduleGroup===heading.dataset.scheduleHeading&&!card.hidden);
 }
 scheduleObserver.disconnect();
 list.classList.add('independent-columns');
 for(const item of list.children)scheduleObserver.observe(item);
 positionSchedule();
}
document.querySelector('#match-list').addEventListener('click',event=>{
 const button=event.target instanceof Element?event.target.closest('[data-schedule-more],[data-schedule-played]'):null;
 if(!button)return;
 const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const shown=new Set([...document.querySelectorAll('#match-list > .match-card')].filter(card=>!card.hidden&&!card.classList.contains('is-peek')));
 if(button.hasAttribute('data-schedule-more')){
  showAllMatches=!showAllMatches;
  if(!showAllMatches)for(const card of document.querySelectorAll('#match-list .match-card:not([data-schedule-kind="played"])[open]'))card.open=false;
 }else{
  showPlayedMatches=!showPlayedMatches;
  if(!showPlayedMatches)for(const card of document.querySelectorAll('#match-list [data-schedule-kind="played"][open]'))card.open=false;
 }
 updateScheduleVisibility();
 // Newly shown cards drop in one after another.
 if(!calm)[...document.querySelectorAll('#match-list > .match-card')].filter(card=>!card.hidden&&!shown.has(card)).forEach((card,index)=>{
  card.style.setProperty('--i',String(Math.min(index,10)));
  card.classList.add('is-entering');
  card.addEventListener('animationend',()=>{card.classList.remove('is-entering');card.style.removeProperty('--i');},{once:true});
 });
 if(!showAllMatches&&button.hasAttribute('data-schedule-more'))button.scrollIntoView({block:'nearest',behavior:calm?'auto':'smooth'});
 window.dispatchEvent(new Event('northwest:layout'));
});
document.querySelector('#match-list').addEventListener('toggle',event=>{
 const card=event.target;
 if(card instanceof HTMLDetailsElement&&card.classList.contains('match-card'))card.querySelector(':scope > summary').setAttribute('aria-expanded',String(card.open));
},true);
const copyTimers=new WeakMap();
async function copyMatchURL(url,button){
 try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);return;}}catch{/* Fall back for browsers without clipboard permission. */}
 const input=document.createElement('textarea');
 input.value=url;input.readOnly=true;input.style.cssText='position:fixed;inset:0 auto auto 0;opacity:0;pointer-events:none';
 document.body.append(input);
 try{input.select();input.setSelectionRange(0,input.value.length);if(!document.execCommand('copy'))throw new Error('Clipboard unavailable');}
 finally{input.remove();if(button.isConnected)button.focus({preventScroll:true});}
}
document.querySelector('#match-list').addEventListener('click',async event=>{
 const button=event.target instanceof Element?event.target.closest('[data-match-share]'):null;
 if(!button)return;
 const slug=button.dataset.matchShare;
 const url=seasonMatches.some(match=>matchSlug(match)===slug)?new URL(`m/${slug}/`,location.origin+'/').href:new URL(`#match-${slug}`,location.origin+'/').href;
 if(navigator.share&&matchMedia('(pointer: coarse)').matches){
  try{await navigator.share({url});return;}catch(error){if(error?.name==='AbortError')return;}
 }
 const status=button.nextElementSibling;
 const icon=button.querySelector('[data-share-icon]'),check=button.querySelector('[data-share-check]');
 clearTimeout(copyTimers.get(button));
 if(status)status.textContent='';
 const reset=()=>{delete button.dataset.copied;icon.removeAttribute('hidden');check.setAttribute('hidden','');if(status)status.textContent='';};
 try{
  await copyMatchURL(url,button);
  button.dataset.copied='true';icon.setAttribute('hidden','');check.removeAttribute('hidden');
  if(status)status.textContent='Link copied';
  copyTimers.set(button,setTimeout(reset,1500));
 }catch{reset();if(status)status.textContent='Could not copy link';}
});
document.querySelector('#print-schedule').addEventListener('click',()=>window.print());
let scheduleResizeFrame=0;
window.addEventListener('resize',()=>{
 cancelAnimationFrame(scheduleResizeFrame);
 scheduleResizeFrame=requestAnimationFrame(()=>{
  if(scheduleColumnCount(document.querySelector('#match-list'))!==scheduleColumns)updateScheduleVisibility();
 });
});
let observer;
function observe(){if(!observer)return;document.querySelectorAll('.reveal:not(.visible)').forEach(el=>observer.observe(el));}
if('IntersectionObserver'in window&&!matchMedia('(prefers-reduced-motion: reduce)').matches){document.documentElement.classList.add('js-motion');observer=new IntersectionObserver(entries=>entries.forEach(x=>{if(x.isIntersecting){x.target.classList.add('visible');observer.unobserve(x.target)}}),{threshold:.08});}
document.querySelectorAll('[data-roster-team]').forEach(b=>b.addEventListener('click',()=>{rosterTeam=b.dataset.rosterTeam;render()}));
document.querySelectorAll('[data-schedule-team]').forEach(b=>b.addEventListener('click',()=>{scheduleTeam=b.dataset.scheduleTeam;render()}));
document.addEventListener('click',event=>{const button=event.target instanceof Element?event.target.closest('[data-result-team]'):null;if(!button)return;const group=button.closest('.shared-results');if(!group)return;for(const tab of group.querySelectorAll('[data-result-team]'))tab.setAttribute('aria-pressed',String(tab===button));for(const panel of group.querySelectorAll('[data-result-panel]'))panel.hidden=panel.dataset.resultPanel!==button.dataset.resultTeam;});
document.querySelector('#copy-calendar-url').addEventListener('click',async event=>{try{await navigator.clipboard.writeText(SEASON_FEED);event.currentTarget.textContent='Link copied';}catch{event.currentTarget.textContent=SEASON_FEED;}});
document.documentElement.classList.add('js-ready');
const menu=document.querySelector('#menu'),nav=document.querySelector('#nav');
const menuOpen=()=>menu.getAttribute('aria-expanded')==='true';
function setMenu(open,restoreFocus=false){
 menu.setAttribute('aria-expanded',String(open));
 nav.classList.toggle('open',open);
 if(restoreFocus)menu.focus({preventScroll:true});
}
menu.addEventListener('click',()=>setMenu(!menuOpen()));
nav.addEventListener('click',event=>{if(event.target.closest('a'))setMenu(false);});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&menuOpen()){event.preventDefault();setMenu(false,true);}
});
document.addEventListener('pointerdown',event=>{
 if(menuOpen()&&!menu.contains(event.target)&&!nav.contains(event.target))setMenu(false);
});
document.querySelector('header').addEventListener('northwest:headerstate',()=>{
 if(menuOpen())setMenu(false,nav.contains(document.activeElement));
});
matchMedia('(max-width: 700px)').addEventListener('change',()=>setMenu(false));
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>b.closest('dialog').close()));document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',event=>{if(event.target===d){const r=d.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)d.close();}}));
initTickerMotion(document.querySelector('.ticker'));
document.addEventListener('toggle',event=>{const card=event.target;if(!(card instanceof HTMLDetailsElement)||!card.classList.contains('match-card')||!card.open||matchMedia('(prefers-reduced-motion: reduce)').matches)return;for(const score of card.querySelectorAll('.score-number[data-score]')){const end=Number(score.dataset.score);if(!Number.isInteger(end))continue;score.textContent='0';const start=performance.now();function tick(now){if(!card.open)return;const fraction=Math.min(1,(now-start)/500);score.textContent=String(Math.round(end*(1-Math.pow(1-fraction,3))));if(fraction<1)requestAnimationFrame(tick)}requestAnimationFrame(tick)}},true);

render();
keepStaticMatches=false;
function refreshMatchDay(){
 if(document.hidden)return;
 const now=new Date(),shared=schedulesIdentical(data.matches),team=shared?'boys':scheduleTeam;
 const match=matchDayFixture(data.matches,team,now)??nextMatch(data.matches,team,now);
 const next=nextMarkup(match,data.matches,now);
 const nextNode=document.querySelector('#next-match');
 if(nextNode.dataset.matchdayMarkup!==next){
  if(nextNode.innerHTML!==next)nextNode.innerHTML=next;
  nextNode.dataset.matchdayMarkup=next;
  const appleOnly=calendarPlatform(navigator.userAgent,navigator.userAgentData?.platform??navigator.platform??'')==='google';
  document.querySelectorAll('#next-match [data-calendar-apple]').forEach(link=>link.hidden=appleOnly);
 }
 void refreshMatchWeather(nextNode.querySelector('[data-match-weather]'),match,now);
}
setInterval(refreshMatchDay,60_000);
document.addEventListener('visibilitychange',refreshMatchDay);
refreshMatchDay();
if(PUBLIC&&'serviceWorker'in navigator)window.addEventListener('load',()=>{
 navigator.serviceWorker.register(new URL('./sw.js',import.meta.url)).then(async registration=>{
  await navigator.serviceWorker.ready;
  const source=cachedMatches??data.matches;
  if(source)registration.active?.postMessage({type:'LAST_GOOD_SCHEDULE',matches:source});
 }).catch(()=>{});
},{once:true});
initScrollEffects();
initDetailsMotion();
function applySheetMatches(matches){
 matches=prepareMatches(matches);
 const list=document.querySelector('#match-list');
 const opened=new Set([...list.querySelectorAll('.match-card[open]')].map(card=>card.dataset.matchKey));
 const selected=new Map([...list.querySelectorAll('.match-card')].map(card=>[
  card.dataset.matchKey,card.querySelector('[data-result-team][aria-pressed="true"]')?.dataset.resultTeam
 ]));
 const focused=document.activeElement?.closest('#match-list .match-card')?.dataset.matchKey;
 list.style.minHeight=`${list.getBoundingClientRect().height}px`;
 data.matches=matches;
 if(PUBLIC&&navigator.serviceWorker?.controller)navigator.serviceWorker.controller.postMessage({type:'LAST_GOOD_SCHEDULE',matches});
 render({updateRoster:false});
 for(const card of list.querySelectorAll('.match-card')){
  if(opened.has(card.dataset.matchKey))card.open=true;
  const team=selected.get(card.dataset.matchKey);
  if(team)card.querySelector(`[data-result-team="${team}"]`)?.click();
  if(card.dataset.matchKey===focused){
   if(card.dataset.scheduleKind==='played')showPlayedMatches=true;
   else if(card.hidden)showAllMatches=true;
  }
 }
 updateScheduleVisibility();
 if(focused)[...list.querySelectorAll('.match-card')].find(card=>card.dataset.matchKey===focused)?.querySelector('summary')?.focus({preventScroll:true});
 requestAnimationFrame(()=>{list.style.minHeight='';});
}
if(sheetLoader){
 if(PUBLIC&&!cachedMatches&&'caches'in window)caches.match(new URL('./offline-schedule.json',import.meta.url)).then(async response=>{
  if(!response)return;
  const matches=await response.json();
  if(Array.isArray(matches)&&matches.length)applySheetMatches(matches);
 }).catch(()=>{});
 if(debug)console.info('[sheet] startup source:',cachedMatches?'saved last-good copy':'built-in schedule (page HTML left as is)');
 const refresh=createSheetRefresh(data.matches,()=>sheetLoader.load(),applySheetMatches);
 const check=()=>{if(!document.hidden)void refresh.check();};
 check();
 setInterval(check,60_000);
 document.addEventListener('visibilitychange',check);
 window.addEventListener('focus',check);
 window.addEventListener('online',check);
}
