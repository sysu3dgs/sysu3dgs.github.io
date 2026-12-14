'use strict';
const round10Url = new URL('results.json', document.currentScript.src);
const round10Results = fetch(round10Url)
  .then(response => {
    if (!response.ok) throw new Error('评测文件读取失败');
    return response.json();
  })
  .catch(() => null);
function roundMedian(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a,b) => a-b);
  const m = Math.floor(sorted.length/2);
  return sorted.length%2 ? sorted[m] : (sorted[m-1]+sorted[m])/2;
}
function adoptedClip(clip, results) {
  const previous = displayedClip(clip);
  const trial = results?.clips?.find(item => item.id===clip.clip);
  if (!trial?.adopted) return previous;
  return {...previous, folder:'round10/'+clip.clip+'/', revision:'本轮优化', median:roundMedian(trial.rows.map(r=>r.candidate)),
    rows:trial.rows.map(r=>({name:r.name,psnr:r.candidate}))};
}

// Some static preview servers return a full video even for a byte-range request.
// Cache that response as a seekable local resource for the current player only.
function loadLegacyReplay(video, url) {
  video._roundRequest?.abort();
  if (video._roundUrl) {
    URL.revokeObjectURL(video._roundUrl);
    video._roundUrl=null;
  }
  const request=new AbortController();
  video._roundRequest=request;
  video.addEventListener('loadedmetadata',async()=>{
    if (video.currentSrc.startsWith('blob:')) return;
    if (video.seekable.length && video.seekable.end(video.seekable.length-1)>=video.duration-.09) return;
    try {
      const response=await fetch(url,{signal:request.signal});
      if (!response.ok) return;
      const blob=await response.blob();
      if (request.signal.aborted) return;
      const heldTime=video.currentTime;
      const wasPlaying=!video.paused;
      video._roundUrl=URL.createObjectURL(blob);
      video.addEventListener('loadedmetadata',()=>{
        if (heldTime>0) video.currentTime=heldTime;
        if (wasPlaying) video.play().catch(()=>{});
      },{once:true,signal:request.signal});
      video.src=video._roundUrl;
    } catch { /* The original stream remains playable when full-file loading fails. */ }
  },{once:true,signal:request.signal});
  video.src=url;
}
