'use strict';
const header=document.querySelector('.site-header');
const menu=document.querySelector('.menu-button');
const grid=document.querySelector('#art-grid');
const lightbox=document.querySelector('.lightbox');
const notice=document.querySelector('#gallery-status');
const search=document.querySelector('#gallery-search');
const samples=Array.from(grid.children);
let collection=null,active=null,loading=false;

function setMenu(open){
  header.classList.toggle('open',open);
  menu.setAttribute('aria-expanded',String(open));
}
menu.onclick=()=>setMenu(!header.classList.contains('open'));
document.querySelectorAll('nav a').forEach(a=>a.onclick=()=>setMenu(false));
function show(card){
  active=card;
  const copy=card.querySelector('.artwork').cloneNode(true);
  lightbox.querySelector('.lightbox-art').replaceChildren(copy);
  lightbox.querySelector('h2').textContent=card.dataset.title;
  lightbox.querySelector('.medium').textContent=card.dataset.medium;
  lightbox.querySelector('.description').textContent=card.dataset.description||'';
  if(!lightbox.open) lightbox.showModal();
}
function move(delta){
  const cards=Array.from(grid.children);
  if(cards.length) show(cards[(cards.indexOf(active)+delta+cards.length)%cards.length]);
}
lightbox.querySelector('.close').onclick=()=>lightbox.close();
lightbox.onclick=e=>{if(e.target===lightbox)lightbox.close()};
lightbox.onkeydown=e=>{
  if(e.key==='ArrowRight')move(1);
  if(e.key==='ArrowLeft')move(-1);
};
document.querySelector('#prev').onclick=()=>move(-1);
document.querySelector('#next').onclick=()=>move(1);
samples.forEach(card=>card.onclick=()=>show(card));
function cardFor(item,i){
  const card=document.createElement('button');
  card.type='button';card.className='art-card uploaded-art';
  card.dataset.title=item.title;card.dataset.medium=item.medium;
  card.dataset.description=item.description||'';
  const frame=document.createElement('span');frame.className='artwork';
  const image=document.createElement('img');image.alt=item.title;
  image.onerror=()=>{frame.textContent='Image unavailable. Refresh to retry.'};
  if(item.image) {image.src=item.image;frame.append(image)}
  else frame.textContent='Image unavailable. Refresh to retry.';
  const caption=document.createElement('span');caption.className='art-caption';
  const number=document.createElement('small');number.textContent=String(i+1).padStart(2,'0');
  caption.append(item.title,number);card.append(frame,caption);
  card.onclick=()=>show(card);return card;
}
function render(){
  const q=search.value.trim().toLowerCase();
  const published=collection?.length>0;
  const cards=published?collection.map(cardFor):samples;
  const matches=cards.filter(card=>Object.values(card.dataset).join(' ').toLowerCase().includes(q));
  grid.replaceChildren(...matches);
  notice.textContent=!matches.length?'No matching artwork.':published?'':'Sample collection · Original artwork coming soon.';
  lightbox.querySelector('.browse').hidden=matches.length<2;
}
search.oninput=render;
async function refresh(){
  if(loading || document.hidden || lightbox.open)return;
  loading=true;
  try{
    const rows=await window.studioCloud.list(true);
    collection=rows.filter(row=>row.status==='published');
    if(!lightbox.open)render();
  }catch{
    notice.textContent=collection?.length?'Unable to refresh. Showing the last loaded collection.':'Could not load original artwork. Showing samples.';
    const retry=document.createElement('button');retry.textContent='Retry';retry.onclick=refresh;notice.append(' ',retry);
  }finally{loading=false}
}
render();refresh();
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
setInterval(refresh,480000);
