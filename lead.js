// EFFI AHT - modo leads (COM_INS_07). Lógica pura, sin DOM ni chrome.*: se carga antes de content.js y se prueba en Node.
(function (root) {
  'use strict';
  const EMOJI = '\u{1F64B}\u{1F3FB}‍♀️';
  // Saludos literales del instructivo COM_INS_07 v4.0, numeral 4.1.
  const GREETINGS = [
    { id: 1, label: 'Saludo 1', text: 'Hola [nombre], ' + EMOJI + '\n\nGracias por comunicarte con Grupo EFFI. Soy [tu nombre], ejecutivo comercial, y estaré aquí para acompañarte en todo tu proceso.\n\nPara brindarte la información de manera más ágil, ¿puedes recibir una breve llamada en este momento? Si lo prefieres, también podemos continuar por WhatsApp o este mismo medio.\n\nQuedo atento a tu respuesta.' },
    { id: 2, label: 'Saludo 2', text: 'Hola [nombre], ' + EMOJI + '\n\nGracias por contactar a Grupo EFFI. Soy [tu nombre], tu ejecutivo comercial, y estaré encantado de acompañarte en todo este proceso.\n\nPara hacer la comunicación más eficiente, ¿te gustaría que te llame brevemente ahora? Si prefieres, también podemos seguir por WhatsApp o aquí mismo.\n\nEspero tu respuesta.' }
  ];
  // agentName = nombre escrito a mano (tiene prioridad); agentDetected = nombre leído de Effichat (Ajustes > Información personal);
  // nameMode = 'first' (solo el primer nombre) o 'full'; greeting = saludo por defecto (1 o 2).
  const DEFAULTS = { enabled: false, agentName: '', agentDetected: '', nameMode: 'first', greeting: 1, warnMin: 10, limitMin: 15 };
  const PARTICLES = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e']);
  const FRESH_MS = 20 * 60000; // un chat solo se registra como lead si su último mensaje es reciente (evita falsos "nuevos" al filtrar o paginar la lista)

  // Primer nombre legible del contacto; '' si el nombre es un número de teléfono o no tiene letras.
  function firstName(chatName) {
    const w = String(chatName || '').replace(/[0-9+()_\-.]/g, ' ').split(/\s+/).filter(x => /\p{L}/u.test(x))[0] || '';
    return w ? w.charAt(0).toLocaleUpperCase('es') + w.slice(1).toLocaleLowerCase('es') : '';
  }
  // «IVAN PEREZ DE LA ROSA» -> «Ivan Perez de la Rosa».
  function titleCase(s) {
    return String(s || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).map((w, i) => {
      const l = w.toLocaleLowerCase('es');
      return i > 0 && PARTICLES.has(l) ? l : l.charAt(0).toLocaleUpperCase('es') + l.slice(1);
    }).join(' ');
  }
  // Nombre del ejecutivo para el saludo, según el modo: solo el primer nombre o el nombre completo.
  function agentDisplay(full, mode) {
    const t = titleCase(full);
    return mode === 'full' ? t : (t.split(' ')[0] || '');
  }
  // Lo escrito a mano manda; si no hay, se usa el nombre detectado en Effichat con el formato elegido.
  function resolveAgent(cfg) {
    const c = Object.assign({}, DEFAULTS, cfg), manual = String(c.agentName || '').trim();
    return manual || agentDisplay(c.agentDetected, c.nameMode);
  }
  // Lee el nombre del panel «Información personal» de Effichat a partir de sus líneas de texto (NOMBRE / EMAIL / PERFIL ...).
  // Exige las tres etiquetas para no confundirlo con un mensaje del chat que diga «nombre».
  function profileFromLines(lines) {
    const L = (lines || []).map(x => String(x).replace(/\s+/g, ' ').trim()).filter(Boolean), U = L.map(x => x.toUpperCase());
    const labels = ['NOMBRE', 'EMAIL', 'PERFIL', 'USUARIO PRINCIPAL'], i = U.indexOf('NOMBRE');
    if (i < 0 || !U.includes('EMAIL') || !U.includes('PERFIL')) return '';
    const v = L[i + 1];
    return v && !labels.includes(v.toUpperCase()) ? v.slice(0, 80) : '';
  }
  // Sustituye [nombre] y [tu nombre]. Sin nombre del cliente queda «Hola,»; sin nombre del ejecutivo se deja la marca para que se complete a mano.
  function buildGreeting(opt, clientName, agentName) {
    const g = GREETINGS.find(x => x.id === opt) || GREETINGS[0], n = firstName(clientName), a = String(agentName || '').trim();
    let t = g.text.replace('Hola [nombre],', n ? 'Hola ' + n + ',' : 'Hola,');
    if (a) t = t.replace('[tu nombre]', a);
    return t;
  }
  // ¿Este chat nuevo de la lista debe contarse como lead? Debe tener mensajes sin leer y un último mensaje reciente.
  function shouldTrack(row, now) {
    if (!row || !row.unread) return false;
    return !row.ts || (now - row.ts) < FRESH_MS;
  }
  // 'done' (ya se respondió o se ignoró), 'ok' (dentro de plazo), 'warn' (por vencer) o 'late' (vencido).
  function status(lead, now, cfg) {
    if (!lead || lead.answered || lead.ignored) return 'done';
    const c = Object.assign({}, DEFAULTS, cfg), el = now - lead.start;
    return el >= c.limitMin * 60000 ? 'late' : el >= c.warnMin * 60000 ? 'warn' : 'ok';
  }
  const leftMin = (lead, now, cfg) => Math.max(0, Math.ceil((Object.assign({}, DEFAULTS, cfg).limitMin * 60000 - (now - lead.start)) / 60000));
  // Quita los leads viejos para que el almacenamiento no crezca sin límite.
  function prune(leads, now, keepMs) { const out = {}; for (const k of Object.keys(leads || {})) if (now - leads[k].start < keepMs) out[k] = leads[k]; return out; }

  root.__effiLead = { GREETINGS, DEFAULTS, FRESH_MS, firstName, titleCase, agentDisplay, resolveAgent, profileFromLines, buildGreeting, shouldTrack, status, leftMin, prune };
})(typeof window !== 'undefined' ? window : globalThis);
