(() => {
  'use strict';
  if (window.__effiAht) return; window.__effiAht = true;

  // ---- Ajustes ----
  const LIMIT_MS = 15 * 60 * 1000;         // más de 15 minutos sin interacción => alerta
  const KEEP_MS = 3 * 24 * 60 * 60 * 1000; // cuánto se recuerda un chat (el chat debe seguir en la lista de la izquierda para alertar)
  const HEADER_SEL = 'span.user-profile-show.name_from.text-reset.cursor-pointer';
  const TS_RE = /(\d{4})-(\d{2})-(\d{2})[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(?:([AaPp])\.?\s*[Mm]\.?)?/;
  const CLOSE_RE = /sigues?\s+(en\s+l[ií]nea|ah[ií]|por\s+ah[ií]|conectad[oa])|puedo\s+ayudar(te|lo|la)?\s+(en\s+)?(algo|alguna|otra)|algo\s+m[aá]s\s+en\s+(lo\s+)?que|(en\s+)?qu[eé]\s+m[aá]s\s+(te\s+)?(puedo\s+)?ayudar|alguna\s+(otra\s+)?(duda|consulta|inquietud)|te\s+(puedo|podemos)\s+colaborar\s+en\s+algo\s+m[aá]s/i;
  // Guion de atención (mensajes sugeridos)
  const MSG_DESPEDIDA = 'Fue un placer para Grupo EFFI atenderte. Te deseamos un excelente día. Estamos aquí para ayudarte en todo momento. ¡Hasta la próxima!';
  const MSG_UTIL = '¿La respuesta o solución que te proporcioné fue útil?';
  const MSG_MAS = '¿Te puedo ayudar en algo más?';
  const MSG_ID = '¿Sigues en línea? Para continuar validando tu información me confirmas por favor el ID de tu tienda.';
  const MSG_ONLINE = '¿Sigues en línea? Cuéntame, ¿en qué te puedo ayudar?';
  const MSG_ONLINE2 = '¿Sigues en línea?';
  const FAREWELL_RE = /fue\s+un\s+placer\s+para\s+grupo\s+effi|hasta\s+la\s+pr[oó]xima/i;
  const WELCOME_RE = /bienvenid[oa]\s+a\s+grupo\s+effi|tienes\s+alguna\s+pregunta\s+o\s+problema|mi\s+nombre\s+es/i;
  const IDREQ_RE = /confirmas?\s+(por\s+favor\s+)?(el\s+)?id|id\s+de\s+tu\s+tienda|validando\s+tu\s+informaci[oó]n/i;
  const UTIL_RE = /(fue|ha\s+sido)\s+[uú]til|respuesta\s+o\s+soluci[oó]n\s+que\s+te\s+proporcion/i;
  const YES_RE = /^\W*(s[ií]|sii+|claro|correcto|perfecto|excelente|muchas\s+gracias|gracias|ok|okay|listo|vale|[uú]til|me\s+sirvi[oó]|resolvi[oó])\b/i;
  const NO_RE = /^\W*(no\b|nada\s+m[aá]s|ya\s+no|eso\s+es\s+todo|es\s+todo|ya\s+est[aá]|no\s+gracias)/i;

  const storageGet = k => new Promise(r => { try { chrome.storage.local.get(k, r); } catch (e) { r({}); } });
  const storageSet = o => { try { chrome.storage.local.set(o); } catch (e) {} };
  const el = (t, a = {}, x = '') => { const n = document.createElement(t); for (const [k, v] of Object.entries(a)) k === 'class' ? n.className = v : n.setAttribute(k, v); if (x) n.textContent = x; return n; };

  let chats = {};     // nombre -> {name, ts, dir, text, seen}
  let ids = {};       // nombre -> ID de empresa detectado en el chat
  let lastHdr = '', lastHdrAt = 0;
  let ignored = {};   // nombre|ts -> true
  let root, launcher, panel, badge, body;

  // ---- Modo leads (COM_INS_07): apagado por defecto; con el modo apagado la extensión funciona exactamente como antes ----
  // Si lead.js no cargara, el modo leads queda inerte y el resto de la extensión no se ve afectado.
  const LD = window.__effiLead || { DEFAULTS: { enabled: false, agentName: '', agentDetected: '', nameMode: 'first', greeting: 1, warnMin: 10, limitMin: 15 }, GREETINGS: [], prune: l => l, shouldTrack: () => false, status: () => 'done', leftMin: () => 0, buildGreeting: () => '', resolveAgent: () => '', agentDisplay: () => '', profileFromLines: () => '' };
  let leads = {};     // nombre -> {name, start, answered, ignored}
  let leadCfg = { ...LD.DEFAULTS };
  const persistLeads = () => { leads = LD.prune(leads, Date.now(), KEEP_MS); storageSet({ effiAhtLeads: leads }); };
  // Chat nuevo en la lista con mensajes sin leer: empieza el reloj de primera respuesta.
  function trackLead(name, row) {
    if (!leadCfg.enabled || !LD.shouldTrack(row, Date.now())) return;
    if (leads[name] && !leads[name].answered) return;
    leads[name] = { name, start: row.ts || Date.now(), answered: false, ignored: false }; persistLeads();
  }
  // Primera respuesta nuestra: se detiene el reloj. Un mensaje automático de bienvenida del guion no cuenta como respuesta del ejecutivo.
  function markLeadAnswered(name, text) {
    const l = leads[name]; if (!leadCfg.enabled || !l || l.answered) return;
    if (text && WELCOME_RE.test(text)) return;
    l.answered = true; persistLeads();
  }
  // Leads sin primera respuesta que siguen en la lista de la izquierda: la tarjeta aparece desde que llegan (con la cuenta regresiva y los saludos);
  // el parpadeo y el aviso fuerte empiezan cuando están por vencer o vencidos.
  function leadPending() {
    if (!leadCfg.enabled) return [];
    const now = Date.now(), names = listNames();
    return Object.values(leads).filter(l => names.has(l.name) && LD.status(l, now, leadCfg) !== 'done').sort((a, b) => a.start - b.start);
  }
  const saveLeadCfg = () => storageSet({ effiAhtLeadCfg: leadCfg });
  // Panel fijo (📌): ocupa todo el alto junto al borde derecho y desplaza la página. Por defecto sigue flotante como siempre.
  const DOCK_W = 420;
  let ui = { docked: false, open: false };
  const saveUi = () => storageSet({ effiAhtUi: ui });
  const dockW = () => (document.documentElement.classList.contains('effi-aht-docked') ? DOCK_W : 0); // ancho que el panel fijo le quita a la página
  // Nombre del ejecutivo: se lee del panel «Información personal» de Effichat (Ajustes) cuando está en pantalla y se recuerda.
  // Lo escrito a mano en la configuración siempre tiene prioridad (LD.resolveAgent).
  let lastAgentScan = 0;
  function detectAgent() {
    if (!leadCfg.enabled || !document.body) return;
    const now = Date.now(); if (now - lastAgentScan < (leadCfg.agentDetected ? 60000 : 4000)) return; lastAgentScan = now;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) {
      if ((n.nodeValue || '').trim().toUpperCase() !== 'NOMBRE') continue;
      let p = n.parentElement; if (!p || (root && root.contains(p)) || !p.getClientRects().length) continue;
      for (let i = 0; i < 5 && p && p !== document.body; i++, p = p.parentElement) {
        const name = LD.profileFromLines((p.innerText || '').split('\n'));
        if (name) { if (name !== leadCfg.agentDetected) { leadCfg.agentDetected = name; saveLeadCfg(); cfgDirty = true; } return; }
      }
    }
  }

  // ---- ID de la empresa (mismo proceso de la extensión de CRM) ----
  const EMP = { bytes: null, loading: false };
  function empresaData() {
    if (EMP.bytes) return true;
    if (!EMP.loading) { EMP.loading = true; fetch(chrome.runtime.getURL('empresas.json')).then(r => r.json()).then(D => { const bin = atob(D.b64), u = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k); EMP.bytes = u; }).catch(() => {}); }
    return false;
  }
  function visibleText() {
    // Mensajes del CLIENTE de la conversación abierta, por posición: mitad izquierda de la zona del chat.
    const nameEl = document.querySelector(HEADER_SEL);
    if (!nameEl || !nameEl.getClientRects().length || !document.body) return '';
    const nr = nameEl.getBoundingClientRect(), left = nr.left - 80, mid = nr.left + (window.innerWidth - dockW() - nr.left) * 0.5;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: n => {
      const p = n.parentElement;
      if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|OPTION|SELECT)$/.test(p.tagName) || (root && root.contains(p))) return NodeFilter.FILTER_REJECT;
      return n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    } });
    const out = [], rg = document.createRange(); let n;
    while ((n = walker.nextNode())) { rg.selectNodeContents(n); const r = rg.getBoundingClientRect(); if (!r.width || !r.height || r.left < left || r.left > mid) continue; out.push(n.nodeValue.trim()); }
    return out.join('\n');
  }
  function detectId() {
    const text = visibleText();
    // 1) Con etiqueta, de cualquier forma, en mayúscula o minúscula: «ID 47», «id: 47», «Hola el ID es: 47»,
    //    «mi id de empresa es 47», «ID=47», «ID Effi 47», «Effi: 47».
    const patterns = [
      /\bID[ \t]*(?:DE[ \t]*)?(?:EFFI|EMPRESA)[ \t]*[:#=-]?[ \t]*(\d{1,10})\b/ig,
      /\bID[ \t]*[:#=-]?[ \t]*(\d{1,10})\b/ig,
      /\bEffi[ \t]*[:#=-][ \t]*(\d{1,10})\b/ig,
      // «ID» seguido de hasta 40 caracteres sin cifras ni fin de frase («es», «de mi tienda es», «:»…) y luego el número (máx. 6 cifras).
      /\bID\b[^\d\n.!?]{0,40}?(\d{1,6})(?!\d)/ig
    ];
    const matches = [];
    for (const re of patterns) for (const m of text.matchAll(re)) matches.push({index:m.index,id:m[1]});
    // «código (Effi)», «número de empresa/tienda»: solo si el número existe en el reporte (evita códigos de verificación, etc.).
    if (empresaData()) {
      const codeRe = /\b(?:c[oó]digo|c[oó]d|n[uú]mero\s+de\s+(?:empresa|tienda|cuenta)|nro\s+de\s+(?:empresa|tienda|cuenta))\b[^\d\n.!?]{0,40}?(\d{1,6})(?!\d)/ig;
      for (const m of text.matchAll(codeRe)) { const n = Number(m[1]); if (n >= 1 && n < EMP.bytes.length && EMP.bytes[n] !== 255) matches.push({index:m.index,id:String(n)}); }
    }
    // 2) Sin la palabra «ID»: solo el número («61307») o un mensaje corto de corrección/aclaración con muletillas
    //    («perdón es el 47852», «mi tienda es 365», «ese no, el correcto es 47852»). Siempre debe existir en el reporte de empresas.
    //    Número solo: 4-6 dígitos. Con muletillas: 3-6 dígitos. Cualquier otra palabra (p. ej. «necesito 200 guías») lo descarta.
    if (empresaData()) {
      const FILL = new Set(('es el la los lo era seria perdon perdona perdonen disculpa disculpe disculpas disculpame mejor correcto correcta numero no ese esa este '+
        'sorry ups equivoque equivoco me corrijo correccion tienda empresa cuenta mi mio nuevo nueva otro otra id effi codigo cod de aqui ahi gracias por favor ok vale si '+
        'siento mal escribi puse digite confirmo confirmado nuevamente vez y').split(' '));
      const plain = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter(Boolean);
      let pos = 0;
      for (const line of text.split(/\r?\n/)) {
        const t = line.trim(); let cand = '';
        if (/^\d{4,6}$/.test(t)) cand = t;
        else if (t.length <= 80) {
          const w = plain(t), nums = w.filter(x => /^\d{3,6}$/.test(x)), rest = w.filter(x => !/^\d{3,6}$/.test(x));
          if (nums.length === 1 && rest.length <= 7 && rest.every(x => FILL.has(x))) cand = nums[0];
        }
        if (cand) { const n = Number(cand); if (n >= 1 && n < EMP.bytes.length && EMP.bytes[n] !== 255) matches.push({index:pos,id:String(n)}); }
        pos += line.length + 1;
      }
    }
    matches.sort((a,b)=>a.index-b.index);
    return matches.length ? matches[matches.length-1].id : '';
  }

  // ---- Lectura del chat abierto ----
  function parseTs(s) {
    const m = TS_RE.exec(s); if (!m) return 0;
    let h = +m[4]; const ap = m[7] && m[7].toLowerCase();
    if (ap === 'p' && h < 12) h += 12; if (ap === 'a' && h === 12) h = 0;
    return new Date(+m[1], +m[2] - 1, +m[3], h, +m[5], +(m[6] || 0)).getTime();
  }
  function headerName() {
    const h = document.querySelector(HEADER_SEL); if (!h || !h.getClientRects().length) return '';
    const t = (h.textContent || '').replace(/\s+/g, ' ').trim(); return t && t.length <= 120 ? t : '';
  }
  function scrollParent(n) { while (n && n !== document.body) { const o = getComputedStyle(n).overflowY; if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight + 5) return n; n = n.parentElement; } return null; }
  function readOpenChat() {
    const name = headerName(); if (!name) return null;
    const hEl = document.querySelector(HEADER_SEL), paneLeft = hEl.getBoundingClientRect().left - 70;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: n => {
      const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|TEXTAREA|INPUT)$/.test(p.tagName) || (root && root.contains(p))) return NodeFilter.FILTER_REJECT;
      const v = n.nodeValue.trim(); return v.length > 0 && v.length < 40 && TS_RE.test(v) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT; } });
    let best = null, n;
    while ((n = w.nextNode())) {
      const p = n.parentElement; if (!p.getClientRects().length) continue;
      const r = p.getBoundingClientRect(); if (r.left < paneLeft) continue;
      if (!best || r.top > best.r.top) best = { n, p, r };
    }
    if (!best) return { name, none: true };
    const ts = parseTs(best.n.nodeValue); if (!ts) return { name, none: true };
    // Burbuja: primer ancestro que, además de la hora, tenga texto.
    const tsText = best.n.nodeValue.trim(); let b = best.p, text = '';
    for (let i = 0; i < 7 && b && b !== document.body; i++, b = b.parentElement) {
      const t = (b.innerText || '').replace(tsText, '').replace(/\s+/g, ' ').trim();
      if (t) { text = (t.match(/\d{4}-\d{2}-\d{2}[ T]+\d{1,2}:\d{2}/g) || []).length > 0 ? '' : t; break; }
    }
    const rect = (b || best.p).getBoundingClientRect(), sp = scrollParent(best.p), pr = sp ? sp.getBoundingClientRect() : { left: paneLeft, right: innerWidth };
    const dir = (pr.right - rect.right) < (rect.left - pr.left) ? 'out' : 'in';
    return { name, ts, dir, text: text || '(audio, imagen, archivo u otro contenido)' };
  }

  // ---- Lista de chats de la izquierda: hora del último mensaje de cada chat y globo de sin leer ----
  const DAYS = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 };
  function parseListTime(t) {
    t = (t || '').replace(/[\s  ]+/g, ' ').trim().toLowerCase(); let m;
    const now = new Date(), day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if ((m = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(?:([ap])\.?\s*m\.?)?$/.exec(t))) {
      let h = +m[1]; if (m[3] === 'p' && h < 12) h += 12; if (m[3] === 'a' && h === 12) h = 0;
      let d = new Date(day0.getTime()); d.setHours(h, +m[2], 0, 0);
      if (d.getTime() > Date.now() + 5 * 60000) d = new Date(d.getTime() - 86400000);
      return d.getTime();
    }
    if (/^(ayer|yesterday)$/.test(t)) return day0.getTime() - 12 * 3600000;
    if ((m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/.exec(t))) { const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return new Date(y, +m[2] - 1, +m[1], 12).getTime(); }
    if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t))) return new Date(+m[1], +m[2] - 1, +m[3], 12).getTime();
    const k = t.normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (k in DAYS) { let diff = (now.getDay() - DAYS[k] + 7) % 7 || 7; return day0.getTime() - diff * 86400000 + 12 * 3600000; }
    return 0;
  }
  const isTimeLabel = v => !!parseListTime(v) && v.length <= 24;
  function listBound() { const h = document.querySelector(HEADER_SEL); return (h && h.getClientRects().length ? h.getBoundingClientRect().left - 70 : innerWidth * 0.28) + 20; }
  // Devuelve { nombre: { ts, unread } } con lo que muestra cada fila de la lista.
  function readRows() {
    const bound = listBound(), out = {}, seen = new Set(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) {
      const v = (n.nodeValue || '').replace(/[\s  ]+/g, ' ').trim(); if (!v || v.length > 24 || !isTimeLabel(v)) continue;
      const p = n.parentElement; if (!p || (root && root.contains(p)) || !p.getClientRects().length || p.getBoundingClientRect().right > bound) continue;
      let it = p;
      for (let i = 0; i < 9 && it && it !== document.body; i++, it = it.parentElement) {
        const r = it.getBoundingClientRect(); if (!(r.width >= 220 && r.height >= 40 && r.height <= 160)) continue;
        if (seen.has(it)) break; seen.add(it);
        const lines = (it.innerText || '').split('\n').map(x => x.replace(/[\s  ]+/g, ' ').trim()).filter(Boolean);
        const name = lines.find(l => l.length <= 120 && !isTimeLabel(l) && !/^\d{1,3}$/.test(l) && !/^whatsapp/i.test(l));
        const badge = lines.find(l => /^\d{1,3}$/.test(l));
        if (name) out[name] = { ts: parseListTime(v), unread: badge ? +badge : 0 };
        break;
      }
    }
    return out;
  }
  const UNREAD_TXT = '(mensaje sin leer del cliente: abre el chat para verlo)', NOINFO_TXT = '(abre el chat para ver el último mensaje)';
  let rowNames = null;
  function applyRows() {
    const rows = readRows(), open = headerName(); let ch = false;
    // Chat nuevo en la lista => tono de notificación (la primera lectura solo toma la foto inicial).
    const names = Object.keys(rows);
    const isNewChat = !!(rowNames && names.some(nm => !rowNames.has(nm))); let newMsg = false;
    const prevNames = rowNames;
    rowNames = new Set(names);
    for (const [name, row] of Object.entries(rows)) {
      const o = chats[name], ts = row.ts || 0;
      if (prevNames && !prevNames.has(name)) trackLead(name, row);
      if (!o) { chats[name] = { name, bts: 0, lt: ts, ts: ts || Date.now(), dir: row.unread ? 'in' : 'out', text: row.unread ? UNREAD_TXT : NOINFO_TXT, unread: row.unread, seen: Date.now() }; ch = true; continue; }
      if (o.lt === undefined) { o.lt = ts; ch = true; }
      if (name === open) { if (o.lt !== ts) { o.lt = ts; ch = true; } if (o.unread) { o.unread = 0; ch = true; } continue; }
      // La hora de la fila cambió o apareció un globo => hay un mensaje nuevo; con globo es del cliente, sin globo es nuestro.
      if (row.unread > (o.unread || 0)) newMsg = true;
      if ((ts && o.lt !== ts) || (row.unread && !o.unread)) {
        chats[name] = { ...o, lt: ts || o.lt, ts: ts || Date.now(), dir: row.unread ? 'in' : 'out', text: row.unread ? UNREAD_TXT : NOINFO_TXT, unread: row.unread, lastOut: o.dir === 'out' && !isPh(o.text) ? o.text : (row.unread ? o.lastOut : ''), seen: Date.now() }; ch = true;
        if (!row.unread) markLeadAnswered(name);
      } else if ((o.unread || 0) !== row.unread) { o.unread = row.unread; ch = true; }
    }
    // Sonido: chat nuevo en la lista, o mensaje nuevo del cliente en un chat (más sin leer que antes).
    if (isNewChat) playTone('newchat'); else if (newMsg) playTone('message');
    if (ch) persist();
  }

  // ---- Sonidos configurables (tono y volumen por persona, para «chat nuevo» y «mensaje nuevo») ----
  const SYNTH = { synth1: 'Tono 1 · tres notas', synth2: 'Tono 2 · dos notas', synth3: 'Tono 3 · campana', synth4: 'Tono 4 · gota' };
  const MSG_SECONDS = 2, NEWCHAT_MAX = 6, MAX_CUSTOM_BYTES = 1500000;
  let audioCtx = null, soundOn = true, library = [], custom = [], cfgView = false, cfgDirty = false;
  let cfg = { newchat: { tone: 'synth1', vol: 0.8 }, message: { tone: 'synth2', vol: 0.8 } };
  const bufCache = {};
  const ensureAudio = () => { try { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch (e) {} };
  ['pointerdown', 'keydown'].forEach(t => document.addEventListener(t, ensureAudio, { capture: true, passive: true }));
  function loadLibrary() { fetch(chrome.runtime.getURL('sounds.json')).then(r => r.ok ? r.json() : []).then(a => { if (Array.isArray(a)) { library = a; cfgDirty = true; } }).catch(() => {}); }
  function toneList() {
    return [
      ...Object.entries(SYNTH).map(([id, name]) => ({ id, name, type: 'synth' })),
      ...library.map(x => ({ id: 'lib:' + x.file, name: x.name, type: 'file', file: x.file })),
      ...custom.map(x => ({ id: 'custom:' + x.id, name: x.name + ' (mío)', type: 'custom', data: x.data })),
      { id: 'none', name: 'Sin sonido', type: 'none' }
    ];
  }
  async function getBuf(t) {
    if (bufCache[t.id]) return bufCache[t.id];
    const ab = await (await fetch(t.type === 'file' ? chrome.runtime.getURL('sounds/' + t.file) : t.data)).arrayBuffer();
    return (bufCache[t.id] = await audioCtx.decodeAudioData(ab));
  }
  function synth(id, vol) {
    const t0 = audioCtx.currentTime + 0.02, out = audioCtx.createGain(); out.gain.value = vol; out.connect(audioCtx.destination);
    const note = (f, d, len, type, peak, sweepTo) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0 + d); if (sweepTo) o.frequency.exponentialRampToValueAtTime(sweepTo, t0 + d + len);
      g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(peak || 0.3, t0 + d + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + len);
      o.connect(g); g.connect(out); o.start(t0 + d); o.stop(t0 + d + len + 0.05);
    };
    if (id === 'synth2') { note(1568, 0, 0.3, 'sine', 0.3); note(2093, 0.11, 0.32, 'sine', 0.3); }
    else if (id === 'synth3') { note(1760, 0, 0.9, 'sine', 0.3); note(4850, 0, 0.5, 'sine', 0.08); note(880, 0, 0.9, 'triangle', 0.12); }
    else if (id === 'synth4') { note(950, 0, 0.16, 'sine', 0.35, 420); }
    else { [[1318.5, 0], [1568, 0.13], [1975.5, 0.26]].forEach(([f, d]) => { note(f, d, 0.32, 'sine', 0.28); note(f * 2, d, 0.32, 'triangle', 0.1); }); }
  }
  async function playTone(kind, force) {
    if (!soundOn && !force) return;
    try {
      ensureAudio(); if (!audioCtx || audioCtx.state !== 'running') return;
      const c = cfg[kind] || {}, t = toneList().find(x => x.id === c.tone) || toneList()[0], vol = Math.max(0, Math.min(1, c.vol == null ? 0.8 : c.vol));
      if (t.type === 'none' || vol === 0) return;
      if (t.type === 'synth') { synth(t.id, vol); return; }
      const b = await getBuf(t), src = audioCtx.createBufferSource(), g = audioCtx.createGain(), dur = Math.min(b.duration, kind === 'message' ? MSG_SECONDS : NEWCHAT_MAX), t0 = audioCtx.currentTime + 0.01;
      src.buffer = b; g.gain.setValueAtTime(vol, t0); g.gain.setValueAtTime(vol, t0 + Math.max(0, dur - 0.15)); g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
      src.connect(g); g.connect(audioCtx.destination); src.start(t0, 0, dur);
    } catch (e) {}
  }
  const saveCfg = () => storageSet({ effiAhtCfg: cfg });
  function buildConfig(hasChats) {
    body.textContent = ''; body.dataset.view = 'config';
    if (hasChats) { const back = el('button', { type: 'button', class: 'aht-btn aht-p' }, '← Volver a los chats sin interacción'); back.addEventListener('click', () => { cfgView = false; render(); }); body.append(back); }
    else body.append(el('div', { class: 'aht-empty' }, 'Ningún chat de la lista con más de 15 minutos sin interacción.'));
    const box = el('div', { class: 'aht-card aht-cfg' }); box.append(el('div', { class: 'aht-name' }, 'Configuración de sonidos'));
    const tg = el('button', { type: 'button', class: 'aht-btn' }, soundOn ? '🔔 Sonidos activados' : '🔕 Sonidos silenciados');
    tg.addEventListener('click', () => { soundOn = !soundOn; storageSet({ effiAhtSound: soundOn }); tg.textContent = soundOn ? '🔔 Sonidos activados' : '🔕 Sonidos silenciados'; }); box.append(tg);
    for (const [kind, title] of [['newchat', 'Chat nuevo'], ['message', 'Mensaje nuevo del cliente']]) {
      const sec = el('div', { class: 'aht-sec' }); sec.append(el('div', { class: 'aht-lbl' }, title));
      const sel = el('select', { class: 'aht-sel' });
      for (const t of toneList()) { const o = el('option', { value: t.id }, t.name); if (t.id === cfg[kind].tone) o.selected = true; sel.append(o); }
      const vrow = el('div', { class: 'aht-vol' }), rng = el('input', { type: 'range', min: '0', max: '100', step: '5', class: 'aht-rng' }), pc = el('span', { class: 'aht-pc' });
      rng.value = String(Math.round(cfg[kind].vol * 100)); pc.textContent = rng.value + '%';
      rng.addEventListener('input', () => { pc.textContent = rng.value + '%'; cfg[kind].vol = +rng.value / 100; });
      rng.addEventListener('change', () => { saveCfg(); playTone(kind, true); });
      const test = el('button', { type: 'button', class: 'aht-btn' }, '▶ Probar'); test.addEventListener('click', () => playTone(kind, true));
      const del = el('button', { type: 'button', class: 'aht-btn' }, 'Quitar'); del.style.display = String(cfg[kind].tone).startsWith('custom:') ? '' : 'none';
      del.addEventListener('click', () => { const id = String(cfg[kind].tone).slice(7); custom = custom.filter(x => x.id !== id); for (const k of Object.keys(cfg)) if (cfg[k].tone === 'custom:' + id) cfg[k].tone = k === 'message' ? 'synth2' : 'synth1'; storageSet({ effiAhtCustom: custom }); saveCfg(); cfgDirty = true; render(); });
      sel.addEventListener('change', () => { cfg[kind].tone = sel.value; saveCfg(); del.style.display = sel.value.startsWith('custom:') ? '' : 'none'; playTone(kind, true); });
      vrow.append(el('span', { class: 'aht-pc' }, '🔈'), rng, pc);
      const act = el('div', { class: 'aht-actions' }); act.append(test, del);
      sec.append(sel, vrow, act); box.append(sec);
    }
    // Modo leads (COM_INS_07): reloj de primera respuesta y saludos del instructivo. Apagado por defecto.
    const lsec = el('div', { class: 'aht-sec' }); lsec.append(el('div', { class: 'aht-lbl' }, 'Modo leads (ejecutivos comerciales)'));
    const lt = el('button', { type: 'button', class: 'aht-btn' }, leadCfg.enabled ? '✅ Modo leads activado' : '⬜ Modo leads desactivado');
    lt.addEventListener('click', () => { leadCfg.enabled = !leadCfg.enabled; saveLeadCfg(); lt.textContent = leadCfg.enabled ? '✅ Modo leads activado' : '⬜ Modo leads desactivado'; });
    // Nombre en el saludo: el detectado en Effichat (Ajustes > Información personal) se muestra siempre; escribir otro es opcional y tiene prioridad.
    const detected = leadCfg.agentDetected ? LD.titleCase(leadCfg.agentDetected) : '';
    const det = el('div', { class: 'aht-last' }, detected ? 'Nombre detectado en Effichat: ' + detected : 'Nombre aún no detectado: abre Ajustes > Información personal en Effichat una vez.');
    const nm = el('select', { class: 'aht-sel' }); for (const [v, t] of [['first', 'Nombre detectado: solo el primer nombre'], ['full', 'Nombre detectado: nombre completo']]) { const o = el('option', { value: v }, t); if (v === leadCfg.nameMode) o.selected = true; nm.append(o); }
    nm.addEventListener('change', () => { leadCfg.nameMode = nm.value; saveLeadCfg(); cfgDirty = true; render(); });
    const ln = el('input', { type: 'text', class: 'aht-sel', placeholder: 'Escribir otro nombre (opcional)', maxlength: '60' }); ln.value = leadCfg.agentName || '';
    ln.addEventListener('change', () => { leadCfg.agentName = ln.value.trim().slice(0, 60); saveLeadCfg(); cfgDirty = true; render(); });
    const useDet = leadCfg.agentName && detected ? el('button', { type: 'button', class: 'aht-btn' }, 'Usar el nombre detectado') : null;
    if (useDet) useDet.addEventListener('click', () => { leadCfg.agentName = ''; saveLeadCfg(); cfgDirty = true; render(); });
    const gs = el('select', { class: 'aht-sel' }); for (const g of LD.GREETINGS) { const o = el('option', { value: String(g.id) }, 'Saludo por defecto: opción ' + g.id); if (g.id === leadCfg.greeting) o.selected = true; gs.append(o); }
    gs.addEventListener('change', () => { leadCfg.greeting = +gs.value; saveLeadCfg(); });
    const who = LD.resolveAgent(leadCfg), src = leadCfg.agentName ? ' (escrito a mano: tiene prioridad sobre el detectado)' : detected ? ' (tomado de Ajustes)' : '';
    lsec.append(lt, det, nm, ln);
    if (useDet) lsec.append(useDet);
    lsec.append(gs, el('div', { class: 'aht-note' }, who ? 'El saludo dirá: «Soy ' + who + '»' + src + '.' : 'Sin nombre: el saludo dejará «[tu nombre]» para completarlo a mano.'), el('div', { class: 'aht-note' }, 'Avisa a los ' + leadCfg.warnMin + ' min y marca vencido a los ' + leadCfg.limitMin + ' min sin primera respuesta a un chat nuevo.')); box.append(lsec);
    const add = el('div', { class: 'aht-sec' }); add.append(el('div', { class: 'aht-lbl' }, 'Agregar mi propio sonido (máx. 1.5 MB)'));
    const fi = el('input', { type: 'file', accept: 'audio/*', class: 'aht-file' });
    fi.addEventListener('change', () => {
      const f = fi.files && fi.files[0]; if (!f) return;
      if (f.size > MAX_CUSTOM_BYTES) { alert('El archivo pesa más de 1.5 MB. Elige un sonido más corto.'); fi.value = ''; return; }
      const rd = new FileReader(); rd.onload = () => { custom.push({ id: Date.now().toString(36), name: f.name.replace(/\.[^.]+$/, '').slice(0, 30), data: rd.result }); storageSet({ effiAhtCustom: custom }); cfgDirty = true; render(); };
      rd.readAsDataURL(f);
    });
    add.append(fi, el('div', { class: 'aht-note' }, 'Se guarda solo en este navegador.')); box.append(add);
    body.append(box);
  }

  // ---- Estado y análisis ----
  function update() {
    const r = readOpenChat();
    if (r && !r.none && r.ts) {
      if (r.dir === 'out') markLeadAnswered(r.name, r.text);
      const o = chats[r.name];
      if (!o || o.bts !== r.ts || o.dir !== r.dir || o.text !== r.text) {
        if (o && o.bts && r.dir === 'in' && r.ts > o.bts) playTone('message');
        const prevOut = o ? (o.dir === 'out' && !isPh(o.text) ? o.text : o.lastOut) : '';
        chats[r.name] = { name: r.name, bts: r.ts, lt: o && o.lt, ts: r.ts, dir: r.dir, text: r.text, lastOut: r.dir === 'out' ? r.text : prevOut, seen: Date.now() }; persist();
      } else o.seen = Date.now();
    }
    try {
      const hn = headerName();
      if (hn !== lastHdr) { lastHdr = hn; lastHdrAt = Date.now(); }
      // Espera 2 s tras cambiar de chat para no tomar el ID del chat anterior.
      if (hn && Date.now() - lastHdrAt >= 2000) { const id = detectId(); if (id && ids[hn] !== id) { ids[hn] = id; persist(); } }
    } catch (e) {}
    try { detectAgent(); } catch (e) {}
    try { applyRows(); } catch (e) {}
    render();
  }
  function persist() { const lim = Date.now() - KEEP_MS; for (const k of Object.keys(chats)) if (chats[k].ts < lim) delete chats[k]; storageSet({ effiAhtChats: chats, effiAhtIgnored: ignored, effiAhtIds: ids }); }
  // Hace parpadear en la lista de la izquierda cada chat sin interacción, hasta que se abra el chat (o se ignore).
  const itemEls = new Map(); let blinkList = [];
  const BLINK = 'effi-aht-item-blink';
  function markItems(list) {
    if (list) blinkList = list;
    const want = new Set(blinkList.map(c => c.name));
    for (const [name, el] of [...itemEls]) {
      if (!want.has(name) || !el.isConnected || !(el.textContent || '').includes(name)) { el.classList.remove(BLINK); itemEls.delete(name); }
    }
    document.querySelectorAll('.' + BLINK).forEach(n => { if (![...itemEls.values()].includes(n)) n.classList.remove(BLINK); });
    const missing = [...want].filter(nm => !itemEls.has(nm));
    if (missing.length) {
      const h = document.querySelector(HEADER_SEL), bound = h && h.getClientRects().length ? h.getBoundingClientRect().left - 70 : innerWidth * 0.28;
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) {
        const v = (n.nodeValue || '').replace(/\s+/g, ' ').trim(); if (!missing.includes(v) || itemEls.has(v)) continue;
        let p = n.parentElement; if (!p || (root && root.contains(p)) || !p.getClientRects().length || p.getBoundingClientRect().right > bound + 20) continue;
        for (let i = 0; i < 9 && p && p !== document.body; i++, p = p.parentElement) {
          const r = p.getBoundingClientRect();
          if (r.width >= 220 && r.height >= 40 && r.height <= 160) { itemEls.set(v, p); break; }
        }
      }
    }
    for (const el of itemEls.values()) if (!el.classList.contains(BLINK)) el.classList.add(BLINK);
  }
  // Nombres de los chats que siguen en la lista de la izquierda (columna a la izquierda del encabezado del chat abierto).
  function listNames() {
    const h = document.querySelector(HEADER_SEL), bound = h && h.getClientRects().length ? h.getBoundingClientRect().left - 70 : innerWidth * 0.28;
    const set = new Set(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) {
      const v = (n.nodeValue || '').replace(/\s+/g, ' ').trim(); if (!v || v.length > 120) continue;
      const p = n.parentElement; if (!p || (root && root.contains(p)) || /^(SCRIPT|STYLE)$/.test(p.tagName) || !p.getClientRects().length) continue;
      if (p.getBoundingClientRect().right <= bound + 20) set.add(v);
    }
    return set;
  }
  // Hora efectiva del último mensaje: la mayor entre la hora de la lista y la del globo del chat (si la del globo viene con fecha errónea/antigua manda la de la lista).
  const tsOf = c => { const a = c.lt || 0, b = c.ts && c.ts <= Date.now() + 5 * 60000 ? c.ts : 0; return Math.max(a, b) || c.ts; };
  function flagged() {
    const now = Date.now(), names = listNames();
    // Alerta también con el chat abierto: manda solo el tiempo desde el último mensaje.
    return Object.values(chats).filter(c => (now - tsOf(c)) > LIMIT_MS && names.has(c.name) && !ignored[c.name + '|' + tsOf(c)]).sort((a, b) => tsOf(a) - tsOf(b));
  }
  const isPh = t => !t || t.charAt(0) === '(';
  // Sugerencia según el último mensaje y la etapa del guion (bienvenida → ID → solución → ¿fue útil? → ¿algo más? → despedida).
  function suggestion(c) {
    const t = c.text || '';
    if (c.dir === 'in') {
      const q = c.lastOut || '';
      if (!isPh(t) && q) {
        if (UTIL_RE.test(q)) {
          if (NO_RE.test(t)) return { title: 'El cliente indica que la solución no le fue útil: continúa con su requerimiento', msg: '' };
          if (YES_RE.test(t)) return { title: 'El cliente confirma que le fue útil: pregúntale si lo puedes ayudar en algo más', msg: MSG_MAS };
        }
        if (CLOSE_RE.test(q)) {
          if (NO_RE.test(t) || YES_RE.test(t)) return { title: 'El cliente no necesita nada más: envía el mensaje de despedida', msg: MSG_DESPEDIDA };
          return { title: 'El cliente necesita algo más: atiéndelo', msg: '' };
        }
      }
      return { title: 'El cliente escribió y no se ha respondido: respóndele', msg: '' };
    }
    if (isPh(t)) return { title: 'Abre el chat para ver el último mensaje y definir la acción', msg: '' };
    if (FAREWELL_RE.test(t)) return { title: 'Ya se envió la despedida: puedes cerrar el chat', msg: '' };
    if (WELCOME_RE.test(t)) return { title: 'El cliente no ha respondido a la bienvenida: pregúntale si sigue en línea', msg: MSG_ONLINE };
    if (IDREQ_RE.test(t)) return { title: 'El cliente no ha enviado el ID: recuérdaselo y pregunta si sigue en línea', msg: MSG_ID };
    if (UTIL_RE.test(t)) return { title: 'El cliente no respondió si la solución fue útil: pregúntale si sigue en línea', msg: MSG_ONLINE2 };
    if (CLOSE_RE.test(t)) return { title: 'Ya se preguntó si sigue en línea / si necesita algo más: cierra el chat con la despedida', msg: MSG_DESPEDIDA };
    return { title: 'Último mensaje con la respuesta al requerimiento: envía el mensaje de alerta', msg: MSG_UTIL };
  }
  const fmt = ms => { const m = Math.floor(ms / 60000); if (m < 60) return m + ' min'; const h = Math.floor(m / 60); return h < 24 ? h + ' h ' + (m % 60) + ' min' : Math.floor(h / 24) + ' d ' + (h % 24) + ' h'; };

  // ---- Interfaz ----
  function render() {
    if (!launcher) return;
    const ll = leadPending(), urgent = ll.filter(l => LD.status(l, Date.now(), leadCfg) !== 'ok'), llNames = new Set(ll.map(l => l.name));
    const list = flagged().filter(c => !llNames.has(c.name)), total = list.length + ll.length, alerts = list.length + urgent.length;
    launcher.classList.toggle('aht-blink', alerts > 0);
    try { markItems(list.concat(urgent)); } catch (e) {}
    badge.textContent = total; badge.classList.toggle('aht-show', total > 0);
    applyTheme();
    if (panel.classList.contains('aht-hidden')) return;
    // Sin chats pendientes (o por elección) se muestra la configuración de sonidos; no se reconstruye en cada ciclo para no cortar los controles.
    if (cfgView || !total) { if (body.dataset.view !== 'config' || cfgDirty) { cfgDirty = false; buildConfig(total > 0); } return; }
    body.dataset.view = 'list';
    const keep = panel.scrollTop; body.textContent = '';
    for (const l of ll) body.append(leadCard(l));
    for (const c of list) {
      const s = suggestion(c), card = el('div', { class: 'aht-card' + (c.dir === 'in' ? ' aht-cust' : '') });
      const top = el('div', { class: 'aht-top' }); top.append(el('span', { class: 'aht-name' }, c.name + (ids[c.name] ? ' - ID EFFI ' + ids[c.name] : '')), el('span', { class: 'aht-time' }, fmt(Date.now() - tsOf(c)) + ' sin interacción'));
      const s1 = el('div', { class: 'aht-sec' }); s1.append(el('div', { class: 'aht-lbl' }, 'Último mensaje · ' + (c.dir === 'out' ? 'nuestro' : 'del cliente' + (c.unread ? ' (' + c.unread + ' sin leer)' : ''))), el('div', { class: 'aht-last' }, c.text.length > 220 ? c.text.slice(0, 220) + '…' : (c.text || '(sin texto)')));
      const s2 = el('div', { class: 'aht-sec' }); s2.append(el('div', { class: 'aht-lbl' }, 'Sugerencia'), el('div', { class: 'aht-sug-t' }, s.title)); if (s.msg) s2.append(el('div', { class: 'aht-sug' }, s.msg));
      card.append(top, s1, s2);
      const act = el('div', { class: 'aht-actions' });
      const go = el('button', { type: 'button', class: 'aht-btn aht-p' }, 'Ir al chat'); go.addEventListener('click', () => openChat(c.name)); act.append(go);
      if (s.msg) { const cp = el('button', { type: 'button', class: 'aht-btn' }, 'Copiar mensaje'); cp.addEventListener('click', () => { navigator.clipboard.writeText(s.msg).then(() => { cp.textContent = '¡Copiado!'; setTimeout(() => cp.textContent = 'Copiar mensaje', 1500); }).catch(() => {}); }); act.append(cp); }
      const ig = el('button', { type: 'button', class: 'aht-btn' }, 'Ignorar'); ig.addEventListener('click', () => { ignored[c.name + '|' + tsOf(c)] = true; persist(); render(); }); act.append(ig);
      card.append(act); body.append(card);
    }
    body.append(el('div', { class: 'aht-note' }, 'Se analizan el chat abierto y los chats que ya abriste en esta sesión.'));
    const gear = el('button', { type: 'button', class: 'aht-btn' }, '⚙ Configurar sonidos'); gear.addEventListener('click', () => { cfgView = true; cfgDirty = true; render(); }); body.append(gear);
    const diag = el('button', { type: 'button', class: 'aht-btn' }, 'Copiar diagnóstico'); diag.addEventListener('click', copyDiag); body.append(diag);
    panel.scrollTop = keep;
  }
  // Tarjeta de un lead sin primera respuesta: tiempo restante del plazo y los dos saludos del instructivo listos para copiar.
  function leadCard(l) {
    const now = Date.now(), st = LD.status(l, now, leadCfg), late = st === 'late';
    const card = el('div', { class: 'aht-card' + (late ? ' aht-cust' : '') });
    const top = el('div', { class: 'aht-top' }); top.append(el('span', { class: 'aht-name' }, l.name + (ids[l.name] ? ' - ID EFFI ' + ids[l.name] : '')), el('span', { class: 'aht-time' }, fmt(now - l.start) + ' sin primera respuesta'));
    const s1 = el('div', { class: 'aht-sec' }); s1.append(el('div', { class: 'aht-lbl' }, 'Lead nuevo'), el('div', { class: 'aht-sug-t' }, late ? 'Plazo de ' + leadCfg.limitMin + ' min vencido: responde ya' : 'Quedan ' + LD.leftMin(l, now, leadCfg) + ' min del plazo de ' + leadCfg.limitMin + ' min para responder'));
    const who = LD.resolveAgent(leadCfg);
    if (!who) s1.append(el('div', { class: 'aht-note' }, 'Abre Ajustes > Información personal una vez, o escribe tu nombre en ⚙ Configurar, para que el saludo salga completo.'));
    card.append(top, s1);
    const act = el('div', { class: 'aht-actions' });
    const go = el('button', { type: 'button', class: 'aht-btn aht-p' }, 'Ir al chat'); go.addEventListener('click', () => openChat(l.name)); act.append(go);
    const gd = LD.GREETINGS.find(g => g.id === leadCfg.greeting) || LD.GREETINGS[0];
    if (gd) { const ins = el('button', { type: 'button', class: 'aht-btn aht-p' }, 'Insertar ' + gd.label.toLowerCase()); ins.addEventListener('click', () => insertGreeting(l.name, gd.id, ins)); act.append(ins); }
    for (const g of LD.GREETINGS) {
      const b = el('button', { type: 'button', class: 'aht-btn' }, 'Copiar ' + g.label.toLowerCase());
      b.addEventListener('click', () => { navigator.clipboard.writeText(LD.buildGreeting(g.id, l.name, LD.resolveAgent(leadCfg))).then(() => { b.textContent = '¡Copiado!'; setTimeout(() => b.textContent = 'Copiar ' + g.label.toLowerCase(), 1500); }).catch(() => {}); });
      act.append(b);
    }
    const ig = el('button', { type: 'button', class: 'aht-btn' }, 'Ignorar'); ig.addEventListener('click', () => { l.ignored = true; persistLeads(); render(); }); act.append(ig);
    card.append(act); return card;
  }
  // ---- Insertar el saludo en la caja de mensaje del chat abierto. NUNCA envía: el ejecutivo revisa y pulsa Enviar. ----
  function messageBox() {
    const bound = listBound(), ph = e => ((e.getAttribute('placeholder') || '') + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('data-placeholder') || '')).toLowerCase();
    const cands = [...document.querySelectorAll('textarea, input[type="text"], input:not([type]), [contenteditable=""], [contenteditable="true"], [role="textbox"]')]
      .filter(e => !(root && root.contains(e)) && e.getClientRects().length && e.getBoundingClientRect().left >= bound - 20);
    return cands.find(e => /escribe\s+tu\s+mensaje/.test(ph(e))) || cands.filter(e => e.getBoundingClientRect().top > innerHeight * 0.6).sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0] || null;
  }
  function fillBox(box, text) {
    box.focus();
    if ('value' in box) {
      const proto = box.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(box, text); // evita que el framework de la página ignore el cambio
      box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      const sel = window.getSelection(), rg = document.createRange(); rg.selectNodeContents(box); sel.removeAllRanges(); sel.addRange(rg);
      if (!document.execCommand('insertText', false, text)) { box.textContent = text; box.dispatchEvent(new InputEvent('input', { bubbles: true })); }
    }
  }
  // Solo escribe si el chat abierto es el del lead y la caja está vacía; si el chat es otro, lo abre primero y espera a que cambie el encabezado.
  async function insertGreeting(name, id, btn) {
    const label = btn.textContent, say = t => { btn.textContent = t; setTimeout(() => { btn.textContent = label; }, 2500); };
    try {
      if (headerName() !== name) { openChat(name); for (let i = 0; i < 20 && headerName() !== name; i++) await new Promise(r => setTimeout(r, 150)); await new Promise(r => setTimeout(r, 400)); }
      if (headerName() !== name) return say('Abre el chat primero');
      const box = messageBox(); if (!box) return say('No encontré la caja');
      if (String('value' in box ? box.value : box.textContent).trim()) return say('La caja ya tiene texto');
      const text = LD.buildGreeting(id, name, LD.resolveAgent(leadCfg));
      fillBox(box, box.tagName === 'INPUT' ? text.replace(/\s*\n+\s*/g, ' ') : text); say('¡Insertado!');
    } catch (e) { say('No se pudo insertar'); }
  }
  function openChat(name) {
    const hEl = document.querySelector(HEADER_SEL), skip = (n) => (root && root.contains(n)) || (hEl && hEl.contains(n));
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { if ((n.nodeValue || '').replace(/\s+/g, ' ').trim() === name && n.parentElement && !skip(n.parentElement) && n.parentElement.getClientRects().length) { clickRow(n.parentElement); return; } }
  }
  // Clic en la fila del chat. Si la fila es un enlace «javascript:», Chrome bloquea ese enlace (la política de seguridad de Effichat no lo permite)
  // y lo anota como error de la extensión; el chat se abre por el código propio de la página. Se quita el href solo durante el clic síncrono
  // para que no haya navegación que bloquear, y se restaura enseguida; los eventos de la página no se tocan.
  function clickRow(target) {
    const a = target.closest('a[href]'), href = a && a.getAttribute('href');
    const js = !!href && /^\s*javascript:/i.test(href);
    if (js) a.removeAttribute('href');
    try { target.click(); } finally { if (js) a.setAttribute('href', href); }
  }
  function copyDiag() {
    const r = readOpenChat();
    const info = { version: chrome.runtime.getManifest().version, url: location.href, header: headerName(), lectura: r, chatsMemorizados: chats, modoLeads: leadCfg, leads, ahora: new Date().toISOString() };
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n, ex = [];
    while ((n = w.nextNode()) && ex.length < 3) { const v = (n.nodeValue || '').trim(); if (v.length < 40 && TS_RE.test(v) && n.parentElement && !(root && root.contains(n.parentElement))) { let p = n.parentElement; for (let i = 0; i < 3 && p.parentElement; i++) p = p.parentElement; ex.push(p.outerHTML.slice(0, 1200)); } }
    info.ejemplosHtml = ex;
    navigator.clipboard.writeText(JSON.stringify(info, null, 1)).catch(() => {});
  }
  function applyTheme() {
    const lum = c => { const m = (c || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/); if (!m) return null; const a = m[4] === undefined ? 1 : parseFloat(m[4]); return a < .5 ? null : (.2126 * m[1] + .7152 * m[2] + .0722 * m[3]) / 255; };
    let t = 'light';
    for (const [fx, fy] of [[.85, .5], [.85, .3], [.7, .75]]) { let n = document.elementFromPoint(innerWidth * fx, innerHeight * fy); if (n && root.contains(n)) continue; let done = false; while (n && n.nodeType === 1) { const l = lum(getComputedStyle(n).backgroundColor); if (l !== null) { t = l < .45 ? 'dark' : 'light'; done = true; break; } n = n.parentElement; } if (done) break; }
    if (root.getAttribute('data-aht-theme') !== t) root.setAttribute('data-aht-theme', t);
  }
  function build() {
    root = el('div', { id: 'effi-aht-root' });
    launcher = el('button', { id: 'effi-aht-launcher', type: 'button', title: 'AHT: chats con más de 15 minutos sin interacción' }, 'AHT');
    badge = el('span', { id: 'effi-aht-badge' }); launcher.append(badge);
    panel = el('section', { id: 'effi-aht-panel', class: 'aht-hidden' });
    const head = el('div', { class: 'aht-header' }, 'AHT · CHATS SIN INTERACCIÓN'); const x = el('button', { class: 'aht-close', type: 'button' }, '×'); const pin = el('button', { class: 'aht-pin', type: 'button', title: 'Fijar el panel a lo alto de la pantalla' }, '📌'); head.append(pin, x);
    body = el('div', { class: 'aht-body' }); panel.append(head, body); root.append(launcher, panel); document.documentElement.append(root);
    // Con el panel fijo y abierto la página se desplaza a la izquierda (clase en <html>) para que el panel no tape el chat.
    const syncDock = () => {
      root.classList.toggle('aht-docked', ui.docked); pin.classList.toggle('aht-on', ui.docked); pin.title = ui.docked ? 'Soltar el panel (flotante)' : 'Fijar el panel a lo alto de la pantalla';
      document.documentElement.classList.toggle('effi-aht-docked', ui.docked && !panel.classList.contains('aht-hidden'));
    };
    const toggle = open => { panel.classList.toggle('aht-hidden', !open); launcher.classList.toggle('aht-open', open); if (ui.docked) { ui.open = open; saveUi(); } syncDock(); render(); };
    launcher.addEventListener('click', () => toggle(panel.classList.contains('aht-hidden')));
    x.addEventListener('click', () => toggle(false));
    pin.addEventListener('click', () => { ui.docked = !ui.docked; ui.open = true; saveUi(); toggle(true); });
    // Flotante: un clic fuera o Escape lo cierra. Fijo: se queda abierto hasta que se cierre con la ×.
    document.addEventListener('mousedown', e => { if (!ui.docked && !panel.classList.contains('aht-hidden') && !e.composedPath().includes(root)) toggle(false); }, true);
    document.addEventListener('keydown', e => { if (!ui.docked && e.key === 'Escape' && !panel.classList.contains('aht-hidden')) toggle(false); }, true);
    // Los modales de Effichat no deben robarle el foco al panel.
    ['focusin', 'focusout'].forEach(t => window.addEventListener(t, e => { try { if (e.composedPath().includes(root)) e.stopImmediatePropagation(); } catch (x) {} }, true));
    if (ui.docked && ui.open) toggle(true); // el panel fijo vuelve a abrirse solo al cargar la página
  }
  async function init() {
    const st = await storageGet(['effiAhtChats', 'effiAhtIgnored', 'effiAhtIds', 'effiAhtSound', 'effiAhtCfg', 'effiAhtCustom', 'effiAhtLeads', 'effiAhtLeadCfg', 'effiAhtUi']); ui = { ...ui, ...(st.effiAhtUi || {}) }; leads = st.effiAhtLeads || {}; leadCfg = { ...LD.DEFAULTS, ...(st.effiAhtLeadCfg || {}) }; soundOn = st.effiAhtSound !== false; if (st.effiAhtCfg) cfg = { newchat: { ...cfg.newchat, ...st.effiAhtCfg.newchat }, message: { ...cfg.message, ...st.effiAhtCfg.message } }; custom = st.effiAhtCustom || []; loadLibrary(); chats = st.effiAhtChats || {}; ignored = st.effiAhtIgnored || {}; ids = st.effiAhtIds || {};
    build(); update();
    let t = null; new MutationObserver(() => { if (t) return; t = setTimeout(() => { t = null; update(); }, 500); }).observe(document.body, { childList: true, subtree: true, characterData: true });
    setInterval(update, 5000);
    // Reloj único del parpadeo: botón y chats se encienden y apagan al mismo tiempo.
    setInterval(() => { document.documentElement.classList.toggle('effi-aht-pulse'); try { markItems(); } catch (e) {} }, 600);
  }
  init();
})();
