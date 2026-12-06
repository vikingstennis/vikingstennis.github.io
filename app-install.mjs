// Kept separate from the schedule application so the static parent page can use it.
export const INSTALL_HINT_KEY='nw-install-hint-1';
export const MOBILE_INSTALL_QUERY='(max-width: 700px) and (any-pointer: coarse)';
export function installInstructions(platform){
 return /iPad|iPhone|iPod/i.test(platform)
  ? 'In Safari, tap Share, then Add to Home Screen.'
  : 'Open your browser menu and choose Add to Home Screen or Install app.';
}
function setupHint(){
 const mobile=matchMedia(MOBILE_INSTALL_QUERY);
 const standalone=matchMedia('(display-mode: standalone)');
 let seen=false,hint;
 try{seen=Boolean(localStorage.getItem(INSTALL_HINT_KEY));}catch{/* storage is optional */}
 if(seen)return;
 const mount=()=>{
  if(hint||seen||!mobile.matches||standalone.matches||navigator.standalone===true)return;
  const footer=document.querySelector('footer');
  if(!footer)return;
  const aside=document.createElement('aside');
  aside.className='install-hint';
  aside.setAttribute('aria-label','Add to Home Screen');
  const copy=document.createElement('div');
  copy.className='install-hint-copy';
  const title=document.createElement('strong');
  title.textContent='Add to Home Screen';
  const description=document.createElement('p');
  const apple=/Mac/i.test(navigator.platform??'')&&navigator.maxTouchPoints>1;
  description.textContent=installInstructions(apple?'iPad':navigator.userAgent);
  copy.append(title,description);
  const dismiss=document.createElement('button');
  dismiss.type='button';
  dismiss.textContent='Dismiss';
  dismiss.addEventListener('click',()=>{
   try{localStorage.setItem(INSTALL_HINT_KEY,'dismissed');}catch{/* storage is optional */}
   if(document.activeElement===dismiss)footer.querySelector('a[href]')?.focus();
   aside.remove();
  },{once:true});
  aside.append(copy,dismiss);
  footer.before(aside);
  hint=aside;
  seen=true;
  try{localStorage.setItem(INSTALL_HINT_KEY,'seen');}catch{/* storage is optional */}
  mobile.removeEventListener('change',mount);
 };
 mobile.addEventListener('change',mount);
 mount();
}
if(typeof document!=='undefined'&&document.documentElement.dataset.public==='true'){
 setupHint();
 // The schedule registers its own worker and writes the last good schedule to it.
 if(document.documentElement.dataset.page==='parents'&&'serviceWorker'in navigator)
  navigator.serviceWorker.register(new URL('./sw.js',import.meta.url)).catch(()=>{});
}
