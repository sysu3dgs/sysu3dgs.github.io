'use strict';
const get = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const names = {base:'原始 7k 模型', reference:'航拍实景', candidate:'本轮优化', sparse:'上一轮稀疏版', dense:'上一轮加密版'};
let rows = [], images = null, revision = 0;
function draw() {
  if (!images) return;
  const box = rows[Number(get('view').value)].regions[get('region').value];
  const [x,y,endX,endY] = box;
  const w=endX-x, h=endY-y, scale=Math.min(canvas.width/w,canvas.height/h);
  const dw=w*scale, dh=h*scale, dx=(canvas.width-dw)/2, dy=(canvas.height-dh)/2;
  const split=canvas.width*Number(get('split').value)/100;
  ctx.fillStyle='#122019';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(images[1],x,y,w,h,dx,dy,dw,dh);
  ctx.save();
  ctx.beginPath();ctx.rect(0,0,split,canvas.height);ctx.clip();
  ctx.drawImage(images[0],x,y,w,h,dx,dy,dw,dh);
  ctx.restore();
  ctx.fillStyle='#def9ba';ctx.fillRect(split-1,dy,2,dh);
  get('position').value=get('split').value+'%';
}
function loadImage(url) {
  return new Promise((resolve,reject)=>{
    const im=new Image(); im.onload=()=>resolve(im); im.onerror=reject; im.src=url;
  });
}
async function update() {
  const current=++revision, i=Number(get('view').value), row=rows[i], region=get('region');
  for (const option of region.options) option.disabled=!row.regions[option.value];
  if (!row.regions[region.value]) region.value='full';
  const keys=[get('left').value,get('right').value];
  images=null;ctx.clearRect(0,0,canvas.width,canvas.height);
  get('labelLeft').textContent=names[keys[0]];get('labelRight').textContent=names[keys[1]];
  get('reading').textContent='正在读取该机位画面…';
  try {
    const loaded=await Promise.all(keys.map(key=>loadImage(i+'-'+key+'.webp')));
    if(current!==revision) return;
    images=loaded;draw();
    const scores=keys.map(key=>key==='reference'?'实拍参考':row.scores[key][region.value].psnr.toFixed(2)+' dB');
    get('reading').textContent='相对实拍的 PSNR　左侧 '+scores[0]+'　/　右侧 '+scores[1];
    if (row.scores.candidate[region.value].ssim!==undefined) {
      const structure=keys.map(k=>k==='reference'?'实拍':row.scores[k][region.value].ssim.toFixed(3));
      get('reading').append(document.createElement('br'),'结构相似度 SSIM　左侧 '+structure[0]+'　/　右侧 '+structure[1]);
    }
  } catch { if(current===revision) get('reading').textContent='图像加载失败，请刷新页面重试。'; }
}
function moveSplit(e) {
  const rect=canvas.getBoundingClientRect();
  get('split').value=Math.max(0,Math.min(100,Math.round(100*(e.clientX-rect.left)/rect.width)));
  draw();
}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);moveSplit(e)};
canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))moveSplit(e)};
canvas.onpointerup=e=>{
  if(canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
};
get('split').oninput=draw;
fetch('results.json').then(response=>{
  if(!response.ok) throw Error();return response.json();
}).then(data=>{
  rows=data.rows;
  rows.forEach((r,i)=>{
    const opt=new Option(r.kind==='local'?'局部 '+(i+1)+' · '+(Number(r.name.slice(4,10))*1001/60000).toFixed(2)+' 秒':'其他机位 · '+r.name.match(/(\d+)\.jpg$/)[1].replace(/^0+/,''),String(i));
    get('view').add(opt);
  });
  get('summary').textContent=data.summaryText;
  for (const id of ['view','region','left','right']) get(id).onchange=update;
  update();
}).catch(()=>get('reading').textContent='评测数据加载失败，请刷新页面重试。');

const replay = get('replay');
let savedTime = 0;
function switchReplay() {
  if (replay.readyState >= 1) savedTime = replay.currentTime;
  const folder = get('replayVersion').value==='new' ? 'isaac/' : '../clips/clip08/';
  replay.pause();
  replay.poster=folder+'preview.jpg';
  replay.onloadedmetadata=()=>{replay.currentTime=Math.min(savedTime,replay.duration)};
  replay.src=folder+'comparison.mp4';
  if(savedTime>0) replay.load();
}
get('replaySummary').textContent='按相同的 '+replay08.count+' 个原航线机位复测，整帧 PSNR 中位数从 '+replay08.base_median.toFixed(2)+' 变为 '+replay08.new_median.toFixed(2)+' dB；其中 '+replay08.wins+' 个机位提高。';
get('replayVersion').onchange=switchReplay;
switchReplay();
