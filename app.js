"use strict";
/* A Bíblia em 1 Ano — Família Emaús */
const $ = (s, r = document) => r.querySelector(s);
const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const SEM = ["DOM","SEG","TER","QUA","QUI","SEX","SÁB"];
const SEM_LONGO = ["domingo","segunda-feira","terça-feira","quarta-feira","quinta-feira","sexta-feira","sábado"];
const DIAS_MES = [31,28,31,30,31,30,31,31,30,31,30,31];

/* Versões disponíveis (API bolls.life) */
const VERSOES = [
  ["Português", [["NAA","NAA — Nova Almeida Atualizada"],["NVT","NVT — Nova Versão Transformadora"],["NVIPT","NVI — Nova Versão Internacional"],["NTLH","NTLH — Nova Tradução na Linguagem de Hoje"],["ARA","ARA — Almeida Revista e Atualizada"],["ARC09","ARC — Almeida Revista e Corrigida"],["ACF11","ACF — Almeida Corrigida Fiel"],["KJA","KJA — King James Atualizada"],["VFL","VFL — Versão Fácil de Ler"],["ALM21","Almeida Século 21"],["TB10","Tradução Brasileira"],["NBV07","Nova Bíblia Viva"],["CNBB","Bíblia CNBB"],["MENS","A Mensagem"]]],
  ["English", [["NIV","NIV — New International Version"],["ESV","ESV — English Standard Version"],["KJV","KJV — King James Version"],["NKJV","NKJV — New King James Version"],["NLT","NLT — New Living Translation"],["NASB","NASB — New American Standard"],["CSB17","CSB — Christian Standard Bible"],["AMP","AMP — Amplified Bible"],["WEB","WEB — World English Bible"],["BSB","BSB — Berean Standard Bible"],["MSG","The Message"]]],
  ["Español", [["RV1960","RV1960 — Reina-Valera 1960"],["NVI","NVI — Nueva Versión Internacional"],["NTV","NTV — Nueva Traducción Viviente"],["LBLA","LBLA — La Biblia de las Américas"],["RV2004","RVG — Reina Valera Gómez"],["PDT","PDT — Palabra de Dios para Todos"],["BTX3","BTX — La Biblia Textual"]]]
];

/* Versões cujo texto a editora (Biblica) não permite exibir aqui: abrimos no BibleGateway */
const EXTERNAS = { NVIPT: "NVI-PT", NIV: "NIV", NVI: "NVI" };

/* ---------- Datas ---------- */
const pad = n => String(n).padStart(2, "0");
function dataDoDia(d) { // d: 1..365
  let m = 0; while (d > DIAS_MES[m]) { d -= DIAS_MES[m]; m++; }
  return { mes: m, dia: d, dow: new Date(PLANO_ANO, m, d).getDay() };
}
function diaDeHoje() {
  const t = new Date();
  if (t.getFullYear() < PLANO_ANO) return 1;
  if (t.getFullYear() > PLANO_ANO) return 365;
  let n = t.getDate(); for (let i = 0; i < t.getMonth(); i++) n += DIAS_MES[i];
  return n;
}
const estaNoAno = () => new Date().getFullYear() === PLANO_ANO;

/* ---------- Estado / armazenamento ---------- */
const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
             set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
let progresso = LS.get("bia.progresso", {});   // { "12": [timestamp, 1|0] }
let codigo = LS.get("bia.codigo", null);
let versao = LS.get("bia.versao", "NVIPT");
let fonte = LS.get("bia.fonte", 19);
let diaAtual = diaDeHoje();
const feito = d => !!(progresso[d] && progresso[d][1]);

function merge(a, b) {
  const r = { ...a };
  for (const k in b) if (!r[k] || b[k][0] > r[k][0]) r[k] = b[k];
  return r;
}

/* ---------- Sincronização (Supabase, opcional) ---------- */
const syncAtivo = () => !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);
async function sha256(t) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function rpc(fn, body) {
  const r = await fetch(CONFIG.SUPABASE_URL + "/rest/v1/rpc/" + fn, {
    method: "POST",
    headers: { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: "Bearer " + CONFIG.SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const txt = await r.text();
  return txt ? JSON.parse(txt) : null;
}
let saveTimer = null, syncando = false;
async function puxar(silencioso) {
  if (!syncAtivo() || !codigo) return;
  try {
    const remoto = await rpc("biblia_get", { p_hash: await sha256(codigo) });
    if (remoto && remoto.d) { progresso = merge(progresso, remoto.d); LS.set("bia.progresso", progresso); }
    await enviar();
    marcaSync(true); renderTudo();
    if (!silencioso) toast("Sincronizado ✓");
  } catch (e) { marcaSync(false); if (!silencioso) toast("Sem conexão com a sincronização"); }
}
async function enviar() {
  if (!syncAtivo() || !codigo) return;
  await rpc("biblia_save", { p_hash: await sha256(codigo), p_data: { d: progresso } });
}
function agendarEnvio() {
  if (!syncAtivo() || !codigo) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => { try { await enviar(); marcaSync(true); } catch { marcaSync(false); } }, 800);
}
function marcaSync(ok) {
  const b = $("#btnSync"), l = $("#syncLbl");
  const on = syncAtivo() && codigo;
  b.classList.toggle("ok", !!(on && ok));
  l.textContent = !syncAtivo() ? "Só neste aparelho" : !codigo ? "Sincronizar" : ok ? "Sincronizado" : "Offline";
}

/* ---------- Marcar ---------- */
function alternar(d, valor) {
  const novo = valor === undefined ? !feito(d) : valor;
  progresso[d] = [Date.now(), novo ? 1 : 0];
  LS.set("bia.progresso", progresso);
  agendarEnvio(); renderTudo();
}

/* ---------- Leitura ---------- */
const cache = new Map();
async function buscar(url) {
  if (cache.has(url)) return cache.get(url);
  let erro;
  for (let t = 0; t < 5; t++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json(); cache.set(url, j); return j;
    } catch (e) { erro = e; await new Promise(ok => setTimeout(ok, 1000 * (t + 1))); }
  }
  throw erro;
}
const nomesCache = {};
async function nomesLivros(v) {
  if (nomesCache[v]) return nomesCache[v];
  try { const l = await buscar(`https://bolls.life/get-books/${v}/`); const m = {}; l.forEach(b => m[b.bookid] = b.name); return (nomesCache[v] = m); }
  catch { return {}; }
}
function limpar(html) {
  const t = document.createElement("template"); t.innerHTML = html.replace(/<br\s*\/?>/gi, " ");
  t.content.querySelectorAll("sup,script,style").forEach(e => e.remove());
  return t.content.textContent.replace(/\s+/g, " ").trim();
}
let tokenLeitura = 0;
async function renderLeitura() {
  const d = diaAtual, dt = dataDoDia(d), [txt, segs] = PLANO[d - 1];
  $("#dayDate").textContent = `Dia ${d} · ${SEM_LONGO[dt.dow]}, ${dt.dia} de ${MESES[dt.mes].toLowerCase()}`;
  $("#dayRef").textContent = txt;
  $("#prevDay").disabled = d <= 1; $("#nextDay").disabled = d >= 365;
  $("#goToday").style.visibility = d === diaDeHoje() ? "hidden" : "visible";
  atualizaBotao();
  prepararPlayer(segs);
  prepararSobre(segs);
  const R = $("#reader"), tk = ++tokenLeitura;
  if (YVMAP[versao] && CONFIG.YVP_APP_KEY) {
    const ok = await renderYouVersion(R, segs, tk);
    if (ok || tk !== tokenLeitura) return;
  }
  if (EXTERNAS[versao]) return renderExterna(R, segs, tk);
  R.innerHTML = '<div class="msg">Carregando…</div>';
  try {
    const nomes = await nomesLivros(versao);
    const frag = document.createDocumentFragment();
    for (const [livro, a, b] of segs) {
      for (let c = a; c <= b; c++) {
        const vs = await buscar(`https://bolls.life/get-text/${versao}/${livro}/${c}/`);
        await new Promise(ok => setTimeout(ok, 150));
        if (tk !== tokenLeitura) return;
        const s = document.createElement("section");
        const h = document.createElement("h2"); h.textContent = `${nomes[livro] || LIVROS[livro - 1]} ${c}`; s.appendChild(h);
        if (!vs.length) { const p = document.createElement("p"); p.className = "msg"; p.textContent = "Este capítulo não existe nesta versão."; s.appendChild(p); }
        vs.forEach(v => {
          const p = document.createElement("p"); p.className = "v";
          const n = document.createElement("sup"); n.textContent = v.verse;
          p.append(n, limpar(v.text)); s.appendChild(p);
        });
        frag.appendChild(s);
      }
    }
    R.innerHTML = ""; R.appendChild(frag);
  } catch (e) {
    if (tk !== tokenLeitura) return;
    R.innerHTML = '<div class="msg">Não foi possível carregar o texto agora.<br>Verifique sua conexão ou escolha outra versão.<br><br><button class="ghost" id="retry">Tentar de novo</button></div>';
    $("#retry").onclick = renderLeitura;
  }
}
/* ---------- Sobre o livro ---------- */
const SB = { livros: [], i: 0 };
function prepararSobre(segs) {
  const mapa = new Map();
  segs.forEach(([l, a, b]) => { const r = mapa.get(l) || []; r.push(a === b ? `${a}` : `${a}–${b}`); mapa.set(l, r); });
  SB.livros = [...mapa].map(([l, caps]) => ({ l, caps: caps.join(", ") }));
  SB.i = 0;
  $("#sobre").classList.toggle("um", SB.livros.length === 1);
  $("#sobre").classList.toggle("fechado", !LS.get("bia.sobreAberto", true));
  renderSobre();
}
function renderSobre() {
  const box = $("#sobre"), it = SB.livros[SB.i];
  if (!it || typeof SOBRE === "undefined" || !SOBRE[it.l - 1]) { box.hidden = true; return; }
  const [autor, epoca, genero, tema, curiosidades] = SOBRE[it.l - 1];
  box.hidden = false;
  $("#sNome").textContent = LIVROS[it.l - 1];
  $("#sPos").textContent = SB.livros.length > 1 ? `Livro ${SB.i + 1} de ${SB.livros.length} · hoje: cap. ${it.caps}` : `Hoje: cap. ${it.caps}`;
  $("#sPrev").disabled = SB.i === 0; $("#sNext").disabled = SB.i === SB.livros.length - 1;
  const body = $("#sBody"); body.textContent = "";
  const dl = document.createElement("dl");
  [["Autor", autor], ["Época", epoca], ["Gênero", genero]].forEach(([k, v]) => {
    const dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = k; dd.textContent = v; dl.append(dt, dd);
  });
  const tm = document.createElement("p"); tm.className = "tema"; tm.textContent = tema;
  const h = document.createElement("h4"); h.textContent = "Curiosidades";
  const ul = document.createElement("ul");
  curiosidades.forEach(c => { const li = document.createElement("li"); li.textContent = c; ul.appendChild(li); });
  const h2 = document.createElement("h4"); h2.textContent = "Tema central";
  body.append(dl, h2, tm, h, ul);
  const dots = $("#sDots"); dots.textContent = "";
  SB.livros.forEach((_, k) => { const d = document.createElement("i"); if (k === SB.i) d.className = "on"; dots.appendChild(d); });
}
function iniciaEventosSobre() {
  $("#sPrev").onclick = () => { if (SB.i > 0) { SB.i--; renderSobre(); } };
  $("#sNext").onclick = () => { if (SB.i < SB.livros.length - 1) { SB.i++; renderSobre(); } };
  $("#sToggle").onclick = () => {
    const f = $("#sobre").classList.toggle("fechado");
    $("#sToggle").setAttribute("aria-expanded", String(!f)); LS.set("bia.sobreAberto", !f);
  };
  let x0 = null; const el = $("#sobre");
  el.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive: true });
  el.addEventListener("touchend", e => {
    if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 60) (dx < 0 ? $("#sNext") : $("#sPrev")).click();
  });
}

/* ---------- Áudio (YouVersion Platform) ---------- */
const langDaVersao = v => { for (const [g, l] of VERSOES) if (l.some(x => x[0] === v)) return g === "Português" ? "pt" : g === "English" ? "en" : "es"; return "pt"; };
const listasAudio = {};
async function achaAudio(v) {
  if (!CONFIG.YVP_APP_KEY || !YVMAP[v]) return null;
  const lang = langDaVersao(v);
  listasAudio[lang] = listasAudio[lang] || fetch(`https://api.youversion.com/v1/audio-bibles?language_ranges%5B%5D=${lang}`, { headers: { "X-YVP-App-Key": CONFIG.YVP_APP_KEY } })
    .then(r => r.ok ? r.json() : Promise.reject()).then(d => d.data).catch(() => { delete listasAudio[lang]; return []; });
  const l = await listasAudio[lang];
  const doVid = l.filter(b => (b.bible_ids || []).includes(YVMAP[v]));
  return doVid.find(b => b.coverage === "full" && !b.dramatized) || doVid.find(b => b.coverage === "full") || doVid[0] || null;
}
const P = { fila: [], i: 0, audio: null, gen: 0 };
async function prepararPlayer(segs) {
  const box = $("#player"), au = $("#pAudio"); P.gen++;
  au.pause(); au.removeAttribute("src"); $("#pBox").hidden = true; $("#pStart").hidden = false; box.hidden = true;
  const gen = P.gen, v = versao;
  const ab = await achaAudio(v);
  if (!ab || gen !== P.gen) return;
  P.audio = ab; P.fila = []; P.i = 0;
  const nomes = v === "NVIPT" ? {} : await nomesLivros(v);
  segs.forEach(([l, a, b]) => { for (let c = a; c <= b; c++) P.fila.push({ usfm: USFM[l - 1], c, nome: `${nomes[l] || LIVROS[l - 1]} ${c}` }); });
  $("#pAtrib").textContent = (ab.copyright || "").trim();
  box.hidden = false;
}
async function tocar(i) {
  if (i < 0 || i >= P.fila.length) return;
  const gen = P.gen; P.i = i;
  const it = P.fila[i], au = $("#pAudio");
  $("#pTitle").innerHTML = ""; $("#pTitle").append(it.nome, Object.assign(document.createElement("small"), { textContent: `Capítulo ${i + 1} de ${P.fila.length} da leitura de hoje` }));
  $("#pPrev").disabled = i === 0; $("#pNext").disabled = i === P.fila.length - 1;
  try {
    const r = await fetch(`https://api.youversion.com/v1/audio-bibles/${P.audio.id}/books/${it.usfm}/chapters/${it.c}`, { headers: { "X-YVP-App-Key": CONFIG.YVP_APP_KEY } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json(); if (gen !== P.gen) return;
    const src = (j.playback_sources.find(s => s.format === "mp3") || j.playback_sources[0]).url;
    au.src = src; au.playbackRate = +$("#pRate").value;
    await au.play();
  } catch (e) { if (gen === P.gen) toast("Não foi possível carregar este áudio"); }
}
function iniciaEventosPlayer() {
  const au = $("#pAudio");
  $("#pStart").onclick = () => { $("#pStart").hidden = true; $("#pBox").hidden = false; tocar(0); };
  $("#pPrev").onclick = () => tocar(P.i - 1);
  $("#pNext").onclick = () => tocar(P.i + 1);
  au.addEventListener("ended", () => { if (P.i < P.fila.length - 1) tocar(P.i + 1); });
  au.addEventListener("loadedmetadata", () => { au.playbackRate = +$("#pRate").value; });
  $("#pRate").onchange = () => { au.playbackRate = +$("#pRate").value; };
}

/* NVI (Português) via YouVersion Platform — API licenciada pela Biblica */
// versões servidas pela API licenciada do YouVersion Platform (id da Bíblia lá)
const YVMAP = { NVIPT: 129, NBV07: 1966, NIV: 111, AMP: 1588, BSB: 3034, NASB: 100, WEB: 206, NVI: 128, LBLA: 89 };
const USFM = "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(" ");
async function yv(path, html) {
  let erro;
  for (let t = 0; t < 4; t++) {
    try {
      const r = await fetch("https://api.youversion.com/v1" + path + (html ? "?format=html" : ""), { headers: { "X-YVP-App-Key": CONFIG.YVP_APP_KEY } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) { erro = e; await new Promise(ok => setTimeout(ok, 800 * (t + 1))); }
  }
  throw erro;
}
function yvEstilos() {
  [["bible", "https://cdn.youversion.com/platform/1/bible.css"],
   ["font", "https://api.youversion.com/v1/fonts/1/stylesheet?app_key=" + encodeURIComponent(CONFIG.YVP_APP_KEY)]].forEach(([k, href]) => {
    if (document.querySelector(`[data-yv-stylesheet="${k}"]`)) return;
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; l.dataset.yvStylesheet = k; document.head.append(l);
  });
}
async function renderYouVersion(R, segs, tk) {
  const vid = YVMAP[versao];
  try {
    yvEstilos();
    const nomes = versao === "NVIPT" ? {} : await nomesLivros(versao);
    const meta = await buscarYV("/bibles/" + vid);
    const atrib = (meta.copyright || "").trim() || (meta.promotional_content || "").trim();
    if (!atrib) throw new Error("sem atribuição");
    const frag = document.createDocumentFragment();
    for (const [livro, a, b] of segs) for (let c = a; c <= b; c++) {
      const j = await buscarYV(`/bibles/${vid}/passages/${USFM[livro - 1]}.${c}`, true);
      if (tk !== tokenLeitura) return true;
      const s = document.createElement("section");
      const h = document.createElement("h2"); h.textContent = `${nomes[livro] || LIVROS[livro - 1]} ${c}`; s.appendChild(h);
      const art = document.createElement("article"); art.setAttribute("data-yv-sdk", ""); art.setAttribute("data-slot", "yv-bible-renderer");
      art.innerHTML = j.content; s.appendChild(art); frag.appendChild(s);
      await new Promise(ok => setTimeout(ok, 150));
    }
    const p = document.createElement("p"); p.className = "atrib"; p.textContent = atrib; frag.appendChild(p);
    R.innerHTML = ""; R.appendChild(frag);
    return true;
  } catch (e) {
    return false;
  }
}
const cacheYV = new Map();
async function buscarYV(path, html) {
  const k = path + (html ? "#h" : ""); if (cacheYV.has(k)) return cacheYV.get(k);
  const j = await yv(path, html); cacheYV.set(k, j); return j;
}
async function renderExterna(R, segs, tk) {
  const nomes = versao === "NVIPT" ? {} : await nomesLivros(versao);
  if (tk !== tokenLeitura) return;
  const busca = segs.map(([l, a, b]) => {
    const n = nomes[l] || LIVROS[l - 1];
    return a === b ? `${n} ${a}` : `${n} ${a}-${b}`;
  }).join("; ");
  const url = `https://www.biblegateway.com/passage/?search=${encodeURIComponent(busca)}&version=${EXTERNAS[versao]}`;
  R.innerHTML = "";
  const box = document.createElement("div"); box.className = "msg";
  const p = document.createElement("p");
  p.textContent = "O texto desta versão não pode ser exibido aqui por restrição da editora (Biblica). A leitura de hoje abre no BibleGateway, em outra aba — depois volte para marcar o dia como lido.";
  const a = document.createElement("a"); a.className = "btn ext"; a.target = "_blank"; a.rel = "noopener"; a.href = url;
  a.textContent = `Ler ${busca} (${EXTERNAS[versao]})`;
  box.append(p, a); R.appendChild(box);
}
function atualizaBotao() {
  const b = $("#btnDone"), f = feito(diaAtual);
  b.classList.toggle("is", f);
  b.textContent = f ? "✓ Dia concluído — toque para desfazer" : "Marcar dia como lido";
}

/* ---------- Plano ---------- */
function renderPlano() {
  const hoje = diaDeHoje(), el = $("#plano"), abertos = new Set([...document.querySelectorAll("#plano details[open]")].map(x => x.dataset.m));
  if (!el.children.length) abertos.add(String(dataDoDia(hoje).mes));
  let html = "", n = 0;
  for (let m = 0; m < 12; m++) {
    let rows = "", ok = 0;
    for (let i = 1; i <= DIAS_MES[m]; i++) {
      n++; const f = feito(n), dw = new Date(PLANO_ANO, m, i).getDay();
      if (f) ok++;
      const cls = ["row", f ? "feito" : "", n === hoje && estaNoAno() ? "hoje" : "", estaNoAno() && n < hoje && !f ? "atraso" : ""].join(" ");
      rows += `<div class="${cls}" data-d="${n}"><span class="n">${pad(i)}</span><span class="w">${SEM[dw]}</span><span class="t">${PLANO[n - 1][0]}</span><button class="cb" data-cb="${n}" aria-label="Marcar dia ${n}"></button></div>`;
    }
    html += `<details class="mes" data-m="${m}" ${abertos.has(String(m)) ? "open" : ""}><summary>${MESES[m]}<span class="c">${ok}/${DIAS_MES[m]}</span></summary>${rows}</details>`;
  }
  el.innerHTML = html;
}

/* ---------- Progresso ---------- */
function renderStats() {
  let total = 0; for (let i = 1; i <= 365; i++) if (feito(i)) total++;
  const hoje = diaDeHoje(); let seq = 0, melhor = 0, cur = 0;
  for (let i = 1; i <= 365; i++) { if (feito(i)) { cur++; melhor = Math.max(melhor, cur); } else cur = 0; }
  let i = estaNoAno() ? hoje : 365; if (estaNoAno() && !feito(i)) i--;
  while (i >= 1 && feito(i)) { seq++; i--; }
  let atraso = 0; if (estaNoAno()) for (let j = 1; j < hoje; j++) if (!feito(j)) atraso++;
  const pct = Math.round(total / 365 * 100);
  let caps = 0; for (let j = 1; j <= 365; j++) if (feito(j)) PLANO[j - 1][1].forEach(s => caps += s[2] - s[1] + 1);
  let meses = "", n = 0;
  for (let m = 0; m < 12; m++) { let ok = 0; for (let k = 0; k < DIAS_MES[m]; k++) { n++; if (feito(n)) ok++; }
    meses += `<div class="mm"><span>${MESES[m]}</span><div class="bar"><i style="width:${ok / DIAS_MES[m] * 100}%"></i></div><span>${ok}/${DIAS_MES[m]}</span></div>`; }
  $("#stats").innerHTML = `
    <div class="big"><div class="pct">${pct}%</div><div class="bar"><i style="width:${pct}%"></i></div><small>${total} de 365 dias lidos · ${caps} de 1.189 capítulos</small></div>
    <div class="grid3"><div class="stat"><b>${seq}</b><span>dias seguidos</span></div><div class="stat"><b>${melhor}</b><span>melhor sequência</span></div><div class="stat"><b>${atraso}</b><span>dias em atraso</span></div></div>
    <div class="big">${meses}</div>`;
}

function renderTudo() { atualizaBotao(); renderPlano(); renderStats(); marcaSync(true); }

/* ---------- UI ---------- */
function toast(t) { const e = $("#toast"); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 2200); }
function irPara(tab) {
  document.querySelectorAll(".tabs [data-tab]").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
  document.querySelectorAll(".panel").forEach(p => p.classList.toggle("on", p.id === "tab-" + tab));
  document.body.classList.toggle("no-done", tab !== "hoje");
}
function modal(html) { $("#mBody").innerHTML = html; $("#modal").hidden = false; }
const fechar = () => $("#modal").hidden = true;
function gerarCodigo() {
  const al = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", a = crypto.getRandomValues(new Uint8Array(16));
  const s = [...a].map(x => al[x % al.length]).join("");
  return s.match(/.{4}/g).join("-");
}
function abrirSync() {
  if (!syncAtivo()) {
    modal(`<h3>Só neste aparelho</h3><p>Seu progresso está sendo salvo neste navegador. Para acompanhar no celular e no computador ao mesmo tempo, o administrador do site precisa ativar a sincronização (veja o README do projeto).</p><button class="btn sec" id="mOk">Entendi</button>`);
    $("#mOk").onclick = fechar; return;
  }
  if (codigo) {
    modal(`<h3>Seu código pessoal</h3><div class="code">${codigo}</div><p>Digite este código em outro aparelho (botão “Sincronizar”) para continuar de onde parou.</p><p class="warn">Guarde em local seguro: quem tiver o código acessa o seu progresso.</p>
      <button class="btn" id="mCopy">Copiar código</button><button class="btn sec" id="mNow">Sincronizar agora</button><button class="btn sec" id="mOut">Desconectar este aparelho</button>`);
    $("#mCopy").onclick = () => navigator.clipboard?.writeText(codigo).then(() => toast("Código copiado"));
    $("#mNow").onclick = () => { fechar(); puxar(false); };
    $("#mOut").onclick = () => { if (confirm("Desconectar? O progresso continua salvo neste aparelho, mas deixa de sincronizar.")) { codigo = null; LS.set("bia.codigo", null); fechar(); marcaSync(true); } };
  } else {
    modal(`<h3>Sincronizar aparelhos</h3><p>Seu progresso é individual. Crie um código pessoal e use o mesmo código no celular e no computador.</p>
      <button class="btn" id="mNew">Criar meu código</button><p style="text-align:center;margin-top:14px">— ou, se já tem um código —</p>
      <input id="mCode" placeholder="XXXX-XXXX-XXXX-XXXX" maxlength="19" autocomplete="off"><button class="btn sec" id="mUse">Usar este código</button>`);
    $("#mNew").onclick = async () => { codigo = gerarCodigo(); LS.set("bia.codigo", codigo); await puxar(true); abrirSync(); };
    $("#mUse").onclick = async () => {
      const c = $("#mCode").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (c.length !== 16) return toast("O código tem 16 letras/números");
      codigo = c.match(/.{4}/g).join("-"); LS.set("bia.codigo", codigo);
      await puxar(false); abrirSync();
    };
  }
}

function init() {
  // versões
  const sel = $("#version");
  sel.innerHTML = VERSOES.map(([g, l]) => `<optgroup label="${g}">${[...l].sort((a, b) => a[1].localeCompare(b[1], "pt", { sensitivity: "base" })).map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</optgroup>`).join("");
  if (![...sel.options].some(o => o.value === versao)) versao = "NVIPT";
  sel.value = versao;
  sel.onchange = () => { versao = sel.value; LS.set("bia.versao", versao); renderLeitura(); };
  document.documentElement.style.setProperty("--fs", fonte + "px");
  $("#fsm").onclick = () => { fonte = Math.max(14, fonte - 1); LS.set("bia.fonte", fonte); document.documentElement.style.setProperty("--fs", fonte + "px"); };
  $("#fsp").onclick = () => { fonte = Math.min(30, fonte + 1); LS.set("bia.fonte", fonte); document.documentElement.style.setProperty("--fs", fonte + "px"); };
  document.querySelectorAll(".tabs [data-tab]").forEach(b => b.onclick = () => irPara(b.dataset.tab));
  $("#prevDay").onclick = () => { diaAtual--; renderLeitura(); scrollTo(0, 0); };
  $("#nextDay").onclick = () => { diaAtual++; renderLeitura(); scrollTo(0, 0); };
  $("#goToday").onclick = () => { diaAtual = diaDeHoje(); renderLeitura(); };
  $("#btnDone").onclick = () => {
    const f = feito(diaAtual); alternar(diaAtual);
    if (!f) { toast("Dia concluído! 🎉"); if (diaAtual < 365 && diaAtual === diaDeHoje()) {} }
  };
  $("#plano").addEventListener("click", e => {
    const cb = e.target.closest("[data-cb]");
    if (cb) { e.stopPropagation(); alternar(+cb.dataset.cb); return; }
    const row = e.target.closest(".row");
    if (row) { diaAtual = +row.dataset.d; irPara("hoje"); renderLeitura(); scrollTo(0, 0); }
  });
  $("#btnSync").onclick = abrirSync;
  $("#mClose").onclick = fechar;
  $("#modal").onclick = e => { if (e.target.id === "modal") fechar(); };
  document.addEventListener("visibilitychange", () => { if (!document.hidden) puxar(true); });
  window.addEventListener("online", () => puxar(true));
  iniciaEventosPlayer();
  iniciaEventosSobre();
  renderTudo(); renderLeitura(); puxar(true);
}
init();
