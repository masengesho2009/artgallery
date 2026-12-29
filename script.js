'use strict';
const $=q=>document.querySelector(q);
let works=[], filtered=[], current=0, group=[], busy=false, failed=false;
const dialog=$('dialog'), search=$('input');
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
  filtered=works.filter(w=>
    [w.title,w.medium,w.description].join(' ').toLowerCase().includes(q));
  const status=$('#status');
  search.hidden=!works.length;
  status.textContent=works.length||failed?'':'Pencil drawings coming soon.';
  if(works.length&&!filtered.length){
    status.textContent='No matches. ';
    const reset=document.createElement('button');reset.textContent='Clear search';
    reset.onclick=()=>{search.value='';render();search.focus()};status.append(reset);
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
search.oninput=render;
function update(rows){
  works=rows;
  render();
}
async function refresh(){
  if(document.hidden||busy||dialog.open)return;
  busy=true;
  try{
    const rows=await window.galleryCloud.list();
    failed=false;
    if(!dialog.open)update(rows.filter(w=>w.status==='published'));
  }catch{failed=true;render()}finally{busy=false}
}
$('#status').textContent='Loading drawings…';
window.addEventListener('DOMContentLoaded',refresh);
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
document.addEventListener('visibilitychange',refresh);
window.addEventListener('focus',refresh);
dialog.addEventListener('close',refresh);
setInterval(refresh,60000);
