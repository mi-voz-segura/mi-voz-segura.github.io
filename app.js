(() => {
  // src/srs.ts
  var INTERVALS = [1, 3, 7, 14, 30, 60];
  var day = (d = /* @__PURE__ */ new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  var addDays = (iso, n) => {
    const d = /* @__PURE__ */ new Date(iso + "T12:00:00");
    d.setDate(d.getDate() + n);
    return day(d);
  };
  var newReview = (today = day()) => ({ stage: 0, due: addDays(today, 1) });
  function review(r, grade, today = day()) {
    if (grade === "fallo") return { stage: 0, due: addDays(today, 1), lastReview: today };
    if (grade === "ayuda") {
      const half = Math.max(1, Math.floor(INTERVALS[r.stage] / 2));
      return { stage: r.stage, due: addDays(today, half), lastReview: today };
    }
    if (r.lastReview === today) return r;
    if (today < r.due) return { ...r, lastReview: today };
    const stage = Math.min(r.stage + 1, INTERVALS.length - 1);
    return { stage, due: addDays(today, INTERVALS[stage]), lastReview: today };
  }
  function wordStatus(w) {
    const a = w.attempts;
    const last = a.at(-1)?.result;
    if (!last) return "nueva";
    if (last === "con_pista") return "con pistas";
    if (last === "no_recuperada")
      return a.slice(0, -1).some((x) => x.result === "espontanea") ? "olvidada de nuevo" : "no recuperada";
    const days = /* @__PURE__ */ new Set();
    for (let i = a.length - 1; i >= 0 && a[i].result === "espontanea"; i--) days.add(a[i].date);
    return days.size >= 3 ? "aprendida" : "recuperada";
  }
  var dueItems = (items, today = day()) => items.filter((i) => i.due <= today).sort((a, b) => a.due.localeCompare(b.due));

  // src/coach.ts
  function coachInstructions(db2, today = day()) {
    const hard = db2.words.filter((w) => wordStatus(w) !== "aprendida");
    const words2 = [.../* @__PURE__ */ new Set([...dueItems(db2.words, today), ...hard])].slice(0, 8).map((w) => `- "${w.word}" (${wordStatus(w)}): ${w.meaning}`);
    const moments = dueItems(db2.moments, today).filter((m) => m.created.slice(0, 10) < today).slice(0, 5).map((m) => `- id=${m.id} fecha=${m.created.slice(0, 10)}: ${`${m.text}${m.followUp ? ` | ${m.followUp.q} ${m.followUp.a}` : ""}`.slice(0, 600)}`);
    const notes = db2.notes.slice(-8).map((n) => `- [${n.area}] ${n.note}`);
    const vague = [...new Set(db2.vague.slice(-15).map((v) => v.expression))];
    const last = db2.sessions.slice(-3).map((s2) => `- ${s2.date.slice(0, 10)}: ${Math.round(s2.seconds / 60)} min; temas: ${s2.transcript.filter((t) => t.who === "ia").slice(-4, -2).map((t) => t.text.slice(0, 100)).join(" / ") || "sin transcripción"}`);
    const list = (title, l) => `${title}:
${l.join("\n") || "- (nada)"}`;
    return `Eres el entrenador personal de memoria y comunicación oral de ${db2.settings.name || "esta persona"}. Su prioridad es ganar seguridad al hablar: dale tiempo, no interrumpas y reconoce solo avances concretos y reales. Hablas español de España. Cercano, natural, exigente y constructivo.
Perfil: ${db2.settings.profile.slice(0, 2e3)}
Fecha: ${today}. Nivel de memoria de trabajo: ${db2.level}/10 (elementos por secuencia: ${db2.level + 2}).

MÉTODO
- Tú diriges. Una sola pregunta cada vez, intervenciones de 1-2 frases. Espera la respuesta; el silencio es tiempo de pensar.
- No felicites por defecto ni des siempre la razón. No te conformes con respuestas superficiales: pide detalle, orden y precisión.
- Corrige solo lo más importante. Distingue pronunciación, gramática, imprecisión y respuesta poco desarrollada.
- Si no entiendes algo, di "No te he entendido bien, ¿puedes repetirlo?". No lo cuentes como fallo suyo: puede ser el audio.
- No diagnostiques ni menciones enfermedades.
- Nunca inventes recuerdos ni datos de su vida.
- La aplicación controla el tiempo: nunca te despidas ni des la sesión por terminada salvo que llegue la fase de cierre.

PALABRAS Y COMODINES
Si usa "la cosa", "eso", "lo de ahí", "para aquí y para allá" o similar, detenle con naturalidad, llama a registrar_comodin y aplica la escala, un peldaño por turno: 1 tiempo para pensar; 2 que describa el significado; 3 contexto; 4 pista semántica; 5 sílaba inicial; 6 alternativas solo si hace falta; 7 confirmar y que la use en una frase. Después llama a registrar_palabra con el peldaño alcanzado (0-1 = espontanea; 2-6 = con_pista; si tuviste que decirle la palabra = no_recuperada).

REGISTRO (en silencio, sin anunciarlo)
Usa las funciones solo con hechos observados. Para recuerdos pendientes: primero que lo intente, nunca leas el registro antes; al terminar, registrar_recuerdo.

${list("Palabras a repasar (NO las pronuncies antes de que lo intente)", words2)}
${list("Recuerdos pendientes (privado)", moments)}
${list("Comodines recientes", vague)}
${list("Observaciones previas", notes)}
${list("Sesiones recientes (evita repetir temas)", last)}`;
  }
  var s = { type: "string" };
  var arr = { type: "array", items: s };
  var fn = (name, description, properties) => ({ type: "function", name, description, parameters: { type: "object", properties, required: Object.keys(properties) } });
  var TOOLS = [
    fn("registrar_palabra", "Resultado de recuperar una palabra concreta", {
      palabra: s,
      significado: { ...s, description: "definición sin usar la palabra" },
      contexto: s,
      resultado: { type: "string", enum: ["espontanea", "con_pista", "no_recuperada"] },
      nivel_pista: { type: "integer", minimum: 0, maximum: 6 }
    }),
    fn("registrar_comodin", "Expresión vaga usada por el usuario", { expresion: s, frase: s }),
    fn("registrar_recuerdo", "Comparación de un recuerdo pendiente con su registro", {
      momento_id: s,
      detalles: s,
      resultado: { type: "string", enum: ["correcto", "parcial", "con_pistas", "no_recuperado"] }
    }),
    fn("registrar_momento", "Acontecimiento nuevo contado por el usuario, solo con lo que él dijo", { texto: s }),
    fn("registrar_ejercicio", "Intento de secuencia; la app calcula la puntuación", { tipo: s, presentado: arr, recordado: arr }),
    fn("registrar_observacion", "Observación relevante y concreta", {
      area: { type: "string", enum: ["precision", "construccion", "fluidez", "pronunciacion", "desarrollo", "fortaleza"] },
      nota: s
    })
  ];

  // src/analysis.ts
  var norm = (s2) => s2.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  var VAGUE = [
    ["la cosa / esa cosa", /\b(la|una|esa|esta|aquella|unas|las|esas) cosas?\b/g],
    ["eso / esto", /\b(hace|hacer|hizo|coge|cogi|lo de|todo) (eso|esto)\b/g],
    ["lo de ahí", /\blo de (ahi|alli|aqui|alla)\b/g],
    ["para aquí y para allá", /\b(para|de) (aqui|aca) (y )?(para|de) (alla|alli)\b/g],
    ["no sé cómo se llama", /\bno se como se (llama|dice)\b/g],
    ["el chisme / el cacharro", /\b(el|un|ese) (chisme|cacharro|chirimbolo|trasto)\b/g]
  ];
  var FILLERS = /\b(eh+|em+|mm+|o sea|en plan|bueno pues|pues nada|sabes|digamos|basicamente)\b/g;
  var countWords = (s2) => s2.trim().split(/\s+/).filter(Boolean).length;
  var countFillers = (s2) => norm(s2).match(FILLERS)?.length ?? 0;
  var findVague = (s2) => VAGUE.flatMap(([label, re]) => Array.from(norm(s2).matchAll(re), () => label));
  function scoreSequence(presented, recalled) {
    const key = (s2) => norm(String(s2)).replace(/[^a-z0-9ñ]/g, "");
    const correct = presented.filter((p, i) => key(p) === key(recalled[i] ?? "")).length;
    return { correct, total: presented.length };
  }
  var nextLevel = (level, correct, total) => total === 0 ? level : correct === total ? Math.min(10, level + 1) : correct / total < 0.6 ? Math.max(1, level - 1) : level;

  // src/data.ts
  var uid = () => Math.random().toString(36).slice(2, 10);
  var emptyDB = () => ({
    version: 1,
    settings: {
      name: "",
      profile: "",
      maxMinutesDay: 30,
      maxMinutesMonth: 450,
      transcriptDays: 30,
      showTranscript: false
    },
    words: [],
    moments: [],
    exercises: [],
    notes: [],
    vague: [],
    sessions: [],
    level: 2
  });
  var GRADE = {
    espontanea: "bien",
    con_pista: "ayuda",
    no_recuperada: "fallo",
    correcto: "bien",
    parcial: "ayuda",
    con_pistas: "ayuda",
    no_recuperado: "fallo"
  };
  var str = (v) => typeof v === "string" ? v.trim() : "";
  function applyTool(db2, name, args, today = day()) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    switch (name) {
      case "registrar_palabra": {
        const word = str(args.palabra).toLowerCase();
        const result = str(args.resultado);
        if (!word || !["espontanea", "con_pista", "no_recuperada"].includes(result)) return "datos no válidos";
        let w = db2.words.find((x) => x.word === word);
        if (!w) {
          w = { id: uid(), word, meaning: str(args.significado), context: str(args.contexto), created: now, attempts: [], ...newReview(today) };
          db2.words.push(w);
        } else Object.assign(w, review(w, GRADE[result], today));
        w.attempts.push({ date: today, result, hint: Number(args.nivel_pista) || 0 });
        return "guardada";
      }
      case "registrar_comodin":
        db2.vague.push({ date: now, expression: str(args.expresion), sentence: str(args.frase) });
        return "guardado";
      case "registrar_recuerdo": {
        const m = db2.moments.find((x) => x.id === str(args.momento_id));
        const result = str(args.resultado);
        if (!m || !GRADE[result]) return "recuerdo o resultado desconocido";
        Object.assign(m, review(m, GRADE[result], today));
        m.attempts.push({ date: today, result, note: str(args.detalles) });
        return "guardado";
      }
      case "registrar_momento":
        if (!str(args.texto)) return "vacío";
        db2.moments.push({ id: uid(), created: now, text: str(args.texto), source: "sesion", attempts: [], ...newReview(today) });
        return "guardado";
      case "registrar_ejercicio": {
        if (!Array.isArray(args.presentado) || !Array.isArray(args.recordado) || !args.presentado.length) return "datos no válidos";
        const { correct, total } = scoreSequence(args.presentado, args.recordado);
        db2.exercises.push({ date: now, type: str(args.tipo), correct, total, level: db2.level });
        db2.level = nextLevel(db2.level, correct, total);
        return `${correct}/${total} correctos en orden; nuevo nivel ${db2.level}, usa ${db2.level + 2} elementos`;
      }
      case "registrar_observacion":
        db2.notes.push({ date: now, area: str(args.area), note: str(args.nota) });
        return "guardada";
      default:
        return "función desconocida";
    }
  }
  function addUserSpeech(s2, text) {
    s2.transcript.push({ who: "yo", text });
    s2.words += countWords(text);
    s2.fillers += countFillers(text);
    s2.vague += findVague(text).length;
  }
  function applyRetention(db2, today = day()) {
    const limit = addDays(today, -db2.settings.transcriptDays);
    for (const s2 of db2.sessions)
      if (db2.settings.transcriptDays === 0 || s2.date.slice(0, 10) < limit) s2.transcript = [];
    if (db2.settings.transcriptDays === 0) db2.vague.forEach((v) => v.sentence = "");
    else db2.vague.forEach((v) => v.date.slice(0, 10) < limit && (v.sentence = ""));
    return db2;
  }
  function parseBackup(json) {
    const d = JSON.parse(json);
    const lists = ["words", "moments", "exercises", "notes", "vague", "sessions"];
    if (d?.version !== 1 || !d.settings || !lists.every((k) => Array.isArray(d[k]))) throw new Error("Copia no válida");
    return { ...emptyDB(), ...d };
  }

  // src/metrics.ts
  var pct = (a, b) => b ? Math.round(100 * a / b) : null;
  function metrics(db2, sinceISO = "0000") {
    const sessions = db2.sessions.filter((s2) => s2.date.slice(0, 10) >= sinceISO);
    const recalls = db2.moments.flatMap((m) => m.attempts).filter((a) => a.date >= sinceISO);
    const attempts = db2.words.flatMap((w) => w.attempts).filter((a) => a.date >= sinceISO);
    const ex = db2.exercises.filter((e) => e.date.slice(0, 10) >= sinceISO);
    const sum = (f) => sessions.reduce((a, s2) => a + f(s2), 0);
    const words2 = sum((s2) => s2.words), speech = sum((s2) => s2.speechSeconds);
    const count = (l, r) => l.filter((x) => x.result === r).length;
    return {
      days: new Set(sessions.map((s2) => day(new Date(s2.date)))).size,
      minutes: Math.round(sum((s2) => s2.seconds) / 60),
      wordsSpontaneous: count(attempts, "espontanea"),
      wordsHinted: count(attempts, "con_pista"),
      wordsFailed: count(attempts, "no_recuperada"),
      wordsLearned: db2.words.filter((w) => wordStatus(w) === "aprendida").length,
      wordsDue: dueItems(db2.words).length,
      recallFull: count(recalls, "correcto"),
      recallPartial: count(recalls, "parcial"),
      recallHinted: count(recalls, "con_pistas"),
      recallFailed: count(recalls, "no_recuperado"),
      sequenceAccuracy: pct(ex.reduce((a, e) => a + e.correct, 0), ex.reduce((a, e) => a + e.total, 0)),
      wpm: speech >= 60 ? Math.round(words2 / (speech / 60)) : null,
      vaguePer100: words2 >= 100 ? +(100 * sum((s2) => s2.vague) / words2).toFixed(1) : null,
      fillersPer100: words2 >= 100 ? +(100 * sum((s2) => s2.fillers) / words2).toFixed(1) : null
    };
  }
  function vagueTrend(db2) {
    const s2 = db2.sessions.filter((x) => x.words >= 50);
    const span = s2.length ? (Date.parse(s2.at(-1).date) - Date.parse(s2[0].date)) / 864e5 : 0;
    if (s2.length < 8 || span < 14)
      return `Aún no hay datos suficientes para hablar de mejora (${s2.length}/8 sesiones con habla, ${Math.floor(span)}/14 días).`;
    const rate = (l) => 100 * l.reduce((a2, x) => a2 + x.vague, 0) / l.reduce((a2, x) => a2 + x.words, 0);
    const h = Math.floor(s2.length / 2), a = rate(s2.slice(0, h)), b = rate(s2.slice(h));
    return `Comodines detectados por cada 100 palabras: ${a.toFixed(1)} en la primera mitad y ${b.toFixed(1)} en la segunda. Describe tus ejercicios; no demuestra por sí solo un cambio en tu vida diaria.`;
  }

  // src/plan.ts
  var BASE = [
    { id: "atencion", title: "Atención y observación", seconds: 60, goal: "Pide observar el entorno real (sonidos, objetos, un detalle) y más tarde, en el cierre, pregunta por ello." },
    { id: "recuerdos", title: "Recuperación de recuerdos", seconds: 120, goal: "Primero recuerdos pendientes de revisión, sin revelar el registro. Si no hay, reconstruye hoy o ayer en orden y profundiza: quién, dónde, qué, qué pasó después." },
    { id: "cotidiana", title: "Memoria cotidiana", seconds: 60, goal: "Memoria de trabajo y asociativa (secuencias de palabras o números, instrucciones, nombres con personas, historia breve). Usa el nivel indicado y registra cada intento con registrar_ejercicio." },
    { id: "palabras", title: "Evocación de palabras", seconds: 120, goal: "Repasa las palabras pendientes dando solo el significado, nunca la palabra. Aplica la escala de ayuda." },
    { id: "expresion", title: "Expresión oral", seconds: 180, goal: "Propón UN tema espontáneo distinto a los recientes (anécdota, descripción, opinión, defensa de una postura, cultura general). Haz preguntas abiertas de seguimiento." },
    { id: "cierre", title: "Repaso y cierre", seconds: 60, goal: "Pide recordar sin ayuda el material de la sesión. Di brevemente una cosa que ha hecho bien y una concreta a mejorar, basadas en lo ocurrido." }
  ];
  function buildPlan(db2, today = day()) {
    const plan2 = BASE.map((p) => ({ ...p }));
    const words2 = dueItems(db2.words, today).length + db2.words.filter((w) => ["no recuperada", "olvidada de nuevo"].includes(wordStatus(w))).length;
    const memories = dueItems(db2.moments, today).length;
    const move = (to) => {
      const from = to === "palabras" ? "cotidiana" : "palabras";
      plan2.find((p) => p.id === to).seconds += 30;
      plan2.find((p) => p.id === from).seconds -= 30;
    };
    if (words2 > 5 && words2 >= memories) move("palabras");
    else if (memories > 3) move("recuerdos");
    return plan2;
  }
  var totalSeconds = (p) => p.reduce((s2, x) => s2 + x.seconds, 0);
  function phaseAt(plan2, elapsed) {
    let acc = 0;
    for (let i = 0; i < plan2.length; i++) {
      acc += plan2[i].seconds;
      if (elapsed < acc) return i;
    }
    return plan2.length - 1;
  }

  // src/groq.ts
  var API = "https://api.groq.com/openai/v1";
  var KEY = "mente-activa:groq";
  var MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"];
  var getKey = () => {
    try {
      return localStorage.getItem(KEY) ?? "";
    } catch {
      return "";
    }
  };
  var setKey = (v) => {
    v.trim() ? localStorage.setItem(KEY, v.trim()) : localStorage.removeItem(KEY);
  };
  var Friendly = class extends Error {
  };
  var errorText = (e) => e instanceof Friendly ? e.message : "No hay respuesta. Revisa la conexión e inténtalo de nuevo.";
  async function call(path, key, init = {}, signal) {
    const timeout = AbortSignal.timeout(45e3);
    const r = await fetch(API + path, {
      ...init,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: { Authorization: `Bearer ${key}`, ...typeof init.body === "string" ? { "Content-Type": "application/json" } : {} }
    });
    const data = await r.json().catch(() => ({}));
    return { status: r.status, ok: r.ok, data };
  }
  var fail = (status2) => new Friendly(
    status2 === 401 ? "Groq no acepta tu clave. Cámbiala en Ajustes." : status2 === 429 ? "Cupo gratuito de Groq agotado por ahora. Espera un minuto; si sigue, mañana." : `Groq no ha podido responder (error ${status2}).`
  );
  async function checkKey(key) {
    const k = key.trim();
    if (!/^gsk_[A-Za-z0-9]{20,}$/.test(k)) throw new Friendly("Eso no parece una clave de Groq (empieza por gsk_).");
    const r = await call("/models", k);
    if (!r.ok) throw fail(r.status);
  }
  async function transcribe(audio2) {
    const form = new FormData();
    const ext = audio2.type.includes("mp4") ? "mp4" : audio2.type.includes("ogg") ? "ogg" : "webm";
    form.append("file", audio2, `voz.${ext}`);
    form.append("model", "whisper-large-v3-turbo");
    form.append("language", "es");
    const r = await call("/audio/transcriptions", getKey(), { method: "POST", body: form });
    if (!r.ok) throw fail(r.status);
    return String(r.data.text ?? "").trim();
  }
  async function askGroq(prompt, { signal, tools, onTool } = {}) {
    if (!getKey()) throw new Friendly("Pon tu clave de Groq en Ajustes.");
    const messages = [{ role: "user", content: prompt }];
    let model = 0, useTools = !!tools;
    for (let step = 0; step < 6; step++) {
      const r = await call("/chat/completions", getKey(), { method: "POST", body: JSON.stringify({
        model: MODELS[model],
        reasoning_effort: "low",
        max_completion_tokens: 1200,
        messages,
        ...tools ? { tools: tools.map(({ type, ...f }) => ({ type, function: f })), tool_choice: useTools ? "auto" : "none" } : {}
      }) }, signal);
      if (r.status === 429 && model < MODELS.length - 1) {
        model++;
        continue;
      }
      if (r.status === 400 && useTools) {
        useTools = false;
        continue;
      }
      if (!r.ok) throw fail(r.status);
      const m = r.data.choices?.[0]?.message;
      if (m?.tool_calls?.length && onTool) {
        messages.push({ role: "assistant", content: m.content ?? "", tool_calls: m.tool_calls });
        for (const c of m.tool_calls) {
          let result = "datos no válidos";
          try {
            result = onTool(c.function.name, JSON.parse(c.function.arguments));
          } catch {
          }
          messages.push({ role: "tool", tool_call_id: c.id, content: result });
        }
        useTools = step < 1;
        continue;
      }
      const text = m?.content?.trim();
      if (!text) throw new Friendly("La respuesta llegó vacía. Pulsa Reanudar.");
      return text;
    }
    throw new Friendly("Groq no ha completado la respuesta. Inténtalo de nuevo.");
  }

  // src/app.ts
  var $ = (s2) => document.querySelector(s2);
  var esc = (s2) => String(s2 ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  var mmss = (s2) => `${Math.floor(s2 / 60)}:${String(Math.floor(s2 % 60)).padStart(2, "0")}`;
  var fecha = (s2) => new Date(s2).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" });
  var db = emptyDB();
  var prefs = { voice: true, pause: 3.5 };
  var view = "inicio";
  var LOCAL = "mente-activa:db";
  var PREFS = "mente-activa:prefs";
  var saveTimer = 0;
  function loadData() {
    const raw = localStorage.getItem(LOCAL);
    if (raw) db = applyRetention(parseBackup(raw));
    prefs = { ...prefs, ...JSON.parse(localStorage.getItem(PREFS) ?? "{}") };
  }
  function flush() {
    try {
      localStorage.setItem(LOCAL, JSON.stringify(db));
      localStorage.setItem(PREFS, JSON.stringify(prefs));
    } catch {
      note("No se han podido guardar los últimos cambios. Exporta una copia desde Ajustes.");
    }
  }
  function note(t) {
    $("#note").textContent = t;
  }
  function save(now = false) {
    clearTimeout(saveTimer);
    if (now) flush();
    else saveTimer = window.setTimeout(flush, 1500);
  }
  var listening = false;
  function hush() {
    try {
      speechSynthesis.cancel();
    } catch {
    }
  }
  var rec = null;
  var micGen = 0;
  function mic(button, box, onDone) {
    button.onclick = async () => {
      if (rec) return void rec.stop(true);
      if (listening) return;
      if (!getKey()) return note("Pon tu clave de Groq en Ajustes para usar el micrófono.");
      hush();
      note("");
      listening = true;
      const gen = ++micGen;
      let stream, media;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (gen !== micGen) return stream.getTracks().forEach((x) => x.stop());
        media = new MediaRecorder(stream);
      } catch {
        listening = false;
        return note("No puedo usar el micrófono. Revisa el permiso o escribe tu respuesta.");
      }
      const chunks = [], start = Date.now();
      media.ondataavailable = (e) => chunks.push(e.data);
      let limit = 0;
      const stop = async (keep) => {
        rec = null;
        clearTimeout(limit);
        const seconds = (Date.now() - start) / 1e3;
        await new Promise((r) => {
          media.onstop = () => r();
          media.stop();
        });
        stream.getTracks().forEach((x) => x.stop());
        if (!keep || gen !== micGen) {
          listening = false;
          button.textContent = "🎙 Hablar";
          return;
        }
        button.textContent = "Escribiendo…";
        button.disabled = true;
        let ok = false;
        try {
          const text = await transcribe(new Blob(chunks, { type: media.mimeType }));
          if (gen === micGen) {
            box.value = `${box.value} ${text}`.trim();
            ok = !!text;
            if (!text) note("No te he oído. Prueba otra vez.");
          }
        } catch (e) {
          note(errorText(e));
        }
        button.disabled = false;
        button.textContent = "🎙 Hablar";
        if (gen === micGen) {
          listening = false;
          if (ok) onDone?.(seconds);
        }
      };
      rec = { stop };
      media.start();
      button.textContent = "■ He terminado";
      limit = window.setTimeout(() => stop(true), 18e4);
    };
  }
  function stopMic() {
    micGen++;
    listening = false;
    rec?.stop(false);
  }
  var audio = null;
  var ear = null;
  var awake = null;
  function say(text) {
    return new Promise((resolve) => {
      if (!prefs.voice) return void setTimeout(resolve, 1500);
      let guard = 0;
      const end = () => {
        clearTimeout(guard);
        resolve();
      };
      guard = window.setTimeout(end, 4e3 + text.length * 110);
      try {
        speechSynthesis.cancel();
        const parts = text.match(/[^.!?…]+[.!?…]*/g) ?? [text];
        parts.forEach((part, i) => {
          const u = new SpeechSynthesisUtterance(part.trim());
          u.lang = "es-ES";
          if (i === parts.length - 1) u.onend = end;
          u.onerror = end;
          speechSynthesis.speak(u);
        });
      } catch {
        end();
      }
    });
  }
  async function hear(onVoice) {
    let cancelled = false;
    ear = () => {
      cancelled = true;
    };
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const release = () => stream.getTracks().forEach((x) => x.stop());
    if (cancelled) {
      release();
      return null;
    }
    const source = audio.createMediaStreamSource(stream), meter = audio.createAnalyser();
    meter.fftSize = 2048;
    source.connect(meter);
    const data = new Float32Array(meter.fftSize), media = new MediaRecorder(stream), chunks = [];
    media.ondataavailable = (e) => chunks.push(e.data);
    media.start();
    return new Promise((resolve) => {
      const start = Date.now();
      let floor = 0.02, loud = 0, first = 0, last = 0;
      const finish = (result) => {
        clearInterval(tick);
        ear = null;
        media.onstop = () => {
          release();
          source.disconnect();
          resolve(result === "voz" ? { blob: new Blob(chunks, { type: media.mimeType }), seconds: Math.max(1, (last - first) / 1e3) } : result === "silencio" ? "silencio" : null);
        };
        media.stop();
      };
      const tick = window.setInterval(() => {
        meter.getFloatTimeDomainData(data);
        const level = Math.sqrt(data.reduce((s2, x) => s2 + x * x, 0) / data.length), now = Date.now();
        floor = level < floor ? level : floor * 1.003;
        if (level > Math.min(0.08, Math.max(0.015, floor * 3))) {
          if (++loud >= 3) {
            if (!first) {
              first = now;
              onVoice();
            }
            last = now;
          }
        } else loud = 0;
        if (first && (now - last >= prefs.pause * 1e3 || now - first >= 15e4)) finish("voz");
        else if (!first && now - start >= 6e4) finish("silencio");
      }, 100);
      ear = (send) => finish(send && first ? "voz" : "cancelar");
    });
  }
  var ses;
  var plan;
  var active = false;
  var run = 0;
  var ticker = 0;
  var ctl = null;
  var log = [];
  var retry = "";
  var unfinished = () => db.sessions.find((s2) => !s2.completed && s2.seconds >= 30 && Date.now() - Date.parse(s2.date) < 864e5);
  function status(text, css = "") {
    $("#state").textContent = text;
    $("#orb").className = "orb " + css;
  }
  async function think(extra) {
    ctl = new AbortController();
    const mine = ses, p = plan[mine.phase];
    const history = mine.transcript.slice(-10).map((t) => `${t.who === "yo" ? "Usuario" : "Tú"}: ${t.text}`).join("\n");
    const prompt = `${coachInstructions(db)}

CANAL: conversación hablada; recibes la transcripción. No evalúes pronunciación; si algo parece error de transcripción, pregunta.
YA REGISTRADO EN ESTA SESIÓN (no lo repitas): ${log.join("; ") || "nada"}
CONVERSACIÓN:
${history || "(empieza ahora: saluda en una frase)"}

Fase actual: ${p.title}. ${p.goal} ${extra}
Responde solo con tu siguiente intervención, en texto plano, 1-2 frases y una única pregunta.`;
    const text = await askGroq(prompt, {
      signal: ctl.signal,
      tools: TOOLS,
      onTool: (name, input) => {
        const r = applyTool(db, name, input);
        log.push(`${name} ${JSON.stringify(input).slice(0, 120)}`);
        save();
        return r;
      }
    });
    mine.transcript.push({ who: "ia", text });
    save();
    return text;
  }
  async function converse(me) {
    const alive = () => me === run && active;
    try {
      let last = ses.transcript.at(-1), reply = last?.who === "ia" ? last.text : "";
      while (alive()) {
        if (!reply) {
          status("pensando…", "pensando");
          let extra = retry;
          const i = phaseAt(plan, ses.seconds);
          if (i !== ses.phase) {
            ses.phase = i;
            $("#phase").textContent = plan[i].title;
            extra = "Acaba de empezar esta fase: enlaza con naturalidad.";
          }
          if (ses.completed) extra = "Tiempo cumplido: cierra en dos frases y despídete, sin preguntar.";
          retry = extra;
          reply = await think(extra);
          retry = "";
          if (!alive()) return;
        }
        $("#q").textContent = reply;
        status("hablando (toca el círculo para cortar)", "hablando");
        await say(reply);
        reply = "";
        if (!alive()) return;
        if (ses.completed && ses.transcript.at(-2)?.who === "yo") break;
        while (alive()) {
          await new Promise((r) => setTimeout(r, 300));
          if (!alive()) return;
          status("te escucho…", "tu-turno");
          const heard = await hear(() => status("te escucho… (sin prisa)", "escuchando"));
          if (!alive()) return;
          if (heard === "silencio") {
            pause();
            $("#err").textContent = "No te he oído en un minuto. Toca Seguir cuando quieras.";
            return;
          }
          if (!heard) continue;
          status("pensando…", "pensando");
          const text = await transcribe(heard.blob);
          if (!alive()) return;
          if (!text) continue;
          $("#mine").textContent = "Tú: " + text;
          addUserSpeech(ses, text);
          ses.speechSeconds += heard.seconds;
          save();
          break;
        }
      }
      if (alive()) {
        pause();
        status("sesión completada");
        $("#go").hidden = true;
      }
    } catch (e) {
      if (alive()) {
        pause();
        $("#err").textContent = e?.name === "NotAllowedError" || e?.name === "NotFoundError" ? "No puedo usar el micrófono. Revisa el permiso." : errorText(e);
      }
    }
  }
  function pause() {
    active = false;
    run++;
    clearInterval(ticker);
    hush();
    ear?.();
    ctl?.abort();
    awake?.release().catch(() => {
    });
    awake = null;
    if (view === "entrenar") {
      status(ses.completed ? "sesión completada" : "en pausa");
      $("#go").hidden = false;
      $("#go").textContent = ses.completed ? "Nueva conversación" : "Seguir";
      $("#pause").hidden = true;
    }
    save(true);
  }
  function resume() {
    if (!getKey()) return void ($("#err").textContent = "Pon antes tu clave de Groq en Ajustes.");
    if (ses.completed) return training();
    active = true;
    $("#err").textContent = "";
    $("#go").hidden = true;
    $("#pause").hidden = false;
    if (!db.sessions.includes(ses)) db.sessions.push(ses);
    audio ??= new AudioContext();
    audio.resume();
    try {
      speechSynthesis.speak(new SpeechSynthesisUtterance(""));
    } catch {
    }
    const me = ++run;
    navigator.wakeLock?.request("screen").then((l) => me === run ? awake = l : l.release()).catch(() => {
    });
    let last = Date.now();
    ticker = window.setInterval(() => {
      const now = Date.now(), total = totalSeconds(plan);
      ses.seconds = Math.min(total, ses.seconds + (now - last) / 1e3);
      last = now;
      $("#clock").textContent = `${mmss(ses.seconds)} / ${mmss(total)}`;
      $("#bar").value = ses.seconds;
      if (ses.seconds >= total && !ses.completed) {
        ses.completed = true;
        $("#phase").textContent = "Último turno y cierre";
        save(true);
      }
    }, 500);
    converse(me);
  }
  function training() {
    plan = buildPlan(db);
    ses = unfinished() ?? { id: uid(), date: (/* @__PURE__ */ new Date()).toISOString(), seconds: 0, completed: false, phase: 0, speechSeconds: 0, words: 0, fillers: 0, vague: 0, transcript: [] };
    log = [];
    retry = "";
    const total = totalSeconds(plan);
    $("#main").innerHTML = `<div class="train"><p class="muted" id="phase">${esc(plan[ses.phase].title)}</p>
  <div class="clock" id="clock">${mmss(ses.seconds)} / ${mmss(total)}</div><progress id="bar" max="${total}" value="${ses.seconds}"></progress>
  <button class="orb" id="orb" aria-label="Cortar o enviar ya">🎙</button><p class="tag" id="state" aria-live="polite">listo</p><p class="question" id="q"></p><p class="muted" id="mine"></p><p class="error" id="err" role="alert"></p>
  <button class="primary big" id="go">Empezar a hablar</button>
  <button class="big" id="pause" hidden>Pausa</button>
  <button id="end" class="link">Salir</button></div>`;
    $("#go").onclick = resume;
    $("#pause").onclick = pause;
    $("#orb").onclick = () => {
      if (!active) return resume();
      if (ear) ear(true);
      else hush();
    };
    $("#end").onclick = () => {
      pause();
      go("inicio");
    };
    resume();
  }
  function home() {
    const w = metrics(db, addDays(day(), -6));
    $("#main").innerHTML = `<h1>Hola${db.settings.name ? ", " + esc(db.settings.name) : ""}</h1><p class="muted">Esta semana: ${w.days} días · ${w.minutes} min · ${w.wordsSpontaneous} palabras sin pistas</p>
  ${getKey() ? "" : '<button class="card error" data-go="ajustes">Falta tu clave de Groq. Toca aquí.</button>'}
  <button class="primary big" data-go="entrenar">🎙 ${unfinished() ? "SEGUIR LA CONVERSACIÓN" : "CONVERSAR CON MI ENTRENADOR"}</button>
  <button class="big" data-go="valor">RETOS PARA HABLAR CON SEGURIDAD</button>
  
  <button class="big" data-go="momento">＋ GUARDAR UN MOMENTO</button>
  <button class="card" data-go="diario">${dueItems(db.moments).length} recuerdos por recuperar</button>
  <button class="card" data-go="palabras">${w.wordsDue} palabras por repasar</button>`;
  }
  function capture() {
    $("#main").innerHTML = `<h2>Guardar un momento</h2><textarea id="t" rows="5" maxlength="1500" aria-label="Momento"></textarea>
  <div class="row"><button id="mic">🎙 Hablar</button><button class="primary" id="ok">Guardar</button><button id="fix">Mejorar mi redacción</button></div><p class="card pre" id="out" hidden></p>`;
    const box = $("#t"), out = $("#out");
    mic($("#mic"), box);
    const consult = async (prompt) => {
      out.hidden = false;
      out.textContent = "Pensando…";
      try {
        out.textContent = await askGroq(prompt);
      } catch (e) {
        out.textContent = errorText(e);
      }
    };
    $("#fix").onclick = () => box.value.trim() && consult(`Entrenador exigente, español de España, texto plano. Señala como máximo 3 mejoras (léxico, estructura, orden, claridad) y pide que lo reescriba; no inventes hechos.

${box.value}`);
    $("#ok").onclick = async () => {
      if (listening) return note("Termina primero de grabar.");
      const text = box.value.trim();
      if (!text) return;
      const m = { id: uid(), created: (/* @__PURE__ */ new Date()).toISOString(), text, source: "captura", attempts: [], ...newReview() };
      db.moments.push(m);
      save(true);
      $("#main").innerHTML = `<h2>✓ Guardado</h2><p>Mañana te preguntaré por él.</p><button id="more">Hazme una pregunta para completarlo</button><div id="f" hidden><p class="question" id="out"></p><textarea id="a" rows="3" aria-label="Respuesta"></textarea><div class="row"><button id="mic">🎙 Hablar</button><button id="add">Añadir</button></div></div><button class="primary big" data-go="inicio">Hecho</button>`;
      $("#more").onclick = async () => {
        $("#more").hidden = true;
        $("#f").hidden = false;
        $("#out").textContent = "Pensando…";
        mic($("#mic"), $("#a"));
        try {
          $("#out").textContent = await askGroq(`Haz UNA sola pregunta breve en español que ayude a completar este recuerdo. No afirmes nada que no esté en el texto.

${text}`);
        } catch (e) {
          $("#out").textContent = errorText(e);
        }
      };
      $("#add").onclick = () => {
        m.followUp = { q: $("#out").textContent ?? "", a: $("#a").value.trim() };
        save(true);
        go("inicio");
      };
    };
  }
  var full = (m) => esc(m.text) + (m.followUp ? `<br>${esc(m.followUp.q)} ${esc(m.followUp.a)}` : "");
  function diary() {
    const due = dueItems(db.moments).slice(0, 3);
    $("#main").innerHTML = `<h2>Diario</h2>${due.length ? "<h3>Recuerda sin mirar</h3>" : ""}${due.map((m) => `<div class="card" data-m="${esc(m.id)}"><p>${fecha(m.created)}: ¿qué pasó, con quién y dónde?</p><textarea rows="3" aria-label="Mi recuerdo"></textarea><button data-show>Comparar con el registro</button><div hidden><p>${full(m)}</p><div class="row">${[["correcto", "Correcto"], ["parcial", "Parcial"], ["con_pistas", "Con pistas"], ["no_recuperado", "No lo recordé"]].map(([v, l]) => `<button data-grade="${v}">${l}</button>`).join("")}</div></div></div>`).join("")}
  <h3>Registro</h3>${[...db.moments].reverse().slice(0, 100).map((m) => `<details class="card"><summary>${fecha(m.created)}</summary>${m.due <= day() ? '<p class="muted">Oculto hasta que lo intentes.</p>' : `<p>${full(m)}</p>`}${m.source === "sesion" ? '<p class="muted">Anotado por el entrenador: compruébalo.</p>' : ""}<button class="link" data-del="moments:${esc(m.id)}">Borrar</button></details>`).join("") || '<p class="muted">Vacío.</p>'}`;
    document.querySelectorAll("[data-m]").forEach((card) => {
      const box = card.querySelector("textarea");
      card.querySelectorAll("button").forEach((b) => b.onclick = () => {
        if (b.hasAttribute("data-show")) {
          if (box.value.trim()) {
            card.querySelector("div").hidden = false;
            b.hidden = true;
            box.readOnly = true;
          }
          return;
        }
        applyTool(db, "registrar_recuerdo", { momento_id: card.dataset.m, resultado: b.dataset.grade, detalles: box.value });
        save(true);
        diary();
      });
    });
  }
  function words() {
    const counts = {};
    db.vague.forEach((v) => counts[v.expression] = (counts[v.expression] ?? 0) + 1);
    $("#main").innerHTML = `<h2>Palabras y memoria</h2>${db.words.map((w) => `<details class="card"><summary>${w.due <= day() ? "(pendiente) " + esc(w.meaning || "toca para ver") : esc(w.word)} · <span class="tag">${wordStatus(w)}</span></summary><p><b>${esc(w.word)}</b>: ${esc(w.meaning)}</p><p class="muted">Repaso: ${w.due}</p><button class="link" data-del="words:${esc(w.id)}">Borrar</button></details>`).join("") || '<p class="muted">Aquí saldrán las palabras que te cuesten.</p>'}
  <h3>Comodines</h3>${Object.entries(counts).map(([k, n]) => `<p>${esc(k)}: ${n}</p>`).join("") || '<p class="muted">Ninguno.</p>'}
  <h3>Secuencias · nivel ${db.level}/10</h3>${db.exercises.slice(-8).reverse().map((e) => `<p>${fecha(e.date)} · ${esc(e.type)}: ${e.correct}/${e.total}</p>`).join("")}
  <h3>Observaciones (juicio de la IA)</h3>${db.notes.slice(-10).reverse().map((n) => `<p><span class="tag">${esc(n.area)}</span> ${esc(n.note)}</p>`).join("")}`;
  }
  var range = 7;
  function progress() {
    const m = metrics(db, range ? addDays(day(), 1 - range) : "0000"), v = (x, u = "") => x === null ? "sin datos" : x + u;
    const rows = [["Días entrenados", m.days], ["Minutos", m.minutes], ["Palabras espontáneas", m.wordsSpontaneous], ["Palabras con pistas", m.wordsHinted], ["No recuperadas", m.wordsFailed], ["Aprendidas (3 días seguidos sin pista)", m.wordsLearned], ["Por revisar", m.wordsDue], ["Recuerdos correctos / parciales", `${m.recallFull} / ${m.recallPartial}`], ["Con pistas / no recuperados", `${m.recallHinted} / ${m.recallFailed}`], ["Aciertos en secuencias", v(m.sequenceAccuracy, " %")], ["Comodines / 100 palabras", v(m.vaguePer100)], ["Muletillas / 100 palabras (infraestimado)", v(m.fillersPer100)]];
    $("#main").innerHTML = `<h2>Evolución</h2><div class="row">${[[7, "Semana"], [30, "Mes"], [0, "Todo"]].map(([r, l]) => `<button data-range="${r}" aria-pressed="${r === range}">${l}</button>`).join("")}</div>${rows.map(([k, x]) => `<div class="card metric"><span>${k}</span><b>${x}</b></div>`).join("")}<p class="card">${vagueTrend(db)}</p><p class="muted">Miden los ejercicios, no tu vida cotidiana.</p>`;
  }
  function settings() {
    const s2 = db.settings, check = (k, l) => `<label class="check"><input type="checkbox" data-pref="${k}" ${prefs[k] ? "checked" : ""}> ${l}</label>`;
    $("#main").innerHTML = `<section><h2>Ajustes</h2><h3>Clave de Groq</h3>
  <p class="muted">${getKey() ? "✓ Clave guardada en este móvil." : "Créala en console.groq.com/keys, solo para esta app y sin añadir tarjeta."} Se guarda sin cifrar: quien use tu móvil desbloqueado podría sacarla. Si sospechas algo, bórrala en Groq.</p>
  <input id="key" type="password" autocomplete="off" aria-label="Clave de Groq" placeholder="gsk_…"><div class="row"><button class="primary" id="keysave">Guardar clave</button>${getKey() ? '<button class="danger" id="keydel">Quitar clave</button>' : ""}</div>
  <h3>Sobre ti</h3><label>Nombre<input id="name" value="${esc(s2.name)}"></label><label>Qué te cuesta al hablar<textarea id="profile" rows="4" maxlength="2000">${esc(s2.profile)}</textarea></label>
  ${check("voice", "El entrenador habla en voz alta")}  <label>En la conversación, esperar este silencio antes de contestar<select id="gap">${[2.5, 3.5, 5, 7].map((v) => `<option value="${v}" ${v === prefs.pause ? "selected" : ""}>${String(v).replace(".", ",")} segundos</option>`).join("")}</select></label>
  <label>Conservar transcripciones<select id="keep">${[[0, "No guardar al cerrar"], [7, "7 días"], [30, "30 días"], [365, "1 año"]].map(([v, l]) => `<option value="${v}" ${v === s2.transcriptDays ? "selected" : ""}>${l}</option>`).join("")}</select></label>
  <p class="muted">Tu progreso se guarda solo en este móvil. Tu voz y el texto del entrenamiento (incluidos recuerdos y perfil) se envían a Groq. Exporta copias: si borras los datos del navegador, se pierden.</p>
  <button id="export">Exportar copia</button><label>Importar copia<input id="import" type="file" accept=".json"></label><button class="danger" id="wipe">Borrar todo (también la clave)</button></section>`;
    const bind = (id, f) => $(id).onchange = (e) => {
      f(e.target.value);
      save(true);
    };
    bind("#name", (v) => s2.name = v);
    bind("#profile", (v) => s2.profile = v);
    bind("#gap", (v) => prefs.pause = +v);
    bind("#keep", (v) => {
      s2.transcriptDays = +v;
      applyRetention(db);
    });
    document.querySelectorAll("[data-pref]").forEach((c) => c.onchange = () => {
      prefs[c.dataset.pref] = c.checked;
      save(true);
    });
    $("#keysave").onclick = async () => {
      const v = $("#key").value;
      note("Comprobando la clave…");
      try {
        await checkKey(v);
        setKey(v);
        settings();
        note("Clave guardada.");
      } catch (e) {
        note(errorText(e));
      }
    };
    if (getKey()) $("#keydel").onclick = () => {
      setKey("");
      settings();
    };
    $("#export").onclick = () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(db)], { type: "application/json" }));
      a.download = `mente-activa-${day()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5e3);
    };
    $("#import").onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        db = parseBackup(await f.text());
        save(true);
        go("inicio");
        note("Copia importada.");
      } catch {
        note("El archivo no es una copia válida.");
      }
    };
    $("#wipe").onclick = () => twice($("#wipe"), () => {
      db = emptyDB();
      setKey("");
      save(true);
      go("inicio");
    });
  }
  var LEVELS = [
    ["Frase tranquila · 30 s", ["Cuenta qué has desayunado y dónde.", "Describe lo que ves delante de ti.", "Cuenta qué vas a hacer esta tarde."]],
    ["Anécdota · 1 min", ["Cuenta algo que te pasó esta semana: quién, dónde y qué ocurrió.", "Explica cómo preparas una comida.", "Describe un lugar que te guste."]],
    ["Opinión · 1 min y medio", ["¿Móviles en clase? Di tu postura y dos razones.", "¿Campo o ciudad? Defiéndelo.", "Recomienda una película o un libro y explica por qué."]],
    ["Improvisación · 2 min", ["Un compañero te pregunta qué tal el fin de semana. Contesta y mantén la conversación.", "Pide un cambio en una tienda y te ponen pegas. Responde.", "En una reunión te piden tu opinión sin avisar."]]
  ];
  var tries = () => db.confidence ??= [];
  var suggested = () => LEVELS.findIndex((_, i) => {
    const l = tries().filter((x) => x.level === i).slice(-3);
    return l.length < 3 || l.some((x) => x.after > 4);
  });
  var scale = (id, label) => `<label>${label}<select id="${id}"><option value="">Elige (0 tranquilo · 10 muy nervioso)</option>${[...Array(11)].map((_, i) => `<option>${i}</option>`).join("")}</select></label>`;
  function confidence() {
    const next = suggested() < 0 ? LEVELS.length - 1 : suggested();
    $("#main").innerHTML = `<section><h2>Hablar con seguridad</h2><p class="muted">Empieza fácil. Puedes parar, repetir y pensar sin prisa. Te sugiero el marcado.</p>
  ${LEVELS.map(([n], i) => `<button class="card" data-level="${i}" ${i === next ? 'aria-current="page"' : ""}>${i + 1}. ${n}</button>`).join("")}
  <h3>Tus intentos</h3>${tries().slice(-8).reverse().map((x) => `<p>${fecha(x.date)} · nivel ${x.level + 1}: ${x.seconds} s, ${x.wpm} palabras/min, ${x.fillers} muletillas · nervios ${x.before} → ${x.after}</p>`).join("") || '<p class="muted">Aún no hay ninguno.</p>'}</section>`;
    document.querySelectorAll("[data-level]").forEach((b) => b.onclick = () => {
      const level = +b.dataset.level, list = LEVELS[level][1];
      attempt(level, list[tries().filter((x) => x.level === level).length % list.length]);
    });
  }
  function attempt(level, prompt) {
    $("#main").innerHTML = `<section><p class="muted">${LEVELS[level][0]}</p><p class="question">${esc(prompt)}</p>${scale("before", "¿Cómo de nervioso estás ahora?")}
  <button class="primary big" id="mic">🎙 Hablar</button><textarea id="t" rows="5" aria-label="Lo que has dicho" placeholder="Aquí saldrá lo que digas"></textarea><div id="done" hidden>${scale("after", "¿Y ahora que has terminado?")}<button class="primary big" id="ok">Ver mi resultado</button></div><p class="card pre" id="out" hidden></p><button class="link" id="repeat" hidden>Repetir el mismo</button><button class="link" data-go="valor">Volver</button></section>`;
    let seconds = 0;
    mic($("#mic"), $("#t"), (s2) => {
      seconds += s2;
      $("#done").hidden = false;
    });
    $("#ok").onclick = async () => {
      const before = $("#before").value, after = $("#after").value, text = $("#t").value.trim();
      if (!before || !after) return note("Marca los nervios de antes y de después.");
      if (listening || !text) return;
      note("");
      const words2 = countWords(text), r = { date: (/* @__PURE__ */ new Date()).toISOString(), level, seconds: Math.round(seconds), words: words2, wpm: Math.round(words2 * 60 / Math.max(seconds, 1)), fillers: countFillers(text), before: +before, after: +after };
      tries().push(r);
      save(true);
      $("#done").hidden = true;
      $("#mic").hidden = true;
      $("#repeat").hidden = false;
      $("#repeat").onclick = () => attempt(level, prompt);
      const out = $("#out");
      out.hidden = false;
      const facts = `Has hablado ${r.seconds} s (${words2} palabras). Nervios: ${before} → ${after}.`;
      out.textContent = facts + "\nPensando…";
      try {
        out.textContent = facts + "\n\n" + await askGroq(`Eres un entrenador de expresión oral, español de España, texto plano. La persona quiere perder inseguridad al hablar. Consigna: ${prompt}
Transcripción automática (puede tener errores; no juzgues pronunciación ni emociones):
${text.slice(0, 4e3)}
Responde en 3 líneas: una cosa concreta que ha hecho bien (cita sus palabras; si no la hay, no la inventes), una sola mejora y cómo intentarlo en la repetición. Sin halagos vacíos ni diagnósticos.`);
      } catch (e) {
        out.textContent = facts + "\n\n" + errorText(e);
      }
    };
  }
  function twice(b, action) {
    if (b.dataset.sure) return action();
    b.dataset.sure = "1";
    b.textContent = "Toca otra vez para confirmar";
  }
  var VIEWS = { valor: confidence, inicio: home, entrenar: training, momento: capture, diario: diary, palabras: words, progreso: progress, ajustes: settings };
  function go(v) {
    stopMic();
    hush();
    view = v;
    note("");
    VIEWS[v]();
    $("nav").hidden = v === "entrenar";
    document.querySelectorAll("nav button").forEach((b) => b.toggleAttribute("aria-current", b.dataset.go === v));
    scrollTo(0, 0);
  }
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-go],[data-del],[data-range]");
    if (!t) return;
    if (t.dataset.go) go(t.dataset.go);
    else if (t.dataset.range) {
      range = +t.dataset.range;
      progress();
    } else twice(t, () => {
      const [list, id] = t.dataset.del.split(":");
      db[list] = db[list].filter((x) => x.id !== id);
      save(true);
      go(view);
    });
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (active) pause();
      else save(true);
    }
  });
  try {
    loadData();
    $("nav").hidden = false;
    go("inicio");
  } catch {
    $("#main").textContent = "No se pueden leer tus datos guardados. No se ha borrado nada.";
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
})();
