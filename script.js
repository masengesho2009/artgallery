'use strict';
const $=q=>document.querySelector(q);
const samples=[['Morning in the Hills','Pastel'],['Profile','Charcoal'],['Oranges and a Jug','Gouache'],['Banana Leaves','Ink']].map(([title,medium],i)=>({
  title,medium,image:window.studies?.[i],description:'AI-generated sample for the gallery preview. Not an original work by the artist.'
}));
let works=samples, filtered=[], featured=0, current=0, group=[], busy=false, failed=false;
const dialog=$('dialog'), search=$('input'), filter=$('select');
function picture(item){
  const img=new Image();
  img.alt=item.title;
  img.onerror=()=>img.replaceWith('Image unavailable');
  img.src=item.image||'data:,';
  return img;
}
function frame(item){
  const box=document.createElement('span');
  box.className='frame';box.append(picture(item));return box;
}
function feature(delta=0){
  featured=(featured+delta+works.length)%works.length;
  const item=works[featured];
  $('#featured').replaceChildren(frame(item));
  $('#title').textContent=item.title;
  $('#kind').textContent=works===samples?'AI-generated sample':item.medium;
  $('figure .controls').hidden=works.length<2;
}
$('#back').onclick=()=>feature(-1);
$('#forward').onclick=()=>feature(1);
$('#featured').onclick=()=>openWork(works,featured);
function openWork(list,index){
  group=list;current=(index+list.length)%list.length;
  const item=list[current];
  $('#large').replaceChildren(picture(item));
  $('#art-title').textContent=item.title;
  $('#medium').textContent=item.medium;
  $('#description').textContent=item.description||'';
  $('dialog .controls').hidden=list.length<2;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
}
$('#close').onclick=()=>dialog.close();
$('#prev').onclick=()=>openWork(group,current-1);
$('#next').onclick=()=>openWork(group,current+1);
dialog.onkeydown=e=>{
  if(e.key==='ArrowRight')openWork(group,current+1);
  if(e.key==='ArrowLeft')openWork(group,current-1);
};
dialog.onclick=e=>{
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
};
function render(){
  const q=search.value.trim().toLowerCase();
  filtered=works.filter(w=>(!filter.value||w.medium===filter.value)&&
    [w.title,w.medium,w.description].join(' ').toLowerCase().includes(q));
  const status=$('#status');
  status.textContent=works===samples?'AI-generated samples · Original works coming soon.':'';
  if(!filtered.length){
    status.textContent='No matches. ';
    const reset=document.createElement('button');reset.textContent='Clear filters';
    reset.onclick=()=>{filter.value=search.value='';render();search.focus()};status.append(reset);
  }
  if(failed){
    const retry=document.createElement('button');retry.textContent='Retry';retry.onclick=refresh;
    status.append(' Could not refresh the collection. ',retry);
  }
  $('#grid').replaceChildren(...filtered.map((w,i)=>{
    const card=document.createElement('button');card.className='card';
    const title=document.createElement('span');title.textContent=w.title;
    const medium=document.createElement('small');medium.textContent=w.medium;
    card.append(frame(w),title,medium);
    card.onclick=()=>openWork(filtered,i);
    return card;
  }));
}
search.oninput=filter.onchange=render;
function update(rows){
  const old=works[featured]?.id;
  works=rows.length?rows:samples;
  featured=Math.max(0,works.findIndex(w=>w.id===old));
  const selected=filter.value;
  const media=[...new Set(works.map(w=>w.medium).filter(Boolean))].sort();
  filter.replaceChildren(new Option('All media',''),...media.map(m=>new Option(m,m)));
  if(media.includes(selected))filter.value=selected;
  feature();render();
}
async function refresh(){
  if(document.hidden||busy||dialog.open)return;
  busy=true;
  try{
    const rows=await window.studioCloud.list(true);
    failed=false;
    if(!dialog.open)update(rows.filter(w=>w.status==='published'));
  }catch{failed=true;render()}finally{busy=false}
}
update([]);
window.addEventListener('DOMContentLoaded',refresh);
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
document.addEventListener('visibilitychange',refresh);
setInterval(refresh,480000);
