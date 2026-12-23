// Small, silent kitchen studies. Draw the changing contours, then lay the
// same grain over every frame so the pigment doesn't flicker as it moves.
function bakingSketch(scene,l) {
  const button=document.createElement("button"), canvas=document.createElement("canvas");
  button.type="button";
  button.className="sketch";
  button.setAttribute("aria-label",l("Ponovi prikaz","Replay demonstration"));
  button.innerHTML='<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M4 4v6h6M4 10a8.5 8.5 0 1 1 1 7"/></svg>';
  button.prepend(canvas);
  canvas.width=624; canvas.height=336;
  const c=canvas.getContext("2d");
  c.scale(3,3);c.translate(0,28);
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
  // Coordinates use the point of contact as the wrist's pivot.
  function sleeve(x,y,angle) {
    c.save();c.translate(x,y);c.rotate(angle);
    paint("M-18 -105L-12 0Q0 3 12 0L20 -105Z",["#99c5c6","#468791","#34646a"],-35,3,"#38565c");
    pen("M-12 -4Q0 -1 12 -4","#e5eee7",1.3);
    c.restore();
  }
  function support(){
    // The thumb rests inside the rim. Fingers wrap around the outside.
    paint("M-6 28L23 38Q33 35 41 36L55 41Q61 45 56 48Q52 49 44 46L55 62Q58 70 49 70L32 62Q27 60 22 53L-5 49Z",skin,35,67);
    pen("M30 46Q39 44 45 48M34 50L53 64M33 55L51 68M34 59L45 66M47 42l6 1","#ad613fb0");
    sleeve(15,43,-1.34);
  }
  function scoop(x,y,angle,grip){
    c.save();c.translate(x,y);c.rotate(angle);
    // Four knuckles form a broad scoop. The fingertips curl behind the lip.
    const tip=5*grip;
    paint(`M23 -36L42 -19Q28 -12 23 -6Q21 0 15 5L4 10Q-3 13 -9 8L-20 1Q-24 -2 -23 -6L-19 ${-12+tip}Q-18 ${-17+tip} -13 -16L-3 -22Q3 -26 12 -26Z`,skin,-29,11);
    pen("M-16 -14Q-21 -10 -17 -6L-5 5Q0 10 5 9M-10 -18Q-13 -13 -10 -10L1 0Q6 5 11 5M-4 -21Q-6 -17 -2 -14L7 -6Q13 -2 17 -2","#aa583cc2",.95);
    pen("M-18 -4l5 4M-11 -9l4 4M-3 -13l4 4M5 -17l4 3","#fff0cb99",1.3);
    pen("M11 -22q3 7 11 8","#ba674878");
    sleeve(32,-29,.83);
    c.restore();
  }
  function fold(t) {
    const reach=ease(t,0,.2), lift=ease(t,.18,.46), over=ease(t,.46,.78), release=ease(t,.77,.94);
    oval(104,48,59,25,["#45857d","#b6d6c3","#fffcdb"]);
    oval(104,48,54,21,"#28666088");
    oval(104,52,47,18,cream);
    const x=139-9*lift-47*over, y=48-39*lift+39*over;
    const hx=x+36*(1-reach)+77*release, hy=y-32*(1-reach)-103*release;
    const angle=.13-.5*lift+.55*over;
    // The thumb goes under the dough before the near side of the hand closes.
    c.save();c.translate(hx,hy);c.rotate(angle);
    paint("M16 -21Q-4 -28 -13 -22L-29 -14Q-34 -8 -25 -7L-10 -10L12 -7Z",skin,-22,-7);
    c.restore();
    const neck=1-over;
    c.save();c.globalAlpha=reach*(1-over);
    paint(`M69 56Q${89+12*over} 46 ${x-19} ${y-8}Q${x+2} ${y-16} ${x+14} ${y-2} Q${148-5*over} ${59-18*neck} 145 54 C126 69 84 67 69 56Z`,cream,y-11,64);
    c.restore();
    if(over>0){
      c.save();c.globalAlpha=Math.min(1,over*3);
      paint(`M140 47Q122 28 ${x-13} ${y-8}Q${x-25} ${y+12} ${x-4} ${y+14}Q115 67 140 47Z`,cream,33,65);
      pen("M82 44q13 -6 33 -3","#fff8dd",2.2);c.restore();
    }
    scoop(hx,hy,angle,reach-release);
    paint("M45 48Q103 89 163 48Q156 80 105 80Q56 80 45 48Z",["#d2eee0","#7bb7aa","#347d78"],52,80);
    pen("M51 56Q100 88 157 56","#fffae5",2);
    pen("M67 71q9 5 17 5","#d8f3d9",1.6);
    support();
  }
  function poke(t) {
    const press=ease(t,.12,.4), up=ease(t,.46,.68), dent=press-.78*ease(t,.47,.96);
    oval(104,56,60,20,["#bc7338","#ffda87","#a9582f"]);
    paint(`M50 56 Q55 26 93 23 C100 23 98 ${23+dent*12} 105 ${23+dent*12} S110 23 117 23 Q153 25 158 56 Q120 74 50 56Z`,cream,22,66);
    oval(105,27+dent*11,7,2,"#b5652933");
    paint("M43 52 Q100 73 165 52 Q158 81 104 80 Q50 80 43 52Z",["#fcd991","#d58649","#ad5936"],55,80);
    for(let i=0;i<4;i++)pen(`M${44+i*4} ${54+i*5} q${60-i*4} ${20-i*2} ${120-i*8} 0`,"#864129aa",1.2);
    pen("M48 56q52 17 112 0","#ffedb3",2.3);
    for(let i=0;i<8;i++)oval(68+8*i,41+6*Math.sin(i*9),1.2,.65,"#be803a66");
    c.save();c.translate(105,23+dent*12-18*(1-press)-63*up);
    paint("M42 -49L59 -32L44 -19Q35 -9 24 -14Q19 -11 16 -14L10 -22L4 -2Q-2 2 -4 -4L0 -29Q1 -34 9 -36L30 -39Z",skin,-38,0);
    pen("M10 -22Q8 -32 15 -31L24 -21Q27 -17 23 -14M18 -33L30 -22Q34 -19 29 -15M27 -34L38 -25Q41 -21 36 -17M0 -13l5 1","#ab593f");
    paint("M-2 -8q3 -2 6 0L3 -4q-3 2 -5 -1Z",["#fff6dc","#f6c6a9"],-8,-4,"#bf68468c");
    sleeve(47,-40,.95);c.restore();
  }
  function palm(x,y,side,angle) {
    c.save();c.translate(x,y);c.scale(side,1);c.rotate(angle);
    paint("M-13 -60L10 -60L16 -39Q19 -26 17 -10C17 -4 11 -3 10 -9L8 -24L8 -3Q7 4 1 0L0 -24L-1 0Q-5 7 -9 1L-9 -24L-11 -4Q-15 2 -18 -4L-18 -32L-24 -22Q-29 -17 -31 -23L-24 -40Q-21 -46 -16 -49Z",skin,-56,3);
    for(const [a,b] of [[-15,-5],[-5,0],[4,-2],[14,-10]]){
      oval(a,b-2,2.4,3.2,"#fff1cfa6");
      pen(`M${a-2} ${b-10}q2 -1 4 0`,"#b0654899",.75);
    }
    pen("M-18 -33q1 -6 5 -9M-10 -32l2 -13M1 -32l1 -15","#c3795277");
    sleeve(-1,-55,-.06);c.restore();
  }
  function stretch(t) {
    const distance=ease(t,.1,.79),w=51+distance*23;
    oval(104,51,w,29,cream);
    oval(104,50,w-10,21,["#e9ad5e","#fff1bf","#ffdf97"]);
    for(const side of [-1,1]){
      const x=104+side*(22+distance*20);
      for(let k=0;k<4;k++)oval(x+side*(k-2)*8,50-k,4,2,"#bd702732");
      palm(x,55-11*(1-ease(t,0,.14))-100*ease(t,.79,1)-Math.abs(Math.sin(distance*3*Math.PI))*6,side,.34-.46*distance);
    }
  }
  function ease(t,a,b){const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x)}
  const draw={fold,poke,stretch}[scene];
  const fade=c.createLinearGradient(0,-28,0,-12);
  fade.addColorStop(0,"#0000");
  fade.addColorStop(1,"#000");
  let pending;
  function play(){
    cancelAnimationFrame(pending);
    const start=performance.now();
    function frame(){
      if(!canvas.isConnected || !canvas.closest("dialog[open]"))return;
      const t=Math.min(1,(performance.now()-start)/4300);
      c.clearRect(0,-28,208,112);
      oval(104,76,69,6,"#995b3321");
      draw(t);
      c.save();
      c.globalCompositeOperation="destination-in";
      c.fillStyle=fade;
      c.fillRect(0,-28,208,112);
      c.restore();
      if(t<1)pending=requestAnimationFrame(frame);
    }
    pending=requestAnimationFrame(frame);
  }
  button.onclick=play;
  play();
  return button;
}
