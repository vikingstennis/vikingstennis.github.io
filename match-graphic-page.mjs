import {SHOW_SCORES} from './approval-runtime.mjs';
import {SHEET_CSV_URLS} from './sheet-config.mjs';
import {csvObjects} from './sheet-data.mjs';
import {renderMatchGraphic} from './match-graphics.mjs';

const fixtureID=/^20\d{2}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const timeStamp=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const allowedFormats=new Set(['post','story','link']);
const scorePattern=/^(?:[0-9]|0[0-9]|1[0-9]|20)$/;

export function findApprovedScore(csv,matchId,team){
 if(!fixtureID.test(matchId)||matchId.length>80||!['boys','girls'].includes(team))return null;
 let latest,stamp=0;
 for(const row of csvObjects(csv,'results')){
  if(row.match_id!==matchId||row.team!==team)continue;
  const at=row.last_updated?Date.parse(row.last_updated):0;
  if(row.last_updated&&(!timeStamp.test(row.last_updated)||!Number.isFinite(at)))continue;
  if(latest===undefined||at>=stamp){latest=row;stamp=at;}
 }
 if(latest?.approved!=='TRUE'||latest.status!=='final'||!scorePattern.test(latest.northwest_score)||!scorePattern.test(latest.opponent_score))return null;
 const teamScore=Number(latest.northwest_score),opponentScore=Number(latest.opponent_score);
 return teamScore===opponentScore?null:{teamScore,opponentScore};
}

export function resultsFeedURL(value){
 try{
  const url=new URL(value);
  if(url.origin==='https://docs.google.com'&&!url.username&&!url.password&&/^\/spreadsheets\/d\/e\/[\w-]+\/pub$/.test(url.pathname)&&/^\d+$/.test(url.searchParams.get('gid')??'')&&url.searchParams.get('output')==='csv')return url;
 }catch{/* No authorized results feed. */}
 return null;
}

const dateLabel=(month,day)=>['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'][Number(month)-1]+'-'+day;
export function graphicFilename(matchId,kind,format){
 const parsed=/^20\d{2}-(\d{2})-(\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(matchId);
 if(!parsed||!allowedFormats.has(format)||!['preview','final'].includes(kind)||Number(parsed[1])<1||Number(parsed[1])>12)throw Error('Invalid graphic file name');
 return 'nwhs-vs-'+parsed[3]+'-'+dateLabel(parsed[1],parsed[2])+'-'+kind+'-'+format+'.png';
}

export async function stripPngMetadata(blob){
 const input=new Uint8Array(await blob.arrayBuffer());
 const signature=[137,80,78,71,13,10,26,10];
 if(!signature.every((v,i)=>input[i]===v))throw Error('Invalid PNG output');
 const view=new DataView(input.buffer),chunks=[input.slice(0,8)];
 let offset=8,ended=false;
 while(offset+12<=input.length){
  const length=view.getUint32(offset),end=offset+length+12;
  if(end>input.length)throw Error('Invalid PNG length');
  const type=String.fromCharCode(...input.subarray(offset+4,offset+8));
  if(['IHDR','PLTE','IDAT','IEND','tRNS'].includes(type))chunks.push(input.slice(offset,end));
  offset=end;
  if(type==='IEND'){ended=true;break;}
 }
 if(!ended)throw Error('Invalid PNG footer');
 return new Blob(chunks,{type:'image/png'});
}

const pngBlob=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Could not create graphic PNG')),'image/png'));

async function getScore(url,matchId,team){
 if(!url)return null;
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),7000);
 try{
  const response=await fetch(url,{cache:'no-store',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
  if(!response.ok)return null;
  return findApprovedScore(await response.text(),matchId,team);
 }catch{return null;}
 finally{clearTimeout(timeout);}
}

function initialize(root){
 const store=root.querySelector('[data-graphic-state]');
 if(!store)return;
 let state;
 try{state=JSON.parse(store.textContent);}catch{return;}
 const {spec,matchId,team,alt}=state;
 if(!spec||!fixtureID.test(matchId)||!['boys','girls'].includes(team))return;
 const baseURL=new URL('../../',location.href);
 const $=selector=>root.querySelector(selector);
 const controls=$('[data-graphic-controls]'),staticImage=$('[data-static-preview]'),display=$('[data-match-graphic]');
 const dl=$('[data-graphic-download]'),share=$('[data-graphic-share]'),status=$('[data-graphic-status]'),caption=$('#graphic-caption');
 const fallback=$('[data-image-fallback]'),fallbackLink=$('[data-image-link]'),exports=$('.graphic-exports');
 const formatControls=[...root.querySelectorAll('[data-graphic-format]')];
 const url=SHOW_SCORES?resultsFeedURL(SHEET_CSV_URLS.results):null;
 let format='link',kind='preview',approved=null,out=null,revision=0,inFlight=false,variants=null;
 const say=message=>{status.textContent=message;};
 function buttons(ready){dl.disabled=!ready;share.disabled=!ready;}
 function showStatic(){display.hidden=true;delete display.dataset.ready;staticImage.hidden=false;}
 function clearOutput(){
  if(out) { const old=out.url;setTimeout(()=>URL.revokeObjectURL(old),60000); }
  out=null;buttons(false);fallback.hidden=true;fallbackLink.removeAttribute('href');
 }
 function updateControls(){
  for(const button of formatControls)button.setAttribute('aria-pressed',String(button.dataset.graphicFormat===format));
  if(!approved&&variants){
   const focused=variants.contains(document.activeElement);
   variants.remove();variants=null;
   if(focused)formatControls.find(button=>button.dataset.graphicFormat===format)?.focus({preventScroll:true});
  }
  if(approved&&!variants){
   variants=document.createElement('div');
   variants.className='graphic-variant';variants.setAttribute('role','group');variants.setAttribute('aria-label','Match graphic type');variants.dataset.graphicVariant='';
   for(const [value,label] of [['preview','Preview'],['final','Final']]){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.graphicKind=value;
    b.addEventListener('click',()=>{if(kind!==value){kind=value;void render();}});
    variants.append(b);
   }
   exports.before(variants);
  }
  if(variants)for(const b of variants.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.graphicKind===kind));
 }
 async function render(){
  const id=++revision, selected=format, variant=kind;
  const useFinal=variant==='final'&&approved!==null;
  const selectedScore=useFinal?{team:approved.teamScore,opponent:approved.opponentScore,outcome:approved.teamScore>approved.opponentScore?'W':'L'}:null;
  const label=useFinal?alt.replace('Match preview graphic','Approved final graphic')+'; final Northwest '+approved.teamScore+', opponent '+approved.opponentScore:alt;
  clearOutput();showStatic();updateControls();controls.dataset.graphicSelected=selected;controls.dataset.graphicKind=variant;
  caption.textContent=useFinal?'Approved final score':'Match preview';say('');
  try{
   const buffer=document.createElement('canvas');
   await renderMatchGraphic(buffer,{...spec,score:selectedScore},{format:selected,baseURL});
   const blob=await stripPngMetadata(await pngBlob(buffer));
   if(id!==revision)return;
   display.width=buffer.width;display.height=buffer.height;
   display.getContext('2d').drawImage(buffer,0,0);
   display.setAttribute('aria-label',label);display.dataset.ready='true';
   if(selected!=='link'||useFinal){staticImage.hidden=true;display.hidden=false;}
   out={blob,url:URL.createObjectURL(blob),name:graphicFilename(matchId,variant,selected)};buttons(true);
  }catch{
   if(id!==revision)return;
   say('This graphic could not be prepared. Try another format.');
  }
 }
 function download(){
  if(!out)return;
  const a=document.createElement('a');
  if('download' in a){
   a.href=out.url;a.download=out.name;root.body.append(a);a.click();a.remove();say('Download started.');
  }else{
   fallbackLink.href=out.url;fallback.hidden=false;fallbackLink.focus();window.open(out.url,'_blank','noopener');
  }
 }
 dl.addEventListener('click',download);
 share.addEventListener('click',async()=>{
  if(!out)return;
  const saved=out,savedRevision=revision;
  try{
   const file=new File([saved.blob],saved.name,{type:'image/png'});
   if(navigator.share&&navigator.canShare?.({files:[file]})){
    await navigator.share({files:[file]});if(savedRevision===revision)say('Graphic shared.');return;
   }
  }catch(error){if(error?.name==='AbortError')return;}
  if(savedRevision===revision)download();
 });
 for(const button of formatControls)button.addEventListener('click',()=>{
  const selected=button.dataset.graphicFormat;
  if(allowedFormats.has(selected)&&format!==selected){format=selected;void render();}
 });
 async function refresh(){
  if(!url||root.hidden||inFlight)return;
  inFlight=true;
  try{
   const newest=await getScore(url,matchId,team);
   if(newest?.teamScore===approved?.teamScore&&newest?.opponentScore===approved?.opponentScore)return;
   approved=newest;kind=approved?'final':'preview';void render();
  }finally{inFlight=false;}
 }
 controls.hidden=false;void render();
 if(url){void refresh();setInterval(refresh,60000);root.addEventListener('visibilitychange',refresh);}
}

if(typeof document!=='undefined')initialize(document);
