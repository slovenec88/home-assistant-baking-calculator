
// Included only in the Android build. Keep the pending timer in memory until
// the baker confirms it, never start a timer in a permission callback.
window.BakePermissions = (() => {
  const phone = window.BakeAndroid;
  const labels = {
    en: [
      "Show the countdown?", "Bake shows the countdown in a notification. When it rings, you can silence the alarm without opening Bake.",
      "Allow notifications", "Turn on alarm alerts", "Open Bake’s alarm channel and allow alerts instead of silent notifications.",
      "Ring at the right time", "Allow alarms and reminders for Bake so the timer can ring even when your phone is asleep.",
      "Turn up alarm volume", "The alarm volume is at zero. Raise the alarm slider, even if your media volume is already up.",
      "Open settings", "Ready to bake", "You can lock your phone. Bake will remind you when the timer ends.",
      "Start timer", "Not now", "Test in 30 seconds", "Lock your screen and listen for the alarm.", "Cancel test", "Close",
      "Alarm volume", "Do Not Disturb", "Check that alarms are allowed.", "Live Updates", "Show the countdown in the status bar.", "On", "Off", "Try again", "Alarm test"
    ],
    sl: [
      "Ti pokažem odštevanje?", "V obvestilu vidiš, koliko časa je še do naslednjega koraka. Ko zazvoni, lahko alarm utišaš kar tam.",
      "Dovoli obvestila", "Vklopi opozorila za alarme", "V nastavitvah obvestil za alarme izberi opozarjanje namesto tihih obvestil.",
      "Naj zazvoni ob pravem času", "Na naslednjem zaslonu za Bake dovoli alarme in opomnike. Tako lahko časovnik zazvoni tudi, ko telefon miruje.",
      "Povišaj glasnost alarma", "Alarm je utišan. V nastavitvah zvoka pomakni drsnik za alarme v desno. Glasnost glasbe je ločena.",
      "Odpri nastavitve", "Vse je pripravljeno", "Telefon lahko zakleneš. Bake te bo opozoril, ko čas poteče.",
      "Začni časovnik", "Ne zdaj", "Preizkusi alarm čez 30 s", "Zakleni zaslon in počakaj, da zazvoni.", "Prekliči preizkus", "Zapri",
      "Glasnost alarma", "Ne moti", "Preveri, ali so alarmi dovoljeni.", "Obvestila v živo", "Prikaži odštevanje v vrstici stanja.", "Vklopljeno", "Izklopljeno", "Poskusi znova", "Preizkus alarma"
    ],
    de: [
      "Countdown anzeigen?", "Die Benachrichtigung zeigt die Restzeit. Wenn der Alarm klingelt, kannst du ihn dort stummschalten.",
      "Benachrichtigungen erlauben", "Alarmhinweise aktivieren", "Wähle für den Alarmkanal Benachrichtigungen mit Hinweis statt lautloser Benachrichtigungen.",
      "Pünktlich klingeln", "Erlaube Bake Alarme und Erinnerungen, damit der Timer auch im Ruhemodus klingeln kann.",
      "Alarm lauter stellen", "Der Alarm ist stumm. Erhöhe in den Toneinstellungen die Weckerlautstärke.",
      "Einstellungen öffnen", "Alles bereit", "Du kannst dein Telefon sperren. Bake erinnert dich, wenn die Zeit abläuft.",
      "Timer starten", "Später", "Alarm in 30 s testen", "Sperre den Bildschirm und warte auf den Alarm.", "Test abbrechen", "Schließen",
      "Weckerlautstärke", "Nicht stören", "Prüfe, ob Alarme erlaubt sind.", "Live-Updates", "Countdown in der Statusleiste anzeigen.", "Ein", "Aus", "Erneut versuchen", "Alarmtest"
    ],
    fr: [
      "Afficher le compte à rebours ?", "La notification affiche le temps restant. Tu peux y couper la sonnerie sans ouvrir Bake.",
      "Autoriser les notifications", "Activer les alertes", "Dans le canal des alarmes, choisis les notifications avec alerte plutôt que silencieuses.",
      "Sonner à temps", "Autorise les alarmes et rappels de Bake pour que le minuteur puisse sonner même en veille.",
      "Monter le volume", "Le volume des alarmes est à zéro. Augmente-le dans les paramètres de son.",
      "Ouvrir les paramètres", "Tout est prêt", "Tu peux verrouiller ton téléphone. Bake te préviendra à la fin du minuteur.",
      "Lancer le minuteur", "Plus tard", "Tester dans 30 s", "Verrouille l’écran et attends la sonnerie.", "Annuler le test", "Fermer",
      "Volume des alarmes", "Ne pas déranger", "Vérifie que les alarmes sont autorisées.", "Suivi en direct", "Afficher le décompte dans la barre d’état.", "Activé", "Désactivé", "Réessayer", "Test de l’alarme"
    ],
    es: [
      "¿Mostrar la cuenta atrás?", "La notificación muestra el tiempo restante. Puedes silenciar la alarma desde allí sin abrir Bake.",
      "Permitir notificaciones", "Activar avisos", "En el canal de alarmas, elige notificaciones con alerta en lugar de silenciosas.",
      "Que suene a tiempo", "Permite las alarmas y los recordatorios de Bake para que el temporizador pueda sonar incluso en reposo.",
      "Sube el volumen", "El volumen de las alarmas está a cero. Súbelo en los ajustes de sonido.",
      "Abrir ajustes", "Todo listo", "Puedes bloquear el teléfono. Bake te avisará cuando se acabe el tiempo.",
      "Iniciar temporizador", "Ahora no", "Probar en 30 s", "Bloquea la pantalla y espera a que suene.", "Cancelar prueba", "Cerrar",
      "Volumen de alarma", "No molestar", "Comprueba si se permiten alarmas.", "Actualizaciones en vivo", "Mostrar la cuenta atrás en la barra de estado.", "Sí", "No", "Reintentar", "Prueba de alarma"
    ],
    it: [
      "Mostrare il conto alla rovescia?", "La notifica mostra il tempo rimasto. Puoi silenziare la sveglia da lì senza aprire Bake.",
      "Consenti notifiche", "Attiva gli avvisi", "Nel canale delle sveglie scegli le notifiche con avviso anziché quelle silenziose.",
      "Suona al momento giusto", "Consenti sveglie e promemoria per Bake per far suonare il timer anche quando il telefono è in standby.",
      "Alza il volume", "Il volume delle sveglie è a zero. Alzalo nelle impostazioni audio.",
      "Apri impostazioni", "Tutto pronto", "Puoi bloccare il telefono. Bake ti avviserà allo scadere del timer.",
      "Avvia timer", "Non ora", "Prova tra 30 s", "Blocca lo schermo e aspetta il suono.", "Annulla prova", "Chiudi",
      "Volume sveglia", "Non disturbare", "Verifica che le sveglie siano consentite.", "Aggiornamenti in tempo reale", "Mostra il conto alla rovescia nella barra di stato.", "Sì", "No", "Riprova", "Prova sveglia"
    ],
    pt: [
      "Mostrar a contagem decrescente?", "A notificação mostra o tempo restante. Podes silenciar o alarme sem abrir o Bake.",
      "Permitir notificações", "Ativar alertas", "No canal de alarmes, escolhe notificações com alerta em vez de silenciosas.",
      "Tocar na hora certa", "Permite alarmes e lembretes do Bake para que o temporizador toque mesmo em repouso.",
      "Aumenta o volume", "O volume dos alarmes está a zero. Aumenta-o nas definições de som.",
      "Abrir definições", "Tudo pronto", "Podes bloquear o telefone. O Bake avisa quando o tempo terminar.",
      "Iniciar temporizador", "Agora não", "Testar em 30 s", "Bloqueia o ecrã e espera pelo alarme.", "Cancelar teste", "Fechar",
      "Volume do alarme", "Não incomodar", "Verifica se os alarmes são permitidos.", "Atualizações em direto", "Mostrar a contagem na barra de estado.", "Sim", "Não", "Tentar de novo", "Teste de alarme"
    ]
  };
  const style = document.createElement("style");
  style.textContent = `
    #alarm-access { background:var(--panel); color:var(--ink); width:min(100%,460px); max-width:none;
      margin:auto auto 0; border:0; border-radius:32px 32px 0 0; padding:24px 24px 14px; box-sizing:border-box;
      max-height:96vh; overscroll-behavior:contain; text-align:center; overflow:auto }
    #alarm-access[open] { animation:access-in .28s cubic-bezier(.2,.8,.2,1) }
    @keyframes access-in { from { transform:translateY(100%) } }
    #alarm-access::backdrop { background:#08070388; backdrop-filter:blur(4px) }
    #alarm-access svg { display:block; margin:4px auto 16px; height:clamp(72px,15vh,128px); width:100% }
    #alarm-access h2 { font-size:1.55rem; line-height:1.12; letter-spacing:-.035em; margin:0 auto 12px; text-wrap:balance }
    #alarm-access p { font-size:1rem; line-height:1.45; margin:0 auto 22px; max-width:32ch; opacity:.82; text-wrap:pretty }
    #alarm-access button { background:transparent; color:inherit; border:none; font-weight:600; padding:12px;
      min-height:48px; display:block; width:100%; border-radius:18px; touch-action:pan-y; overflow-wrap:anywhere }
    #alarm-access button:active { opacity:.7 }
    #alarm-access .next { background:var(--dough); color:var(--on-dough); min-height:56px;font-size:1.06rem;font-weight:700 }
    #alarm-access .later { margin-top:4px; font-size:.94rem }
    #alarm-access .rows { margin:0 0 18px; background:var(--bg); border-radius:20px; overflow:hidden }
    #alarm-access .rows button { display:flex; text-align:left; align-items:center; gap:12px; padding:14px 16px; border-radius:0 }
    #alarm-access .rows button+button { border-top:1px solid var(--line) }
    #alarm-access .rows button:after { content:""; width:7px; height:7px; border:solid currentColor; border-width:2px 2px 0 0; transform:rotate(45deg); opacity:.5; flex:none }
    #alarm-access .rows span { flex:1 }
    #alarm-access small { display:block; font-size:.84rem; font-weight:450; line-height:1.35; opacity:.78; margin-top:3px }
    #alarm-access .rows b { font-size:.82rem; font-weight:600; opacity:.8 }
    #alarm-access .steps { display:flex; justify-content:center; gap:5px; margin-bottom:18px }
    #alarm-access .steps i { height:4px; width:30px; border-radius:4px; background:var(--line) }
    #alarm-access .steps .on { background:var(--accent) }
    @media(min-width:600px){#alarm-access {margin:auto; border-radius:32px}}
  `;
  document.head.append(style);
  const el = (tag,text="") => {
    const node=document.createElement(tag);
    node.textContent=text;
    return node;
  };
  const dialog=el("dialog");
  dialog.id="alarm-access";
  dialog.setAttribute("aria-labelledby","alarm-access-title");
  dialog.setAttribute("aria-describedby","alarm-access-copy");
  document.body.append(dialog);
  const state=()=>JSON.parse(phone.alarmAccess());
  const missing=s=>!s.notifications || !s.channel ? "notifications" : !s.exact ? "exact" : !s.volume ? "volume" : "";
  let pending=null, duration=0, failed=false;
  function button(label,fn,cls="") {
    const b=el("button",label);
    b.type="button"; b.className=cls; b.onclick=fn;
    return b;
  }
  function illustration(icon) {
    const paths={
      notifications:"M-13 9H13L10 3V-3A10 10 0 0 0-10-3V3ZM-3 14Q0 17 3 14M0-15V-13",
      exact:"M0-11A12 12 0 1 0 .1-11M0-6V1L5 5M0-15V-11M-4-15H4",
      volume:"M-14-4H-8L0-11V11L-8 4H-14ZM5-5Q10 0 5 5M10-10Q20 0 10 10",
      ready:"M-11 0L-3 8L12-8"
    };
    const box=el("div");
    box.innerHTML=`<svg viewBox="0 0 210 128" aria-hidden="true">
      <g fill="none" stroke="var(--crust)" stroke-width="3" stroke-linecap="round">
        <path opacity=".6" d="M37 41l-8-7m0 22-13-2m24 48-7 6m126-9 10 5"/>
        <ellipse cx="99" cy="108" rx="49" ry="5" fill="var(--ink)" stroke="none" opacity=".09"/>
      </g>
      <path d="M39 72C39 0 155 0 155 72Q155 98 131 98H63Q39 98 39 72" fill="var(--dough)"/>
      <path d="M71 41l9 15m10-21 9 15m10-12 9 15" stroke="#794b2d" stroke-width="7" stroke-linecap="round"/>
      <path d="M72 71v3m45-3v3" stroke="#41261a" stroke-width="5" stroke-linecap="round"/>
      <path d="M89 77q5 6 11 0" fill="none" stroke="#41261a" stroke-width="3" stroke-linecap="round"/>
      <g transform="translate(149 37)"><circle r="28" fill="var(--ink)" stroke="var(--panel)" stroke-width="5"/>
      <path d="${paths[icon]}" fill="none" stroke="var(--panel)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>
    </svg>`;
    return box;
  }
  function close() { dialog.close(); pending=null; }
  function render(s=state()) {
    const t=labels[BK.lang] || labels.en;
    const issue=missing(s);
    const testing=s.test>Date.now();
    const channel=s.notifications && !s.channel;
    const title=testing?26:issue==="notifications"?(channel?3:0):issue==="exact"?5:issue==="volume"?7:10;
    const h=el("h2",t[title]), p=el("p",t[testing?15:title+1]);
    h.id="alarm-access-title"; p.id="alarm-access-copy";
    const steps=el("div");steps.className="steps";
    if(issue && !testing) {
      for(const key of ["notifications","exact","volume"]) {
        const bar=el("i");
        if(key===issue)bar.className="on";
        steps.append(bar);
      }
    }
    dialog.replaceChildren(steps,illustration(testing?"exact":issue||"ready"),h,p);
    let primary;
    if(testing) {
      primary=button(t[16],()=>{phone.stop("test");render()});
    } else if(issue) {
      primary=button(t[issue==="notifications" && s.prompt?2:9],()=>phone.requestAccess(issue));
    } else {
      if(!pending || s.quiet) {
        const rows=el("div");rows.className="rows";
        function row(key,label,hint,status) {
          const b=button("",()=>phone.requestAccess(key)),name=el("span",t[label]);
          if(hint)name.append(el("small",t[hint]));
          b.append(name);
          if(status)b.append(el("b",status));
          rows.append(b);
        }
        if(!pending)row("volume",18,0,s.volume+" / "+s.max);
        row("quiet",19,s.quiet?20:0,t[s.quiet?23:24]);
        if(!pending && s.live!==undefined)row("live",21,22,t[s.live?23:24]);
        dialog.append(rows);
      }
      if(pending) {
        primary=button(duration?t[12]+" · "+Math.round(duration/60000)+" min":"+5 min",()=>{
          const resume=pending;
          close();
          resume();
        });
      } else {
        primary=button(t[failed?25:14],()=>{failed=!phone.testAlarm();render()});
      }
    }
    primary.className="next";
    dialog.append(primary,button(t[issue||pending?13:17],close,"later"));
    dialog.scrollTop=0;
  }
  function open(resume=null,ms=0) {
    pending=resume;duration=ms;failed=false;
    render();
    if(!dialog.open)dialog.showModal();
  }
  function refresh(){
    if(!dialog.open)return;
    if(JSON.parse(phone.list()).some(t=>t.ringing && !t.muted)) {
      close();
      return;
    }
    render();
  }
  addEventListener("bake-permissions",refresh);
  addEventListener("bake-timers",refresh);
  dialog.addEventListener("close",()=>{if(!dialog.open)pending=null});
  return {open,needed(resume,ms){
    if(!missing(state()))return false;
    open(resume,ms);
    return true;
  }};
})();
