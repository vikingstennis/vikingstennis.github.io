import {matchSlug} from './season-features.mjs';

export const GRAPHIC_FORMATS=Object.freeze({
 post:Object.freeze({width:1080,height:1350}),
 story:Object.freeze({width:1080,height:1920}),
 link:Object.freeze({width:1200,height:630})
});
export const GRAPHIC_TEMPLATES=Object.freeze(['giant-stack','diagonal-split','vertical-type','date-numeral','court-hero','ticket-stub','scoreboard-strip','centered-crest']);
export const GRAPHIC_PALETTES=Object.freeze([
 Object.freeze({id:'forest-gold',base:'#123e2d',panel:'#092a20',quiet:'#1e503c',accent:'#e9bb49',pale:'#f5f3eb',line:'#45704f'}),
 Object.freeze({id:'cream-court',base:'#f5f3eb',panel:'#fffdf6',quiet:'#e1e9d6',accent:'#e9bb49',pale:'#faf8f0',line:'#b2c7a1'}),
 Object.freeze({id:'dark-lawn',base:'#092a20',panel:'#123e2d',quiet:'#385d3a',accent:'#ced98c',pale:'#f5f3eb',line:'#526845'}),
 Object.freeze({id:'gold-block',base:'#e9bb49',panel:'#f5f3eb',quiet:'#f5d477',accent:'#123e2d',pale:'#fff8e3',line:'#a17f31'})
]);
const scoreValid=n=>Number.isInteger(n)&&n>=0&&n<=20;
const clean=(s,max)=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').trim().replace(/\s+/g,' ').slice(0,max):'';
const hash=s=>{let h=2166136261;for(const c of String(s)){h^=c.codePointAt(0);h=Math.imul(h,16777619);}return h>>>0;};
const rank=(seed,key)=>hash(seed+'|'+key);
function optionsForSeason(rows,choices,label,avoidCombined){
 const full=(1<<choices.length)-1;
 const groups=[...new Set(rows.map(r=>r.group))].sort();
 const masks=groups.map(()=>0),previous=groups.map(()=>-1),picks=[];
 const dead=new Set();
 // The slug ranks eligible choices. A memoized backtrack resolves the rare
 // final slot in a team block that would otherwise equal the previous graphic
 // from the other team in the combined chronological stream.
 function walk(i,last){
  if(i===rows.length)return true;
  const key=[i,last,...masks,...previous].join('/');
  if(dead.has(key))return false;
  const {slug,group}=rows[i],g=groups.indexOf(group);
  const oldMask=masks[g],oldPrev=previous[g],available=oldMask||full;
  const ranked=choices.map((_,j)=>j).filter(j=>(available&(1<<j))&&j!==oldPrev&&(!avoidCombined||j!==last))
   .sort((x,y)=>rank(slug+'|'+label,choices[x])-rank(slug+'|'+label,choices[y])||x-y);
  for(const j of ranked){
   picks[i]=choices[j];masks[g]=available&~(1<<j);previous[g]=j;
   if(walk(i+1,avoidCombined?j:-1))return true;
  }
  masks[g]=oldMask;previous[g]=oldPrev;dead.add(key);
  return false;
 }
 return walk(0,-1)?picks:null;
}
export function planGraphicVariants(matches){
 const seen=new Set(),rows=[];
 for(const match of matches){
  const slug=matchSlug(match);
  if(seen.has(slug))continue;
  seen.add(slug);rows.push({slug,group:match.team});
 }
 const palettes=GRAPHIC_PALETTES.map(p=>p.id);
 const solve=(pool,label)=>optionsForSeason(rows,pool,label,true)??optionsForSeason(rows,pool,label,false);
 const t=solve(GRAPHIC_TEMPLATES,'layout'),p=solve(palettes,'palette');
 return new Map(rows.map(({slug},i)=>[slug,Object.freeze({template:t[i],palette:p[i],seed:hash(slug)})]));
}
const photoPath=/^assets\/gallery\/[a-z0-9_-]+\.(?:png|webp|jpe?g)$/i;
function approvedPhoto(photo,gallery){
 const path=typeof photo==='string'?photo:photo?.src;
 if(typeof path!=='string'||!photoPath.test(path)||!Array.isArray(gallery))return null;
 const entry=gallery.find(row=>row&&row.src===path&&row.approved===true&&row.graphicOk===true);
 return entry?{src:path,approved:true,graphicOk:true}:null;
}
const shortDate=new Intl.DateTimeFormat('en-US',{month:'short',timeZone:'UTC'});
const niceDate=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
const prefTime=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'UTC'});
export function createGraphicSpec(match,{index=0,variant,approvedScore,photo,gallery}={}){
 const slug=matchSlug(match),seed=hash(slug);
 const n=Number.isSafeInteger(index)&&index>=0?index:0;
 const template=GRAPHIC_TEMPLATES.includes(variant?.template)?variant.template:GRAPHIC_TEMPLATES[n%GRAPHIC_TEMPLATES.length];
 const palette=GRAPHIC_PALETTES.some(p=>p.id===variant?.palette)?variant.palette:GRAPHIC_PALETTES[n%GRAPHIC_PALETTES.length].id;
 const date=/^\d{4}-\d{2}-\d{2}$/.test(match.date??'')?new Date(match.date+'T12:00:00Z'):null;
 const validDate=date&&Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===match.date;
 const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(match.time??'')&&match.timeZone==='America/Chicago'?prefTime.format(new Date('2027-01-01T'+match.time+':00Z'))+' CT':'';
 const venue=match.venue==='Home'?'HOME':match.venue==='Away'?'AWAY':'';
 const opponent=clean(match.opponent,72);
 if(!validDate||!opponent||!venue)throw new Error('Match graphic requires a valid fixture date, opponent and home/away status');
 let score=null;
 if(match.status==='final'&&approvedScore?.approved===true&&scoreValid(approvedScore.teamScore)&&scoreValid(approvedScore.opponentScore)&&approvedScore.teamScore!==approvedScore.opponentScore){
  const a=approvedScore.teamScore,b=approvedScore.opponentScore;
  score={team:a,opponent:b,outcome:a>b?'W':'L'};
 }
 // This explicit allowlist never serializes an address, lineup, recap, player,
 // other raw result fields, a private approval source, or unapproved media.
 return {
  slug,template,palette,seed,opponent,venue,venueName:clean(match.venueName,100),
  day:String(date.getUTCDate()).padStart(2,'0'),month:shortDate.format(date).toUpperCase(),
  date:niceDate.format(date),time,district:match.matchType==='district',
  score,photo:approvedPhoto(photo,gallery)
 };
}

const FONT_H='NW Graphic Heading',FONT_B='NW Graphic Body';
const fontLoads=new WeakMap();
const defaultBase=new URL('./',import.meta.url);
const asset=(s,base)=>new URL(s,base??defaultBase);
export async function loadGraphicFonts({baseURL,document:doc=globalThis.document}={}){
 if(!doc?.fonts)throw new Error('Match graphic typography requires a browser document');
 const F=doc.defaultView?.FontFace??globalThis.FontFace;
 if(typeof F!=='function')throw new Error('FontFace is unavailable');
 let cache=fontLoads.get(doc);if(!cache){cache=new Map();fontLoads.set(doc,cache);}
 const key=String(asset('./',baseURL));
 if(!cache.has(key)){
  const fonts=[
   new F(FONT_H,'url('+JSON.stringify(String(asset('assets/fonts/barlow-condensed-800.woff2',key)))+')',{weight:'800',style:'normal'}),
   new F(FONT_B,'url('+JSON.stringify(String(asset('assets/fonts/dm-sans-variable.woff2',key)))+')',{weight:'100 900',style:'normal'})
  ];
  cache.set(key,Promise.all(fonts.map(f=>f.load())).then(faces=>{faces.forEach(f=>doc.fonts.add(f));return faces;}).catch(err=>{cache.delete(key);throw err;}));
 }
 return cache.get(key);
}

const colorTriplet=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
export function graphicContrast(fg,bg){
 const lum=s=>colorTriplet(s).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
 const f=lum(fg),b=lum(bg);return (Math.max(f,b)+.05)/(Math.min(f,b)+.05);
}
function ink(bg,preferred='#123e2d'){
 return [preferred,'#123e2d','#092a20','#f5f3eb','#fffdf6','#000000','#ffffff'].find(c=>graphicContrast(c,bg)>=4.5);
}
const rect=(c,z,fill)=>{c.fillStyle=fill;c.fillRect(z.x,z.y,z.w,z.h);};
const line=(c,color,width,...points)=>{c.strokeStyle=color;c.lineWidth=width;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();};
function polygon(c,color,points){c.fillStyle=color;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();}
function grid(c,z,p,mode){
 const x=z.x,y=z.y,w=z.w,h=z.h,k=p.line;
 c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
 if(mode===0){
  for(let i=1;i<8;i++)line(c,k,3,[x+w*i/8,y],[x+w*i/8,y+h]);
  for(let i=1;i<6;i++)line(c,k,3,[x,y+h*i/6],[x+w,y+h*i/6]);
 }else if(mode===1){
  for(let i=-3;i<9;i++)line(c,k,4,[x+w*i/6,y+h],[x+w*(i+4)/6,y]);
 }else if(mode===2){
  c.strokeStyle=k;c.lineWidth=5;
  for(let i=1;i<6;i++)c.strokeRect(x+w*i*.06,y+h*i*.06,w*(1-i*.12),h*(1-i*.12));
  line(c,k,5,[x,y+h*.5],[x+w,y+h*.5]);
 }else{
  c.strokeStyle=k;c.lineWidth=4;c.strokeRect(x+w*.14,y+h*.12,w*.72,h*.76);
  for(const f of [.26,.5,.74])line(c,k,4,[x+w*f,y+h*.12],[x+w*f,y+h*.88]);
  for(const f of [.34,.66])line(c,k,4,[x+w*.14,y+h*f],[x+w*.86,y+h*f]);
 }
 c.restore();
}
const local=(z,x,y,w,h)=>({x:z.x+z.w*x,y:z.y+z.h*y,w:z.w*w,h:z.h*h});
function curve(c,x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
function drawingGeometry(safe,format,template){
 const wide=format==='link';
 const regions={
 'giant-stack':wide?{status:[0,.025,1,.11],hero:[0,.15,.74,.60],meta:[0,.80,1,.19],mark:[.78,.15,.22,.60]}:{status:[0,.015,1,.095],hero:[0,.14,1,.48],meta:[0,.68,1,.27],mark:[.72,.59,.28,.07]},
 'diagonal-split':wide?{status:[.035,.02,.54,.105],hero:[.035,.17,.62,.66],meta:[.685,.17,.305,.70],mark:[.03,.84,.62,.10]}:{status:[.04,.02,.72,.09],hero:[.04,.16,.88,.45],meta:[.22,.66,.74,.28],mark:[0,.65,.16,.30]},
 'vertical-type':wide?{status:[.145,0,.84,.10],hero:[.145,.14,.85,.59],meta:[.145,.77,.85,.23],mark:[0,0,.115,1]}:{status:[.19,.02,.76,.085],hero:[.19,.14,.76,.49],meta:[.19,.68,.76,.27],mark:[0,0,.14,1]},
 'date-numeral':wide?{status:[.35,.02,.64,.10],hero:[.35,.16,.64,.64],meta:[0,.84,1,.16],mark:[0,.02,.31,.78]}:{status:[.35,.025,.61,.09],hero:[.35,.14,.61,.55],meta:[.02,.75,.96,.22],mark:[.02,.025,.28,.65]},
 'court-hero':wide?{status:[.20,.025,.60,.10],hero:[.09,.20,.82,.54],meta:[.04,.80,.92,.19],mark:[0,.135,1,.62]}:{status:[.14,.02,.72,.09],hero:[.08,.23,.84,.40],meta:[.09,.72,.82,.23],mark:[0,.128,1,.57]},
 'ticket-stub':wide?{status:[.025,.05,.67,.12],hero:[.025,.215,.67,.65],meta:[.735,.105,.24,.80],mark:[0,.91,.70,.07]}:{status:[.05,.04,.90,.09],hero:[.05,.165,.90,.485],meta:[.05,.71,.90,.25],mark:[.05,.655,.90,.035]},
 'scoreboard-strip':wide?{status:[0,.02,.995,.14],hero:[0,.23,.995,.48],meta:[0,.77,.995,.22],mark:[0,.169,.995,.045]}:{status:[0,.025,1,.11],hero:[0,.23,1,.45],meta:[0,.75,1,.22],mark:[0,.145,1,.065]},
 'centered-crest':wide?{status:[.08,.055,.56,.105],hero:[.05,.22,.62,.48],meta:[.03,.77,.94,.22],mark:[.72,.17,.22,.52]}:{status:[.09,.02,.82,.09],hero:[.055,.31,.89,.39],meta:[.07,.76,.86,.21],mark:[.33,.12,.34,.17]}
 }[template]??null;
 return Object.fromEntries(Object.entries(regions).map(([id,r])=>[id,local(safe,...r)]));
}
const styleFont=(c,size,headline,weight)=>{c.font=String(weight??(headline?800:700))+' '+size+'px "'+(headline?FONT_H:FONT_B)+'"';};
function linesFor(c,txt,width){
 const out=[];
 for(const part of txt.split('\n')){
  let row='';
  for(const word of part.split(' ')){
   if(!word)continue;
   const next=row?row+' '+word:word;
   if(row&&c.measureText(next).width>width){out.push(row);row=word;}else row=next;
  }
  if(row)out.push(row);
 }
 return out;
}
function paint(c,metrics,id,input,zone,bg,{max=59,min=12,headline=false,align='left',spacing=1.03,weight,color,maxLines=4,pad=.05}={}){
 if(!input)return;
 const fg=ink(bg,color),padding=Math.max(4,Math.min(zone.w,zone.h)*pad);
 const left=zone.x+padding,right=zone.x+zone.w-padding,available=right-left,availableH=zone.h-2*padding;
 const capsMetric=t=>{const m=c.measureText(t);return {width:m.width,l:m.actualBoundingBoxLeft??0,r:m.actualBoundingBoxRight??m.width,a:m.actualBoundingBoxAscent??0,d:m.actualBoundingBoxDescent??0};};
 let draw=null;
 c.textBaseline='alphabetic';c.textAlign='left';
 for(let px=Math.floor(max);px>=min;px--){
  styleFont(c,px,headline,weight);
  const rows=linesFor(c,input,available);
  if(!rows.length||rows.length>maxLines)continue;
  const actual=rows.map(capsMetric),rowHeight=px*spacing;
  const txtHeight=actual[0].a+rowHeight*(rows.length-1)+actual.at(-1).d;
  if(txtHeight>availableH||actual.some(m=>Math.max(m.width,m.l+m.r)+2>available))continue;
  draw={px,rows,actual,rowHeight,txtHeight};break;
 }
 if(!draw)throw new Error('Match graphic text does not fit: '+id);
 const {px,rows,actual,rowHeight,txtHeight}=draw;
 styleFont(c,px,headline,weight);c.fillStyle=fg;
 let baseline=zone.y+(zone.h-txtHeight)/2+actual[0].a;
 rows.forEach((value,i)=>{
  const m=actual[i],vis=m.l+m.r;
  const x=align==='center'?(left+right-vis)/2+m.l:align==='right'?right-m.r:left+Math.max(0,m.l);
  c.fillText(value,x,baseline);
  metrics.text.push({id,text:value,x:x-m.l,y:baseline-m.a,width:vis,height:m.a+m.d,contrast:graphicContrast(fg,bg),fontSize:px,fontWeight:weight??(headline?800:700),foreground:fg,background:bg});
  baseline+=rowHeight;
 });
}
function hero(c,metrics,z,spec,p,format,bg,align){
 rect(c,z,bg);
 const ff=format==='link'?.83:1;
 const status=spec.score?spec.score.outcome+'  '+spec.score.team+'–'+spec.score.opponent:'';
 const extra=spec.score?.outcome? .23 : 0;
 const top=local(z,.035,0,.93,.28);
 paint(c,metrics,'vikings','VIKINGS',top,bg,{max:136*ff,min:24,headline:true,align,color:p.accent,maxLines:1});
 const opponent=local(z,.035,.28,.93,.70-extra);
 paint(c,metrics,'opponent',(spec.venue==='AWAY'?'@ ':'VS. ')+spec.opponent.toUpperCase(),opponent,bg,{
  max:188*ff,min:18,headline:true,align,color:p.pale,maxLines:3,spacing:.94,pad:.025
 });
 if(status){
  const scoreBox=local(z,.035,.765,.93,.21);
  const stripe=p.accent;rect(c,scoreBox,stripe);
  paint(c,metrics,'score',status,scoreBox,stripe,{max:74*ff,min:21,headline:true,align,maxLines:1});
 }
}
function meta(c,metrics,z,spec,p,format,style){
 const bg=style==='contrast'?p.pale:style==='gold'?p.accent:p.panel;
 rect(c,z,bg);
 const wide=format==='link'&&z.w>600;
 const row=(id,value,zone,max=43,headline=false)=>paint(c,metrics,id,value,zone,bg,{max,min:12,headline,maxLines:id==='venue'?3:2,spacing:1.12,pad:.07});
 if(wide){
  row('date',spec.date,local(z,.015,.04,.25,.92),41,true);
  row('time',spec.time,local(z,.28,.04,.22,.92),31);
  row('venue',spec.venueName,local(z,.52,.04,.465,.92),30);
  line(c,p.line,2,[z.x+z.w*.27,z.y+z.h*.21],[z.x+z.w*.27,z.y+z.h*.79]);
  line(c,p.line,2,[z.x+z.w*.5,z.y+z.h*.21],[z.x+z.w*.5,z.y+z.h*.79]);
 }else{
  const rail=format==='link';
  if(rail){
   row('date',spec.date,local(z,.05,.08,.9,.28),40,true);
   row('time',spec.time,local(z,.05,.40,.9,.15),30);
   row('venue',spec.venueName,local(z,.05,.61,.9,.33),30);
  }else{
   row('date',spec.date,local(z,.03,.02,.47,.48),51,true);
   row('time',spec.time,local(z,.52,.02,.45,.48),40);
   line(c,p.line,2,[z.x+z.w*.045,z.y+z.h*.51],[z.x+z.w*.955,z.y+z.h*.51]);
   row('venue',spec.venueName,local(z,.03,.55,.94,.41),39);
  }
 }
}
function banner(c,metrics,z,spec,p,style){
 const bg=style==='reverse'?p.panel:p.accent;
 rect(c,z,bg);
 const a=local(z,.02,.03,.43,.94),b=local(z,.455,.03,spec.district ? .235 : .525,.94);
 paint(c,metrics,'type',spec.score?'MATCH FINAL':'MATCH PREVIEW',a,bg,{max:42,min:14,headline:true,maxLines:1});
 paint(c,metrics,'status',spec.venue,b,bg,{max:34,min:13,weight:900,align:'right',maxLines:1});
 if(spec.district){
  const tag=local(z,.725,.145,.255,.71),gold='#e9bb49';
  rect(c,tag,gold);
  c.strokeStyle='#092a20';c.lineWidth=2;c.strokeRect(tag.x+1,tag.y+1,tag.w-2,tag.h-2);
  paint(c,metrics,'district','DISTRICT',tag,gold,{max:28,min:12,weight:900,align:'center',maxLines:1});
 }
}
async function readImage(doc,src,baseURL){
 const ImageCtor=doc.defaultView?.Image??globalThis.Image;
 if(typeof ImageCtor!=='function')return null;
 const image=new ImageCtor();
 image.src=String(asset(src,baseURL));
 try{await image.decode();return image;}catch{return null;}
}
function duotone(doc,ctx,img,z,p){
 const mini=doc.createElement('canvas');mini.width=300;mini.height=Math.max(1,Math.round(300*z.h/z.w));
 const a=mini.getContext('2d',{willReadFrequently:true}),scale=Math.max(mini.width/img.naturalWidth,mini.height/img.naturalHeight);
 const dw=img.naturalWidth*scale,dh=img.naturalHeight*scale;
 a.drawImage(img,(mini.width-dw)/2,(mini.height-dh)/2,dw,dh);
 const frame=a.getImageData(0,0,mini.width,mini.height),d=frame.data;
 const dark=colorTriplet(p.panel==='#fffdf6'||p.panel==='#f5f3eb'?'#092a20':p.panel),light=colorTriplet(p.accent==='#123e2d'?p.pale:p.accent);
 for(let i=0;i<d.length;i+=4){
  const n=i/4,px=n%mini.width,py=Math.floor(n/mini.width);
  const l=(d[i]*.2126+d[i+1]*.7152+d[i+2]*.0722)/255,screen=(px%4<2&&py%4<2)?-.10:.03;
  const t=Math.min(1,Math.max(0,l*.87+screen));
  for(let k=0;k<3;k++)d[i+k]=dark[k]+(light[k]-dark[k])*t;
 }
 a.putImageData(frame,0,0);
 ctx.drawImage(mini,z.x,z.y,z.w,z.h);
}
async function artwork(c,metrics,canvas,z,regions,spec,p,format,baseURL){
 const {mark,status,hero:hz,meta:mz}=regions,t=spec.template;
 const seed=spec.seed>>>0,doc=canvas.ownerDocument;
 const image=spec.photo?.approved===true&&spec.photo?.graphicOk===true&&photoPath.test(spec.photo.src)
  ?await readImage(doc,spec.photo.src,baseURL):null;
 const imagePanel=box=>{
  if(!image)return false;
  try{duotone(doc,c,image,box,p);metrics.photoUsed=true;return true;}catch{return false;}
 };
 if(t==='giant-stack'){
  grid(c,z,p,0);rect(c,local(z,0,.10,1,.025),p.accent);rect(c,mark,p.quiet);
  const br=local(mark,.08,.08,.84,.84);if(!imagePanel(br))grid(c,br,p,3);
 }else if(t==='diagonal-split'){
  polygon(c,p.quiet,[[z.x,z.y],[z.x+z.w*.91,z.y],[z.x+z.w*.29,z.y+z.h],[z.x,z.y+z.h]]);
  grid(c,z,p,1);if(!imagePanel(mark))rect(c,mark,p.accent);
 }else if(t==='vertical-type'){
  const photo=imagePanel(mark);if(!photo)rect(c,mark,p.accent);
  'TENNIS'.split('').forEach((ch,i)=>{
   const letter=local(mark,.17,.07+i*.143,.66,.128);
   if(photo)rect(c,letter,p.accent);
   paint(c,metrics,'rail-'+i,ch,letter,p.accent,{max:73,min:16,headline:true,align:'center',maxLines:1});
  });
  grid(c,local(z,.15,.105,.85,.895),p,2);
 }else if(t==='date-numeral'){
  rect(c,mark,p.accent);
  paint(c,metrics,'day',spec.day,local(mark,.01,.075,.98,.64),p.accent,{max:330,min:34,headline:true,maxLines:1,align:'center',pad:.045});
  line(c,ink(p.accent),4,[mark.x+mark.w*.18,mark.y+mark.h*.74],[mark.x+mark.w*.82,mark.y+mark.h*.74]);
  paint(c,metrics,'month',spec.month,local(mark,.04,.78,.92,.17),p.accent,{max:86,min:17,headline:true,maxLines:1,align:'center'});
  imagePanel(local(z,.02,.685,.28,.06));
 }else if(t==='court-hero'){
  rect(c,mark,p.quiet);if(!imagePanel(mark))grid(c,mark,p,3);
  curve(c,mark.x+mark.w*.1,mark.y+mark.h*.19,11,p.accent);
  curve(c,mark.x+mark.w*.9,mark.y+mark.h*.81,11,p.accent);
 }else if(t==='ticket-stub'){
  rect(c,z,p.pale);
  c.save();c.setLineDash([13,10]);
  if(format==='link')line(c,p.line,4,[z.x+z.w*.715,z.y+12],[z.x+z.w*.715,z.y+z.h-12]);
  else line(c,p.line,4,[mark.x,mark.y+mark.h*.5],[mark.x+mark.w,mark.y+mark.h*.5]);
  c.restore();
  if(image)imagePanel(local(mark,.06,.03,.88,.94));
  const notch=Math.floor(Math.min(z.w,z.h)*.027);
  if(format==='link'){curve(c,z.x+z.w*.715,z.y,notch,p.base);curve(c,z.x+z.w*.715,z.y+z.h,notch,p.base);}
  else{curve(c,z.x,mark.y+mark.h*.5,notch,p.base);curve(c,z.x+z.w,mark.y+mark.h*.5,notch,p.base);}
 }else if(t==='scoreboard-strip'){
  rect(c,mark,p.quiet);
  if(!imagePanel(mark))for(let i=0;i<16;i++)if(i%2===seed%2)rect(c,local(mark,i/16,0,1/16,1),p.accent);
  rect(c,local(z,0,.72,1,.016),p.line);
 }else{
  grid(c,z,p,2);rect(c,mark,p.pale);
  if(!imagePanel(mark)){
   const logo=await readImage(doc,'assets/northwest-viking-original-192.webp',baseURL);
   if(!logo)throw new Error('Existing Viking logo failed to load');
   const cap=Math.min(mark.w*.86/logo.naturalWidth,mark.h*.86/logo.naturalHeight);
   const dw=logo.naturalWidth*cap,dh=logo.naturalHeight*cap;
   c.drawImage(logo,mark.x+(mark.w-dw)/2,mark.y+(mark.h-dh)/2,dw,dh);
  }
 }
 const center=['court-hero','centered-crest','scoreboard-strip'].includes(t);
 const heroBackground=t==='ticket-stub'?p.pale:t==='giant-stack'?p.base:t==='scoreboard-strip'?'#092a20':p.panel;
 banner(c,metrics,status,spec,p,t==='court-hero'?'reverse':'standard');
 hero(c,metrics,hz,spec,p,format,heroBackground,center?'center':'left');
 meta(c,metrics,mz,spec,p,format,t==='ticket-stub'||t==='diagonal-split'?'contrast':t==='scoreboard-strip'?'gold':'normal');
}

export async function renderMatchGraphic(canvas,spec,{format='post',baseURL}={}){
 const dims=GRAPHIC_FORMATS[format],doc=canvas?.ownerDocument;
 if(!dims||!doc||!GRAPHIC_TEMPLATES.includes(spec?.template))throw new Error('Unknown graphic format, canvas or template');
 await loadGraphicFonts({baseURL,document:doc});
 const {width,height}=dims;
 canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d',{alpha:false});
 if(!ctx)throw new Error('Canvas 2D is unavailable');
 const p=GRAPHIC_PALETTES.find(x=>x.id===spec.palette)??GRAPHIC_PALETTES[0];
 const safe=format==='story'?{x:67,y:251,w:946,h:1328}:format==='link'?{x:61,y:42,w:1078,h:545}:{x:64,y:65,w:952,h:1220};
 const metrics={width,height,format,template:spec.template,palette:p.id,safe,text:[],photoUsed:false};
 rect(ctx,{x:0,y:0,w:width,h:height},p.base);
 const out=local({x:0,y:0,w:width,h:height},.022,.024,.956,.952);
 grid(ctx,out,p,(spec.seed>>>3)%4);
 const trim=8,sky=format==='story'?184:Math.round(safe.y*.54);
 rect(ctx,{x:safe.x,y:sky,w:Math.round(safe.w*.21),h:trim},p.accent);
 rect(ctx,{x:safe.x+safe.w*.85,y:height-sky-trim,w:Math.round(safe.w*.15),h:trim},p.accent);
 await artwork(ctx,metrics,canvas,safe,drawingGeometry(safe,format,spec.template),spec,p,format,baseURL);
 metrics.minContrast=Math.min(...metrics.text.map(T=>T.contrast));
 for(const r of metrics.text){
  if(r.x<safe.x-.1||r.y<safe.y-.1||r.x+r.width>safe.x+safe.w+.1||r.y+r.height>safe.y+safe.h+.1||r.contrast<4.5){
   throw new Error('Graphic text outside its safe bounds or below contrast: '+r.id);
  }
 }
 return metrics;
}
