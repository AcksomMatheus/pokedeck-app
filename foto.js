// 📸 O que roda dentro da página do jogo na hora do print do álbum: acha o pokémon no mapa ou o cartão de captura, deixa
// só ele à mostra e diz qual pedaço da tela fotografar. Só mexe no que é desenhado na página; nada é mandado pro jogo.
// As funções vão pra página como texto (executeJavaScript), então não podem usar nada daqui de fora.

// Espera o cartão "X capturado!" desta captura ficar pronto, com o pokémon grande, e guarda uma cópia dele: o jogo tira
// o cartão da tela em uns 2 s, e a conta do fundo pode demorar mais que isso pra ser fotografada.
function esperarCartaoNaPagina(chave, sp, nome, prazo) {
  const GUARDA = Symbol.for('pokedeck.foto');
  const g = window[GUARDA] || (window[GUARDA] = { copias: new Map(), usados: new WeakSet() });
  const fim = Date.now() + prazo;
  const simples = (t) => String(t || '').toLowerCase();
  const doPokemon = (el) => {
    const frase = simples((el.querySelector('.pm-capbar-frase') || {}).textContent);
    if (nome && frase.includes(simples(nome))) return true;
    return !!sp && [...el.querySelectorAll('img')].some((i) => simples(decodeURIComponent(i.getAttribute('src') || '')).includes(`/${simples(sp)}.`));
  };
  return new Promise((pronto) => {
    const olhar = () => {
      for (const el of document.querySelectorAll('.pm-capbar.caught.fim')) {
        if (g.usados.has(el) || !doPokemon(el)) continue;
        g.usados.add(el);
        g.copias.set(chave, { el, copia: el.cloneNode(true), pai: el.parentElement });
        setTimeout(() => g.copias.delete(chave), 120000);
        return pronto(true);
      }
      if (Date.now() > fim) return pronto(false);
      setTimeout(olhar, 150);
    };
    olhar();
  });
}

// Antes de a conta entrar na janela invisível: o jogo só volta a criar golpes, números e bolas depois do print.
function segurarNaPagina() {
  const cena = window[Symbol.for('pokedeck.mapa.cena')], P = Symbol.for('pokedeck.paradas');
  const p = window[P] || (window[P] = { cenas: new Set(), segura: false });
  p.segura = true;
  if (cena && cena.rendering === true) { cena.rendering = false; p.cenas.add(cena); }
}

// Prepara a página e devolve o pedaço a fotografar ({ x, y, width, height } em pixels da página), ou null se não há o
// que mostrar (o pokémon já sumiu, o mapa ainda está carregando). `limpar` esconde os painéis do jogo: só na janela
// invisível, pra conta que está na sua tela não piscar.
async function prepararNaPagina({ momento, bicho, chave, limpar, prazo }) {
  const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
  const quadro = () => Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), dorme(1500)]);
  const cena = window[Symbol.for('pokedeck.mapa.cena')], g = window[Symbol.for('pokedeck.foto')];
  const fim = Date.now() + prazo;
  // Se o app desistir de esperar (desfazerNaPagina troca a vez), esta preparação não pode mais mexer na página.
  const VEZ = Symbol.for('pokedeck.foto.vez'), vez = window[VEZ] = {};
  const valendo = () => window[VEZ] === vez;
  const esconder = () => {
    if (!limpar || !valendo()) return;
    const tela = cena && cena.game && cena.game.canvas;
    if (tela) tela.setAttribute('data-pokedeck-foto', '');
    const css = document.createElement('style');
    css.id = 'pokedeck-foto';
    css.textContent = 'body *{visibility:hidden!important}[data-pokedeck-foto],[data-pokedeck-foto] *{visibility:visible!important}';
    document.head.append(css);
  };
  const recorte = (cx, cy, largura) => {
    const width = Math.round(Math.min(innerWidth, largura, innerHeight * 16 / 9)), height = Math.round(width * 9 / 16);
    const dentro = (v, max) => Math.round(Math.max(0, Math.min(max, v)));
    return { x: dentro(cx - width / 2, innerWidth - width), y: dentro(cy - height / 2, innerHeight - height), width, height };
  };
  const mapaPronto = () => !!cena && cena.instanceLoadDone !== false;
  // O que ficou no ar desde que a conta saiu da tela termina depressa, em vez de sair no print.
  const assentar = async () => {
    await quadro();
    if (!limpar || !cena) return;
    try { if (cena.isCanvasBackingWiped && cena.isCanvasBackingWiped()) cena.recoverBakedTextures(); } catch {}
    const t = cena.tweens;
    if (!t || typeof t.timeScale !== 'number') return;
    t.timeScale = 30;
    await dorme(200);
    t.timeScale = 1;
  };

  await assentar();
  if (!valendo()) return null;
  if (momento === 'pego') {
    const c = g && g.copias.get(chave);
    if (!c) return null;
    g.copias.delete(chave);
    let el = c.el;
    if (limpar || !el.isConnected || el.classList.contains('sai')) {
      el = c.copia;
      el.classList.remove('sai', 'ancorada', 'embaixo', 'fora');
      el.setAttribute('data-pokedeck-foto', '');
      const pai = c.pai && c.pai.isConnected ? c.pai : document.querySelector('.pokemu') || document.body;
      for (const [p, v] of Object.entries({ position: 'fixed', inset: '50% auto auto 50%', margin: '0', translate: '-50% -50%', opacity: '1', transition: 'none', animation: 'none', 'z-index': '2147483647' })) el.style.setProperty(p, v, 'important');
      pai.append(el);
      while (limpar && !mapaPronto() && Date.now() < fim) await dorme(100);
      if (!valendo()) { el.remove(); return null; }
      esconder();
    }
    await Promise.race([Promise.all([...el.querySelectorAll('img')].map((i) => i.decode().catch(() => {}))), dorme(1500)]);
    await quadro();
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return null;
    return recorte(r.left + r.width / 2, r.top + r.height / 2, Math.max(r.width * 1.7, r.height * 1.25 * 16 / 9));
  }

  // Apareceu: espera o mapa e a figura dele carregarem; se ele sumir antes, não há o que fotografar.
  const QUADRADO = 64;
  const lugar = () => {
    const v = mapaPronto() && cena.views && cena.views.get(bicho);
    if (!v || v.culled || !v.container || (v.sprite && v.sprite.visible === false) || typeof cena.mundoNaTela !== 'function') return null;
    const { x, y } = v.container;
    const antes = cena.rendering;
    cena.rendering = true; // com ele desligado o jogo não faz esta conta
    try { return cena.mundoNaTela({ left: x - QUADRADO, right: x, top: y - QUADRADO, bottom: y }); } finally { cena.rendering = antes; }
  };
  const vivo = () => { const v = cena && cena.views && cena.views.get(bicho); return !!v && !(v.healthPercent <= 0); };
  while (vivo() && !lugar() && Date.now() < fim) await dorme(100);
  if (!vivo() || !lugar()) return null;
  esconder();
  await quadro();
  const r = vivo() && lugar();
  return r ? recorte(r.left + r.width / 2, r.top + r.height / 2, Math.max(420, r.width * 10)) : null;
}

function desfazerNaPagina() {
  window[Symbol.for('pokedeck.foto.vez')] = null;
  const p = window[Symbol.for('pokedeck.paradas')];
  if (p) { p.segura = false; for (const c of p.cenas) c.rendering = true; p.cenas.clear(); }
  const css = document.getElementById('pokedeck-foto');
  if (css) css.remove();
  for (const el of document.querySelectorAll('[data-pokedeck-foto]')) { if (el instanceof HTMLCanvasElement) el.removeAttribute('data-pokedeck-foto'); else el.remove(); }
}

const chamar = (wc, f, ...args) => wc.executeJavaScript(`(${f.toString()})(${args.map((a) => JSON.stringify(a === undefined ? null : a)).join(',')})`);
module.exports = {
  esperarCartao: (wc, chave, sp, nome, prazo) => chamar(wc, esperarCartaoNaPagina, chave, sp, nome, prazo),
  segurar: (wc) => chamar(wc, segurarNaPagina),
  preparar: (wc, o) => chamar(wc, prepararNaPagina, o),
  desfazer: (wc) => chamar(wc, desfazerNaPagina),
};
