const links=[...document.querySelectorAll('#toc-links a')];
const sections=links.map(link=>document.getElementById(link.hash.slice(1))).filter(Boolean);
function updateActive(){
  let current=sections[0];
  for(const section of sections){if(section.getBoundingClientRect().top<=135)current=section;else break}
  for(const link of links){const active=current&&link.hash==='#'+current.id;link.classList.toggle('active',!!active);if(active)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current')}
}
let queued=false;window.addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(()=>{updateActive();queued=false})}},{passive:true});updateActive();
