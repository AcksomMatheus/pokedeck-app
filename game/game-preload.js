// PokeDeck — roda dentro de cada conta do Pokehunt (mundo isolado, como uma extensão).
// 1) Tempo pro próximo nível no HUD do treinador (o content.js da extensão).
// 2) Recorde de XP/h por local com o pokémon em campo (o recordes.js da extensão); os recordes ficam
//    no app, e cada conta tem os seus. Também avisa o app quando esta conta captura um shiny
//    e quando aparece ou é capturado um pokémon de tier alto (lido da conexão do jogo, só escutando).
// 3) Uma leitura a cada poucos segundos para o Início do app (nível, XP/h, local, tempo pro nível...).
// Só lê a tela e acrescenta etiquetas. O único clique é para voltar pro jogo quando a conexão cai
// ("Jogar grátis" → "Continuar"), e pode ser desligado em Ajustes.
const { ipcRenderer, webFrame } = require('electron');

(() => {
  'use strict';
  const host = location.hostname.replace(/^www\./, '');
  if (!/(^|\.)pokehunt\.com\.br$/.test(host) && !/^(localhost|127\.0\.0\.1)$/.test(host)) return;

  // ---------- 0) 🍃 Otimização ----------
  // Tem que rodar antes dos arquivos do jogo: ele lê as opções de imagem uma vez, ao abrir. São as mesmas opções da
  // janela Opções › Imagem do jogo (qualidade mínima tira a sombra, o clima, a luz do dia e as partículas). O que você
  // usava fica guardado e volta quando o modo é desligado.
  const OTIM_ANTES = 'pokedeck-otim-antes';
  const OTIM_PREFS = {
    'pokemu-pc-fraco': '1', 'pokemu-opt-quality': '0', 'pokemu-opt-fpsCap': '30', 'pokemu-opt-dayNight': '0', 'pokemu-opt-weather': '0',
    'pokemu-opt-huntWeather': '0', 'pokemu-opt-moveMarks': '0', 'pokemu-opt-stepFx': '0', 'pokemu-opt-shake': '0', 'pokemu-opt-ceremony': '0',
  };
  function otimPreferencias(ligado) {
    const guardado = localStorage.getItem(OTIM_ANTES);
    if (ligado) {
      if (guardado === null) localStorage.setItem(OTIM_ANTES, JSON.stringify(Object.fromEntries(Object.keys(OTIM_PREFS).map((k) => [k, localStorage.getItem(k)]))));
      for (const [k, v] of Object.entries(OTIM_PREFS)) localStorage.setItem(k, v);
    } else if (guardado !== null) {
      let antes = {}; try { antes = JSON.parse(guardado) || {}; } catch {}
      for (const k of Object.keys(OTIM_PREFS)) if (typeof antes[k] === 'string') localStorage.setItem(k, antes[k]); else localStorage.removeItem(k);
      localStorage.removeItem(OTIM_ANTES);
    }
  }
  const otimLigado = ipcRenderer.sendSync('game:otim') === true;
  try { otimPreferencias(otimLigado); } catch {}

  // ---------- 0b) Consumo: o ritmo da página ----------
  // Roda no mundo da página, antes do jogo. O app diz como a conta está (na tela ou não, 🔋, 🍃, muda) e aqui a página
  // gasta só o que precisa. Nada é mandado pro jogo, e a caçada continua igual no servidor.
  // - guia de iniciante escondido: 4 voltas por segundo em vez de uma por quadro;
  // - quadros: com um limite, os pedidos de desenho saem juntos num quadro só, e entre um e outro a página descansa;
  // - 🔋: o mapa, que ninguém vê, para de ser desenhado. De 2 em 2 s ele dá um passo num quadro de 64 x 64, pra soltar o
  //   que ficou na fila (é o jeito que o próprio jogo tem de rodar com a aba escondida);
  // - figuras guardadas: o jogo guarda até 256 MB de folhas abertas; na 🍃 são 64 MB e, sem mapa na tela, 24 MB. As que
  //   saíram são abertas de novo quando o mapa precisa;
  // - conta muda: o som do jogo fica em espera, e as músicas (uns 15 MB cada, abertas; a maior, 40) só são abertas quando o som volta.
  function leveGancho() {
    const MARCA = Symbol.for('pokedeck.leve');
    if (window[MARCA]) return;
    const r = { visivel: true, eco: false, otim: false, fps: 0, mudo: false };
    const leve = window[MARCA] = { r, tela: null, achar: null };

    // Quadros.
    const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
    const fila = new Map(); // id -> função
    let seq = 0, espera = null, pedido = 0, ultimo = 0;
    const passo = () => (r.eco ? 1000 : r.fps > 0 ? 1000 / r.fps : 0);
    // O limite de quadros do próprio jogo pularia quadros por cima do nosso (30 com 30 viravam 17): enquanto o nosso vale, o dele descansa.
    let limiteDoJogo = null; // { loop, fps }
    const acertarLimite = () => {
      const c = window[Symbol.for('pokedeck.mapa.cena')], loop = c && c.game && c.game.loop;
      if (limiteDoJogo && (limiteDoJogo.loop !== loop || !passo() || r.eco)) {
        const { loop: l, fps } = limiteDoJogo; limiteDoJogo = null;
        try { if (l.fpsLimit === 0) l.setFPSLimit(fps); } catch {}
      }
      if (!passo() || r.eco || !loop || typeof loop.setFPSLimit !== 'function' || !(loop.fpsLimit >= r.fps)) return;
      try { const fps = loop.fpsLimit; loop.setFPSLimit(0); limiteDoJogo = { loop, fps }; } catch {}
    };
    setInterval(() => { if (passo()) acertarLimite(); }, 2000); // o mapa pode abrir (ou reabrir) depois
    const rodar = (ts) => {
      pedido = 0; ultimo = performance.now();
      const agora = [...fila.values()]; fila.clear();
      for (const cb of agora) { try { cb(ts); } catch (e) { setTimeout(() => { throw e; }); } }
    };
    const marcar = () => {
      if (espera !== null || pedido || !fila.size) return;
      const falta = passo() - (performance.now() - ultimo) - 6; // 6 ms antes, pra cair no quadro certo do monitor
      if (falta <= 0) pedido = raf(rodar);
      else espera = setTimeout(() => { espera = null; pedido = raf(rodar); }, falta);
    };
    // O guia de iniciante do jogo roda a cada quadro pra todo mundo, mesmo escondido, e em cada volta procura botões na
    // página inteira. Escondido, ele passa a olhar 4 vezes por segundo; quando aparece, volta ao ritmo dele.
    const GUIA_MS = 250, GUIA_VISTO_MS = 60000;
    const doGuia = new WeakMap(), guiaEsperando = new Map(); // função -> é do guia? | id -> espera
    let guiaVisto = -Infinity;
    const guiaQuieto = (cb) => {
      if (typeof cb !== 'function') return false;
      let sim = doGuia.get(cb);
      if (sim === undefined) { sim = Function.prototype.toString.call(cb).includes('tutorial-hint-mode'); doGuia.set(cb, sim); }
      if (!sim) return false;
      const el = document.querySelector('body > .tutorial-guide');
      if (!el || !el.hidden) guiaVisto = performance.now();
      return performance.now() - guiaVisto > GUIA_VISTO_MS;
    };
    window.requestAnimationFrame = function (cb) {
      if (guiaQuieto(cb)) {
        const id = --seq;
        guiaEsperando.set(id, setTimeout(() => { guiaEsperando.delete(id); fila.set(id, cb); marcar(); }, GUIA_MS));
        return id;
      }
      if (!passo() && !fila.size) return raf(cb);
      const id = --seq; // ids negativos: não se confundem com os do navegador
      fila.set(id, cb); marcar();
      return id;
    };
    window.cancelAnimationFrame = function (id) { if (id < 0) { fila.delete(id); clearTimeout(guiaEsperando.get(id)); guiaEsperando.delete(id); } else caf(id); };

    // Acha uma peça do jogo nos arquivos que ele já carregou. Todos os pedidos usam a mesma leitura: cada arquivo tem até
    // 2,5 MB, e ler tudo uma vez por função enchia a memória ao abrir. `tem` olha o texto; `pega` recebe o módulo e
    // devolve true quando achou.
    const dorme = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const pedidos = new Set();
    let procurando = false;
    const procurar = async () => {
      if (procurando) return;
      procurando = true;
      while (pedidos.size) {
        const urls = [...new Set(performance.getEntriesByType('resource').map((x) => x.name).filter((u) => u.startsWith(location.origin) && /\.js(\?|$)/.test(u)))];
        for (const u of urls) {
          const quem = [...pedidos].filter((p) => !p.lidos.has(u));
          if (!quem.length) continue;
          let txt = ''; try { txt = await (await fetch(u, { cache: 'force-cache' })).text(); } catch { continue; }
          for (const p of quem) {
            if (!p.tem(txt)) { p.lidos.add(u); continue; }
            try { const achou = p.pega(await import(u)); p.lidos.add(u); if (achou) pedidos.delete(p); } catch {}
          }
        }
        for (const p of pedidos) if (Date.now() - p.desde > 10 * 60000) pedidos.delete(p); // o jogo mudou por dentro: desiste
        if (pedidos.size) await dorme(5000);
      }
      procurando = false;
    };
    leve.achar = (tem, pega) => { pedidos.add({ tem, pega, lidos: new Set(), desde: Date.now() }); setTimeout(procurar, 50); };

    // Figuras guardadas.
    const FOLHA = 384 * 384 * 4, MB = 1024 * 1024, guardas = new Set();
    const limite = () => (r.eco || !r.visivel ? 24 * MB : r.otim ? 64 * MB : Infinity);
    const podar = (g) => {
      if (!(g.cache instanceof Map)) return;
      const max = limite();
      for (const k of g.cache.keys()) { if (!(g.cacheBytes > max)) break; g.cache.delete(k); g.cacheBytes -= FOLHA; }
    };
    leve.achar((t) => t.includes('evictOverBudget(){'), (mod) => {
      for (const v of Object.values(mod)) {
        const p = typeof v === 'function' && v.prototype;
        if (!p || typeof p.evictOverBudget !== 'function') continue;
        const podarDoJogo = p.evictOverBudget, pegar = p.getSheetBitmap;
        p.evictOverBudget = function () { podarDoJogo.call(this); guardas.add(this); podar(this); };
        if (typeof pegar === 'function') p.getSheetBitmap = function () { guardas.add(this); return pegar.apply(this, arguments); };
        return true;
      }
      return false;
    });

    // Som.
    const sons = new Set(), Original = window.AudioContext;
    const vivos = () => { const l = []; for (const w of sons) { const c = w.deref(); if (c && c.state !== 'closed') l.push(c); else sons.delete(w); } return l; };
    let aoVoltar = []; // o que ficou esperando o som voltar
    if (Original) {
      const { suspend, resume, decodeAudioData } = Original.prototype;
      leve.som = (mudo) => {
        if (mudo) { for (const c of vivos()) if (c.state === 'running') { c.__pdParado = true; suspend.call(c).catch(() => {}); } return; }
        for (const c of vivos()) if (c.__pdParado) { c.__pdParado = false; resume.call(c).catch(() => {}); }
        const l = aoVoltar; aoVoltar = [];
        for (const f of l) f();
      };
      window.AudioContext = class AudioContext extends Original {
        constructor(...a) { super(...a); sons.add(new WeakRef(this)); if (r.mudo) { this.__pdParado = true; suspend.call(this).catch(() => {}); } }
        // Sem som, "continuar" fica esperando, como o navegador já faz antes do primeiro clique na página.
        resume() { if (!r.mudo) return resume.call(this); this.__pdParado = true; return new Promise((ok, erro) => aoVoltar.push(() => resume.call(this).then(ok, erro))); }
        decodeAudioData(dados, ok, erro) {
          if (!r.mudo) return decodeAudioData.call(this, dados, ok, erro);
          return new Promise((sim, nao) => aoVoltar.push(() => decodeAudioData.call(this, dados, ok, erro).then(sim, nao)));
        }
      };
    }

    // 🔋: o mapa parado.
    const PEQUENO = 64;
    let jogo = null, relogio = null;
    const cenaAgora = () => window[Symbol.for('pokedeck.mapa.cena')];
    const soltar = (c) => { // o que o jogo guarda pra desenhar mais depressa e refaz sozinho
      for (const [mapa, soma] of [['sheetPixels$', 'sheetPixelBytes'], ['cellPixels$', 'cellPixelBytes']]) if (c[mapa] instanceof Map && typeof c[soma] === 'number') { c[mapa].clear(); c[soma] = 0; }
      if (c.parkedChunks instanceof Map && typeof c.releaseChunk === 'function') for (const [k, x] of [...c.parkedChunks]) { c.parkedChunks.delete(k); c.releaseChunk(k, x); }
    };
    const pararMapa = () => {
      const c = cenaAgora(), g = c && c.game;
      if (!g || !g.loop || !g.scale || typeof g.loop.sleep !== 'function' || typeof g.loop.tick !== 'function') return;
      try {
        if (jogo !== g) { jogo = g; leve.tela = null; try { soltar(c); } catch {} }
        c.rendering = false;
        if (g.loop.running) g.loop.sleep();
        if (g.scale.width > PEQUENO) { leve.tela = { width: g.scale.width, height: g.scale.height }; g.scale.resize(PEQUENO, PEQUENO); }
        g.loop.tick();
      } catch {}
    };
    const voltarMapa = () => {
      const c = cenaAgora(), g = jogo, tela = leve.tela;
      jogo = null; leve.tela = null;
      if (!g || !g.loop) return;
      try { if (tela && g.scale.width <= PEQUENO) g.scale.resize(tela.width, tela.height); } catch {}
      window.dispatchEvent(new Event('pokehunt-mapa-celular')); // o jogo confere o tamanho e o zoom de agora
      try {
        const p = window[Symbol.for('pokedeck.paradas')];
        if (c && p && p.segura) p.cenas.add(c); // no meio de um print do álbum
        else if (c) { c.rendering = true; if (c.isCanvasBackingWiped && c.isCanvasBackingWiped()) c.recoverBakedTextures(); }
      } catch {}
      try { g.loop.wake(true); } catch {}
    };

    document.addEventListener('pokedeck:ritmo', (e) => {
      let n; try { n = JSON.parse(e.detail); } catch { return; }
      const antes = { ...r };
      Object.assign(r, { visivel: n.visivel !== false, eco: !!n.eco, otim: !!n.otim, fps: Number(n.fps) || 0, mudo: !!n.mudo });
      acertarLimite();
      if (r.eco !== antes.eco) {
        clearInterval(relogio);
        if (r.eco) { pararMapa(); relogio = setInterval(pararMapa, 2000); } else voltarMapa();
      }
      if (espera !== null) { clearTimeout(espera); espera = null; }
      marcar(); // ritmo novo: quem estava na fila sai na hora certa dele
      if (r.mudo !== antes.mudo && leve.som) leve.som(r.mudo);
      for (const g of guardas) podar(g);
    });
  }
  webFrame.executeJavaScript('(' + leveGancho.toString() + ')()').catch(() => {});
  // O que o app disse por último. `visivel`: a conta está sendo desenhada numa janela aberta.
  let ritmo = { visivel: true, eco: false };
  const aoMudarRitmo = [];
  ipcRenderer.on('deck:ritmo', (_e, r) => {
    ritmo = r;
    document.dispatchEvent(new CustomEvent('pokedeck:ritmo', { detail: JSON.stringify(r) }));
    for (const f of aoMudarRitmo) { try { f(); } catch {} }
  });

  // ---------- Utilitários ----------
  const fmtNum = (n) => Math.round(n).toLocaleString('pt-BR');
  const isVisible = (el) => el && el.getClientRects().length > 0;
  const chave = (nome) => (nome || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  function parseFull(text) {
    const digits = (text || '').replace(/\D/g, '');
    return digits ? Number(digits) : null;
  }
  // "850", "12,3 mil", "1,2 mi", "12.3K"
  function parseCompact(text) {
    const m = (text || '').replace(/ /g, ' ').match(/([\d.,]+)\s*([a-zA-Z]+)?/);
    if (!m) return null;
    const suffix = (m[2] || '').toLowerCase();
    const mult = { mil: 1e3, k: 1e3, mi: 1e6, m: 1e6, mn: 1e6, bi: 1e9, b: 1e9, bn: 1e9 }[suffix];
    if (mult) { const n = parseFloat(m[1].replace(',', '.')); return Number.isFinite(n) ? n * mult : null; }
    const digits = m[1].replace(/\D/g, '');
    return digits ? Number(digits) : null;
  }
  function fmtDuration(ms) {
    if (!Number.isFinite(ms) || ms < 0) return '?';
    const totalMin = Math.ceil(ms / 60000);
    if (totalMin < 1) return '< 1 min';
    const d = Math.floor(totalMin / 1440), h = Math.floor((totalMin % 1440) / 60), min = totalMin % 60;
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${String(min).padStart(2, '0')}min`;
    return `${min} min`;
  }
  function fmtShort(ms) {
    if (!Number.isFinite(ms) || ms < 0) return '?';
    const totalMin = Math.ceil(ms / 60000);
    if (totalMin < 1) return '<1m';
    const d = Math.floor(totalMin / 1440), h = Math.floor((totalMin % 1440) / 60), min = totalMin % 60;
    if (d > 0) return `${d}d${h}h`;
    if (h > 0) return `${h}h${String(min).padStart(2, '0')}`;
    return `${min}m`;
  }
  function fmtClock(ms) {
    const at = new Date(Date.now() + ms);
    const sameDay = at.toDateString() === new Date().toDateString();
    const hm = at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return sameDay ? hm : `${at.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hm}`;
  }
  const fmtData = (t) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  // ---------- Leitura da tela do jogo ----------
  // Perguntar o que está à mostra obriga a página a refazer as medidas, então a barrinha achada vale por 5 s (e, com a
  // conta fora da tela, enquanto ela existir).
  let chipAchado = null, chipEm = 0;
  function findChip() {
    if (chipAchado && chipAchado.isConnected && (!ritmo.visivel || Date.now() - chipEm < 5000)) return chipAchado;
    const chips = [...document.querySelectorAll('.pm-chip-xp')];
    chipEm = Date.now();
    return (chipAchado = (chips.length > 1 && chips.find(isVisible)) || chips[0] || null);
  }
  function lerSessao() {
    const run = document.querySelector('.pm-run');
    const stat = run && run.querySelector('.pm-stat.xp');
    const valor = stat && stat.querySelector('b');
    if (!valor || valor.querySelector('.pm-wait')) return null;
    const xph = parseCompact(valor.textContent);
    if (!xph) return null;
    const minutos = parseInt((run.querySelector('.pm-run-time') || {}).textContent?.replace(/\D/g, '') || '', 10);
    return { xph, minutos: Number.isFinite(minutos) ? minutos : null, rotulo: ((stat.querySelector('small') || {}).textContent || 'XP/h').trim() };
  }
  // <span> = caçando nesse local; <b> = saindo/trocando de caçada
  function localAtual() {
    const now = document.querySelector('.pm-now .pm-now-line');
    if (now) {
      const span = now.querySelector(':scope > span');
      if (span && span.textContent.trim()) return span.textContent.trim();
      if (now.querySelector(':scope > b')) return null;
    }
    const lista = document.querySelector('.poke-hunts:not([hidden])');
    const card = lista && lista.querySelector('.ph-card.here:not(.city) .ph-pick strong');
    return card && card.textContent.trim() ? card.textContent.trim() : null;
  }
  function pokemonEmCampo() {
    const head = document.querySelector('.poke-field-head');
    const nomeEl = head && head.querySelector('strong');
    if (!nomeEl) return null;
    const nome = [...nomeEl.childNodes].filter((n) => !(n.nodeType === 1 && n.classList.contains('poke-shiny'))).map((n) => n.textContent).join('').trim();
    if (!nome) return null;
    const art = document.querySelector('.poke-field-art');
    return {
      nome,
      nivel: ((head.querySelector(':scope > span') || {}).textContent || '').trim(),
      shiny: !!nomeEl.querySelector('.poke-shiny'),
      img: art ? new URL(art.getAttribute('src') || '', location.href).href : '',
    };
  }
  function lerTreinador(chip) {
    const box = chip && (chip.closest('.header-character') || chip.closest('.header-character-id'));
    const nomeEl = (box || document).querySelector('.header-character-name');
    const nick = nomeEl ? nomeEl.textContent.trim().replace(/\s+/g, ' ') : null;
    // O nível do treinador fica no <em> do lado da vocação ("Sem vocação <em>3</em>").
    const em = (box || document).querySelector('.header-character-vocation em');
    const txt = box ? box.textContent.replace(/\s+/g, ' ') : '';
    const m = (em && em.textContent.match(/(\d+)/)) || txt.match(/n[ií]vel\s*(\d+)/i) || txt.match(/\b(?:lv|lvl)\.?\s*(\d+)/i);
    const retrato = box && box.querySelector('img');
    return { nick, nivel: m ? Number(m[1]) : null, retrato: retrato ? retrato.src : '' };
  }
  // A skin em uso: o jogo desenha o rosto dela no botão do topo a partir da figura inteira. Aqui só se anota o
  // endereço dessa figura na hora do desenho; não pede nada ao jogo nem ao servidor.
  function skinGancho() {
    const MARCA = Symbol.for('pokedeck.skin.gancho');
    if (window[MARCA]) return;
    window[MARCA] = true;
    const proto = CanvasRenderingContext2D.prototype, desenhar = proto.drawImage;
    proto.drawImage = function (img) {
      if (this.canvas.className === 'pm-bust' && img instanceof HTMLImageElement) this.canvas.dataset.pokedeckSkin = img.src;
      return desenhar.apply(this, arguments);
    };
  }
  webFrame.executeJavaScript('(' + skinGancho.toString() + ')()').catch(() => {});
  function lerSkin() {
    const c = document.querySelector('#header-portrait canvas.pm-bust'), selo = document.querySelector('.header-character .pm-founder-tag');
    const n = selo && selo.textContent.match(/#\s*(\w{1,8})/);
    return { skin: (c && c.dataset.pokedeckSkin) || '', fundador: n ? { numero: n[1], faixa: ['ex', 'legend', 'gold', 'silver'].find((f) => selo.classList.contains(f)) || 'bronze' } : null };
  }

  // O tipo do dia, como o jogo mostra na tela ("+25% de XP, só pro pokémon"). Só aparece com time e treinador nível 8.
  function lerTipoDia() {
    const e = document.querySelector('.pm-daytype:not(.pm-gift30)'), selo = e && e.querySelector('.poke-type');
    const t = selo && /\bt-([a-z]+)/.exec(selo.className), n = e && /(\d+)\s*%/.exec(e.textContent);
    return t && n ? { tipo: t[1], pct: Number(n[1]) } : null;
  }

  // ---------- 1) Tempo pro próximo nível ----------
  const WINDOW_MS = 15 * 60 * 1000, MIN_SPAN_MS = 60 * 1000, STORE_KEY = 'pokedeck-eta-samples';
  let samples = (() => { try { const s = JSON.parse(sessionStorage.getItem(STORE_KEY) || '[]'); return Array.isArray(s) ? s.filter((x) => Date.now() - x.t < WINDOW_MS) : []; } catch { return []; } })();
  let badge = null, guardadoEm = 0, medidoEm = 0;
  const guardarAmostras = () => { guardadoEm = Date.now(); try { sessionStorage.setItem(STORE_KEY, JSON.stringify(samples)); } catch {} };
  window.addEventListener('pagehide', guardarAmostras);
  const eta = { faltam: null, medido: null, painel: null, ms: null, aprox: false };

  function record(left) {
    const now = Date.now();
    const last = samples[samples.length - 1];
    if (last && left > last.left) samples = []; // subiu de nível: recomeça
    const prev = samples[samples.length - 1];
    if (!prev || prev.left !== left || now - prev.t > 10000) samples.push({ t: now, left });
    samples = samples.filter((s) => now - s.t < WINDOW_MS);
    if (samples.length > 400) samples.splice(1, samples.length - 400);
    if (now - guardadoEm > 15000) guardarAmostras();
  }
  function measuredRate() {
    if (samples.length < 2) return null;
    const first = samples[0], last = samples[samples.length - 1];
    const span = last.t - first.t, gained = first.left - last.left;
    if (span < MIN_SPAN_MS || gained <= 0) return null;
    return { perHour: (gained / span) * 3600000, spanMin: Math.round(span / 60000) };
  }
  function ensureBadge(chip) {
    if (!badge) { badge = document.createElement('span'); badge.className = 'phx-eta'; }
    // O lugar dela é medido de novo a cada 5 s, ou na hora se o jogo redesenhou a barra. Fora da tela, nem isso.
    if (badge.isConnected && (!ritmo.visivel || Date.now() - medidoEm < 5000)) return badge;
    medidoEm = Date.now();
    const hostEl = chip.closest('.header-character') || chip.closest('.header-character-id');
    const name = hostEl && hostEl.querySelector('.header-character-name');
    if (hostEl && name && isVisible(name)) {
      hostEl.classList.add('phx-host');
      badge.classList.add('phx-hud');
      if (badge.parentElement !== hostEl) hostEl.appendChild(badge);
      const hostBox = hostEl.getBoundingClientRect(), nameBox = name.getBoundingClientRect();
      const column = chip.closest('.header-character-id') || chip.parentElement;
      let rightEdge = chip.getBoundingClientRect().right;
      for (const child of column.querySelectorAll('*')) {
        if (child === badge || badge.contains(child) || !isVisible(child)) continue;
        rightEdge = Math.max(rightEdge, child.getBoundingClientRect().right);
      }
      badge.style.top = `${Math.round(nameBox.top - hostBox.top)}px`;
      badge.style.height = `${Math.round(nameBox.height)}px`;
      badge.style.right = `${Math.max(0, Math.round(hostBox.right - rightEdge))}px`;
      const room = rightEdge - nameBox.left - badge.offsetWidth - 8;
      name.style.maxWidth = room > 40 ? `${Math.floor(room)}px` : '';
    } else {
      badge.classList.remove('phx-hud');
      badge.style.top = badge.style.height = badge.style.right = '';
      if (chip.nextElementSibling !== badge) chip.insertAdjacentElement('afterend', badge);
    }
    return badge;
  }
  function tickEta() {
    const chip = findChip();
    if (!chip) { if (badge) badge.remove(); eta.faltam = null; return; }
    const left = parseFull(chip.getAttribute('title'));
    if (left === null) return;
    record(left);
    const sessao = lerSessao(), measured = measuredRate(), el = ensureBadge(chip);
    eta.faltam = left; eta.medido = measured ? measured.perHour : null; eta.painel = sessao ? sessao.xph : null;
    const lines = [`Faltam ${fmtNum(left)} XP para o próximo nível do treinador.`];
    lines.push(measured ? `Ritmo medido: ${fmtNum(measured.perHour)} XP/h (últimos ${measured.spanMin} min).` : 'Ritmo medido: ainda medindo (precisa de ~1 min de XP entrando).');
    if (sessao) lines.push(`Painel da sessão: ${sessao.rotulo} ${fmtNum(sessao.xph)}.`);
    const rate = measured ? measured.perHour : sessao ? sessao.xph : null;
    eta.aprox = !measured && !!sessao;
    if (left === 0) { el.textContent = '⏱0m'; el.classList.remove('phx-wait'); eta.ms = 0; }
    else if (rate) {
      const ms = (left / rate) * 3600000;
      eta.ms = ms;
      el.textContent = `⏱${eta.aprox ? '~' : ''}${el.classList.contains('phx-hud') ? fmtShort(ms) : fmtDuration(ms)}`;
      el.classList.remove('phx-wait');
      lines.push(`Faltam ${fmtDuration(ms)}: próximo nível por volta de ${fmtClock(ms)}.`);
      if (eta.aprox) lines.push('(~ = estimativa pelo XP/h do painel até a medição ficar pronta)');
    } else { el.textContent = '⏱…'; el.classList.add('phx-wait'); eta.ms = null; }
    el.title = lines.join('\n');
  }

  // ---------- 2) Recordes de XP/h por local ----------
  // O recorde é a MÉDIA de XP/h numa hora inteira com o mesmo pokémon em campo, no mesmo local: o XP que o treinador
  // ganhou de verdade (o "faltam N XP" da barrinha) nos últimos 60 min. Trocou de local ou de pokémon, ou ficou mais
  // de 2 min sem leitura, a hora começa de novo. Fica salvo só o pokémon com a maior média em cada local.
  const JANELA_MS = 60 * 60000;
  let trilha = null; // { local, poke, amostras: [[quando, xpAcumulado]], acum, ultFaltam, ultEm }
  let recordes = {}, carregado = false;
  // Hora medida antes da 0.56 do jogo (26/12/2026, 12h03 de Brasília), que refez o XP das caçadas: não serve de comparação.
  const XP_NOVO_MS = Date.UTC(2026, 11, 26, 15, 3); // o mesmo do main.js
  const antigo = (r) => !(r.quando - (r.minutos | 0) * 60000 >= XP_NOVO_MS);
  ipcRenderer.invoke('game:recordes').then((r) => { recordes = r || {}; carregado = true; }).catch(() => { carregado = true; });
  ipcRenderer.on('deck:recordes', (_e, r) => { recordes = r || {}; });

  function registrar() {
    const local = localAtual(), poke = pokemonEmCampo(), faltam = eta.faltam, agora = Date.now();
    if (!local || !poke || !Number.isFinite(faltam)) return;
    const pk = `${poke.shiny ? 1 : 0}|${poke.nome}`;
    if (!trilha || trilha.local !== local || trilha.poke !== pk || agora - trilha.ultEm > 120000) {
      trilha = { local, poke: pk, amostras: [[agora, 0]], acum: 0, ultFaltam: faltam, ultEm: agora };
      return;
    }
    const d = trilha.ultFaltam - faltam;
    if (d > 0) trilha.acum += d; // subiu de nível: o "faltam" pula pra cima e só esse pedacinho não conta
    trilha.ultFaltam = faltam; trilha.ultEm = agora;
    const am = trilha.amostras;
    if (agora - am[am.length - 1][0] >= 30000) am.push([agora, trilha.acum]);
    while (am.length > 2 && agora - am[1][0] >= JANELA_MS) am.shift();
    const dt = agora - am[0][0];
    if (dt < JANELA_MS) return; // ainda não fechou 1 hora com esse pokémon aqui
    const xph = Math.round((trilha.acum - am[0][1]) / (dt / 3600000));
    if (!(xph > 0)) return;
    const k = chave(local), atual = recordes[k];
    const r = { metodo: '1h', chave: k, local, xph, rotulo: 'XP/h', minutos: Math.round(dt / 60000), pokemon: poke.nome, nivel: poke.nivel || '', shiny: !!poke.shiny, img: poke.img || '', quando: agora };
    if (atual && atual.metodo === '1h' && (antigo(r) === antigo(atual) ? atual.xph >= xph : antigo(r))) return;
    recordes[k] = r; // já vale aqui; o app confirma e manda a todas as contas
    ipcRenderer.send('game:recorde', r);
  }
  const textoRecorde = (r) => `${fmtNum(r.xph)} XP/h · ${r.shiny ? '✦' : ''}${r.pokemon}${r.nivel ? ' ' + r.nivel : ''}`;
  const dicaRecorde = (r) => [
    `Seu recorde em ${r.local}: média de ${fmtNum(r.xph)} XP/h numa hora inteira`,
    `Pokémon em campo: ${r.shiny ? '✦ ' : ''}${r.pokemon}${r.nivel ? ' ' + r.nivel : ''}`,
    `Medido de ${r.minutos} min caçando com ele, em ${fmtData(r.quando)}${r.conta ? ` (${r.conta})` : ''}`,
    ...(antigo(r) ? ['Foi antes da 0.56, que mudou o XP das caçadas. Cace 1 hora aqui e o novo entra no lugar.'] : []),
  ].join('\n');
  const sig = (r) => `${r.xph}|${r.pokemon}|${r.nivel}|${antigo(r)}`;
  function montarSelo(r, classe) {
    const el = document.createElement('span');
    el.className = `phx-rec ${classe}${antigo(r) ? ' antigo' : ''}`;
    el.title = dicaRecorde(r);
    if (r.img) { const img = document.createElement('img'); img.src = r.img; img.alt = ''; el.appendChild(img); }
    const txt = document.createElement('span');
    txt.textContent = `🏆 ${antigo(r) ? 'Antes da 0.56: ' : ''}${textoRecorde(r)}`;
    el.appendChild(txt);
    el.dataset.sig = sig(r);
    return el;
  }
  function mostrarNosCartoes() {
    for (const card of document.querySelectorAll('.poke-hunts .ph-card[data-id]:not(.city)')) {
      const nome = (card.querySelector('.ph-pick strong') || {}).textContent;
      const r = recordes[chave(nome)], velho = card.querySelector('.phx-rec');
      if (!r) { if (velho) velho.remove(); continue; }
      if (velho && velho.dataset.sig === sig(r)) continue;
      if (velho) velho.remove();
      const selo = montarSelo(r, 'phx-rec-card'), go = card.querySelector('.ph-go');
      if (go) card.insertBefore(selo, go); else card.appendChild(selo);
    }
  }
  function mostrarNaSessao() {
    const run = document.querySelector('.pm-run:not([hidden])');
    if (!run) return;
    const local = localAtual(), r = local ? recordes[chave(local)] : null;
    let linha = run.querySelector('.phx-rec-run');
    if (!r) { if (linha) linha.remove(); return; }
    if (linha && linha.dataset.sig === sig(r) && linha.parentElement === run) return;
    if (linha) linha.remove();
    run.appendChild(montarSelo(r, 'phx-rec-run'));
  }

  // ---------- 2a') Números a mais no "Esta Sessão" ----------
  // Embaixo do painel: Raw XP/h (o XP antes do bônus de novato e dos boosts) e, por hora, abates, arremessos,
  // capturas e gasto. Os por hora saem dos próprios números do painel (contagem ÷ minutos da sessão); o gasto vem da
  // dica do Lucro/h ("Gasto: N/h"). O Raw vem da mensagem hunt-analyzer-update da conexão do jogo (o mesmo número
  // da janela Hunt Analyzer); se o jogo não mandar, a linha some. Os ícones são os do próprio painel.
  const fmtCurto = (n) => new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  let analisador = null; // { raw, ms, em }
  document.addEventListener('pokedeck:analisador', (e) => {
    try { const d = JSON.parse(e.detail); if (Number.isFinite(d.raw) && d.ms > 0) analisador = { raw: d.raw, ms: d.ms, em: Date.now() }; } catch {}
  });
  function minutosDaSessao(run) {
    const t = ((run.querySelector('.pm-run-time') || {}).textContent || '').toLowerCase();
    const h = t.match(/(\d+)\s*h/), m = t.match(/(\d+)\s*min/);
    if (!h && !m) return null;
    return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
  }
  function contagem(run, tipo) {
    const b = run.querySelector(`.pm-stat.${tipo} b`);
    if (!b || b.querySelector('.pm-wait')) return null;
    return parseCompact(b.textContent.split('·')[0]);
  }
  const iconeDe = (run, tipo) => { const i = run.querySelector(`.pm-stat.${tipo} img`); return i ? i.getAttribute('src') : ''; };
  function mostrarExtras() {
    const run = document.querySelector('.pm-run:not([hidden])');
    if (!run) return;
    const min = minutosDaSessao(run);
    const porHora = (n) => (n === null || !min ? null : n * 60 / min);
    const gold = run.querySelector('.pm-stat.gold');
    const gm = ((gold && gold.getAttribute('title')) || '').match(/(?:Gasto|Spent):\s*([^/]+)\/h/i);
    const gasto = gm ? parseCompact(gm[1]) : null;
    const raw = analisador && Date.now() - analisador.em < 3 * 60000 ? analisador.raw * 36e5 / analisador.ms : null;
    const itens = [
      { k: 'kills', rot: 'Abates', v: porHora(contagem(run, 'kills')), aprox: true },
      { k: 'throws', rot: 'Arremessos', v: porHora(contagem(run, 'throws')), aprox: true },
      { k: 'dex', rot: 'Capturas', v: porHora(contagem(run, 'dex')), aprox: true },
      { k: 'gold', rot: 'Gasto/h', v: gasto, aprox: false },
    ];
    const sigAtual = JSON.stringify([raw === null ? null : Math.round(raw / 100), itens.map((i) => (i.v === null ? null : Math.round(i.v))), itens.map((i) => iconeDe(run, i.k)), iconeDe(run, 'xp')]);
    let el = run.querySelector('.phx-extra');
    if (el && el.dataset.sig === sigAtual) { if (run.lastElementChild !== el) run.appendChild(el); return; }
    if (!el) { el = document.createElement('div'); el.className = 'phx-extra'; }
    el.dataset.sig = sigAtual;
    el.textContent = '';
    const icone = (src) => { const i = document.createElement('img'); i.alt = ''; if (src) i.src = src; else i.hidden = true; return i; };
    if (raw !== null) {
      const linha = document.createElement('div');
      linha.className = 'phx-extra-raw';
      linha.title = 'Raw XP/h: o XP por hora antes do bônus de novato e dos boosts (o mesmo do Hunt Analyzer do jogo)';
      const r = document.createElement('span'); r.textContent = 'Raw XP/h';
      const b = document.createElement('b'); b.textContent = fmtCurto(raw);
      linha.append(icone(iconeDe(run, 'xp')), r, b);
      el.appendChild(linha);
    }
    const grade = document.createElement('div');
    grade.className = 'phx-extra-grade';
    for (const i of itens) {
      const c = document.createElement('div');
      c.className = `phx-extra-item phx-${i.k}`;
      c.title = i.aprox ? `${i.rot} por hora nesta sessão (contagem do painel ÷ ${min || 0} min)` : 'Gasto por hora nesta sessão: Poké Balls e poções que o time usou';
      const r = document.createElement('small'); r.textContent = i.rot;
      const b = document.createElement('b');
      b.textContent = i.v === null ? '—' : (i.aprox ? `≈ ${fmtCurto(i.v)}/h` : fmtCurto(i.v));
      c.append(icone(iconeDe(run, i.k)), r, b);
      grade.appendChild(c);
    }
    el.appendChild(grade);
    run.appendChild(el);
  }

  // ---------- 2b) Shiny capturado por esta conta ----------
  // O painel da sessão mostra as capturas como "12" ou "12 · ✦1" (.pm-stat.dex): o ✦ conta os shinys desta sessão.
  // Quando ele sobe, a conta pegou um shiny. O nome vem do cartão que o jogo mostra na hora (.pm-fanfare.rare,
  // "Shiny! Squirtle"). O cartão dourado de quando OUTRA pessoa do servidor pega um shiny é outro e não conta.
  let shinyBase = null, ultimoCartao = null;
  function shinysDaSessao() {
    const b = document.querySelector('.pm-run .pm-stat.dex b');
    if (!b) return null;
    const m = b.textContent.match(/✦\s*(\d+)/);
    return m ? Number(m[1]) : 0;
  }
  function olharCartoes() {
    for (const c of document.querySelectorAll('.pm-fanfare.rare:not([data-phx]), .pm-fanfare.gold:not([data-phx])')) {
      c.dataset.phx = '1';
      const t = ((c.querySelector('.pm-fanfare-text strong') || {}).textContent || '').trim();
      if (!/shiny/i.test(t)) continue;
      const art = c.querySelector('.pm-fanfare-art, img.to');
      ultimoCartao = { nome: t.replace(/^[^!]*!\s*/, '').trim(), img: art ? art.src : '', t: Date.now() };
    }
  }
  // A aba "Sistema" do chat mostra os shinys do servidor todo ("00:24 Fulano capturou um Paras SHINY!"):
  // só vale a linha em que o jogador é o nick desta conta. As linhas que já estavam lá ao abrir não avisam.
  const RE_CHAT = [/^(.+?) capturou um[a]? (.+?) SHINY\b/i, /^(.+?) caught a SHINY (.+?)(?: with the .+)?!?$/i];
  // "Um Paras SHINY apareceu pro Fulano!": o shiny que apareceu (visto) pra esse jogador. Aqui o nick vem no fim.
  const RE_VISTO = [/^uma? (.+?) SHINY apareceu (?:pro|pra|para o|para a|para) (.+?)!?$/i, /^an? (?:wild )?SHINY (.+?) appeared (?:for|to) (.+?)!?$/i, /^an? (?:wild )?(.+?) SHINY appeared (?:for|to) (.+?)!?$/i];
  let ultimoVisto = { nome: '', t: 0 };
  function avisarVisto(nome) {
    if (chave(nome) === chave(ultimoVisto.nome) && Date.now() - ultimoVisto.t < 10000) return;
    ultimoVisto = { nome, t: Date.now() };
    ipcRenderer.send('game:shinyVisto', { nome: String(nome).slice(0, 40), local: localAtual() });
  }
  let chatPronto = false, ultimoAviso = 0;
  function linhasNovasDoChat() {
    const log = document.querySelector('.chat-system-log');
    if (!log) return [];
    const novas = [];
    for (const el of log.children) {
      if (el.dataset.phx) continue;
      el.dataset.phx = '1';
      if (chatPronto) novas.push(el.textContent.replace(/\s+/g, ' ').trim().replace(/^\d{1,2}:\d{2}(:\d{2})?\s*/, ''));
    }
    chatPronto = true;
    return novas;
  }
  const mesmoNick = (a, b) => chave(a) === chave(b);
  function avisarShiny(dados) {
    if (Date.now() - ultimoAviso < 30000) return; // o chat e o contador ✦ contam o mesmo shiny
    ultimoAviso = Date.now();
    ipcRenderer.send('game:shiny', { local: localAtual(), ...dados });
  }
  function vigiarShiny() {
    olharCartoes();
    const novas = linhasNovasDoChat(), nick = novas.length ? lerTreinador(findChip()).nick : null;
    for (const t of novas) {
      if (!nick) continue;
      let achou = false;
      for (const re of RE_CHAT) {
        const m = t.match(re);
        if (m) { achou = true; if (mesmoNick(m[1], nick)) avisarShiny({ qtd: 1, nome: m[2].trim(), img: '' }); break; }
      }
      if (achou) continue;
      for (const re of RE_VISTO) {
        const m = t.match(re);
        if (m) { if (mesmoNick(m[2], nick)) avisarVisto(m[1].trim()); break; }
      }
    }
    const n = shinysDaSessao();
    if (n === null) return;
    if (shinyBase === null || n < shinyBase) { shinyBase = n; return; } // primeira leitura ou sessão nova
    if (n === shinyBase) return;
    const qtd = n - shinyBase;
    shinyBase = n;
    const c = ultimoCartao && Date.now() - ultimoCartao.t < 15000 ? ultimoCartao : null;
    ultimoCartao = null;
    avisarShiny({ qtd, nome: c ? c.nome : '', img: c ? c.img : '' });
  }

  // ---------- 2b') Economia de energia: encaixe dos painéis ----------
  // O PokeDeck liga a classe phx-eco (e o CSS game/eco.css). Aqui medimos os painéis (os tamanhos mudam de conta
  // pra conta e com o tamanho do quadro) e escolhemos o arranjo que preenche melhor o quadro: a caçada em cima
  // e, embaixo, Equipe e Esta Sessão lado a lado (quadro largo) ou uma embaixo da outra (quadro alto e estreito).
  function encaixarEco() {
    const html = document.documentElement;
    if (!ritmo.visivel || !html.classList.contains('phx-eco')) return;
    const caca = document.querySelector('.pm-now'), equipe = document.querySelector('.pm-team'), sessao = document.querySelector('.pm-run');
    const cab = document.querySelector('.header-character');
    if (cab && !cab.classList.contains('phx-eco-treinador')) cab.classList.add('phx-eco-treinador');
    const W = innerWidth, H = innerHeight, GAP = 12, BORDA = 10, SELO = 18;
    // tamanhos naturais (sem a escala): offsetWidth/offsetHeight não contam o transform
    const tam = (el) => (el && el.offsetWidth ? { w: el.offsetWidth, h: el.offsetHeight } : { w: 0, h: 0 });
    const c = tam(caca), e = tam(equipe), r = tam(sessao);
    const topo = cab ? Math.round(cab.getBoundingClientRect().bottom + 8) : BORDA;
    const livreW = W - 2 * BORDA, livreH = H - topo - BORDA - SELO;
    const temC = c.h > 0, temE = e.h > 0, temR = r.h > 0;
    const baixo = [temE && e, temR && r].filter(Boolean);
    // arranjo lado a lado
    const ladoW = Math.max(c.w, baixo.reduce((t, p) => t + p.w, 0) + GAP * Math.max(0, baixo.length - 1));
    const ladoH = (temC ? c.h + GAP : 0) + Math.max(0, ...baixo.map((p) => p.h));
    // arranjo em coluna
    const colW = Math.max(c.w, ...baixo.map((p) => p.w), 1);
    const colH = (temC ? c.h + GAP : 0) + baixo.reduce((t, p) => t + p.h, 0) + GAP * Math.max(0, baixo.length - 1);
    const escala = (w, h) => Math.min(livreW / Math.max(w, 1), livreH / Math.max(h, 1));
    const sLado = escala(ladoW, ladoH), sCol = escala(colW, colH);
    const lado = sLado >= sCol;
    // teto: o tamanho escolhido em Ajustes, na tela (a página pode estar com zoom, então dividimos por ele)
    const zoom = (webFrame.getZoomFactor && webFrame.getZoomFactor()) || 1;
    const teto = (Number(html.dataset.phxEcoMax) || 0.9) / zoom;
    const s = Math.max(0.35, Math.min(teto, lado ? sLado : sCol));
    const bw = (lado ? ladoW : colW) * s, bh = (lado ? ladoH : colH) * s;
    const x0 = Math.round((W - bw) / 2), y0 = Math.round(topo + Math.max(0, (livreH - bh) / 2));
    const px = (n) => Math.round(n) + 'px';
    const vars = { '--eco-s': String(Math.round(s * 1000) / 1000), '--eco-st': String(Math.min(1, Math.max(0.6, s))) };
    let y = y0;
    if (temC) { vars['--eco-now-x'] = px((W - c.w * s) / 2); vars['--eco-now-y'] = px(y); y += (c.h + GAP) * s; }
    if (lado) {
      const larg = (baixo.reduce((t, p) => t + p.w, 0) + GAP * Math.max(0, baixo.length - 1)) * s;
      let x = (W - larg) / 2;
      if (temE) { vars['--eco-team-x'] = px(x); vars['--eco-team-y'] = px(y); x += (e.w + GAP) * s; }
      if (temR) { vars['--eco-run-x'] = px(x); vars['--eco-run-y'] = px(y); }
    } else {
      if (temE) { vars['--eco-team-x'] = px((W - e.w * s) / 2); vars['--eco-team-y'] = px(y); y += (e.h + GAP) * s; }
      if (temR) { vars['--eco-run-x'] = px((W - r.w * s) / 2); vars['--eco-run-y'] = px(y); }
    }
    for (const [k, v] of Object.entries(vars)) if (html.style.getPropertyValue(k) !== v) html.style.setProperty(k, v);
  }

  // ---------- 2c) Voltar pro jogo sozinho ----------
  // Quando a conexão cai, o Pokehunt volta para a página inicial; para entrar de novo basta clicar em
  // "Jogar grátis" (lá em cima) e depois em "Continuar". O PokeDeck faz esses dois cliques, e só eles:
  // só fora do jogo, só numa conta que já jogou aqui, e nunca digita nada. Se aparecer a tela de login
  // (o login venceu de verdade), ele avisa e para.
  const textoDe = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const botao = (...textos) => [...document.querySelectorAll('a, button, [role=button]')]
    .find((el) => isVisible(el) && !el.disabled && textos.includes(textoDe(el)));
  const jaJogou = () => { try { return Object.keys(localStorage).some((k) => k.startsWith('pokemu-liberados:')); } catch { return false; } };
  let foraDesde = null, etapa = null, tentativas = 0, avisouLogin = false;
  // Verificação do Cloudflare (a caixinha "confirme que você é humano" ou a página "Um momento..."). Enquanto ela está
  // na tela, o PokeDeck não clica em nada nem esconde nada: avisa o app, que tira a 🔋 e o "sem animações" dessa conta
  // e mostra um aviso. Quem resolve a verificação é você.
  let desafioAntes = false;
  // No jogo a caixinha fica num .pt-turnstile, e o iframe dela não aparece pro querySelector: o que dá pra ver é o campo
  // escondido cf-turnstile-response, vazio até você passar. O .pt-turnstile com hidden (tela de login) não conta.
  const caixinhaAberta = () => [...document.querySelectorAll('input[name="cf-turnstile-response"]')]
    .some((i) => !i.value && i.parentElement && isVisible(i.parentElement));
  function temDesafio() {
    return caixinhaAberta() || !!document.querySelector('iframe[src*="challenges.cloudflare.com"], .cf-turnstile, #challenge-form, #challenge-stage, #cf-challenge-running')
      || /^(just a moment|um momento|un momento)/i.test(document.title || '');
  }
  function vigiarDesafio() {
    const agora = temDesafio();
    if (agora !== desafioAntes) { desafioAntes = agora; ipcRenderer.send('game:desafio', agora); }
  }
  async function voltarProJogo() {
    if (temDesafio()) return; // não mexe enquanto a verificação do Cloudflare está na tela
    if (findChip()) { foraDesde = null; etapa = null; tentativas = 0; avisouLogin = false; return; } // no jogo
    if (!jaJogou()) return;
    const ops = await ipcRenderer.invoke('game:opcoes').catch(() => null);
    if (!ops || !ops.reconectar) return;
    if (foraDesde === null) { foraDesde = Date.now(); return; }
    if (Date.now() - foraDesde < 8000) return; // dá um tempo para o próprio jogo se reconectar
    if (etapa === null) {
      if (tentativas >= 5) return; // 5 tentativas sem sucesso: deixa como está (o aviso de conta fora do jogo cuida)
      const jogar = botao('jogar grátis', 'play free', 'jogar agora, é grátis', "play now, it's free");
      if (!jogar) return;
      tentativas++; etapa = { em: Date.now() };
      jogar.click();
      return;
    }
    // O "Continuar" é um cartão com o treinador: "CONTINUAR · TREINADOR <nick> · NÍVEL 3 · JOGAR".
    // Só clica se o treinador do cartão é o desta conta (o nick que o jogo guardou aqui).
    const nicks = (() => { try { return Object.keys(localStorage).filter((k) => k.startsWith('pokemu-liberados:')).map((k) => chave(k.slice(17))); } catch { return []; } })();
    const continuar = [...document.querySelectorAll('.pt-continue, .pt-menu-item, a, button, [role=button]')]
      .find((el) => isVisible(el) && !el.disabled && /^(continuar|continue)/.test(textoDe(el)) && (!nicks.length || nicks.some((n) => chave(el.textContent).includes(n))));
    if (continuar) { continuar.click(); etapa = null; foraDesde = Date.now(); ipcRenderer.send('game:reconectou', { tentativa: tentativas }); return; }
    const pedeLogin = document.querySelector('input[type=password]');
    if (pedeLogin && !avisouLogin) { avisouLogin = true; tentativas = 5; ipcRenderer.send('game:precisaLogin'); }
    if (Date.now() - etapa.em > 20000) etapa = null; // o "Continuar" não apareceu: tenta de novo depois
  }

  // ---------- 2c') Trocar de caçada, quando você confirma no celular ----------
  // Faz o que você faria no PC: abre a lista de caçadas do jogo e clica no botão do local. Valem as travas da própria
  // tela (insígnia, fechada, já está nela). Se o jogo perguntar alguma coisa depois do clique, quem responde é você.
  // A janela pode estar escondida pela 🔋, então aqui vale o atributo hidden, e não o que aparece na tela.
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  async function ate(f, ms) { const fim = Date.now() + ms; for (;;) { const r = f(); if (r) return r; if (Date.now() > fim) return null; await espera(100); } }
  const listaAberta = () => [...document.querySelectorAll('.poke-hunts')].find((el) => !el.closest('[hidden]')) || null;
  const cartoesDe = (lista) => [...lista.querySelectorAll('.ph-card[data-id]:not(.city)')];
  const regioesDe = (lista) => [...lista.querySelectorAll('.ph-side button[data-map]')];
  const marcado = (b) => b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-selected') === 'true' || b.matches('.on, .active, .sel');
  const limpo = (el) => ((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
  let mexendo = false;
  // Abre a lista na região pedida, faz o serviço e deixa a tela como estava.
  async function comLista(mapa, servico) {
    if (mexendo) return { ok: false, erro: 'O PokeDeck ainda está mexendo na lista dessa conta. Tente de novo.' };
    if (temDesafio()) return { ok: false, erro: 'Essa conta está pedindo a verificação do Cloudflare no PC.' };
    if (!findChip()) return { ok: false, erro: 'Essa conta está fora do jogo.' };
    mexendo = true;
    const jaAberta = !!listaAberta();
    let volta = null, vista = null;
    try {
      if (!jaAberta) { const b = document.querySelector('#nav-start-hunt'); if (b) b.click(); }
      let lista = await ate(listaAberta, 4000);
      if (!lista) return { ok: false, erro: 'Não consegui abrir a lista de caçadas do jogo.' };
      const grade = lista.querySelector('[data-view="grid"]');
      if (grade && !marcado(grade)) { vista = [...lista.querySelectorAll('[data-view]')].find(marcado) || null; grade.click(); }
      await ate(() => cartoesDe(lista).length, 3000);
      const antes = regioesDe(lista).find(marcado), alvo = mapa && regioesDe(lista).find((b) => b.dataset.map === mapa);
      if (mapa && mapa !== '*' && !alvo) return { ok: false, erro: 'Essa região não está mais na lista do jogo.' };
      if (alvo && alvo !== antes) { volta = antes ? antes.dataset.map : null; alvo.click(); await espera(500); await ate(() => cartoesDe(lista).length, 3000); }
      // "*": quem chamou sabe a caçada, mas não a região. Passa por todas até ela aparecer.
      const procurar = async (acha) => {
        if (mapa !== '*' || acha()) return acha();
        for (const m of regioesDe(lista).map((b) => b.dataset.map)) {
          const b = regioesDe(listaAberta() || lista).find((x) => x.dataset.map === m);
          if (!b || marcado(b)) continue;
          volta = antes ? antes.dataset.map : null; b.click(); await espera(350);
          if (await ate(acha, 1200)) return acha();
        }
        return null;
      };
      return await servico(lista, procurar);
    } catch (e) { return { ok: false, erro: 'O jogo mudou a tela de caçadas. O PokeDeck precisa de uma atualização.' }; }
    finally {
      const lista = listaAberta();
      if (lista) {
        const b = volta && regioesDe(lista).find((x) => x.dataset.map === volta);
        if (b) b.click();
        if (vista && vista.isConnected) vista.click();
        const x = !jaAberta && lista.closest('.poke-window') && lista.closest('.poke-window').querySelector('.poke-close');
        if (x) x.click();
      }
      mexendo = false;
    }
  }
  // O que o cartão mostra dos pokémon do local: a espécie de cada um que você já viu lá (vem no nome do ícone), quantos
  // ainda são "?", o risco pro time e os selos de vantagem e desvantagem do pokémon em campo.
  const lerSelvagens = (c) => ({
    especies: [...c.querySelectorAll('.ph-mon img.icon')].slice(0, 30).map((i) => decodeURIComponent((i.src.match(/([^/]+)\.png/) || [])[1] || '')).filter(Boolean),
    ocultos: c.querySelectorAll('.ph-mon.unk').length,
    risco: ((c.querySelector('.ph-risco-v') || {}).className || '').match(/\br-(low|high|deadly)\b/)?.[1] || '',
    bom: !!c.querySelector('.ph-selo.bom'), mau: !!c.querySelector('.ph-selo.mau'),
  });
  const lerRotas = (mapa) => comLista(mapa, (lista) => {
    const regioes = regioesDe(lista), sel = regioes.find(marcado);
    return {
      ok: true, mapa: mapa || (sel ? sel.dataset.map : ''), regioes: regioes.map((b) => ({ id: b.dataset.map, nome: limpo(b).slice(0, 40) || b.dataset.map })),
      rotas: cartoesDe(lista).slice(0, 200).map((c) => { const go = c.querySelector('.ph-go'); return { id: c.dataset.id, nome: limpo(c.querySelector('.ph-pick strong')).slice(0, 80), nivel: limpo(c.querySelector('.ph-lv')).slice(0, 30), aqui: c.classList.contains('here'), pode: !!go && !go.disabled, texto: limpo(go).slice(0, 40), falta: limpo(c.querySelector('.ph-warn.bad')).slice(0, 80), ...lerSelvagens(c) }; }),
    };
  });
  let trocando = false; // até o jogo mostrar o local novo: um toque duplo no celular não vira duas trocas
  async function trocarRota(pedido) {
    if (trocando) return { ok: false, erro: 'Essa conta já está mudando de rota.' };
    trocando = true;
    try { return await fazerTroca(pedido); } finally { trocando = false; }
  }
  async function fazerTroca({ mapa, local }) {
    const r = await comLista(mapa, async (lista, procurar) => {
      const c = await procurar(() => cartoesDe(listaAberta() || lista).find((x) => x.dataset.id === local)), go = c && c.querySelector('.ph-go');
      if (!go) return { ok: false, erro: mapa === '*' ? 'Não achei essa caçada na lista do jogo. Se tiver uma busca ou filtro ligado nela, limpe e tente de novo.' : 'Esse local não está mais na lista do jogo.' };
      if (c.classList.contains('here')) return { ok: false, erro: 'Você já está nesse local.' };
      if (go.disabled) return { ok: false, erro: limpo(c.querySelector('.ph-warn.bad')) || limpo(go) || 'O jogo não deixa ir pra esse local agora.' };
      const nome = limpo(c.querySelector('.ph-pick strong'));
      go.click();
      return { ok: true, nome };
    });
    if (!r.ok) return r;
    // O clique não é a troca: só vale quando o jogo mostra o local novo.
    const chegou = await ate(() => chave(localAtual()) === chave(r.nome), 15000);
    return chegou ? { ok: true, nome: r.nome } : { ok: false, erro: `Cliquei em ${r.nome}, mas o jogo ainda não mudou de local. Ele pode estar a caminho ou pedindo uma confirmação na tela do PC.` };
  }
  // ---------- 2c'') Time, pokémon principal e regras das pokébolas, quando você confirma no celular ----------
  // Este trecho roda no mundo da página. Ele acha, nos arquivos que o jogo já carregou, o serviço que guarda o estado
  // (a classe com pokeAction e dispatch) e pega a instância na próxima mensagem que chega. Dali lê o time e a caixa, e
  // manda a troca pela mesma função que os botões da janela Equipe chamam: um set-active (Mandar pra campo) ou um
  // party-set (Confirmar do montador de time). HP, DPS e Força saem das funções do próprio jogo, e as regras da sinergia
  // e dos combos também são lidas dele. O que não for achado fica de fora, sem palpite.
  // As regras das pokébolas são a lista `bolas` do estado, na ordem em que o jogo tenta, e vão inteiras num pedido
  // "bolas", o mesmo da janela Poké Balls. Só as 3 primeiras ficam na barra. Cada uma: { bola, on, ou: [[condição, ...], ...] }.
  function timeGancho() {
    const MARCA = Symbol.for('pokedeck.time.gancho');
    if (window[MARCA]) return;
    window[MARCA] = true;
    let jogo = null, cls = null, ocupado = false;
    const f = { hp: null, dps: null, forca: null, ativos: null, teto: null, especies: null, combos: null, degraus: null, premios: null, dexMax: null,
      bolas: null, vezes: null, preco: null, chance: null, somaChance: null, bonus: null, selos: null, lider: null };
    const lidos = new Set(), contas = new WeakMap();
    const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
    async function ate(cond, ms) { const fim = Date.now() + ms; for (;;) { const r = cond(); if (r) return r; if (Date.now() > fim) return null; await dorme(150); } }
    const func = (v) => (typeof v === 'function' ? String(v) : '');
    const lista = (v) => Array.isArray(v) && v.length > 0;
    function olhar(mod) {
      const vals = Object.values(mod);
      for (const v of vals) {
        if (v && v.prototype && typeof v.prototype.pokeAction === 'function' && typeof v.prototype.dispatch === 'function') cls = v;
        else if (v instanceof Map && v.get('bulbasaur') && Array.isArray(v.get('bulbasaur').types)) f.especies = v;
        else if (v && ['free', 'poke', 'great', 'ultra', 'master'].every((b) => v[b] && typeof v[b].name === 'string' && 'price' in v[b])) f.bolas = v;
        else if (lista(v) && v.every((x) => x && x.id && Number.isFinite(x.pct) && lista(x.need))) f.combos = v;
        else if (v && lista(v.degraus) && v.degraus.every((x) => x.n > 0 && x.bonus > 0)) f.degraus = v.degraus;
        else if (v && v.fire && v.water && typeof v.fire.k === 'string' && lista(v.fire.v)) f.premios = v;
        const s = func(v);
        if (!s || s.length > 400) continue;
        if (/\?\.hp\?\?50\)/.test(s) && v.length >= 2) f.hp = v;
        if (/^function [\w$]+\(([\w$]+),([\w$]+)=\[\]\)\{return [\w$]+\(\1\)\*[\w$]+\(\1\.sp,\2\)\}$/.test(s)) f.forca = v;
        if (/^function [\w$]+\([\w$]+\)\{return Math\.min\([\w$]+,[\w$]+\([\w$]+\)\.reduce\(.*\.pct,0\)\)\}$/.test(s)) f.teto = v;
        if (/new Set\(/.test(s) && /\.dex<=/.test(s) && /\.need,/.test(s)) f.ativos = v;
        if (/^function [\w$]+\(([\w$]+)\)\{return [\w$]+\[\1\]\/[\w$]+\.free\}$/.test(s)) f.vezes = v;
        if (/^function [\w$]+\(([\w$]+),([\w$]+)\)\{return Math\.round\(\1\*[\w$]+\(\2\)\.bola\*1e3\)\/1e3\}$/.test(s)) f.preco = v;
        if (/^function [\w$]+\(([\w$]+),([\w$]+)\)\{return Math\.floor\(\1\*[\w$]+\(\2\)\.bola\+1e-9\)\}$/.test(s)) f.preco = v; // desde a 0.54: preço fixo, em PokeGold inteiro
        if (v.length === 4 && /\{if\([\w$]+==="master"\)return 1;/.test(s)) f.chance = v;
        if (v.length === 3 && /\{return [\w$]+>=1\?1:Math\.min\(\.98,/.test(s)) f.somaChance = v;
        if (/\{xp:1,ouro:1,captura:1,bola:1,/.test(s)) f.bonus = v;
        if (/captura:[\w$]+\.length\*/.test(s)) f.selos = v;
        if (v.length === 2 && /\.recLevel-/.test(s)) f.lider = v;
      }
      if (f.combos && vals.includes(f.combos)) {
        const dps = vals.filter((v) => /^function [\w$]+\(([\w$]+)\)\{return Math\.round\([\w$]+\(\1\)\)\}$/.test(func(v))), dex = vals.filter((v) => Number.isInteger(v) && v > 100);
        if (dps.length === 1) f.dps = dps[0];
        if (dex.length === 1) f.dexMax = dex[0];
      }
    }
    let achando = null;
    const achar = () => achando || (achando = (async () => {
      const urls = [...new Set(performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin) && /\.js(\?|$)/.test(u)))];
      for (const u of urls) {
        if (lidos.has(u)) continue;
        let txt = ''; try { txt = await (await fetch(u, { cache: 'force-cache' })).text(); } catch { continue; }
        lidos.add(u);
        if (!/pokeAction\(|name:"Bulbasaur"|need:\[\["|==="master"\)return 1;/.test(txt)) continue;
        try { olhar(await import(u)); } catch {}
      }
      if (cls && !jogo) {
        const original = cls.prototype.dispatch;
        cls.prototype.dispatch = function () { jogo = this; cls.prototype.dispatch = original; return original.apply(this, arguments); };
        if (!await ate(() => jogo, 15000)) cls.prototype.dispatch = original;
      }
    })().finally(() => { achando = null; }));
    const tenta = (g) => { try { const v = g(); return v ?? null; } catch { return null; } };
    const numero = (v) => (Number.isFinite(v) ? Math.round(v) : null);
    // Os selvagens da caçada atual, pra Força sair contra eles, como na janela do jogo.
    const daCacada = () => tenta(() => {
      if (!f.especies || !jogo.inHunt()) return null;
      const id = jogo.instance().scenarioId, h = jogo.huntCatalog().find((x) => x.id === id), nomes = new Map([...f.especies].map(([sp, e]) => [e.name, sp]));
      const eles = h.monsters.map((m) => nomes.get(m.name)).filter(Boolean);
      return eles.length ? { nome: String(h.name || ''), eles } : null;
    });
    function conta(m, nivel, eles) {
      const chave = `${nivel}|${eles}|${m.lv}|${m.rf}|${m.fu}|${m.ms}|${m.sk}`, antes = contas.get(m);
      if (antes && antes.chave === chave) return antes;
      const ef = Number.isFinite(nivel) ? Math.max(1, Math.min(m.lv, Math.floor(nivel))) : m.lv, com = { ...m, lv: ef };
      const r = { chave, ef, mx: f.hp && numero(tenta(() => f.hp(m.sp, ef, m.rf || 0, com))), d: f.dps && numero(tenta(() => f.dps(com))), fo: f.forca && numero(tenta(() => f.forca(m, eles))) };
      contas.set(m, r);
      return r;
    }
    const estado = () => (jogo ? jogo.pokeState() : null);
    const noCampo = (s) => (s.party[s.active] ? s.party[s.active].uid : null);
    function ler() {
      const s = estado(), nivel = tenta(() => jogo.playerStats().level), cacada = daCacada(), eles = cacada ? cacada.eles : [], especies = {};
      const linha = (m) => {
        const c = conta(m, nivel, eles), e = f.especies && f.especies.get(m.sp);
        if (e && !especies[m.sp]) especies[m.sp] = { dex: e.dex, nome: e.name, tipos: e.types };
        return { u: m.uid, sp: m.sp, n: m.nk || '', lv: m.lv, ef: c.ef, iv: m.iv || null, tb: m.tb, tr: m.tr, hp: numero(m.hp), mx: c.mx >= m.hp ? c.mx : null, // vida acima do máximo: a conta do jogo mudou, então fica sem o máximo
          d: c.d, fo: c.fo, sh: m.sh === true, fv: m.fv === true, ball: m.ball, fixo: m.pn === true || m.pn === 1 };
      };
      const combosJogo = f.ativos ? tenta(() => f.ativos(s.party).map((c) => c.id)) : null;
      return {
        ok: true, campo: noCampo(s), time: s.party.map(linha), caixa: s.box.map(linha), especies, nivel: numero(nivel), cacada: cacada && cacada.nome,
        regras: {
          combos: f.combos && f.dexMax && f.teto && f.especies ? f.combos.map((c) => ({ id: c.id, nome: c.name, pct: c.pct, need: c.need, distinct: c.distinct === true })) : null,
          teto: f.teto && f.especies ? tenta(() => f.teto([...f.especies.keys()].map((sp) => ({ sp })))) : null, dexMax: f.dexMax, combosJogo,
          degraus: f.degraus ? [...f.degraus].map((x) => ({ n: x.n, pct: Math.round(x.bonus * 1000) / 10 })).sort((a, b) => a.n - b.n) : null, premios: f.premios,
        },
      };
    }
    const nomeDe = (m) => m.nk || (f.especies && f.especies.get(m.sp) || {}).name || m.sp;
    const erro = (e) => ({ ok: false, erro: e });
    const PERDIDO = 'O jogo não confirmou a troca. Veja a janela Equipe no PC antes de tentar de novo.';
    async function campo(uid) {
      const s = estado(), m = s.party.find((x) => x.uid === uid);
      if (!m) return erro('Esse pokémon não está mais no time dessa conta.');
      if (!(m.hp > 0)) return erro(`${nomeDe(m)} está desmaiado. Cure o time antes.`);
      if (noCampo(s) !== uid) {
        jogo.pokeAction({ op: 'set-active', uid });
        if (!await ate(() => noCampo(estado()) === uid, 10000)) return erro(PERDIDO);
      }
      return { ok: true, nome: nomeDe(m) };
    }
    const mesmos = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
    async function time(uids, antes) {
      const s = estado(), agora = s.party.map((m) => m.uid), todos = new Map([...s.party, ...s.box].map((m) => [m.uid, m])), novos = uids.map((u) => todos.get(u));
      if (!mesmos(agora, antes)) return erro('O time mudou no jogo enquanto você escolhia. Abra de novo e confira.');
      if (!uids.length || uids.length > 6 || new Set(uids).size !== uids.length) return erro('O time precisa ter de 1 a 6 pokémon.');
      if (novos.some((m) => !m)) return erro('Um dos pokémon escolhidos não está mais com você.');
      if (new Set(novos.map((m) => m.sp)).size !== novos.length) return erro('O jogo não aceita dois pokémon da mesma espécie no time.');
      if (!novos.some((m) => m.hp > 0)) return erro('Todos os escolhidos estão desmaiados.');
      if (!mesmos(agora, uids)) {
        jogo.pokeAction({ op: 'party-set', uids, pin: true });
        if (!await ate(() => mesmos(estado().party.map((m) => m.uid), uids), 10000)) return erro(PERDIDO);
      }
      return { ok: true };
    }
    // ---------- Regras das pokébolas ----------
    const CONDICOES = { nv: [1, 200], rar: [0, 5], tier: [0, 4], shiny: null, nova: null, so: null, nao: null }; // com o menor e o maior número de cada uma
    const NA_BARRA = 3, MAX_REGRAS = 3, MAX_CONDICOES = 5, MAX_ESPECIES = 20;
    const copia = (l) => l.map((b) => ({ bola: b.bola, on: b.on === true, ou: b.ou.map((g) => g.map((c) => ({ ...c }))) }));
    // Duas listas iguais dão o mesmo texto, qualquer que seja a ordem dos campos de cada condição.
    const texto = (l) => JSON.stringify(l.map((b) => [b.bola, b.on === true, b.ou.map((g) => g.map((c) => (c.t in CONDICOES ? [c.t, c.t === 'nv' ? c.op === 'le' : 0, c.v ?? 0, c.sp || []] : Object.entries(c).sort())))]));
    // A chance de cada bola nesta caçada, com a mesma conta da janela do jogo: a média dos níveis que aparecem nela.
    function chances(s, bola, sp) {
      if (!f.chance || !f.somaChance || !f.bonus || !f.selos || !(s.cacadaLv > 0)) return null;
      return tenta(() => {
        const agora = Date.now(), nivel = Math.min(100, Math.floor(jogo.playerStats().level)), vezes = f.bonus(s).captura * (1 + f.selos(s, agora).captura), niveis = [];
        for (let n = Math.max(1, Math.round(s.cacadaLv * 0.85)); n <= s.cacadaLv; n++) niveis.push(Math.min(n, nivel));
        const r = niveis.reduce((t, n) => t + (bola === 'master' ? 1 : f.somaChance(Math.min(0.98, f.chance(sp, bola, false, n) * vezes), s.live, agora)), 0) / niveis.length;
        return Number.isFinite(r) ? Math.round(r * 1000) / 10 : null;
      });
    }
    function lerBolas() {
      const s = estado(), cacada = daCacada(), info = {}, eles = cacada ? [...new Set(cacada.eles)] : [];
      if (!lista(s.bolas)) return erro('Não achei as regras das pokébolas no jogo. O PokeDeck precisa de uma atualização.');
      for (const { bola } of s.bolas) {
        const b = f.bolas && f.bolas[bola], tem = tenta(() => (bola === 'master' ? s.balls.master : (s.ganhas || {})[bola])) || 0;
        info[bola] = { nome: b ? b.name : bola, vezes: f.vezes && tenta(() => f.vezes(bola)), preco: b && b.price !== null && f.preco ? tenta(() => f.preco(b.price, s)) : null, tem };
      }
      const l = f.lider && tenta(() => f.lider(jogo.playerStats().level, s.badges));
      return {
        ok: true, bolas: copia(s.bolas), info, ouro: numero(tenta(() => jogo.inventory().gold)), reserva: l && l.feeGold > 0 ? { ouro: l.feeGold, lider: String(l.leader) } : null,
        cacada: cacada && { nome: cacada.nome, eles: eles.map((sp) => ({ sp, chances: Object.fromEntries(s.bolas.map(({ bola }) => [bola, chances(s, bola, sp)])) })) },
      };
    }
    // O servidor joga fora, sem avisar, a condição que não entende. Então aqui só passa o que ele guarda do jeito que foi escrito.
    function condicaoOk(c, antes) {
      if (!c || typeof c !== 'object') return false;
      if (!Object.hasOwn(CONDICOES, c.t)) return antes.some((x) => texto([{ bola: '', ou: [[x]] }]) === texto([{ bola: '', ou: [[c]] }])); // uma condição nova do jogo só pode ficar como estava
      const faixa = CONDICOES[c.t];
      if (faixa) return Number.isInteger(c.v) && c.v >= faixa[0] && c.v <= faixa[1] && (c.t !== 'nv' || c.op === 'ge' || c.op === 'le');
      return c.t !== 'so' && c.t !== 'nao' ? true : lista(c.sp) && c.sp.length <= MAX_ESPECIES && new Set(c.sp).size === c.sp.length && c.sp.every((sp) => typeof sp === 'string' && (!f.especies || f.especies.has(sp)));
    }
    async function mudarBolas(novas, antes) {
      const s = estado(), INVALIDA = 'Essas regras têm alguma coisa que o jogo não aceita. Abra de novo e refaça.';
      if (!lista(s.bolas)) return erro('Não achei as regras das pokébolas no jogo. O PokeDeck precisa de uma atualização.');
      if (texto(s.bolas) !== texto(antes)) return erro('As regras mudaram no jogo enquanto você escolhia. Abra de novo e confira.');
      const era = new Map(s.bolas.map((b) => [b.bola, b]));
      if (novas.length !== era.size || new Set(novas.map((b) => b.bola)).size !== era.size || novas.some((b) => !era.has(b.bola))) return erro(INVALIDA);
      if (novas.some((b, i) => (b.on && i >= NA_BARRA) || b.ou.length > MAX_REGRAS || b.ou.some((g) => !g.length || g.length > MAX_CONDICOES || new Set(g.map((c) => c && c.t)).size !== g.length || !g.every((c) => condicaoOk(c, era.get(b.bola).ou.flat()))))) return erro(INVALIDA);
      if (texto(novas) !== texto(antes)) {
        jogo.pokeAction({ op: 'bolas', bolas: copia(novas) });
        if (!await ate(() => texto(estado().bolas) === texto(novas), 10000)) return erro('O jogo não confirmou a mudança. Veja a janela Poké Balls no PC antes de tentar de novo.');
      }
      return { ok: true };
    }
    async function atender(p) {
      if (!estado()) await achar();
      if (!estado()) return erro(jogo ? 'O jogo ainda não carregou o time dessa conta. Tente de novo em alguns segundos.' : 'Não consegui ler os dados dessa conta no jogo. Tente de novo; se continuar, o PokeDeck precisa de uma atualização.');
      if (p.op === 'ler') return ler();
      if (p.op === 'bolas-ler') return lerBolas();
      if (ocupado) return erro('Essa conta ainda está fazendo a troca anterior.');
      if (jogo.socket && jogo.socket.connected === false) return erro('A conexão dessa conta com o jogo caiu. Tente de novo.');
      ocupado = true;
      try { return p.op === 'campo' ? await campo(p.uid) : p.op === 'bolas' ? await mudarBolas(p.bolas, p.antes) : await time(p.uids, p.antes); } finally { ocupado = false; }
    }
    document.addEventListener('pokedeck:time:q', async (e) => {
      let p, r; try { p = JSON.parse(e.detail); } catch { return; }
      try { r = await atender(p); } catch { r = erro('O jogo mudou por dentro nessa parte. O PokeDeck precisa de uma atualização.'); }
      document.dispatchEvent(new CustomEvent('pokedeck:time:r', { detail: JSON.stringify({ n: p.n, r }) }));
    });
  }
  let nTime = 0;
  async function pedirTime(p) {
    if (temDesafio()) return { ok: false, erro: 'Essa conta está pedindo a verificação do Cloudflare no PC.' };
    if (!findChip()) return { ok: false, erro: 'Essa conta está fora do jogo.' };
    await webFrame.executeJavaScript('(' + timeGancho.toString() + ')()'); // só entra na página no primeiro pedido
    return new Promise((ok) => {
      const n = ++nTime, ouvir = (e) => { let d; try { d = JSON.parse(e.detail); } catch { return; } if (d.n === n) { document.removeEventListener('pokedeck:time:r', ouvir); ok(d.r); } };
      document.addEventListener('pokedeck:time:r', ouvir);
      document.dispatchEvent(new CustomEvent('pokedeck:time:q', { detail: JSON.stringify({ ...p, n }) }));
      setTimeout(() => document.removeEventListener('pokedeck:time:r', ouvir), 60000);
    });
  }
  ipcRenderer.on('deck:pedido', async (_e, n, qual, arg) => {
    const f = { rotas: lerRotas, trocar: trocarRota, time: pedirTime }[qual];
    ipcRenderer.send('game:resposta', n, f ? await f(arg) : null);
  });

  // ---------- 2d) Tier dos selvagens e das capturas ----------
  // O selo do Tier em cima da vida do selvagem é desenhado no mapa (canvas), então não dá pra ler pela tela.
  // Ele vem pronto do servidor: cada pokémon do mapa chega pela conexão do jogo numa mensagem "creature-appear"
  // (ou na lista de "creature-resync"), com kind "monster" e o campo pokeTier ("S", "A", "B", "C" ou "D").
  // Este trecho roda no mundo da página, acha o serviço da conexão do jogo, só ESCUTA as
  // mensagens que já chegam e avisa o app quando aparece um selvagem de Tier C pra cima (o app filtra pelo tier
  // escolhido em Ajustes). A captura chega como "poke-event" com kind "throw" e caught: aí o tier sai dos IVs, pela
  // função de tier do próprio jogo (assim acompanha se o jogo mudar as faixas). Não manda nada pro jogo.
  function tierGancho() {
    const MARCA = Symbol.for('pokedeck.tier.gancho');
    if (window[MARCA]) return;
    window[MARCA] = true;
    const vistos = new Set(), especiesVistas = new Set();
    const TIERS = ['C', 'B', 'A', 'S']; // o D é o comum e nunca avisa
    let tierFn = null, ligado = false;
    // Pro 🍀 Medidor de Sorte: cada selvagem vencido chega como "poke-event" com kind "kill". Vai pro app de 5 em 5 s.
    let vencidos = 0;
    setInterval(() => { if (!vencidos) return; const n = vencidos; vencidos = 0; document.dispatchEvent(new CustomEvent('pokedeck:vencidos', { detail: String(n) })); }, 5000);
    const pego = (ev) => {
      if (ev.kind === 'kill') { vencidos++; return; }
      // A skin que cai de um selvagem vencido por esta conta (as dos outros chegam como "skin-world").
      if (ev.kind === 'skin-loot' && deSkin(ev.skin)) { document.dispatchEvent(new CustomEvent('pokedeck:skin', { detail: JSON.stringify({ skin: ev.skin, caiu: true }) })); return; }
      if (ev.kind !== 'throw' || ev.caught !== true) return;
      let tier = null;
      try { if (ev.iv && tierFn) tier = tierFn(ev); } catch {}
      // Pro histórico entram todas as capturas, até as de Tier D e as que vierem antes de achar a função do tier.
      document.dispatchEvent(new CustomEvent('pokedeck:captura', { detail: JSON.stringify({ sp: String(ev.sp || ''), tier, nivel: Number.isFinite(ev.lv) ? ev.lv : null, shiny: ev.shiny === true, iv: Array.isArray(ev.iv) ? ev.iv : null, bola: String(ev.ball || ''), chance: Number.isFinite(ev.chance) ? ev.chance : null, tb: Number.isInteger(ev.tb) ? ev.tb : null }) }));
      if (!TIERS.includes(tier)) return;
      document.dispatchEvent(new CustomEvent('pokedeck:tierPego', { detail: JSON.stringify({ sp: String(ev.sp || ''), tier, nivel: Number.isFinite(ev.lv) ? ev.lv : null, shiny: ev.shiny === true }) }));
    };
    // Os pokémon dos treinadores também chegam como "monster" (pokeTreinador = dono) e os "visitantes" são só
    // figuras meio transparentes: nenhum deles é selvagem da caçada.
    const deTreinador = (c) => c.pokeTreinador != null || c.visitante === true || !!(c.owner || c.ownerId || c.trainerId || c.master);
    // O servidor manda o selvagem quando ele ainda está bem fora da tela (o jogo guarda até 17 x 10 quadradinhos em
    // volta do treinador, e a tela mostra uns 9 x 6). Então o aviso espera ele entrar mesmo na parte do mapa que
    // aparece, olhando as posições na cena do mapa (guardada pelo gancho da câmera). Se ele sumir antes, não avisa.
    const CENA = Symbol.for('pokedeck.mapa.cena'), QUADRADO = 64;
    const esperando = new Map(); // id -> { c, em }
    const naTela = (id) => {
      const cena = window[CENA];
      if (!cena || !cena.views || typeof cena.views.get !== 'function') return null; // sem cena: não dá pra saber
      const eu = cena.views.get(cena.myPlayerId), v = cena.views.get(id), cam = cena.cameras && cena.cameras.main;
      if (!eu || !v || !eu.logical || !v.logical || !cam || !(cam.zoom > 0)) return false;
      if (id === cena.myPartnerId || v.healthPercent <= 0 || v.logical.z !== eu.logical.z) return false;
      // Na luta o jogo puxa a câmera pro lado do pokémon e do alvo (eyeShift, em pixels do mapa): o meio da tela não é
      // sempre o treinador.
      const desvio = (eixo) => { const d = cena.eyeShift && cena.eyeShift[eixo]; return Number.isFinite(d) ? d / QUADRADO : 0; };
      const meio = (px) => px / cam.zoom / QUADRADO / 2 - 0.5;
      const leve = window[Symbol.for('pokedeck.leve')], tela = (leve && leve.tela) || cam; // na 🔋 o mapa fica pequeno: vale o tamanho de antes
      return Math.abs(v.logical.x - eu.logical.x - desvio('x')) <= meio(tela.width) && Math.abs(v.logical.y - eu.logical.y - desvio('y')) <= meio(tela.height);
    };
    const raro = (c) => TIERS.includes(c.pokeTier) || c.pokeShiny === true;
    // Skin de temporada: o selvagem que já aparece vestido traz "espécie-temporada" em pokeSkin.
    const deSkin = (x) => typeof x === 'string' && /^[\w-]{3,64}$/.test(x);
    const avisarVisto = (c) => {
      esperando.delete(c.id);
      vistos.add(c.id);
      if (vistos.size > 2000) vistos.delete(vistos.values().next().value);
      const d = { id: c.id, tier: c.pokeTier, nome: String(c.name || ''), nivel: Number.isFinite(c.level) ? c.level : null, shiny: c.pokeShiny === true };
      if (raro(c)) document.dispatchEvent(new CustomEvent('pokedeck:tierVisto', { detail: JSON.stringify(d) }));
      if (deSkin(c.pokeSkin)) document.dispatchEvent(new CustomEvent('pokedeck:skin', { detail: JSON.stringify({ ...d, skin: c.pokeSkin }) }));
    };
    setInterval(() => {
      for (const { c, em } of [...esperando.values()]) {
        try {
          const ve = naTela(c.id);
          // Sem a cena depois de 1 min (o jogo mudou por dentro?), avisa assim mesmo pra não perder um raro.
          if (ve === true || (ve === null && Date.now() - em > 60000)) avisarVisto(c);
        } catch {}
      }
    }, 500);
    const ver = (c) => {
      if (!c || c.kind !== 'monster' || c.figurante === true) return;
      // Pra aba ⚔ Tipos: a espécie de cada selvagem que aparece (só o nome; os de treinador ficam de fora).
      if (c.id != null && !especiesVistas.has(c.id) && !deTreinador(c)) {
        especiesVistas.add(c.id);
        if (especiesVistas.size > 2000) especiesVistas.delete(especiesVistas.values().next().value);
        const sp = [c.species, c.speciesId, c.pokeSpecies, c.sp, c.pokeId].find((x) => typeof x === 'string') || '';
        document.dispatchEvent(new CustomEvent('pokedeck:selvagem', { detail: JSON.stringify({ nome: String(c.name || ''), sp }) }));
      }
      if ((!raro(c) && !deSkin(c.pokeSkin)) || vistos.has(c.id) || deTreinador(c)) return; // shiny vai em qualquer tier, pro álbum; o app não avisa os de tier baixo
      esperando.set(c.id, { c, em: esperando.has(c.id) ? esperando.get(c.id).em : Date.now() });
    };
    const escutar = (o) => o.messages$.subscribe((m) => {
      try {
        if (!m) return;
        if (m.type === 'hunt-analyzer-update' || m.type === 'hunt-analyzer-session') {
          const ms = m.durationMs > 0 ? m.durationMs : (m.startedAt > 0 ? Date.now() - m.startedAt : 0);
          if (Number.isFinite(m.rawExperience) && ms > 60000) document.dispatchEvent(new CustomEvent('pokedeck:analisador', { detail: JSON.stringify({ raw: m.rawExperience, ms }) }));
          return;
        }
        if (m.type === 'poke-event') { if (m.event) pego(m.event); return; }
        if (m.type === 'creature-appear') ver(m.creature);
        else if (m.type === 'creature-disappear') esperando.delete(m.id);
        else if (m.type === 'creature-resync' && Array.isArray(m.creatures)) { // a lista inteira: quem não está nela saiu
          const ids = new Set(m.creatures.map((c) => c && c.id));
          for (const id of [...esperando.keys()]) if (!ids.has(id)) esperando.delete(id);
          m.creatures.forEach(ver);
        }
      } catch {}
    });
    const achar = window[Symbol.for('pokedeck.leve')].achar;
    achar((t) => t.includes('resolveServerUrl') && t.includes('messages$'), (mod) => {
      const cls = Object.values(mod).find((v) => typeof v === 'function' && v.prototype && typeof v.prototype.resolveServerUrl === 'function' && typeof v.prototype.send === 'function');
      if (!cls || ligado) return ligado;
      ligado = true;
      // A instância é pega na próxima mensagem que o jogo manda (o ping, a cada 5 s); o send original volta na hora.
      const original = cls.prototype.send;
      cls.prototype.send = function () { cls.prototype.send = original; escutar(this); return original.apply(this, arguments); };
      return true;
    });
    achar((t) => t.includes('dex:1,name:"Bulbasaur"'), (mod) => {
      tierFn = Object.values(mod).find((v) => typeof v === 'function' && /^function [\w$]+\(([\w$]+)\)\{return \1\?\.iv\?[\w$]+\(\1\)\.tier:null\}$/.test(String(v))) || tierFn;
      return !!tierFn;
    });
  }
  function vigiarTier() {
    const mandar = (canal) => (e) => {
      let d; try { d = JSON.parse(e.detail); } catch { return; }
      ipcRenderer.send(canal, { bicho: d.id, tier: String(d.tier || ''), nome: String(d.nome || '').slice(0, 40), sp: String(d.sp || '').slice(0, 40), nivel: d.nivel, shiny: !!d.shiny, local: localAtual() });
    };
    document.addEventListener('pokedeck:tierVisto', mandar('game:tierVisto'));
    document.addEventListener('pokedeck:tierPego', mandar('game:tierPego'));
    document.addEventListener('pokedeck:skin', (e) => {
      let d; try { d = JSON.parse(e.detail); } catch { return; }
      ipcRenderer.send('game:skin', { bicho: d.id, skin: String(d.skin || '').slice(0, 64), caiu: d.caiu === true, nivel: d.nivel, local: localAtual() });
    });
    document.addEventListener('pokedeck:vencidos', (e) => ipcRenderer.send('game:vencidos', { n: Number(e.detail), local: localAtual() }));
    document.addEventListener('pokedeck:captura', (e) => {
      let d; try { d = JSON.parse(e.detail); } catch { return; }
      ipcRenderer.send('game:captura', { sp: String(d.sp || '').slice(0, 40), tier: d.tier, nivel: d.nivel, shiny: d.shiny === true, iv: Array.isArray(d.iv) ? d.iv.slice(0, 6) : null, bola: d.bola, chance: d.chance, tb: d.tb, local: localAtual() });
    });
    webFrame.executeJavaScript('(' + tierGancho.toString() + ')()').catch(() => {});
  }

  // ---------- 2e) Câmera mais longe ----------
  // O jogo mostra sempre o mesmo pedaço do mapa e calcula o zoom da câmera (setViewZoom da cena do mapa) pra ele
  // caber na janela. Aqui o setViewZoom da cena é embrulhado pra multiplicar esse zoom pelo fator escolhido em
  // Ajustes (1 = normal, 0,5 = 100% mais longe). Só muda o desenho na tela; não manda nada pro jogo. Testado no jogo
  // com 0,5: o mapa passa de ~19 x 13 pra ~38 x 26 quadradinhos, com chão e pokémon até a borda.
  function cameraGancho() {
    const MARCA = Symbol.for('pokedeck.camera.gancho');
    if (window[MARCA]) return;
    window[MARCA] = true;
    let fator = 1, cls = null;
    const cenas = new Set();
    const aplicar = () => {
      for (const c of cenas) { try { if (c.__pdBruto) c.setViewZoom(c.__pdBruto); } catch {} }
      // Cena criada antes do embrulho: este evento do próprio jogo (botão de tamanho do mapa) só faz ele recalcular o
      // zoom, que aí passa pelo embrulho. O 'resize' da janela não serve: o jogo não escuta.
      window.dispatchEvent(new Event('pokehunt-mapa-celular'));
    };
    document.addEventListener('pokedeck:camera', (e) => {
      const f = Number(e.detail);
      if (!(f >= 0.49 && f <= 1)) return;
      fator = f;
      if (cls) aplicar();
    });
    const leve = window[Symbol.for('pokedeck.leve')];
    leve.achar((t) => t.includes('setViewZoom(e){this.viewZoom=e'), (mod) => {
      cls = Object.values(mod).find((v) => typeof v === 'function' && v.prototype && typeof v.prototype.setViewZoom === 'function') || null;
      if (!cls) return false;
      const original = cls.prototype.setViewZoom;
      cls.prototype.setViewZoom = function (z) {
        cenas.add(this);
        window[Symbol.for('pokedeck.mapa.cena')] = this; // o aviso por tier usa pra saber quem está na tela
        this.__pdBruto = z; // o zoom que o jogo queria
        return original.call(this, z * fator);
      };
      aplicar();
      return true;
    });
    // Conta fora da tela não desenha quadros, mas a página não fica "escondida" (o PokeDeck desliga isso pra caçada não
    // parar). Aí o jogo segue criando golpes, números e bolas que não andam, e tudo aparece de uma vez na volta. Aqui
    // ele é avisado que não está desenhando, do mesmo jeito que o próprio jogo faz com a aba escondida.
    let ultimoQuadro = performance.now();
    const PARADAS = Symbol.for('pokedeck.paradas');
    const paradas = window[PARADAS] || (window[PARADAS] = { cenas: new Set(), segura: false }); // `segura`: durante o print do álbum (foto.js)
    (function quadro() {
      ultimoQuadro = performance.now();
      if (!paradas.segura && !leve.r.eco) for (const c of paradas.cenas) { // com a 🔋 o mapa fica parado de propósito
        paradas.cenas.delete(c);
        try { c.rendering = true; if (c.isCanvasBackingWiped && c.isCanvasBackingWiped()) c.recoverBakedTextures(); } catch {}
      }
      requestAnimationFrame(quadro);
    })();
    setInterval(() => {
      const c = window[Symbol.for('pokedeck.mapa.cena')];
      if (leve.r.eco || !c || c.rendering !== true || performance.now() - ultimoQuadro < 800) return;
      paradas.cenas.add(c);
      try { c.rendering = false; c.pendingFloats.clear(); } catch {}
    }, 200);
  }
  async function iniciarCamera() {
    webFrame.executeJavaScript('(' + cameraGancho.toString() + ')()').catch(() => {});
    const mandar = (f) => setTimeout(() => document.dispatchEvent(new CustomEvent('pokedeck:camera', { detail: String(f) })), 200);
    const ops = await ipcRenderer.invoke('game:opcoes').catch(() => null);
    let atual = (ops && ops.camera) || 1;
    if (atual !== 1) mandar(atual);
    ipcRenderer.on('deck:camera', (_e, f) => { atual = Number(f) || 1; mandar(atual); });
    // Rodinha do mouse em cima do mapa: para trás afasta, para frente aproxima, de 5 em 5% (até 100% mais longe).
    // Só em cima do mapa (canvas): nas janelas do jogo a rodinha continua rolando a lista normalmente.
    document.addEventListener('wheel', (e) => {
      if (!(e.target instanceof HTMLCanvasElement) || e.ctrlKey || !e.deltaY) return;
      e.preventDefault();
      const pct = Math.round((1 / atual - 1) * 100 / 5) * 5;
      const novo = Math.max(0, Math.min(100, pct + (e.deltaY > 0 ? 5 : -5)));
      if (novo === pct) return;
      atual = 1 / (1 + novo / 100);
      document.dispatchEvent(new CustomEvent('pokedeck:camera', { detail: String(atual) }));
      ipcRenderer.send('game:camera', atual);
    }, { passive: false, capture: true });
  }


  // ---------- 2f) ⚔ Tipos ----------
  // Embaixo do pokémon em campo: o tipo dele, contra quem ele é forte (o golpe do tipo dele dá 2x) e de quem ele
  // apanha muito. E, da caçada atual, os selvagens que apareceram (pela conexão do jogo, só escutando) com ▲ quando
  // o seu pokémon leva vantagem e ▼ quando é o contrário. A tabela e os tipos de cada espécie vêm do app.
  const tp = { dados: null, porNome: new Map(), porId: new Map(), ligado: true, local: null, selvagens: new Map(), sig: '', box: null };
  const tpNorm = (n) => chave(n).replace(/[^a-z0-9]/g, '');
  function tpEspecie(nome, sp) {
    if (sp && tp.porId.has(sp)) return tp.porId.get(sp);
    const n = tpNorm(nome);
    if (!n) return null;
    if (tp.porNome.has(n)) return tp.porNome.get(n);
    for (const [k, v] of tp.porNome) if (n.startsWith(k) && k.length >= 4) return v; // "Pikachu Lv 12", apelidos com sufixo
    return null;
  }
  // Na caçada o jogo limita: no máximo 2x e no mínimo ½x, sem 4x e sem imunidade. A tabela cheia só vale em ginásio.
  const tpMult = (atk, defs) => { const n = defs.reduce((m, d) => m * (tp.dados.tabela[atk][d] ?? 1), 1); return n > 1 ? 2 : n < 1 ? 0.5 : 1; };
  const tpInfo = (id) => tp.dados.tipos.find((t) => t.id === id);
  function tpAnalise(meus) {
    const ordem = tp.dados.tipos.map((t) => t.id);
    const forte = ordem.filter((t) => meus.some((m) => tp.dados.tabela[m][t] === 2));
    const apanha = ordem.map((t) => [t, tpMult(t, meus)]).filter(([, m]) => m >= 2).sort((a, b) => b[1] - a[1]);
    return { forte, apanha };
  }
  function tpConfronto(meus, deles, sp) {
    // Os golpes de verdade de quem está em campo (do app). Sem eles, vale o tipo do pokémon.
    const g = tp.golpes && tp.golpes.sp === sp && tp.golpes.contra[deles.join()];
    const ataque = g ? g.vezes : Math.max(...meus.map((m) => tpMult(m, deles)));
    const defesa = Math.max(...deles.map((d) => tpMult(d, meus)));
    if (ataque >= 2 && defesa < 2) return { s: 'up', txt: '▲', dica: `vantagem: ${g ? `${g.golpe} bate` : 'você bate'} ${ataque}x e ele bate no máximo ${defesa}x` };
    if (defesa >= 2 && ataque < 2) return { s: 'down', txt: '▼', dica: `desvantagem: ele bate ${defesa}x e você só ${ataque}x` };
    if (ataque < 1 && defesa <= 1) return { s: 'down', txt: '▼', dica: `seus golpes só dão ½x nele` };
    if (ataque >= 2 && defesa >= 2) return { s: 'eq', txt: '⇄', dica: `troca: os dois batem 2x` };
    return { s: 'eq', txt: '●', dica: `neutro: você bate ${ataque}x e ele ${defesa}x` };
  }
  const tpPill = (id, extra = '') => { const t = tpInfo(id); return t ? `<span class="phx-tp" style="--c:${t.cor}" title="${t.nome}">${t.icone} ${t.nome}${extra}</span>` : ''; };
  function tpSelvagens() {
    return [...tp.selvagens.values()].sort((a, b) => b.n - a.n).slice(0, 12).map((x) => ({ nome: x.nome, n: x.n, dex: x.dex, tipos: x.tipos, agora: Date.now() - x.em < 10 * 60000 })); // agora: no caminho até a caçada aparecem os de outras
  }
  // O jogo redesenha o painel da Equipe toda hora e leva junto o que estiver dentro. O bloco é um elemento só, que
  // é posto de volta na hora (pelo MutationObserver, antes de a tela ser desenhada), e o conteúdo só é refeito
  // quando muda o pokémon em campo ou aparece uma espécie nova. Assim ele não pisca.
  // O próprio jogo já mostra "Contra" (em quem cada pokémon bate forte), então aqui fica só o que ele não mostra:
  // o tipo, de quem o pokémon apanha e ▲/▼ nos selvagens da caçada.
  function tpLocal() { const local = localAtual(); if (local && local !== tp.local) { tp.local = local; tp.selvagens.clear(); } } // caçada nova: selvagens novos
  function mostrarTipos() {
    if (!tp.dados) return;
    tpLocal();
    const head = document.querySelector('.poke-field-head');
    const poke = tp.ligado && head ? pokemonEmCampo() : null;
    const esp = poke && tpEspecie(poke.nome);
    if (!esp) {
      // Sem pokémon em campo de verdade (ou desligado): tira. Se só o painel sumiu num redesenho, ele volta sozinho.
      if (tp.box && (!tp.ligado || head)) { tp.box.remove(); tp.sig = ''; }
      return;
    }
    if (!tp.box) { tp.box = document.createElement('div'); tp.box.className = 'phx-tipos'; }
    const caca = tpSelvagens().map((x) => ({ ...x, c: tpConfronto(esp.tipos, x.tipos, esp.id) })).filter((x) => x.c.s !== 'eq');
    const sig = esp.id + '|' + caca.map((x) => x.nome + x.c.s).sort().join(',');
    if (sig !== tp.sig) {
      tp.sig = sig;
      const { apanha } = tpAnalise(esp.tipos);
      const up = caca.filter((x) => x.c.s === 'up'), down = caca.filter((x) => x.c.s === 'down');
      const sv = (x) => `<span class="phx-t-s ${x.c.s}" title="${x.nome}: ${x.tipos.map((t) => tpInfo(t).nome).join('/')} · ${x.c.dica}">${x.c.txt} ${x.nome}</span>`;
      tp.box.innerHTML = `
        <div class="phx-t-l">${esp.tipos.map((t) => tpPill(t)).join('')}<span class="phx-t-r" title="Golpes desses tipos dão 2x no seu pokémon na caçada">🛡</span>${apanha.map(([t]) => tpPill(t)).join('')}</div>
        ${caca.length ? `<div class="phx-t-l phx-t-caca" title="Selvagens desta caçada em que o seu pokémon leva vantagem (▲) ou desvantagem (▼)">${[...up, ...down].slice(0, 6).map(sv).join('')}${caca.length > 6 ? `<i>+${caca.length - 6}</i>` : ''}</div>` : ''}`;
    }
    if (tp.box.previousElementSibling !== head) head.insertAdjacentElement('afterend', tp.box);
  }
  async function iniciarTipos() {
    tp.dados = await ipcRenderer.invoke('game:tipos').catch(() => null);
    if (!tp.dados || !tp.dados.especies) { tp.dados = null; return; }
    for (const [id, dex, nome, tipos] of tp.dados.especies) {
      const e = { id, dex, nome, tipos };
      tp.porId.set(id, e);
      const k = tpNorm(nome);
      if (!tp.porNome.has(k)) tp.porNome.set(k, e);
    }
    const ops = await ipcRenderer.invoke('game:opcoes').catch(() => null);
    tp.ligado = !ops || ops.tipos !== false;
    ipcRenderer.on('deck:tiposNoJogo', (_e, on) => { tp.ligado = !!on; tp.sig = ''; mostrarTipos(); });
    document.addEventListener('pokedeck:selvagem', (e) => {
      let d; try { d = JSON.parse(e.detail); } catch { return; }
      const esp = tpEspecie(d.nome, d.sp);
      if (!esp) return;
      const x = tp.selvagens.get(esp.id) || { nome: esp.nome, dex: esp.dex, tipos: esp.tipos, n: 0 };
      x.n++; x.em = Date.now();
      tp.selvagens.set(esp.id, x);
      if (tp.selvagens.size > 40) tp.selvagens.delete([...tp.selvagens.entries()].sort((a, b) => a[1].n - b[1].n)[0][0]); // fica com as mais comuns
    });
    const lerGolpes = async () => { if (!tp.ligado || !localAtual()) return; const g = await ipcRenderer.invoke('game:golpes').catch(() => null); tp.golpes = g && g.ok ? g : null; };
    setInterval(lerGolpes, 20000); setTimeout(lerGolpes, 8000);
  }

  // ---------- 3) Leitura para o app ----------
  function enviarLeitura() {
    const chip = findChip(), tr = lerTreinador(chip), sessao = lerSessao(), poke = pokemonEmCampo(), local = localAtual();
    const pct = chip ? parseInt(chip.getAttribute('aria-valuenow') || '', 10) : NaN; // quanto do nível já foi, em %
    if (tp.dados) tpLocal();
    ipcRenderer.send('game:leitura', {
      logado: !!chip,
      nick: tr.nick, nivel: tr.nivel, retrato: tr.retrato, ...lerSkin(), tipoDia: lerTipoDia(),
      xpFaltam: eta.faltam, xpPct: Number.isFinite(pct) ? pct : null, xphMedido: eta.medido ? Math.round(eta.medido) : null, xphPainel: sessao ? Math.round(sessao.xph) : null,
      sessaoMin: sessao ? sessao.minutos : null, etaMs: eta.ms !== null ? Math.round(eta.ms) : null, etaAprox: eta.aprox,
      eta: eta.ms !== null ? fmtDuration(eta.ms) : null, etaHora: eta.ms ? fmtClock(eta.ms) : null,
      local, pokemon: poke, url: location.pathname, selvagens: tp.dados ? tpSelvagens() : [],
    });
  }

  // ---------- Laços ----------
  function iniciar() {
    // O que o PokeDeck põe nos painéis do jogo. O jogo redesenha os painéis várias vezes por segundo: se levou um bloco
    // nosso junto, ele volta na hora (antes de a tela ser desenhada, sem piscar); se não, basta conferir 4 vezes por segundo.
    // Com a conta fora da tela ninguém vê os blocos, então eles esperam ela voltar.
    let agendado = false, desenhadoEm = 0, depois = null;
    const tentar = (f) => { try { f(); } catch {} };
    const desenhar = () => {
      clearTimeout(depois); depois = null; desenhadoEm = Date.now();
      if (!ritmo.visivel) return;
      if (carregado) { tentar(mostrarNaSessao); tentar(mostrarNosCartoes); }
      tentar(mostrarExtras); tentar(mostrarTipos);
      noLugar = [...document.querySelectorAll('.phx-extra, .phx-rec-run, .phx-tipos')];
    };
    let noLugar = [];
    new MutationObserver(() => {
      if (!carregado || agendado || !ritmo.visivel) return;
      if (Date.now() - desenhadoEm < 250 && noLugar.every((el) => el.isConnected)) { if (!depois) depois = setTimeout(desenhar, 250); return; }
      agendado = true;
      queueMicrotask(() => { agendado = false; desenhar(); });
    }).observe(document.documentElement, { childList: true, subtree: true });
    aoMudarRitmo.push(() => { if (ritmo.visivel) { medidoEm = 0; tentar(tickEta); desenhar(); tentar(encaixarEco); } });
    // Um relógio só pra tudo. Fora da tela, o que só serve pros números do app anda de 5 em 5 s, junto com a leitura.
    let volta = 0;
    setInterval(() => {
      const n = ++volta, tela = ritmo.visivel;
      tentar(vigiarShiny);
      tentar(vigiarDesafio);
      if (tela || n % 5 === 0) tentar(tickEta);
      if (tela) tentar(encaixarEco);
      if (tela ? n % 2 === 0 : n % 5 === 0) { voltarProJogo().catch(() => {}); if (carregado) tentar(registrar); }
      if (tela && n % 2 === 0) desenhar();
      if (n % 5 === 0) tentar(enviarLeitura);
    }, 1000);
    setTimeout(() => { try { enviarLeitura(); } catch {} }, 1500);
    setTimeout(() => { try { vigiarTier(); } catch {} }, 3000);
    setTimeout(() => { iniciarCamera().catch(() => {}); }, 3000);
    setTimeout(() => { iniciarTipos().catch(() => {}); }, 2000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar, { once: true });
  else iniciar();
})();
