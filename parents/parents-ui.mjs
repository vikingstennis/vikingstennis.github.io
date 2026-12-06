import {initScrollEffects} from '../scroll-effects.mjs';

document.documentElement.classList.add('js-ready');
const menu=document.querySelector('#menu');
const nav=document.querySelector('#nav');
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
initScrollEffects();
