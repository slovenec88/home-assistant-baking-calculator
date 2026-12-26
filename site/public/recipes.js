// Only the selected dough travels in the URL fragment. Never send local timers or other recipes.
const BakeRecipes = (() => {
  const prefix = "https://bake.juringari.com/#r1=";
  const tr = (sl,en) => BK.lang === "sl" ? sl : BK.tr(en);
  const el = (tag,text="") => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  const button = (text,action) => {
    const b = el("button",text);
    b.className = "bake-action";
    b.type = "button";
    b.onclick = action;
    return b;
  };
  // Text only. Reject markup, control characters and direction overrides.
  // Keep the encoder and both import paths on the same name rules.
  function validName(name) {
    return name.length<=40 && !/[<>\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff]/.test(name);
  }
  function encode(s,name,room) {
    const p = s[s.mode];
    const parts = s.mode === "pizza"
      ? ["p",p.balls,p.hydration,p.yeastType,p.proof,p.instantYeastPct[p.proof]]
      : s.mode === "instant" ? ["i",p.flour,p.hydration] : ["s",p.flour,p.hydration,p.starterPct];
    // Keep the original format for recipes that older clients can reproduce.
    if(s.mode==="pizza" && p.ballWeight && p.ballWeight!==Dough.PIZZA_BALL_WEIGHT) parts.push("w"+p.ballWeight);
    if(s.mode!=="pizza" && p.loaves>1) parts.push("l"+p.loaves);
    if (!validName(name)) throw Error();
    if(Number.isFinite(room) && room!==22)parts.push("t"+Number(room.toFixed(6)));
    return prefix + parts.join(",") + (name ? "&n="+encodeURIComponent(name) : "");
  }
  function decode(url) {
    if (url.length>800 || !url.startsWith(prefix)) throw Error();
    const [data, title, ...extra] = url.slice(prefix.length).split("&n=");
    if (extra.length || (title!==undefined && !/^(?:[a-zA-Z0-9_.!~*'()-]|%[0-9a-fA-F]{2})+$/.test(title))) throw Error();
    const name = decodeURIComponent(title || "");
    if (!validName(name)) throw Error();
    const fields = data.split(",");
    let room=22;
    if(/^t\d{2}(\.\d{1,6})?$/.test(fields.at(-1))){
      room=Number(fields.pop().slice(1));
      if(room<15 || room>30)throw Error();
    }
    const [kind,,,yeastType,proof] = fields;
    let loaves=1,ballWeight=Dough.PIZZA_BALL_WEIGHT;
    if(kind==="p" && fields.length===7 && /^w[1-9]\d{1,3}$/.test(fields[6])) {
      ballWeight=Number(fields.pop().slice(1));
      if(ballWeight<50 || ballWeight>1500)throw Error();
    }
    if(((kind==="s" && fields.length===5)||(kind==="i" && fields.length===4)) && /^l[1-9]\d?$/.test(fields.at(-1))) {
      loaves=Number(fields.pop().slice(1));
      if(loaves===1 || !Dough.validLoaves(loaves))throw Error();
    }
    function number(i,key) {
      const v = Number(fields[i]), spec = Dough.spec[key];
      if (!/^\d+(\.\d+)?$/.test(fields[i]) || !Number.isFinite(v) || v<spec.min || v>spec.max ||
          Math.abs(v*10**spec.dec-Math.round(v*10**spec.dec))>1e-6) throw Error();
      return v;
    }
    const s = Dough.snapshot();
    if (kind==="p" && fields.length===6 && ["instant","sourdough"].includes(yeastType) && ["sameDay","nextDay"].includes(proof)) {
      s.mode = "pizza";
      s.pizza = {ballWeight,balls:number(1,"balls"), hydration:number(2,"pizzaHydration"), yeastType, proof,
        instantYeastPct:{...s.pizza.instantYeastPct,[proof]:number(5,"yeastPct")}};
    } else if ((kind==="i" && fields.length===3) || (kind==="s" && fields.length===4)) {
      s.mode = kind==="i" ? "instant" : "sourdough";
      s[s.mode] = {loaves,flour:number(1,"flour"), hydration:number(2,"hydration")};
      if (kind==="s") s.sourdough.starterPct = number(3,"starterPct");
    } else throw Error();
    return {s,name,room};
  }

  function qr(url) {
    const code = new BakeQR(0,0);
    code.addData(url);
    code.make();
    const n = code.getModuleCount(), canvas = el("canvas");
    canvas.width = canvas.height = (n+8)*8;
    const c = canvas.getContext("2d");
    c.fillStyle = "white";
    c.fillRect(0,0,canvas.width,canvas.height);
    c.fillStyle = "black";
    for (let y=0;y<n;y++) for (let x=0;x<n;x++)
      if (code.isDark(y,x)) c.fillRect((x+4)*8,(y+4)*8,8,8);
    canvas.setAttribute("aria-label",tr("QR koda recepta","Recipe QR code"));
    return canvas;
  }
  const dialog = el("dialog");
  dialog.id = "recipe-dialog";
  dialog.setAttribute("aria-labelledby","recipe-title");
  document.body.append(dialog);
  function show(title,body,actions) {
    const heading = el("h2",title), footer = el("footer");
    heading.id = "recipe-title";
    footer.append(...actions,button(tr("Zapri","Close"),()=>dialog.close()));
    dialog.replaceChildren(heading,...body,footer);
    if (!dialog.open) dialog.showModal();
  }
  function linkField(value) {
    const field = el("input");
    field.type = "url";
    field.placeholder = tr("Prilepi povezavo do recepta","Paste a recipe link");
    field.setAttribute("aria-label",tr("Povezava do recepta","Recipe link"));
    field.value = value;
    field.readOnly = !!value;
    field.onclick = () => field.select();
    return field;
  }
  function share(s,name="",room=22) {
    let url;
    try { url = encode(s,name,room); }
    catch { show(tr("Neveljavna povezava","Invalid link"),[],[]); return; }
    const field = linkField(url);
    field.hidden = true;
    const copy = button(tr("Kopiraj povezavo","Copy link"),async()=>{
      try {
        await navigator.clipboard.writeText(url);
        copy.textContent = tr("Kopirano","Copied");
      } catch {
        field.hidden = false;
        field.focus();
        field.select();
        if (document.execCommand("copy")) copy.textContent = tr("Kopirano","Copied");
      }
    });
    const actions = [copy];
    if (window.BakeAndroid || navigator.share) actions.unshift(button(tr("Pošlji","Send"),async()=>{
      if (window.BakeAndroid) return BakeAndroid.share(url);
      try { await navigator.share({title:name || "Bake",url}); }
      catch (e) { if (e.name!=="AbortError") { field.hidden=false; field.select(); } }
    }));
    const body = [el("p",BK.summary(s)+" · "+BK.temp(room))];
    if (typeof BakeQR !== "undefined") body.push(qr(url));
    show(name || tr("Deli recept","Share recipe"),[...body,field],actions);
  }
  function preview(url) {
    let recipe;
    try { recipe = decode(url); }
    catch { show(tr("Neveljavna povezava","Invalid link"),[],[]); return; }
    const {s,name,room} = recipe;
    const summary = BK.summary(s) + (s.mode==="pizza" && s.pizza.yeastType==="instant" && ["sl","en"].includes(BK.lang) ?
      " · "+BK.n(s.pizza.instantYeastPct[s.pizza.proof],2)+" % "+tr("kvasa","yeast") : "");
    show(name || tr("Prejeti recept","Shared recipe"),[el("p",summary+" · "+BK.temp(room))],[
      button(tr("Uporabi","Use recipe"),()=>{
        Dough.restore(s);
        dialog.close();
        document.querySelector("#drawer").dispatchEvent(new CustomEvent("recipe-applied",{detail:recipe}));
      }),
      button(tr("Shrani","Save"),()=>{
        Dough.recipes.save(name || BK.summary(s),s,room);
        show(BK.tr(Dough.recipes.persistent()?"Saved":"Saved for this session"),[el("p",summary)],[]);
      })
    ]);
  }
  function draw() {
    document.querySelector("#recipe-actions").replaceChildren(
      button(tr("Deli recept","Share recipe"),()=>share(Dough.snapshot(),document.querySelector("#dname").value.trim() || BakePages.savedRecipe()?.name || "",BakePages.savedRecipe()?.room)),
      button(tr("Uvozi povezavo","Import link"),()=>{
        const field = linkField("");
        show(tr("Uvozi recept","Import recipe"),[field],[button(tr("Predogled","Preview"),()=>preview(field.value.trim()))]);
      }));
  }
  function shareLabel(){
    const saved=BakePages.savedRecipe();
    document.querySelector("#recipe-actions button").textContent=BK.tr(
      saved?.id && !document.querySelector("#dname").value.trim()?"Share saved recipe":"Share current dough");
  }
  document.querySelector("#drawer").addEventListener("page-open",shareLabel);
  document.querySelector("#dname").addEventListener("input",shareLabel);
  document.querySelector("#dsave").addEventListener("submit",shareLabel);
  function incoming() {
    if (!location.hash.startsWith("#r1=")) return;
    const link = location.hash.length<=800 ? prefix + location.hash.slice(4) : "";
    history.replaceState(null,"",location.pathname + location.search);
    preview(link);
  }
  BK.onChange(()=>{draw();shareLabel()});
  draw();
  Dough.recipes.subscribe(shareLabel);
  addEventListener("storage",e=>{
    if(e.key===null || e.key==="dough-ratio-assistant:recipes:v1")shareLabel();
  });
  addEventListener("hashchange",incoming);
  incoming();
  return {share};
})();
