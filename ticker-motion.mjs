export function initTickerMotion(ticker) {
 if (!ticker) return;
 const control = ticker.querySelector('.ticker-control');
 if (control) {
  control.hidden = false;
  ticker.classList.add('is-motion-ready');
  control.addEventListener('click', () => {
   const paused = ticker.classList.toggle('is-paused');
   control.setAttribute('aria-pressed', String(paused));
   control.textContent = paused ? 'Resume' : 'Pause';
   control.setAttribute('aria-label', paused ? 'Resume match ticker' : 'Pause match ticker');
  });
 }
 ticker.addEventListener('pointerdown', event => {
  if (event.pointerType === 'touch') ticker.classList.add('is-held');
 });
 for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
  ticker.addEventListener(type, () => ticker.classList.remove('is-held'));
 }
}
