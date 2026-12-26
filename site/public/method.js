// Fetch each local clip as a whole. A blob allows reliable seeking even when the
// offline cache or the Android asset handler can't answer byte range requests.
function methodClip(scene,l,alarm=false,root=null) {
  const button=document.createElement("button"), video=document.createElement("video");
  button.type="button";
  button.className="method-clip";
  button.setAttribute("aria-label",l("Ponovi prikaz","Replay demonstration"));
  button.innerHTML='<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M4 4v6h6M4 10a8.5 8.5 0 1 1 1 7"/></svg>';
  video.loop=alarm;
  video.playsInline=true;
  video.muted=true;
  video.setAttribute("muted","");
  video.setAttribute("aria-hidden","true");
  button.prepend(video);
  button.onclick=()=>{
    if(!video.src)return;
    if(!alarm)visible.disconnect();
    video.currentTime=0;
    video.play().catch(()=>{});
  };
  const sheet=root||document.getElementById(alarm?"running":"timersheet");
  let url, frame;
  // Let the finished fold rest in the guide. Only looping cards need a cut
  // between the finished dough and the unworked dough at the start.
  if(alarm && video.requestVideoFrameCallback){
    function fade(_, {mediaTime}){
      if(!button.isConnected)return;
      const edge=Math.min(mediaTime,video.duration-mediaTime);
      video.style.opacity=String(Math.min(1,Math.max(0,edge/.24)));
      frame=video.requestVideoFrameCallback(fade);
    }
    frame=video.requestVideoFrameCallback(fade);
  }
  // A recipe can contain several clips well below the visible ingredients.
  const visible=new IntersectionObserver(([entry])=>{
    if(!button.isConnected)return;
    if(entry.intersectionRatio<0.4){if(alarm)video.pause();return}
    if(!alarm)visible.disconnect();
    video.play().catch(()=>{});
  },{root:alarm?null:sheet,threshold:0.4});
  function release(){
    observer.disconnect();
    visible.disconnect();
    sheet.removeEventListener("close",release);
    video.pause();
    if(frame!=null)video.cancelVideoFrameCallback(frame);
    if(url)URL.revokeObjectURL(url);
  }
  const observer=new MutationObserver(()=>{if(!button.isConnected)release()});
  observer.observe(sheet,{childList:true});
  sheet.addEventListener("close",release);
  video.onerror=()=>{button.hidden=true;release()};
  fetch("/method/"+scene+".mp4").then(res=>{
    if(!res.ok) throw Error();
    return res.blob();
  }).then(blob=>{
    if(!button.isConnected||(!alarm && !sheet.open))return;
    video.src=url=URL.createObjectURL(blob);
    visible.observe(button);
  }).catch(()=>{button.hidden=true;release()});
  return button;
}
