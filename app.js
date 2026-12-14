const names=['场景 Real2Sim','数据采集','自动评测','RSI 视觉闭环'],pages=[...document.querySelectorAll('section')],versions=['不透明面片','NuRec 高斯','色调校正'],notes=['树冠和道路出现大块碎片。高斯转成不透明面片后，丢失了透明混合效果。','恢复高斯的尺度、旋转、透明度与方向相关颜色后，建筑轮廓连续，画面整体偏亮。','调整色调映射后，亮部更接近实拍。草坪仍偏糊，路边小树有拖影。碰撞和物理尺度尚待验证。'];
const $=id=>document.getElementById(id);
function go(i){location.hash=pages[i].id;show()}
function show(){let i=pages.findIndex(p=>'#'+p.id===location.hash);if(i<0)i=0;pages.forEach((p,j)=>p.hidden=j!==i);document.querySelectorAll('nav button').forEach((b,j)=>b.setAttribute('aria-current',String(i===j)));if(i!==1)document.querySelectorAll('video').forEach(v=>v.pause());window.scrollTo(0,0)}
function button(parent,title,fn){let b=document.createElement('button');b.textContent=title;b.onclick=fn;parent.append(b);return b}
names.forEach((n,i)=>button(document.querySelector('nav'),n,()=>go(i)));
['选择十段航拍，回看采集机位','核对各版本的图像误差','追踪同一机位的三次结果'].forEach((n,j)=>{let b=button(document.querySelector('.steps'),'',()=>go(j+1));b.innerHTML='<b>'+names[j+1]+'</b><span>'+n+'</span>'})
let selected=2;function switches(id,fn){versions.forEach((v,i)=>button($(id),v,()=>fn(i)))}
function activate(id,i){[...$(id).children].forEach((b,j)=>{b.classList.toggle('active',i===j);b.setAttribute('aria-pressed',String(i===j))})}
function evaluate(i){selected=i;activate('evalswitch',i);let c=$('chart').getContext('2d');c.clearRect(0,0,1100,220);c.font='15px sans-serif';for(let v=10;v<=24;v+=2){let y=200-(v-10)*12;c.strokeStyle='#d7dfe4';c.beginPath();c.moveTo(52,y);c.lineTo(1080,y);c.stroke();c.fillStyle='#485563';c.fillText(v,13,y+4)}c.beginPath();frames.forEach((r,j)=>{let x=52+j*1020/42,y=200-(r.scores[i]-10)*12;j?c.lineTo(x,y):c.moveTo(x,y)});c.strokeStyle='#116b59';c.lineWidth=3;c.stroke();let k=+$('metricframe').value-1;c.fillStyle='#1266aa';c.beginPath();c.arc(52+k*1020/42,200-(frames[k].scores[i]-10)*12,5,0,7);c.fill();$('metric').value='第 '+(k+1)+' 帧　·　'+frames[k].scores[i].toFixed(2)+' dB'}
function iteration(i){activate('loopswitch',i);$('iteration').src=['mesh.jpg','nurec.jpg','preview.jpg'][i];$('finding').textContent=versions[i]+'　'+frames.map(r=>r.scores[i]).sort((a,b)=>a-b)[21].toFixed(2)+' dB';$('detail').textContent=notes[i]}
switches('evalswitch',evaluate);switches('loopswitch',iteration);$('metricframe').oninput=()=>evaluate(selected);
const video=$('captureVideo'), seek=$('seek');
let currentClip;
function showFrame(index) {
  const row=currentClip.rows[index];
  seek.value=index+1;
  $('frameinfo').value='第 '+(index+1)+' / '+currentClip.count+' 个机位　·　'+row.name+'　·　PSNR '+row.psnr.toFixed(2)+' dB';
}
let clipSelection=0;
async function chooseClip(clip) {
  const selection=++clipSelection;
  const results=await round10Results;
  if(selection!==clipSelection) return;
  clip=adoptedClip(clip,results);
  currentClip=clip;
  document.querySelectorAll('#capture video').forEach(v=>v.pause());
  const folder=clip.folder || 'clips/'+clip.clip+'/';
  video.poster=folder+'preview.jpg';
  loadLegacyReplay(video,folder+'comparison.mp4');
  seek.disabled=true;
  seek.max=clip.count;
  $('clipTitle').textContent=clip.clip+'　'+clip.count+' / '+clip.sampled+' 个抽样机位已注册';
  $('clipNote').textContent=(clip.revision ? clip.revision+'　' : '')+'覆盖 '+clip.first+' 至 '+clip.last+(clip.clip==='clip10'?'，仅重建后段。':'。');
  for(const b of $('clipChoices').children) {
    const active=b.textContent===clip.clip;
    b.classList.toggle('active',active);
    b.setAttribute('aria-pressed',String(active));
  }
  showFrame(0);
}
clips.forEach(c=>button($('clipChoices'),c.clip,()=>chooseClip(c)));
video.onloadedmetadata=()=>{seek.disabled=false};
video.ontimeupdate=()=>showFrame(Math.min(currentClip.count-1,Math.floor(video.currentTime*6)));
seek.oninput=()=>{video.pause();const i=Number(seek.value)-1;video.currentTime=(i+.1)/6;showFrame(i)};
document.querySelectorAll('#capture video').forEach(v=>v.onplay=()=>document.querySelectorAll('#capture video').forEach(other=>{if(other!==v)other.pause()}));
window.onhashchange=show;
chooseClip(clips[0]);evaluate(2);iteration(2);show();
