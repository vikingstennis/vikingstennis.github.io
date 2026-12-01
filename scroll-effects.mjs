export function initScrollEffects() {
 const header = document.querySelector('header');
 const hero = document.querySelector('.hero');
 const photo = document.querySelector('.hero-photo');
 const ticker = document.querySelector('.ticker');
 const footer = document.querySelector('footer');
 const backToTop = document.querySelector('#back-to-top');
 const links = [...document.querySelectorAll('#nav a[href^="#"]')];
 const sections = links.map(link => ({
  link,
  element: document.querySelector(link.getAttribute('href')),
  top: 0
 })).filter(section => section.element);
 const reduced = matchMedia('(prefers-reduced-motion: reduce)');
 let heroBottom = 0, documentHeight = 0, viewportHeight = 0;
 let scheduled = false, heroVisible = true, footerVisible = false, tickerVisible = true;

 function measure() {
  heroBottom = hero.getBoundingClientRect().bottom + scrollY;
  documentHeight = document.documentElement.scrollHeight;
  viewportHeight = innerHeight;
  for (const section of sections) section.top = section.element.getBoundingClientRect().top + scrollY;
  queue();
 }

 function syncTicker() {
  ticker.classList.toggle('is-offscreen', !tickerVisible || reduced.matches);
 }

 function update() {
  scheduled = false;
  const y = Math.max(0, scrollY);
  const motionEnabled = !reduced.matches;
  const progress = Math.min(1, y / Math.max(1, documentHeight - viewportHeight));
  header.style.setProperty('--scroll-progress', motionEnabled ? String(progress) : '0');
  backToTop.classList.toggle('is-visible', y > heroBottom && !footerVisible);

  let current = null;
  for (const section of sections) {
   if (!section.link.hidden && y + Math.min(180, viewportHeight * .32) >= section.top) current = section;
  }
  // Current location is navigation information, not a motion effect.
  for (const section of sections) {
   if (section === current) section.link.setAttribute('aria-current', 'location');
   else section.link.removeAttribute('aria-current');
  }

  const limit = innerWidth <= 700 ? 20 : 40;
  const offset = motionEnabled && heroVisible ? -Math.min(limit, y * .11) : 0;
  photo?.style.setProperty('--hero-parallax', `${offset}px`);
 }

 function queue() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(update);
 }

 backToTop.addEventListener('click', () => {
  // Keep keyboard focus on a visible control when the floating button disappears.
  header.querySelector('.brand')?.focus({preventScroll: true});
  scrollTo({top: 0, behavior: reduced.matches ? 'instant' : 'smooth'});
 });
 addEventListener('scroll', queue, {passive: true});
 addEventListener('resize', measure, {passive: true});
 addEventListener('northwest:layout', measure);
 reduced.addEventListener('change', () => {syncTicker();measure();});
 if ('IntersectionObserver' in window) {
  // Two ratio thresholds keep the bar steady near the end of the hero.
  new IntersectionObserver(([entry]) => {
   if (heroVisible && entry.intersectionRatio <= .3) heroVisible = false;
   else if (!heroVisible && entry.intersectionRatio >= .35) heroVisible = true;
   header.classList.toggle('is-bar', !heroVisible);
   queue();
  }, {threshold:[0,.3,.35,1]}).observe(hero);
  new IntersectionObserver(([entry]) => {tickerVisible = entry.isIntersecting;syncTicker();}).observe(ticker);
  new IntersectionObserver(([entry]) => {footerVisible = entry.isIntersecting;queue();}).observe(footer);
 }
 // Expanded details, loaded images and font changes can move section boundaries without a window resize.
 if ('ResizeObserver' in window) {
  const observer = new ResizeObserver(measure);
  observer.observe(document.body);
  for (const section of sections) observer.observe(section.element);
 }
 syncTicker();
 measure();
 return {refresh: measure};
}
