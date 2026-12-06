import {sharedMatchLabel,escapeHTML as e,scheduleOrder,upcomingMatches} from './model.mjs';
import {approvedResult,defaultLineupLimits,resultCounts,validateMatchResult} from './match-result.mjs';
import {directionsURL,fixtureFile,fixtureDownload,googleCalendarURL} from './calendar.mjs';
import {matchSlug,matchDayState} from './season-features.mjs';
import {daysUntilMatch,matchWeatherMarkup} from './matchday-weather.mjs';
const matchFmt=(date,options)=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',...options}).format(new Date(date.slice(0,10)+'T12:00:00Z'));
const pinIcon='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 21s7-5.3 7-11a7 7 0 0 0-14 0c0 5.7 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg>';
const calendarIcon='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/></svg>';
const downloadIcon='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3v12m-4-4 4 4 4-4M4 18v3h16v-3"/></svg>';
const chevronIcon='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6"/></svg>';
const checkIcon='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m5 12 4 4L19 6"/></svg>';
const timeText=match=>match.time?new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'UTC'}).format(new Date('2027-01-01T'+match.time+':00Z'))+' CT':null;
export function matchActions(match){const download=fixtureDownload(match);return `<div class="match-actions"><a class="directions-button" href="${e(directionsURL(match))}" target="_blank" rel="noopener">${pinIcon}<span>Directions</span></a><details class="calendar-disclosure"><summary class="calendar-button">${calendarIcon}<span>Add to calendar</span></summary><div class="calendar-options"><a href="${e(googleCalendarURL(match))}" target="_blank" rel="noopener">${calendarIcon}<span>Google Calendar</span></a>${download?`<a data-calendar-apple href="${e(download)}">${downloadIcon}<span>Apple Calendar</span></a>`:''}</div></details></div>`;}
export function nextMarkup(match,matches,now=new Date()){const confirmed=match?.timeStatus==='confirmed'&&match?.locationStatus==='confirmed',days=daysUntilMatch(match,now),dayState=matchDayState(match,now)??(days>=1&&days<=3?'upcoming':null),dayLabel=dayState==='upcoming'?(days===1?'Tomorrow':`In ${days} days`):dayState==='in-progress'?'In progress':dayState==='today'?`Today · ${timeText(match)}`:'';return match?`<div><span class="eyebrow">${e(sharedMatchLabel(matches,match))}<span class="next-season"> · SPRING 2027</span></span><p class="next-opponent">Vikings <span class="gold-text">${match.venue==='Away'?'at':'vs.'}</span> ${e(match.opponent)}</p></div><div class="next-info"><p class="next-details"><strong>${e(matchFmt(match.date,{weekday:'short',month:'short',day:'numeric'}))}</strong><br>${e([match.venue,timeText(match),match.venueName].filter(Boolean).join(' · '))}</p>${dayLabel?`<span class="match-day-state" data-match-day="${dayState}">${e(dayLabel)}</span>`:''}${match.matchType==='district'?'<span class="match-verification is-district">District</span>':''}${confirmed?`<span class="match-verification is-confirmed">${checkIcon}Confirmed</span>`:''}${matchWeatherMarkup(match,now)}${matchActions(match)}</div>`:'<p class="next-opponent">No upcoming match scheduled.</p><p class="next-details">Check the season schedule for updates.</p>';}
function finalDetails(match,result){
 const {wins,losses}=resultCounts(result),limits=result.lineupLimits??defaultLineupLimits;
 const lines=result.lines.map(line=>`<li class="match-result-line"><span>${e(line.type==='singles'?'Singles':'Doubles')} ${line.number}</span><span>${e(line.setScores)}</span><span class="result-chip ${line.outcome==='W'?'win':'loss'}">${line.outcome}</span></li>`).join('');
 const dots=Array.from({length:limits.singles+limits.doubles},(_,i)=>`<span class="result-dot ${result.lines[i]?.outcome==='W'?'win':result.lines[i]?.outcome==='L'?'loss':'unreported'}" aria-hidden="true"></span>`).join('');
 const northwestWon=result.teamScore>result.opponentScore;
 const recap=result.recap?.trim()?`<div class="match-recap"><h4>Recap</h4><p>${e(result.recap)}</p></div>`:result.lines.length?'<div class="match-recap"><h4>Recap</h4><p>Recap not available yet.</p></div>':'';
 const photo=result.photo?`<figure class="match-result-photo"><img src="${e(result.photo.src)}" alt="${e(result.photo.alt)}" width="${result.photo.width}" height="${result.photo.height}" loading="lazy"></figure>`:'';
 const quote=result.quote?`<blockquote class="match-quote"><p>${e(result.quote.text)}</p><footer>${e(result.quote.attribution)}</footer></blockquote>`:'';
 const updated=result.lastUpdated?`<p class="match-updated">Updated manually at ${e(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hour:'numeric',minute:'2-digit'}).format(new Date(result.lastUpdated)))}</p>`:'';
 const results=result.lines.length?`<div class="match-results"><ol>${lines}</ol><div class="result-dots">${dots}</div><p class="result-counts">${wins} ${wins===1?'win':'wins'}, ${losses} ${losses===1?'loss':'losses'}</p></div>`:'';
 const side=recap||photo||quote||updated?`<div class="match-final-side">${recap}${photo}${quote}${updated}</div>`:'';
 return `<div class="match-final-layout${side?' has-side':''}"><div class="match-final-main"><div class="match-scoreboard"><div><span>NORTHWEST</span><strong class="score-number" data-score="${result.teamScore}">${result.teamScore}</strong><span class="result-chip ${northwestWon?'win':'loss'}">${northwestWon?'W':'L'}</span></div><div><span>${e(match.opponent.toUpperCase())}</span><strong class="score-number" data-score="${result.opponentScore}">${result.opponentScore}</strong></div></div>${results}</div>${side}</div>`;
}
function upcomingDetails(match,share){return `<div class="match-upcoming-layout"><div class="match-place"><div class="match-place-heading"><p class="detail-label">TIME & LOCATION</p>${share}</div><p class="match-place-text">${timeText(match)?`<span>${e(timeText(match))}</span>`:''}${match.venueName?`<span>${e(match.venueName)}</span>`:''}</p></div>${matchActions(match)}</div>`;}
function changedDetails(match){const canceled=['canceled','cancelled'].includes(match.status);const newDate=canceled?'No new date scheduled':match.rescheduledDate?`New date: ${matchFmt(match.rescheduledDate,{month:'short',day:'numeric',year:'numeric'})}`:'New date to be confirmed';return `<div class="match-change-detail"><p><del>${e(matchFmt(match.date,{month:'short',day:'numeric',year:'numeric'}))}</del></p><p>${e(newDate)}</p>${match.statusReason?.trim()?`<p>${e(match.statusReason)}</p>`:''}</div>`;}
function sharedResults(match){
 const teams=['boys','girls'].filter(team=>match.teamResults?.[team]?.approved===true);
 if(!teams.length)return '';
 const controls=teams.length>1?`<div class="result-team-switch" role="group" aria-label="Choose team result">${teams.map((team,i)=>`<button type="button" data-result-team="${team}" aria-pressed="${i===0}">${team==='boys'?'Boys':'Girls'}</button>`).join('')}</div>`:'';
 const panels=teams.map((team,i)=>`<section class="team-result-panel" data-result-panel="${team}" ${i?'hidden':''} aria-label="${team==='boys'?'Boys':'Girls'} result">${finalDetails(match,match.teamResults[team])}</section>`).join('');
 return `<div class="shared-results">${controls}${panels}</div>`;
}
export function rowMarkup(match,{graphics=false}={}){
 validateMatchResult(match);
 const matchKey=`${match.team}-${match.matchId??`${match.date}-${match.opponent.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}`}`;
 const slug=matchSlug(match);
 const result=approvedResult(match),final=match.status==='final',changed=['postponed','canceled','cancelled','rescheduled'].includes(match.status);
 const teamStates=['boys','girls'].filter(team=>match.teamResults?.[team]?.approved===true).map(team=>{const r=match.teamResults[team],win=r.teamScore>r.opponentScore;return `<span class="team-final-chip">${team==='boys'?'Boys':'Girls'} FINAL ${r.teamScore}–${r.opponentScore} <span class="result-chip ${win?'win':'loss'}">${win?'W':'L'}</span></span>`;}).join('');
 const outcome=result?result.teamScore>result.opponentScore?'W':'L':'';
 const state=teamStates?`<span class="team-final-states">${teamStates}</span>`:result?`<span class="match-final-state"><strong>FINAL ${result.teamScore}–${result.opponentScore}</strong><span class="result-chip ${outcome==='W'?'win':'loss'}">${outcome}</span></span>`:final?'<span class="match-state-chip">FINAL</span>':changed?`<span class="match-state-chip">${e(match.status==='cancelled'?'CANCELED':match.status.toUpperCase())}</span>`:'';
 const standard=!teamStates&&!result&&!final&&!changed;
 const hasGraphic=graphics===true||graphics instanceof Set&&graphics.has(slug);
 const graphic=hasGraphic?"<a class=\"match-graphic-link\" href=\"m/SLUG/\" aria-label=\"Match graphic\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"4\" y=\"5\" width=\"16\" height=\"14\" rx=\"2\"/><path d=\"m5 16 4-4 4 4 3-3 3 3\"/><circle cx=\"15\" cy=\"9\" r=\"1\"/></svg></a>".replace('SLUG',e(slug)):'';
 const share=`<div class="match-share-row${hasGraphic?' has-graphic-actions':''}"><button type="button" class="match-share" data-match-share="${e(slug)}" aria-label="Copy link to this match"><svg data-share-icon viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg><svg data-share-check hidden viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg></button><span class="match-share-status visually-hidden" role="status" aria-live="polite" aria-atomic="true"></span>${graphic}</div>`;
 const detail=teamStates?sharedResults(match):result?finalDetails(match,result):final?'<div class="match-recap"><h4>Results</h4><p>Results are not available yet.</p></div>':changed?changedDetails(match):upcomingDetails(match,share);
 const finalGraphicHeading=!standard&&hasGraphic?'<div class="match-place-heading match-graphic-final-heading"><p class="detail-label">TIME &amp; LOCATION</p>'+share+'</div>':'';
 return `<details id="match-${e(slug)}" class="match-card match-${e(match.status)}" data-match-key="${e(matchKey)}"><summary class="match-card-summary"><span class="match-date-chip"><span>${e(matchFmt(match.date,{month:'short'}).toUpperCase())}</span><strong>${e(matchFmt(match.date,{day:'2-digit'}))}</strong></span><span class="match-card-title"><span class="match-opponent-name">${e(match.opponent)}</span><span class="match-card-meta"><span class="match-venue-chip">${e(match.venue)}</span>${match.matchType==='district'?'<span class="match-verification is-district">District</span>':''}${!final&&!changed&&match.timeStatus==='confirmed'&&match.locationStatus==='confirmed'?`<span class="match-verification is-confirmed">${checkIcon}Confirmed</span>`:''}${result||teamStates?state:''}</span></span><span class="match-card-end">${result||teamStates?'':state}<span class="match-expand-icon">${chevronIcon}</span></span></summary><div class="match-panel"><div class="match-panel-inner">${finalGraphicHeading}${detail}${standard||hasGraphic?'':share}</div></div></details>`;
}

/* One markup path for pre-rendered HTML and Sheet refreshes. No rows are
   hidden in the generated HTML: the browser progressively enhances it. */
export function scheduleMarkup(matches,now=new Date(),{graphics=false}={}){
 const ordered=scheduleOrder(matches);
 const upcoming=new Set(upcomingMatches(ordered,ordered[0]?.team,now));
 const hasResults=ordered.some(match=>approvedResult(match)||['boys','girls'].some(team=>match.teamResults?.[team]?.approved===true));
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const played=hasResults?ordered.filter(match=>match.status==='final'||(match.status==='scheduled'&&match.date.slice(0,10)<today)):[];
 const playedSet=new Set(played);
 const months=new Map();
 for(const match of ordered){
  if(playedSet.has(match))continue;
  const month=match.date.slice(0,7);
  if(!months.has(month))months.set(month,[]);
  months.get(month).push(match);
 }
 const row=(match,group,kind)=>rowMarkup(match,{graphics}).replace('<details ',`<details data-schedule-group="${e(group)}" data-schedule-kind="${kind}" `);
 const sections=[...months].map(([month,rows])=>`<h3 class="schedule-month" data-schedule-heading="${e(month)}">${e(matchFmt(rows[0].date,{month:'long'}).toUpperCase())}</h3>`+rows.map(match=>row(match,month,upcoming.has(match)?'upcoming':'other')).join('')).join('');
 const allButton='<button type="button" class="schedule-more" data-schedule-more aria-controls="match-list" aria-expanded="false" hidden>Show all matches</button>';
 const playedRows=played.length?`<h3 class="schedule-month" data-schedule-heading="played">Played</h3><button type="button" class="schedule-more" data-schedule-played aria-expanded="false" hidden>Played</button>${played.map(match=>row(match,'played','played')).join('')}`:'';
 const printRows=ordered.map(match=>`<tr><td>${e(matchFmt(match.date,{month:'short',day:'numeric'}))}</td><td>${e(match.opponent)}</td><td>${e(match.venue)}</td><td>${e(timeText(match)??'TBA')}</td><td>${e(match.venueName)}</td></tr>`).join('');
 const printTable=`<table class="print-schedule"><caption>2027 Tennis Schedule</caption><thead><tr><th>Date</th><th>Opponent</th><th>Home/Away</th><th>Time</th><th>Location</th></tr></thead><tbody>${printRows}</tbody></table>`;
 return sections+allButton+playedRows+printTable;
}

/* Recaps use approved result data only. Shared fixtures may carry both teams
   on each record, so deduplicate by fixture and team before rendering. */
export function recapMarkup(matches,showScores){
 if(!showScores)return '';
 const seen=new Set(),entries=[];
 for(const match of scheduleOrder(matches).reverse()){
  if(match.status!=='final')continue;
  const results=match.teamResults?Object.entries(match.teamResults):[[match.team,approvedResult(match)]];
  for(const [team,result] of results){
   if(!['boys','girls'].includes(team)||result?.approved!==true)continue;
   const key=JSON.stringify([match.matchId??[match.date,match.opponent,match.venue],team]);
   if(seen.has(key))continue;
   seen.add(key);
   const label=team==='boys'?'BOYS TENNIS':'GIRLS TENNIS';
   entries.push(`<article class="recap-entry"><p class="recap-date">${e(matchFmt(match.date,{month:'short',day:'numeric'}))} · ${label}</p><h3>${e(match.opponent)}</h3><p class="recap-score">FINAL ${result.teamScore}–${result.opponentScore}</p>${result.recap?.trim()?`<p class="recap-text">${e(result.recap)}</p>`:''}</article>`);
  }
 }
 return entries.join('');
}
