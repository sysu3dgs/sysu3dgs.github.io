'use strict';
const element = id => document.getElementById(id);
const replay = element('replay');
const seek = element('frame');
const fps = 6;
let cachedVideos=new Map(), clipMedia=new AbortController();
let entries, clip, trial, position = 0, mediaRequest, stillRequest;
const trialFolder = () => './'+clip.clip+'/';
function previousFolder() {
  return '../'+(displayedClip(clip).folder || 'clips/'+clip.clip+'/');
}
function describePosition(index) {
  position=Math.max(0,Math.min(index,trial.rows.length-1));
  const row=trial.rows[position];
  seek.value=position+1;
  element('counter').value=(position+1)+' / '+trial.rows.length;
  element('viewName').textContent=row.name+(row.holdout?' · 本轮留出机位':'');
  element('score').textContent='上一版 '+row.base.toFixed(2)+' dB　/　本轮 '+row.candidate.toFixed(2)+' dB';
}
function seekTo(index) {
  replay.pause();
  describePosition(index);
  if (replay.readyState>=1 && coversTimeline(replay)) replay.currentTime=(position+.5)/fps;
}
function releaseClipMedia() {
  clipMedia.abort();
  for (const value of cachedVideos.values()) if (value.url) URL.revokeObjectURL(value.url);
  cachedVideos.clear();
  clipMedia=new AbortController();
}
function localVideo(url) {
  let item=cachedVideos.get(url);
  if (item) return item.promise;
  const signal=clipMedia.signal;
  item={};
  item.promise=fetch(url,{signal}).then(response=>{
    if (!response.ok) throw new Error('视频下载失败');
    return response.blob();
  }).then(blob=>{
    if (signal.aborted) throw new DOMException('已切换片段','AbortError');
    item.url=URL.createObjectURL(blob);
    return item.url;
  }).catch(err=>{if(cachedVideos.get(url)===item)cachedVideos.delete(url);throw err});
  cachedVideos.set(url,item);
  return item.promise;
}
function coversTimeline(video) {
  return video.seekable.length && video.seekable.end(video.seekable.length-1)>=video.duration-.5/fps;
}
function chooseVersion(version, reset=false) {
  mediaRequest?.abort();
  mediaRequest=new AbortController();
  const options={signal:mediaRequest.signal};
  replay.pause();
  element('baseline').setAttribute('aria-pressed',String(version==='baseline'));
  element('candidate').setAttribute('aria-pressed',String(version==='candidate'));
  const folder=version==='baseline'?previousFolder():trialFolder();
  const start=reset?0:position;
  describePosition(start);
  replay.poster=folder+'preview.jpg';
  const url=folder+'comparison.mp4';
  replay.addEventListener('loadedmetadata',async()=>{
    if (!replay.currentSrc.startsWith('blob:') && !coversTimeline(replay)) {
      try {
        const source=await localVideo(url);
        if (!options.signal.aborted) replay.src=source;
      } catch (err) {
        if (!options.signal.aborted) element('status').textContent='视频读取失败，请切换版本重试。';
      }
    } else if (!options.signal.aborted) {
      replay.currentTime=(position+.5)/fps;
    }
  },options);
  replay.addEventListener('timeupdate',()=>{
    if (replay.readyState>=2 && !replay.seeking && !replay.paused) describePosition(Math.floor(replay.currentTime*fps));
  },options);
  replay.addEventListener('seeked',()=>{if(!replay.seeking) describePosition(Math.floor(replay.currentTime*fps))},options);
  replay.addEventListener('ended',()=>describePosition(trial.rows.length-1),options);
  replay.addEventListener('error',()=>{element('status').textContent='当前回放读取失败。可重新选择版本或下载逐帧数据。'},options);
  replay.src=cachedVideos.get(url)?.url || url;
}
function signed(value, decimals) {
  // Keep very small PSNR changes visible alongside the version-selection threshold.
  const precision=decimals===2 && value!==0 && Math.abs(value)<.01 ? 4 : decimals;
  return (value>0?'+':'')+value.toFixed(precision);
}
function renderMeasures() {
  const body=element('measurements');
  body.replaceChildren();
  for (const [label,rows] of [['原航线',trial.rows],['本轮留出',trial.rows.filter(r=>r.holdout)]]) {
    const tr=document.createElement('tr');
    const title=document.createElement('th');
    title.scope='row'; title.textContent=label+' · '+rows.length;
    tr.append(title);
    const values=rows.length ? [roundMedian(rows.map(r=>r.base)).toFixed(2)+' dB',roundMedian(rows.map(r=>r.candidate)).toFixed(2)+' dB',rows.filter(r=>r.candidate>r.base).length+' / '+rows.length,
      signed(roundMedian(rows.map(r=>r.candidate-r.base)),2)+' dB',
      rows.every(r=>Number.isFinite(r.baseSSIM)&&Number.isFinite(r.candidateSSIM))?signed(roundMedian(rows.map(r=>r.candidateSSIM-r.baseSSIM)),3):'—'] : ['—','—','—','—','—'];
    for (const value of values) {const cell=document.createElement('td');cell.textContent=value;tr.append(cell)}
    body.append(tr);
  }
}
function openClip(id) {
  trial=entries.find(entry=>entry.id===id);
  clip=clips.find(item=>item.clip===id);
  if (!trial || !clip) return;
  stillRequest?.abort();
  releaseClipMedia();
  element('status').textContent='';
  for(const b of element('segments').children) b.setAttribute('aria-pressed',String(b.dataset.id===id));
  element('heading').textContent='航拍片段 '+id.slice(-2);
  element('coverage').textContent='原航线配对 '+trial.rows.length+' / '+clip.sampled+' 个抽样机位';
  element('decision').textContent=trial.adopted?'采用本轮模型':'沿用上一版';
  element('decision').classList.toggle('retained',!trial.adopted);
  const coverageNote=id==='clip10' && !trial.note?.includes('22')?'这一段的已注册航线从第 22 个抽样机位开始。':'';
  element('note').textContent=[trial.note,coverageNote].filter(Boolean).join(' ');
  const audit=trial.externalAudit;
  element('externalAudit').hidden=!audit;
  if(audit) {
    element('externalText').textContent=audit.text;
    element('externalImage').href=audit.image;
    element('externalScores').href=audit.scores;
  }
  element('download').href=trialFolder()+'scores.json';
  element('held').disabled=!trial.rows.some(row=>row.holdout);
  element('stills').hidden=true;
  element('snapshotState').textContent='暂停到要检查的位置，按「对照当前机位」查看实拍与两个模型。';
  seek.max=trial.rows.length;
  renderMeasures();
  element('detail').hidden=false;
  chooseVersion(trial.adopted?'candidate':'baseline',true);
}
function requiredEvent(video, event, signal, ready) {
  if (signal.aborted) return Promise.reject(new DOMException('已切换机位','AbortError'));
  if (video.error) return Promise.reject(new Error('读取视频失败'));
  if (ready()) return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const events=event==='seeked' ? ['seeked','loadeddata','canplay'] : [event];
    function finish(err) {
      clearTimeout(timer);
      for(const type of events) video.removeEventListener(type,check);
      video.removeEventListener('error',failed);
      signal.removeEventListener('abort',aborted);
      err?reject(err):resolve();
    }
    function check(){if(ready())finish()}
    const failed=()=>finish(new Error('读取视频失败'));
    const aborted=()=>finish(new DOMException('已切换机位','AbortError'));
    const timer=setTimeout(()=>finish(new Error('读取机位超时')),30000);
    for(const type of events) video.addEventListener(type,check);
    video.addEventListener('error',failed);
    signal.addEventListener('abort',aborted,{once:true});
  });
}
async function getVideoFrame(url,index,signal) {
  const video=document.createElement('video');
  video.muted=true; video.playsInline=true; video.preload='auto';
  try {
    video.src=await localVideo(url);
    await requiredEvent(video,'loadedmetadata',signal,()=>video.readyState>=1);
    // Seek to the middle of the frame interval to avoid rounding into the previous pose.
    const t=(index+.5)/fps;
    if(t>=video.duration) throw new Error('机位超出视频范围');
    video.currentTime=t;
    await requiredEvent(video,'seeked',signal,()=>!video.seeking && video.readyState>=2 && Math.abs(video.currentTime-t)<.5/fps);
    const frame=document.createElement('canvas');
    frame.width=video.videoWidth; frame.height=video.videoHeight;
    frame.getContext('2d').drawImage(video,0,0);
    return frame;
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}
async function originalStill(url) {
  const image=new Image();
  image.src=url;
  await image.decode();
  return image;
}
function presentStill(i, image, x, width, height, path) {
  const cell=element('stills').querySelectorAll('canvas')[i];
  cell.width=width;cell.height=height;
  cell.getContext('2d').drawImage(image,x,0,width,height,0,0,width,height);
  const link=cell.parentElement;
  if(path) {
    link.href=path;
    link.setAttribute('aria-label','打开'+cell.getAttribute('aria-label')+'原尺寸图');
  } else {
    link.removeAttribute('href');
    link.removeAttribute('aria-label');
  }
}
async function compareStills() {
  replay.pause();
  stillRequest?.abort();
  const request=new AbortController();stillRequest=request;
  const index=position, name=trial.rows[index].name;
  element('snapshotState').textContent='正在定位 '+name+' 的两版画面…';
  element('stills').hidden=true;
  try {
    const detail=trial.detailFrames?.find(frame=>frame.index===index);
    if(detail) {
      const files=[detail.reference,detail.base,detail.candidate];
      try {
        const originals=await Promise.all(files.map(originalStill));
        if(request.signal.aborted) return;
        originals.forEach((img,i)=>presentStill(i,img,0,img.naturalWidth,img.naturalHeight,files[i]));
        element('snapshotState').textContent='已定格 '+name+'。点图可查看 '+originals[0].naturalWidth+' × '+originals[0].naturalHeight+' 原尺寸，图像取自视频编码前。';
        element('stills').hidden=false;
        return;
      } catch {
        if(request.signal.aborted) return;
        // Keep a usable aligned comparison if the higher-resolution images fail to load.
      }
    }
    const [base,next]=await Promise.all([previousFolder(),trialFolder()].map(folder=>getVideoFrame(folder+'comparison.mp4',index,request.signal)));
    if (request.signal.aborted) return;
    [[base,0],[base,1],[next,1]].forEach(([frame,half],i)=>{
      const w=frame.width/2;
      presentStill(i,frame,half*w,w,frame.height,null);
    });
    element('snapshotState').textContent='已定格 '+name+'，三幅画面来自同一个航拍机位。';
    element('stills').hidden=false;
  } catch(err) {
    if(err.name!=='AbortError' && !request.signal.aborted) element('snapshotState').textContent='该机位的画面未完整加载，请再按一次「对照当前机位」。';
  }
}
element('baseline').onclick=()=>chooseVersion('baseline');
element('candidate').onclick=()=>chooseVersion('candidate');
seek.oninput=()=>seekTo(Number(seek.value)-1);
element('freeze').onclick=compareStills;
function representative(kind) {
  const evidence=trial.detailFrames?.find(item=>item.kind===kind);
  if(evidence) return evidence.index;
  const subset=trial.rows.map((r,i)=>({i,delta:r.candidate-r.base,holdout:r.holdout}))
    .filter(r=>kind==='worst'||r.holdout).sort((a,b)=>a.delta-b.delta);
  return subset[kind==='worst'?0:Math.floor(subset.length/2)].i;
}
for (const kind of ['held','worst']) {
  element(kind).onclick=()=>{
    seekTo(representative(kind));
    compareStills();
  };
}
function selectedClip() {
  return entries.find(c=>'#'+c.id===location.hash)?.id || entries[0].id;
}
round10Results.then(results=>{
  if (!results?.clips?.length) {element('status').textContent='实验记录暂时无法读取，请刷新页面重试。';return}
  entries=results.clips;
  const adopted=entries.filter(item=>item.adopted).length;
  const count=entries.reduce((sum,item)=>sum+item.rows.length,0);
  const held=entries.reduce((sum,item)=>sum+item.rows.filter(r=>r.holdout).length,0);
  element('overviewText').textContent=count+' 个配对机位，'+held+' 个本轮留出机位。'+adopted+' / '+entries.length+' 段采用本轮模型。';
  element('overview').hidden=false;
  for (const item of entries) {
    const b=document.createElement('button');
    b.type='button';b.dataset.id=item.id;b.textContent=item.id.slice(-2);
    b.setAttribute('aria-label','片段 '+b.textContent);
    b.onclick=()=>{if(location.hash!=='#'+item.id)location.hash=item.id};
    element('segments').append(b);
    const tr=document.createElement('tr'), name=document.createElement('th'), link=document.createElement('a');
    name.scope='row';link.href='#'+item.id;link.textContent='片段 '+b.textContent;
    name.append(link);tr.append(name);
    const holdout=item.rows.filter(row=>row.holdout);
    const holdoutDelta=roundMedian(holdout.map(row=>row.candidate-row.base));
    const wins=item.rows.filter(row=>row.candidate>row.base).length;
    for (const value of [item.adopted?'本轮':'上一版',wins+' / '+item.rows.length,holdoutDelta===null?'—':signed(holdoutDelta,2)+' dB']) {
      const td=document.createElement('td');td.textContent=value;tr.append(td);
    }
    element('overviewRows').append(tr);
  }
  window.addEventListener('hashchange',()=>openClip(selectedClip()));
  openClip(selectedClip());
});
