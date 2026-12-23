// Small, silent kitchen studies. Draw the changing contours, then lay the
// same grain over every frame so the pigment doesn't flicker as it moves.
function bakingSketch(scene,l) {
  const button=document.createElement("button"), canvas=document.createElement("canvas");
  button.type="button";
  button.className="sketch";
  button.setAttribute("aria-label",l("Ponovi prikaz","Replay demonstration"));
  button.innerHTML='<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M4 4v6h6M4 10a8.5 8.5 0 1 1 1 7"/></svg>';
  button.prepend(canvas);
  canvas.width=624; canvas.height=252;
  const c=canvas.getContext("2d");
  c.scale(3,3);
  c.lineCap=c.lineJoin="round";
  const grain=document.createElement("canvas");
  grain.width=grain.height=128;
  const paper=grain.getContext("2d"), pixels=paper.createImageData(128,128);
  let seed=846;
  function noise(){seed=seed*16807%2147483647;return seed/2147483647}
  for(let i=0;i<pixels.data.length;i+=4){
    const v=noise()>.45?255:74;
    pixels.data.set([v,v*.86,v*.66,noise()*44],i);
  }
  paper.putImageData(pixels,0,0);
  const texture=c.createPattern(grain,"repeat");
  const ink="#79412acc", cream=["#fffdf1","#ffe7a7","#d3823c"], skin=["#ffe2ba","#f6b68b","#cb6d4c"];
  function paint(path,colors,top,bottom,outline=ink){
    const p=typeof path==="string"?new Path2D(path):path;
    const wash=c.createLinearGradient(0,top,0,bottom);
    colors.forEach((v,i)=>wash.addColorStop(i/(colors.length-1),v));
    c.fillStyle=wash;c.fill(p);
    c.fillStyle=texture;c.fill(p);
    c.save();c.clip(p);
    c.strokeStyle=colors.at(-1)+"42";c.lineWidth=4;c.stroke(p);
    c.restore();
    c.strokeStyle=outline;c.lineWidth=.94;c.stroke(p);
    c.save();c.translate(.48,-.4);c.globalAlpha=.4;c.lineWidth=.52;c.stroke(p);c.restore();
  }
  function oval(x,y,w,h,color,angle=0) {
    const p=new Path2D();p.ellipse(x,y,w,h,angle,0,Math.PI*2);
    if(Array.isArray(color))paint(p,color,y-h,y+h);
    else {c.fillStyle=color;c.fill(p)}
  }
  function pen(d,color=ink,width=.9){c.strokeStyle=color;c.lineWidth=width;c.stroke(new Path2D(d))}
  function finger(x,y,angle=0) {
    c.save();c.translate(x,y);c.rotate(angle);
    paint("M-6 -74Q-7 -26 -6 -6C-5 2 5 2 6 -6L7 -74Z",skin,-28,0);
    paint("M-3 -10Q0 -12 3 -10L3 -6Q0 -3 -3 -6Z",["#fff6dc","#f6c6a9"],-11,-4,"#bf68468c");
    pen("M-4 -18q4 -2 7 0M-3 -16q2 -1 4 0","#ab593f8c");
    c.restore();
  }
  function fold(t) {
    // Stretch vertically before bringing the lip down over the centre.
    const lift=ease(t,.06,.42), across=ease(t,.44,.77), release=ease(t,.77,.94);
    oval(104,48,59,25,["#45857d","#b6d6c3","#fffcdb"]);
    oval(104,48,54,21,"#28666088");
    oval(103,51,43,16,cream);
    const x=71+lift*9+across*43,y=47-lift*36+across*44;
    c.save();c.globalAlpha=1-across;
    paint(`M62 53 Q64 43 ${x-10} ${y} q10 -5 19 0 Q98 45 132 48 Q109 69 62 53Z`,cream,y-3,67);
    c.restore();
    if(across>0) {
      c.save();c.globalAlpha=Math.min(1,across*4);
      paint(`M67 42 Q85 28 ${x+6} ${y-4} q8 9 -9 11 Q78 63 67 42Z`,cream,33,66);
      c.restore();
    }
    pen("M110 57q12 4 22 -6","#c6854266",1.3);
    finger(x+6,y+1-release*65,.35);
    finger(x-7,y+3-release*65,-.08);
    paint("M45 48Q103 89 163 48Q156 80 105 80Q56 80 45 48Z",["#d2eee0","#7bb7aa","#347d78"],52,80);
    pen("M51 56Q100 88 157 56","#fffae5",2);
    pen("M67 71q9 5 17 5","#d8f3d9",1.6);
  }
  function poke(t) {
    const press=ease(t,.02,.36), up=ease(t,.43,.63), dent=press-.78*ease(t,.47,.96);
    oval(104,56,60,20,["#bc7338","#ffda87","#a9582f"]);
    paint(`M50 56 Q55 26 93 23 C100 23 98 ${23+dent*12} 105 ${23+dent*12} S110 23 117 23 Q153 25 158 56 Q120 74 50 56Z`,cream,22,66);
    oval(105,27+dent*11,7,2,"#b5652933");
    finger(105,23+dent*12-44*(1-press+up),.33);
    paint("M43 52 Q100 73 165 52 Q158 81 104 80 Q50 80 43 52Z",["#fcd991","#d58649","#ad5936"],55,80);
    for(let i=0;i<4;i++)pen(`M${44+i*4} ${54+i*5} q${60-i*4} ${20-i*2} ${120-i*8} 0`,"#864129aa",1.2);
    pen("M48 56q52 17 112 0","#ffedb3",2.3);
    for(let i=0;i<8;i++)oval(68+8*i,41+6*Math.sin(i*9),1.2,.65,"#be803a66");
  }
  function stretch(t) {
    const distance=ease(t,.1,.79),w=51+distance*23;
    oval(104,51,w,29,cream);
    oval(104,50,w-10,21,["#e9ad5e","#fff1bf","#ffdf97"]);
    for(let i=0;i<6;i++){
      const sign=i%2?1:-1, k=Math.floor(i/2);
      const x=104+sign*(18+distance*(w-36));
      oval(x+sign*3,45+2*k,4,2,"#bd702732");
      finger(x+sign*(k-1)*12,53-k*6-67*(1-ease(t,0,.14)+ease(t,.79,.96))-Math.abs(Math.sin(distance*3*Math.PI))*7,-sign*.29);
    }
  }
  function ease(t,a,b){const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x)}
  const draw={fold,poke,stretch}[scene];
  const fade=c.createLinearGradient(0,0,0,18);
  fade.addColorStop(0,"#0000");
  fade.addColorStop(1,"#000");
  let pending;
  function play(){
    cancelAnimationFrame(pending);
    const start=performance.now();
    function frame(){
      if(!canvas.isConnected || !canvas.closest("dialog[open]"))return;
      const t=Math.min(1,(performance.now()-start)/3600);
      c.clearRect(0,0,208,84);
      oval(104,76,69,6,"#995b3321");
      draw(t);
      c.save();
      c.globalCompositeOperation="destination-in";
      c.fillStyle=fade;
      c.fillRect(0,0,208,84);
      c.restore();
      if(t<1)pending=requestAnimationFrame(frame);
    }
    pending=requestAnimationFrame(frame);
  }
  button.onclick=play;
  play();
  return button;
}
