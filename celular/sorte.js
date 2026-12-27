// 🍀 Medidor de Sorte: o desenho, igual no PC (aba Capturas) e no celular. As contas são feitas no app (sorte.js).
window.Sorte = (() => {
  const NOTAS = { muita: 'Muita sorte', boa: 'Com sorte', media: 'Na média', pouca: 'Pouca sorte', azar: 'Muito azar', cedo: 'Cedo pra dizer' };
  const NOME = { sh: 'Shiny', a: 'Tier A', s: 'Tier S' }, ORDEM = ['sh', 's', 'a'], CORES = ['#ff6b7a', '#ff9f5a', '#ffcb3d', '#9be15d', '#45e39b'];
  const FAIXAS = [0, 0.07, 0.3, 0.7, 0.93, 1]; // as mesmas do veredito (sorte.js do app)
  const n0 = (n) => Math.round(n).toLocaleString('pt-BR');
  const esperado = (e) => (e > 0 && e < 0.1 ? 'menos de 0,1' : e.toLocaleString('pt-BR', { maximumFractionDigits: e < 20 ? 1 : 0 }));
  const cento = (p) => Math.min(99, Math.max(1, Math.round(p * 100)));
  // Um ponto do arco: 0 é a ponta da esquerda (azar), 1 a da direita (sorte).
  const ponto = (p, r) => `${(60 - r * Math.cos(Math.PI * p)).toFixed(2)} ${(60 - r * Math.sin(Math.PI * p)).toFixed(2)}`;
  const arco = (de, ate, cor) => `<path d="M${ponto(de, 48)}A48 48 0 0 1 ${ponto(ate, 48)}" stroke="${cor}"/>`;
  function mostrador(r) {
    const parado = r.nota === 'cedo', p = parado ? 0.5 : r.posicao;
    return `<svg class="so-arco" viewBox="0 0 120 68" aria-hidden="true">${CORES.map((c, i) => arco(FAIXAS[i] + (i ? 0.008 : 0), FAIXAS[i + 1] - (i < 4 ? 0.008 : 0), c)).join('')}<g class="so-agulha" style="--g:${(p * 180 - 90).toFixed(1)}deg"><path d="M57 60L60 20L63 60Z"/></g><circle cx="60" cy="60" r="5.5"/></svg>`;
  }
  function cartao(r, d) {
    const selo = r.k === 'sh' ? '<i class="so-brilho">✦</i>' : `<i class="so-tier ${r.k}">${r.k.toUpperCase()}</i>`, nivel = r.k === 's' ? d.sDe : d.aDe;
    const topo = `<header>${selo}<b>${NOME[r.k]}</b></header>`;
    if (!r.nasce && !r.visto) return `<article class="so-cartao ${r.k} so-fora">${topo}${mostrador({ nota: 'cedo' })}<p class="so-nota">Fora das suas caçadas</p><p class="so-frase">O ${NOME[r.k]} só nasce em caçadas de nível ${n0(nivel)} ou mais.</p></article>`;
    const frase = r.nota === 'cedo' ? 'Ainda é pouca caça pra comparar.' : `Mais sorte que ${cento(r.posicao)}% de quem caçou igual.`;
    const seca = r.seca ? `<p><span>Desde o último</span><b>${n0(r.seca.v)} selvagens</b></p>${r.seca.chance < 0.2 ? `<p class="so-seca">Só ${cento(r.seca.chance)}% ficam tanto tempo sem ver um.</p>` : ''}` : '';
    return `<article class="so-cartao ${r.k} n-${r.nota}">${topo}${mostrador(r)}<p class="so-nota">${NOTAS[r.nota]}</p><p class="so-frase">${frase}</p>
      <div class="so-placar"><span><b>${n0(r.visto)}</b><small>${r.visto === 1 ? 'apareceu' : 'apareceram'}</small></span><span><b>${esperado(r.esperado)}</b><small>o esperado</small></span><span><b>${n0(r.pego)}</b><small>${r.pego === 1 ? 'capturado' : 'capturados'}</small></span></div>
      <div class="so-linhas">${r.umEm ? `<p><span>Sua chance</span><b>1 em ${n0(r.umEm)}</b></p>` : ''}${seca}</div></article>`;
  }
  // Guarda o "Como a conta é feita" aberto entre um desenho e outro.
  function desenhar(el, d) {
    const aberto = !!el.querySelector('details[open]');
    const html = !d.vencidos
      ? `<div class="so-topo"><h2>🍀 Medidor de Sorte</h2></div><p class="so-vazio">${d.desde ? 'Nenhum selvagem vencido nesse período.' : 'O medidor começa a contar agora. Deixe as contas caçando e volte daqui a pouco.'}</p>`
      : `<div class="so-topo"><h2>🍀 Medidor de Sorte</h2><span>${n0(d.vencidos)} selvagens vencidos, contando desde ${new Date(d.desde).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</span></div>
      <div class="so-cartoes">${ORDEM.map((k) => cartao(d.raros.find((r) => r.k === k), d)).join('')}</div>
      <details class="so-como"${aberto ? ' open' : ''}><summary>Como a conta é feita</summary><p>O PokeDeck conta os selvagens que a conta venceu e compara os raros que apareceram com a chance que o próprio jogo divulga. O shiny é 1 em ${n0(d.umShiny)} selvagens; Premium, Fundador e Bestiário aumentam a chance e já entram na conta.</p><p>O Tier A nasce em caçadas de nível ${n0(d.aDe)} ou mais e o Tier S, de nível ${n0(d.sDe)} ou mais. Neles o esperado é uma estimativa: o jogo diminui a chance por selvagem onde se vence mais rápido.</p><p>Vale o que apareceu, porque capturar depende da bola. Ovos ficam de fora, e o mato que brilha e os eventos de shiny podem puxar o medidor um pouco pra cima. Só conta com o PokeDeck aberto.</p></details>`;
    if (el.dataset.html === html) return;
    el.dataset.html = html; el.innerHTML = html;
  }
  return { desenhar };
})();
