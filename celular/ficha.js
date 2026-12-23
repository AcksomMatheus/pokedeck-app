// A ficha do pokémon: os detalhes de uma captura, no estilo da tela do jogo. O PC (aba Capturas) e a página do
// celular usam este mesmo arquivo. A nota já vem pronta do app (nota.js); aqui é só desenho e animação.
window.Ficha = (() => {
  const SITE = 'https://pokehunt.com.br/assets';
  const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n, min = 0, max = min) => n.toLocaleString('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max });
  const IVS = [['HP', 'hp'], ['Ataque', 'atk'], ['Defesa', 'def'], ['Atq. esp.', 'spa'], ['Def. esp.', 'spd'], ['Velocidade', 'spe']];
  const BOLAS = { free: 'Free Ball', poke: 'Poké Ball', great: 'Great Ball', ultra: 'Ultra Ball', master: 'Master Ball' };
  const bola = (b) => `${SITE}/pokemon/gba/items/${b === 'free' || !BOLAS[b] ? 'poke' : b}_ball.png`;
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');

  // Radar dos IVs, na mesma ordem do jogo: HP em cima, depois Ataque, Defesa, Velocidade, Def. esp. e Atq. esp.
  const VOLTA = [0, 1, 2, 5, 4, 3], CX = 110, CY = 100, R = 66;
  const ponto = (i, k) => { const a = (Math.PI / 3) * i - Math.PI / 2; return [CX + Math.cos(a) * R * k, CY + Math.sin(a) * R * k]; };
  const forma = (f) => VOLTA.map((s, i) => ponto(i, f(s)).map((v) => v.toFixed(1)).join(',')).join(' ');
  const desenho = (iv) => forma((s) => Math.max(0.03, iv[s] / 31));
  function radar(iv, melhor) {
    return `<svg class="f-radar" viewBox="0 0 220 200" role="img" aria-label="${IVS.map(([n], i) => `${n} ${iv[i]}`).join(', ')}">
      ${[1, 2 / 3, 1 / 3].map((k) => `<polygon class="f-teia" points="${forma(() => k)}"/>`).join('')}
      ${VOLTA.map((s, i) => { const [x, y] = ponto(i, 1); return `<line class="f-teia" x1="${CX}" y1="${CY}" x2="${x}" y2="${y}"/>`; }).join('')}
      ${melhor ? `<polygon class="f-melhor" points="${desenho(melhor)}"/>` : ''}
      <polygon class="f-area" points="${desenho(iv)}"/>
      ${VOLTA.map((s, i) => { const [x, y] = ponto(i, Math.max(0.03, iv[s] / 31)); return `<circle class="f-no${iv[s] >= 28 ? ' ouro' : ''}" cx="${x}" cy="${y}" r="3.4"/>`; }).join('')}
      ${VOLTA.map((s, i) => { const [x, y] = ponto(i, 1.3); return `<image href="${SITE}/ui/ico-b/st-${IVS[s][1]}.png" x="${x - 11}" y="${y - 11}" width="22" height="22"/>`; }).join('')}
    </svg>`;
  }
  const barras = (iv) => `<ul class="f-ivs">${IVS.map(([nome, ic], i) => `<li class="${iv[i] === 31 ? 'ouro cheio' : iv[i] >= 28 ? 'ouro' : ''}" style="--v:${iv[i] / 31};--n:${i}"><img src="${SITE}/ui/ico-b/st-${ic}.png" alt=""><span>${nome}</span><i></i><b>${iv[i]}</b></li>`).join('')}</ul>`;

  // "top 5,2%": arredonda pra cima, pra nunca prometer mais do que é.
  function topo(top) {
    const p = top * 100, casas = p >= 99 ? 1 : p >= 10 ? 0 : p >= 1 ? 1 : p >= 0.1 ? 2 : p >= 0.01 ? 3 : 4, k = 10 ** casas;
    return num(Math.min(100, Math.ceil(p * k - 1e-9) / k), 0, casas);
  }
  function nota(f) {
    const n = f.nota;
    if (!n) return `<p class="f-sem">${f.meu ? 'O jogo não mandou os IVs deste pokémon' : 'Esta captura foi guardada sem os IVs'}, então não dá pra calcular a nota.</p>`;
    const pct = Math.floor(n.nota * 1000) / 10, sobre = n.exata ? '' : '<small class="f-cerca">cerca de</small>';
    const nasce = n.umEm ? `Só 1 em ${num(n.umEm)} nasce assim` : `${num(pct, 0, 0)}% nascem piores que este`;
    const de = f.de > 1 && f.lugar ? (f.lugar === 1 ? `<p class="f-lugar um">★ Seu melhor ${e(f.nome)} de ${num(f.de)}</p>` : `<p class="f-lugar">Seu ${num(f.lugar)}º melhor ${e(f.nome)} de ${num(f.de)}</p>`) : '';
    return `<div class="f-nota"><div class="f-pct">${sobre}<b data-ate="${pct}">${num(pct, 1)}%</b></div><p class="f-nasce">${nasce}</p><p class="f-topo">top ${topo(n.top)}% · IV ${n.soma} de 186</p>${de}</div>
      <div class="f-barra" style="--p:${(n.lugar * 100).toFixed(2)}%">${n.faixas.map((x) => `<span class="t${x.tier}${x.tier === f.tier ? ' aqui' : ''}" style="flex:${(x.ate - x.de).toFixed(4)}">${x.tier}</span>`).join('')}<i></i></div>`;
  }
  // Pokémon do time ou da caixa: como ele está agora, com os números do próprio jogo.
  function status(m) {
    const v = m.mx ? Math.max(0, Math.min(100, Math.round((m.hp / m.mx) * 100))) : null, n = (x, rot) => (x == null ? '' : `<div><b>${num(x, 0, 0)}</b><small>${rot}</small></div>`);
    return `<section class="f-status">${v == null ? n(m.hp, 'HP agora') : `<div class="f-vida ${v > 50 ? '' : v > 20 ? 'meio' : 'pouco'}"><p><span>HP</span><b>${m.hp > 0 ? `${num(m.hp)} de ${num(m.mx)}` : 'Desmaiado'}</b></p><span><i style="width:${v}%"></i></span></div>`}${n(m.dps, 'DPS em 1 alvo')}${n(m.forca, 'Força')}</section>
      ${m.forca == null ? '' : `<p class="f-dica">Força é o quanto aguenta e o quanto bate${m.contra ? ` ${e(m.contra)}` : ''}, na conta do próprio jogo.</p>`}${m.limite ? `<p class="f-dica">Luta como Lv ${num(m.limite)}, o limite do seu nível de treinador.</p>` : ''}`;
  }
  const acoes = (l) => (l && l.length ? `<div class="f-acoes">${l.map(([a, t]) => `<button data-fazer="${e(a)}"${a ? '' : ' disabled'}>${e(t)}</button>`).join('')}</div>` : '');
  const quando = (t) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');
  function html(f, setas) {
    const dex = encodeURIComponent(f.sp), cor = (f.tipos[0] || {}).cor || '#5fb4ff', cor2 = (f.tipos[1] || f.tipos[0] || {}).cor || '#8a6bff';
    const reserva = `${SITE}/pokemon/gba/front/${dex}.png`, linha = (rot, val) => (val ? `<div><dt>${rot}</dt><dd>${val}</dd></div>` : '');
    const icones = f.tipos.length ? Array.from({ length: 9 }, (_, i) => `<img src="${SITE}/ui/tipo/${f.tipos[i % f.tipos.length].jogo}.png" alt="" style="--x:${(i * 37 + 6) % 94}%;--d:${(i * 1.7) % 7}s;--t:${6 + (i % 4)}s">`).join('') : '';
    return `<div class="f-palco t${e(f.tier || 'D')}${f.shiny ? ' f-shiny' : ''}" style="--c1:${cor};--c2:${cor2}">
        <i class="f-raios"></i><div class="f-tipos-voando" aria-hidden="true">${icones}</div>
        ${f.dex ? `<span class="f-dex">#${String(f.dex).padStart(4, '0')}</span>` : ''}
        <i class="f-chao"></i>
        <button class="f-poke" aria-label="Animar ${e(f.nome)}"><img src="${SITE}/pokemon/battle/${f.shiny ? 'shiny/' : ''}${dex}.gif" data-reserva="${reserva}" alt=""></button>
        <img class="f-bola" src="${bola(f.bola)}" alt=""><i class="f-clarao"></i>
        <div class="f-estrelas" aria-hidden="true">${'<i></i>'.repeat(f.shiny || f.tier === 'S' || f.tier === 'A' ? 12 : 0)}</div>
        ${setas}
      </div>
      <div class="f-corpo">
        <div class="f-cab"><h2>${f.tier ? `<span class="f-tier t${e(f.tier)}">${e(f.tier)}</span>` : ''}${f.shiny ? '<span class="f-brilha">✦</span> ' : ''}${e(f.nome)}</h2>
          <p>${f.nivel ? `<span>Nv ${num(f.nivel)}</span>` : ''}${f.raridade ? `<span class="f-rar r${f.raridade.n}">◆ ${e(f.raridade.nome)}</span>` : ''}${f.tipos.map((t) => `<span class="f-tipo" style="--c:${t.cor}"><img src="${SITE}/ui/tipo/${t.jogo}.png" alt="">${e(t.nome)}</span>`).join('')}</p></div>
        ${f.meu ? status(f.meu) : ''}${nota(f)}
        ${f.iv ? `<section class="f-dados">${radar(f.iv, f.melhorIv)}${barras(f.iv)}</section>${f.melhorIv ? `<p class="f-legenda"><i></i> Linha tracejada: o seu melhor ${e(f.nome)}</p>` : ''}` : ''}
        <dl>${linha('Capturado com', f.bola ? `<img src="${bola(f.bola)}" alt=""> ${BOLAS[f.bola]}${f.chance ? ` <small>(${num(f.chance * 100, 0, f.chance < 0.1 ? 1 : 0)}% de chance)</small>` : ''}` : '')}${linha('Local', e(f.local))}${linha('Conta', e(f.conta))}${linha('Quando', f.t && quando(f.t))}${linha('Onde está', f.meu && e(f.meu.onde))}</dl>${acoes(f.acoes)}
      </div>`;
  }

  let ficha = null, dlg = null, lista = [], atual = 0, buscar = null, vez = 0;
  function criar() {
    dlg = document.createElement('dialog');
    dlg.id = 'ficha'; dlg.tabIndex = -1;
    dlg.setAttribute('aria-label', 'Detalhes do pokémon');
    dlg.innerHTML = '<div class="f-x"><button class="f-fechar" aria-label="Fechar">✕</button></div><div class="f-tudo"></div>';
    document.body.append(dlg);
    dlg.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (ev.target === dlg || (b && b.classList.contains('f-fechar'))) return dlg.close();
      if (b && b.dataset.fazer) { dlg.close(); return ficha.fazer(b.dataset.fazer); }
      if (b && b.dataset.ir) return ir(Number(b.dataset.ir));
      if (b && b.classList.contains('f-poke')) festa(b);
    });
    dlg.addEventListener('keydown', (ev) => { if (ev.key === 'ArrowLeft') ir(-1); if (ev.key === 'ArrowRight') ir(1); });
    dlg.addEventListener('error', (ev) => {
      const i = ev.target;
      if (i.tagName !== 'IMG') return;
      ev.stopPropagation();
      if (i.dataset.reserva) { i.src = i.dataset.reserva; delete i.dataset.reserva; } else i.style.visibility = 'hidden';
    }, true);
    // As figuras do jogo têm tamanhos diferentes: cada uma cresce até caber no palco.
    dlg.addEventListener('load', (ev) => { const i = ev.target; if (i.parentElement && i.parentElement.classList.contains('f-poke')) i.style.setProperty('--z', Math.min(2.6, 178 / i.naturalHeight, 250 / i.naturalWidth).toFixed(2)); }, true);
    let x0 = null;
    dlg.addEventListener('touchstart', (ev) => { x0 = ev.target.closest('.f-palco') ? ev.touches[0].clientX : null; }, { passive: true });
    dlg.addEventListener('touchend', (ev) => { const dx = x0 === null ? 0 : ev.changedTouches[0].clientX - x0; if (Math.abs(dx) > 60) ir(dx < 0 ? 1 : -1); }, { passive: true });
  }
  function festa(b) {
    b.classList.remove('pulo'); void b.offsetWidth; b.classList.add('pulo');
    if (calmo.matches) return;
    const cores = getComputedStyle(b.parentElement), palco = b.parentElement;
    for (let i = 0; i < 16; i++) {
      const p = document.createElement('i'), a = (Math.PI * 2 * i) / 16;
      p.className = 'f-faisca';
      p.style.cssText = `--dx:${(Math.cos(a) * (80 + (i % 3) * 30)).toFixed(0)}px;--dy:${(Math.sin(a) * (60 + (i % 4) * 18)).toFixed(0)}px;background:${i % 2 ? cores.getPropertyValue('--c1') : '#ffe27a'}`;
      p.addEventListener('animationend', () => p.remove());
      palco.append(p);
    }
  }
  function contar(b) {
    const alvo = Number(b.dataset.ate), t0 = performance.now();
    if (calmo.matches) return;
    (function passo(t) {
      if (!b.isConnected) return;
      const k = Math.min(1, Math.max(0, (t - t0 - 500) / 1100));
      b.textContent = `${num(k < 1 ? Math.floor(alvo * (1 - (1 - k) ** 3) * 10) / 10 : alvo, 1)}%`;
      if (k < 1) requestAnimationFrame(passo);
    })(t0);
  }
  async function mostrar() {
    const minha = ++vez;
    let f = null, erro = 'Essa captura não está mais na lista.';
    try { f = await buscar(lista[atual]); } catch { erro = 'Não consegui ler esta captura. Tente de novo.'; }
    if (minha !== vez) return;
    ficha = f;
    const setas = `<button class="f-seta" data-ir="-1" aria-label="Pokémon anterior"${atual > 0 ? '' : ' hidden'}>‹</button><button class="f-seta prox" data-ir="1" aria-label="Próximo pokémon"${atual < lista.length - 1 ? '' : ' hidden'}>›</button>`;
    const tudo = dlg.querySelector('.f-tudo');
    tudo.innerHTML = f ? html(f, setas) : `<p class="f-sem so">${erro}</p>`;
    dlg.scrollTop = 0;
    if (!dlg.open) { dlg.showModal(); dlg.focus(); } // sem isso o foco cai no pokémon e desenha um quadrado em volta
    const b = tudo.querySelector('[data-ate]');
    if (b) contar(b);
  }
  function ir(n) { if (lista[atual + n]) { atual += n; mostrar(); } }
  // linhas: as capturas que estão na tela, pras setas; pedir(linha) devolve os detalhes de uma.
  function abrir(linhas, i, pedir) { if (!dlg) criar(); lista = linhas; atual = i; buscar = pedir; return mostrar(); }
  return { abrir };
})();
