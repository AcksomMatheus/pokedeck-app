// A caçada de mentirinha: o bonequinho da conta anda por um mapinha com o pokémon em campo atrás e encontra os
// selvagens do local de verdade. É só enfeite: nada daqui vira captura, XP ou clique no jogo.
window.Cacada = (() => {
  const JOGO = 'https://pokehunt.com.br/assets/pokemon', ALTO = 104, NITIDO = 2;
  const PARADO = matchMedia('(prefers-reduced-motion: reduce)');
  // Colunas da folha do bonequinho (costas, direita, frente, esquerda) e a linha da folha de cada pokémon.
  const LADO = { cima: 0, dir: 1, baixo: 2, esq: 3 }, LINHA = { baixo: 0, dir: 2, cima: 4, esq: 6 };
  const CHAO = {
    grama: { base: '#6fbf5a', pinta: ['#63b04f', '#7fcc68', '#5aa548'], trilha: '#d9bd82', borda: '#c3a266', topo: 'arvore' },
    caverna: { base: '#8a7466', pinta: ['#7d685b', '#988173', '#735f53'], trilha: '#a58e7d', borda: '#7a6558', topo: 'pedra' },
    montanha: { base: '#c0946a', pinta: ['#b2875e', '#cca279', '#a67b54'], trilha: '#dcb98f', borda: '#b28b62', topo: 'pedra' },
    areia: { base: '#ecd79a', pinta: ['#e2ca88', '#f4e3b2', '#d8bf7c'], trilha: '#f5e6ba', borda: '#dcc68b', topo: 'mar' },
    predio: { base: '#a9adc2', pinta: ['#9da1b7', '#b4b8cb', '#9da1b7'], trilha: '#c3b1c9', borda: '#9e8ca6', topo: 'parede' },
  };
  const figuras = new Map(), cenas = new Set();
  function figura(url) {
    let i = figuras.get(url);
    if (!i) {
      i = new Image();
      i.onload = () => { i.ok = true; for (const c of cenas) c.sujo = true; };
      i.onerror = () => { i.ruim = true; };
      i.src = url;
      figuras.set(url, i);
      if (figuras.size > 60) figuras.delete(figuras.keys().next().value);
    }
    return i;
  }
  // Sorteio com semente: o mapinha de cada local sai sempre igual.
  function sorteio(texto) {
    let s = 7;
    for (const c of texto) s = (s * 31 + c.charCodeAt(0)) >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  const entre = (a, b) => a + Math.random() * (b - a);

  function pintarChao(larg, d) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), k = CHAO[d.chao] || CHAO.grama, r = sorteio(d.local || d.chao), moitas = [];
    c.width = larg; c.height = ALTO;
    const q = (cor, a, b, l, h) => { x.fillStyle = cor; x.fillRect(Math.round(a), Math.round(b), l, h); };
    q(k.base, 0, 0, larg, ALTO);
    if (d.chao === 'predio') for (let i = 0; i < larg; i += 16) for (let j = 0; j < ALTO; j += 16) if ((i + j) % 32) q('#b6bace', i, j, 16, 16);
    for (let i = 0; i < larg / 2.2; i++) { const a = r() * larg, b = 18 + r() * (ALTO - 18), cor = k.pinta[Math.floor(r() * 3)]; q(cor, a, b, 2, 1); if (d.chao === 'grama') { q(cor, a - 1, b - 1, 1, 1); q(cor, a + 2, b - 1, 1, 1); } }
    // A trilha atravessa o mapa em ondas, com a borda mais escura.
    const giro = r() * 6, meio = (i) => 68 + Math.sin(i / 34 + giro) * 6;
    for (let i = 0; i < larg; i += 2) q(k.borda, i, meio(i) - 9, 2, 20);
    for (let i = 0; i < larg; i += 2) q(k.trilha, i, meio(i) - 8, 2, 17);
    for (let i = 0; i < larg / 9; i++) q(k.borda, r() * larg, 62 + r() * 12, 2, 1);
    if (k.topo === 'arvore') for (let i = -6; i < larg; i += 17) { const b = Math.floor(r() * 3); q('#2c6b3a', i, b + 2, 18, 14); q('#2c6b3a', i + 2, b, 14, 18); q('#3f8d4a', i + 1, b + 2, 15, 10); q('#3f8d4a', i + 3, b, 11, 14); q('#58ab5c', i + 4, b + 1, 7, 6); q('#7cc474', i + 5, b + 2, 3, 2); q('#7a5534', i + 7, b + 17, 4, 5); q('rgba(20,50,30,.28)', i + 2, b + 21, 14, 2); }
    if (k.topo === 'pedra') { const f = d.chao === 'caverna' ? ['#4b3d38', '#5f4f47', '#776358'] : ['#7c5a3c', '#97704c', '#b48a61']; for (let i = -4; i < larg; i += 15) { const h = 14 + Math.floor(r() * 7); q(f[0], i, 0, 16, h); q(f[1], i + 1, 0, 13, h - 3); q(f[2], i + 3, 2, 6, h - 10); } }
    if (k.topo === 'mar') { q('#4ea3df', 0, 0, larg, 16); q('#7cc1ee', 0, 13, larg, 2); q('#fff', 0, 16, larg, 2); for (let i = 0; i < larg / 14; i++) q('#a5d8f7', r() * larg, 2 + r() * 9, 5, 1); }
    if (k.topo === 'parede') { q('#5b5f7a', 0, 0, larg, 18); q('#777c9c', 0, 0, larg, 13); for (let i = 8; i < larg; i += 38) { q('#3f4359', i, 3, 18, 8); q('#8fd0ff', i + 1, 4, 16, 6); } }
    for (let i = 0; i < larg / 30; i++) {
      const a = 8 + r() * (larg - 28), b = r() < 0.5 ? 27 + r() * 8 : 87 + r() * 6;
      if (d.chao === 'grama') moitas.push([a, b]);
      else if (d.chao === 'areia') { q('#fff3d2', a, b, 4, 2); q('#e58f7b', a + 1, b, 2, 2); } else if (d.chao !== 'predio') { q('rgba(0,0,0,.25)', a, b + 5, 9, 2); q(k.pinta[2], a, b, 9, 6); q(k.pinta[1], a + 1, b, 5, 3); }
    }
    for (const [a, b] of moitas) for (let i = 0; i < 18; i += 6) { q('#2f7d3d', a + i, b, 5, 7); q('#4ba452', a + i + 1, b - 2, 1, 6); q('#4ba452', a + i + 3, b - 1, 1, 5); q('#86d07a', a + i + 2, b, 1, 4); }
    return c;
  }

  class Cena {
    constructor(tela) {
      this.tela = tela; this.x = tela.getContext('2d'); this.d = null; this.larg = 0; this.visivel = true; this.sujo = true;
      this.eu = { x: 40, y: 70, lado: 'dir', passo: 0, anda: false }; this.meu = { x: 16, y: 70, lado: 'dir', passo: 0, anda: false };
      this.eles = []; this.po = []; this.fase = 'pausa'; this.t = 0; this.nascer = 0; this.vez = 0; this.relogio = 0;
    }
    medir() {
      const w = Math.max(120, Math.round((this.tela.clientWidth || 320) * ALTO / (this.tela.clientHeight || 200)));
      if (w === this.larg) return;
      this.larg = w; this.tela.width = w * NITIDO; this.tela.height = ALTO * NITIDO; this.fundo = null; this.sujo = true;
      for (const b of [this.eu, this.meu, ...this.eles]) b.x = Math.min(b.x, w - 18);
    }
    dados(d) {
      const chave = `${d.local}|${d.chao}`;
      if (chave !== this.chave) { this.chave = chave; this.fundo = null; this.eles = []; this.fase = 'pausa'; this.t = 0; this.nascer = 0; }
      this.d = d; this.sujo = true;
      const sps = d.eles.map((e) => e.sp).join();
      if (sps !== this.sps) { this.sps = sps; this.eles = this.eles.filter((e) => e === this.alvo || d.eles.some((n) => n.sp === e.sp)); }
    }
    novo() {
      const n = this.d.eles[this.vez++ % this.d.eles.length];
      let x = 0, y = 0;
      for (let i = 0; i < 12; i++) { x = entre(24, this.larg - 24); y = entre(52, ALTO - 8); if ([this.eu, ...this.eles].every((b) => Math.hypot(b.x - x, (b.y - y) * 1.6) > 44)) break; }
      this.eles.push({ sp: n.sp, q: n.q, x, y, lado: 'baixo', passo: 0, anda: false, idade: 0, vida: 1, ate: 0, some: 0 });
      this.poeira(x, y, this.d.chao === 'grama' ? '#4ba452' : '#e9dcc6', 7);
    }
    poeira(x, y, cor, n, forca = 26) { for (let i = 0; i < n; i++) { const a = (Math.PI * 2 * i) / n + Math.random(); this.po.push({ x, y: y - 4, vx: Math.cos(a) * forca, vy: Math.sin(a) * forca * 0.6 - 16, t: 0.5 + Math.random() * 0.3, cor }); } }
    texto(x, y, s, cor) { this.po.push({ x, y, vx: 0, vy: -14, t: 1, s, cor }); }
    // Anda um eixo de cada vez, como no jogo. Devolve true quando chega.
    andar(b, x, y, v, dt) {
      const dx = x - b.x, dy = y - b.y, k = v * dt;
      if (Math.abs(dx) <= k && Math.abs(dy) <= k) { b.x = x; b.y = y; b.anda = false; return true; }
      b.anda = true; b.passo += dt;
      if (Math.abs(dx) > k) { b.x += Math.sign(dx) * k; b.lado = dx > 0 ? 'dir' : 'esq'; } else { b.x = x; b.y += Math.sign(dy) * k; b.lado = dy > 0 ? 'baixo' : 'cima'; }
      return false;
    }
    fases(f) { this.fase = f; this.t = 0; }
    viver(dt) {
      this.relogio += dt; this.t += dt;
      const d = this.d, { eu, meu } = this;
      for (const p of this.po) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (!p.s) p.vy += 60 * dt; }
      this.po = this.po.filter((p) => p.t > 0);
      if (d.parada) { eu.anda = meu.anda = false; eu.lado = 'baixo'; this.eles = []; this.alvo = null; this.fase = 'pausa'; this.andar(meu, Math.max(14, eu.x - 24), eu.y, 40, dt); return; }
      this.nascer -= dt;
      if (d.eles.length && this.eles.length < Math.min(3, Math.floor(this.larg / 60)) && this.nascer <= 0) { this.novo(); this.nascer = entre(1.2, 2.6); }
      for (const e of this.eles) {
        e.idade += dt;
        if (e === this.alvo) continue;
        if (e.ate <= 0) { e.ate = entre(1.5, 4); e.px = Math.max(20, Math.min(this.larg - 20, e.x + entre(-26, 26))); e.py = Math.max(50, Math.min(ALTO - 6, e.y + entre(-10, 10))); }
        e.ate -= dt;
        this.andar(e, e.px, e.py, 13, dt);
      }
      // O pokémon da conta segue o treinador, menos na hora de lutar.
      const emLuta = this.fase === 'luta' || this.fase === 'bola' || this.fase === 'dentro' || this.fase === 'fim';
      if (!emLuta && Math.hypot(meu.x - eu.x, meu.y - eu.y) > 31) this.andar(meu, eu.x - (eu.lado === 'dir' ? 30 : eu.lado === 'esq' ? -30 : 0), eu.y - (eu.lado === 'baixo' ? 20 : eu.lado === 'cima' ? -20 : 0), 46, dt); else if (!emLuta) meu.anda = eu.anda && this.fase === 'ir';
      const a = this.alvo;
      if (this.fase === 'pausa') {
        eu.anda = false;
        if (this.t > 0.7) {
          const prontos = this.eles.filter((e) => e.idade > 0.6), perto = prontos[Math.floor(Math.random() * prontos.length)];
          if (perto) { this.alvo = perto; perto.anda = false; const lado = perto.x > 64 && (perto.x > this.larg - 64 || eu.x < perto.x) ? -1 : 1; this.vai = { x: Math.max(16, Math.min(this.larg - 16, perto.x + lado * 50)), y: perto.y, lado }; this.fases('ir'); }
        }
      } else if (this.fase === 'ir') {
        if (this.andar(eu, this.vai.x, this.vai.y, 38, dt)) { eu.lado = this.vai.lado < 0 ? 'dir' : 'esq'; a.lado = this.vai.lado < 0 ? 'esq' : 'dir'; a.susto = 0.5; this.golpes = 0; this.fases('luta'); }
      } else if (this.fase === 'luta') {
        a.susto -= dt;
        const chegou = this.andar(meu, a.x + this.vai.lado * 24, a.y + 1, 80, dt);
        if (!chegou) this.t = 0; else {
          meu.lado = eu.lado;
          if (this.t > 0.3 + this.golpes * 0.45) { this.golpes++; meu.bote = 0.22; a.pisca = 0.3; a.vida = Math.max(0.12, 1 - this.golpes * 0.3); this.poeira(a.x, a.y - 6, '#fff2a8', 6, 34); }
          if (this.golpes >= 3 && this.t > 1.6) { this.pega = Math.random() < 0.7; this.fases('bola'); }
        }
      } else if (this.fase === 'bola') {
        if (this.t > 0.5) { this.poeira(a.x, a.y - 6, '#fff', 8, 30); this.fases('dentro'); }
      } else if (this.fase === 'dentro') {
        if (this.t > 1.5) {
          if (this.pega) { this.poeira(a.x, a.y - 4, '#ffe27a', 12, 40); this.eles = this.eles.filter((e) => e !== a); } else { a.some = 0.6; this.poeira(a.x, a.y - 4, '#ff6b7a', 8, 34); this.texto(a.x, a.y - 22, '+XP', '#ffe27a'); }
          this.fases('fim');
        }
      } else if (this.fase === 'fim') {
        if (a.some > 0) a.some = Math.max(0.01, a.some - dt);
        if (this.t > 0.7) { this.eles = this.eles.filter((e) => e !== a); this.alvo = null; this.fases('pausa'); }
      }
      for (const b of [meu, ...this.eles]) { if (b.bote > 0) b.bote -= dt; if (b.pisca > 0) b.pisca -= dt; }
    }
    sombra(b, l) { const x = this.x; x.fillStyle = 'rgba(10,14,30,.28)'; x.beginPath(); x.ellipse(b.x, b.y, l, l * 0.38, 0, 0, Math.PI * 2); x.fill(); }
    // Recorta um quadro; de branco, serve pro golpe e pra entrada na bola.
    quadro(i, sx, sy, l, h, x, y, k = 1, branco = 0) {
      let f = i;
      if (branco) {
        const t = this.tmp || (this.tmp = document.createElement('canvas')), c = t.getContext('2d');
        t.width = l; t.height = h; c.drawImage(i, sx, sy, l, h, 0, 0, l, h);
        c.globalCompositeOperation = 'source-atop'; c.fillStyle = `rgba(255,255,255,${branco})`; c.fillRect(0, 0, l, h);
        f = t; sx = sy = 0;
      }
      this.x.drawImage(f, sx, sy, l, h, x - (l * k) / 2, y - h * k, l * k, h * k);
    }
    pokemon(b, k = 1, branco = 0) {
      const cod = encodeURIComponent(b.sp), i = figura(`${JOGO}/walk/${cod}.png`), bote = b.bote > 0 ? Math.sin((b.bote / 0.22) * Math.PI) * 7 * (b.lado === 'esq' ? -1 : 1) : 0;
      this.sombra(b, 9 * k);
      if (i.ok && b.q) {
        const l = i.naturalWidth / b.q, h = i.naturalHeight / 8;
        // O meio do quadro é o corpo: os pés ficam uns 10 px abaixo dele.
        this.quadro(i, (Math.floor((b.anda ? b.passo * 9 : this.relogio * 3.5)) % b.q) * l, LINHA[b.lado] * h, l, h, b.x + bote, b.y + (h / 2 - 9) * k, k, branco);
      } else if (i.ruim || !b.q) {
        const m = figura(`${JOGO}/gba/icons/${cod}.png`);
        if (m.ok) this.quadro(m, m.naturalWidth > m.naturalHeight ? (Math.floor(this.relogio * 4) % 2) * 32 : 0, 0, 32, 32, b.x + bote, b.y + 3, k, branco);
      }
    }
    treinador() {
      const { eu, d } = this, f = d.folha ? figura(d.folha) : null;
      if (d.fundador) { const x = this.x, p = 1 + Math.sin(this.relogio * 4) * 0.08; x.strokeStyle = d.luz; x.lineWidth = 1.2; x.globalAlpha = 0.85; x.beginPath(); x.ellipse(eu.x, eu.y - 1, 14 * p, 5.5 * p, 0, 0, Math.PI * 2); x.stroke(); x.globalAlpha = 1; }
      this.sombra(eu, 10);
      if (f && f.ok) {
        const l = f.naturalWidth / 4, linhas = d.quadros, h = f.naturalHeight / linhas, q = eu.anda && linhas > 1 ? 1 + (Math.floor(eu.passo * 7) % (linhas - 1)) : 0;
        this.quadro(f, LADO[eu.lado] * l, q * h, l, h, eu.x, eu.y + 3); // no tamanho do jogo, sem esticar nem espremer
      } else if (d.img) {
        const i = figura(d.img), k = 44 / (i.naturalHeight || 64);
        if (i.ok) this.quadro(i, 0, 0, i.naturalWidth, i.naturalHeight, eu.x, eu.y + 1 - (eu.anda ? Math.abs(Math.sin(eu.passo * 12)) * 2 : 0), k);
      }
    }
    desenhar() {
      const { x, d, eu, meu, alvo } = this;
      if (!this.fundo) this.fundo = pintarChao(this.larg, d);
      x.setTransform(NITIDO, 0, 0, NITIDO, 0, 0); x.imageSmoothingEnabled = false;
      x.drawImage(this.fundo, 0, 0);
      const tudo = this.eles.map((e) => ({ y: e.y, f: () => this.selvagem(e) }));
      tudo.push({ y: eu.y, f: () => this.treinador() });
      if (d.meu) { meu.sp = d.meu.sp; meu.q = d.meu.q; tudo.push({ y: meu.y - 0.1, f: () => this.pokemon(meu) }); }
      for (const b of tudo.sort((p, q) => p.y - q.y)) b.f();
      if (alvo && (this.fase === 'bola' || this.fase === 'dentro')) {
        const i = figura(`${JOGO}/gba/items/poke_ball.png`), k = this.fase === 'bola' ? this.t / 0.5 : 1, bx = eu.x + (alvo.x - eu.x) * k, by = eu.y - 20 + (alvo.y + 14 - eu.y) * k - Math.sin(k * Math.PI) * 24;
        if (i.ok) { x.save(); x.translate(bx, by); x.rotate(this.fase === 'bola' ? this.t * 16 : this.t > 0.35 ? Math.sin((this.t - 0.35) * 17) * 0.35 : 0); x.drawImage(i, -7, -7, 14, 14); x.restore(); }
      }
      for (const p of this.po) { x.globalAlpha = Math.min(1, p.t * 2.4); if (p.s) { x.font = '800 9px ui-rounded, system-ui, sans-serif'; x.textAlign = 'center'; x.lineWidth = 2.4; x.strokeStyle = 'rgba(20,16,40,.8)'; x.strokeText(p.s, p.x, p.y); x.fillStyle = p.cor; x.fillText(p.s, p.x, p.y); } else { x.fillStyle = p.cor; x.fillRect(p.x, p.y, 2, 2); } }
      x.globalAlpha = 1;
      if (d.noite) { x.fillStyle = 'rgba(16,22,74,.38)'; x.fillRect(0, 0, this.larg, ALTO); }
      if (d.parada) { x.font = '800 10px ui-rounded, system-ui, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { const k = (this.relogio * 0.5 + i / 3) % 1; x.globalAlpha = Math.sin(k * Math.PI); x.fillText('z', eu.x + 12 + k * 10, eu.y - 40 - k * 18); } x.globalAlpha = 1; }
    }
    selvagem(e) {
      const { x } = this, meu = e === this.alvo;
      if (meu && this.fase === 'dentro') { const k = 1 - this.t / 0.3; if (k > 0) this.pokemon(e, Math.max(0.05, k), 0.95); return; }
      if (meu && this.fase === 'fim') { if (e.some <= 0) return; x.globalAlpha = Math.min(1, e.some * 1.8); }
      this.pokemon(e, Math.min(1, 0.3 + e.idade * 2.4), e.pisca > 0 && Math.floor(e.pisca * 18) % 2 ? 0.8 : 0);
      x.globalAlpha = 1;
      if (meu && this.fase === 'luta') {
        x.fillStyle = 'rgba(12,14,30,.75)'; x.fillRect(e.x - 12, e.y - 33, 24, 4);
        x.fillStyle = e.vida > 0.5 ? '#45e39b' : e.vida > 0.25 ? '#ffcb3d' : '#ff6b7a'; x.fillRect(e.x - 11, e.y - 32, 22 * e.vida, 2);
        if (e.susto > 0) { x.font = '900 12px system-ui, sans-serif'; x.textAlign = 'center'; x.lineWidth = 3; x.strokeStyle = '#fff'; x.strokeText('!', e.x, e.y - 37); x.fillStyle = '#e2323e'; x.fillText('!', e.x, e.y - 37); }
      }
    }
  }

  const olho = 'IntersectionObserver' in window ? new IntersectionObserver((l) => { for (const e of l) if (e.target._cena) e.target._cena.visivel = e.isIntersecting; if (l.some((e) => e.isIntersecting)) ligar(); }, { rootMargin: '40px' }) : null;
  let rodando = false, antes = 0;
  // 30 quadros por segundo, e só com alguma caçada aparecendo na tela.
  function laco(t) {
    for (const c of cenas) if (!c.tela.isConnected) { cenas.delete(c); if (olho) olho.unobserve(c.tela); }
    const vivas = document.hidden ? [] : [...cenas].filter((c) => c.visivel && c.d);
    if (!vivas.length) { rodando = false; return; }
    if (t - antes >= 31) {
      const dt = Math.min(0.1, (t - antes) / 1000); antes = t;
      for (const c of vivas) {
        c.medir();
        if (PARADO.matches) { if (!c.sujo) continue; c.sujo = false; c.nascer = 0; if (!c.eles.length && c.d.eles.length && !c.d.parada) { c.novo(); c.po = []; c.eles[0].idade = 1; } } else c.viver(dt);
        c.desenhar();
      }
    }
    requestAnimationFrame(laco);
  }
  function ligar() { if (!rodando && !document.hidden) { rodando = true; antes = performance.now() - 40; requestAnimationFrame(laco); } }
  document.addEventListener('visibilitychange', ligar);

  // d: { local, chao, noite, parada, folha, quadros, img, fundador, luz, meu: { sp, q } | null, eles: [{ sp, q }] }. q = quadros da caminhada.
  function mostrar(tela, d) {
    if (!tela._cena) { tela._cena = new Cena(tela); cenas.add(tela._cena); if (olho) olho.observe(tela); }
    tela._cena.dados(d);
    ligar();
  }
  return { mostrar };
})();
