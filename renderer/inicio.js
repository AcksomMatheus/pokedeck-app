// PokeDeck — Início: a turma na estrada, as metas como trilhas, as contas em batalha e o pódio dos melhores locais.
// Os números vêm das leituras (state) e do resumo do dia (deck:inicio). As figuras são as do próprio jogo.
// Só muda o pedaço que mudou: refazer tudo a cada leitura reiniciaria as animações.
const IN_JOGO = 'https://pokehunt.com.br/assets';
const inAnimado = (sp, shiny) => `${IN_JOGO}/pokemon/battle/${shiny ? 'shiny/' : ''}${encodeURIComponent(sp)}.gif`;
const inParado = (sp) => `${IN_JOGO}/pokemon/gba/front/${encodeURIComponent(sp)}.png`;
const inMini = (sp) => `<i class="in-mini" style="--i:url(${IN_JOGO}/pokemon/gba/icons/${encodeURIComponent(sp)}.png)"></i>`;
const IN_QUIETO = matchMedia('(prefers-reduced-motion: reduce)');
let inDados = { contas: [], especies: [], tipoDia: null };

function inPor(el, html) { if (el._html !== html) { el._html = html; el.innerHTML = html; } }
const inClasse = (el, c, sim) => el.classList.toggle(c, !!sim);
// O número corre do valor antigo até o novo.
function inContar(el, alvo, zero = '0') {
  if (el._n === alvo) return;
  const de = el._n || 0;
  el._n = alvo;
  if (!alvo || IN_QUIETO.matches) { el.textContent = alvo ? nf(alvo) : zero; return; }
  const t0 = performance.now();
  const passo = (t) => {
    if (el._n !== alvo) return;
    const k = Math.min(1, Math.max(0, (t - t0) / 1100));
    el.textContent = nf(k < 1 ? de + (alvo - de) * (1 - (1 - k) ** 3) : alvo);
    if (k < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}
// Cada figura do jogo tem um tamanho: data-alto é a altura máxima na tela, sem ampliar demais as pequenas.
document.addEventListener('load', (e) => {
  const i = e.target;
  if (i.dataset && i.dataset.alto && i.naturalHeight) i.style.height = `${Math.round(Math.min(i.naturalHeight * 2, i.dataset.alto))}px`;
}, true);
document.addEventListener('error', (e) => {
  const i = e.target;
  if (i.tagName !== 'IMG' || !i.closest('#page-home')) return;
  if (i.dataset.reserva) { i.src = i.dataset.reserva; delete i.dataset.reserva; } else i.style.visibility = 'hidden';
}, true);
// O pokémon em campo da conta: o animado do jogo; com skin (sem espécie), a figura que está na tela.
function inFigura(d, alto) {
  const p = d && d.poke, img = d && imgOk(d.img) ? d.img : '';
  if (p && p.sp) return `<img src="${esc(inAnimado(p.sp, p.shiny))}" data-reserva="${esc(img || inParado(p.sp))}" data-alto="${alto}" alt="${esc(p.nome)}">`;
  return p && img ? `<img src="${esc(img)}" data-alto="${alto}" alt="${esc(p.nome)}">` : '';
}

// ---------- Estrada ----------
const inPeriodo = () => { const h = new Date().getHours(); return h >= 5 && h < 7 ? 'manha' : h >= 7 && h < 17 ? 'dia' : h >= 17 && h < 19 ? 'tarde' : 'noite'; };
const IN_CORES = {
  manha: { nuvem: '#ffe3d6', serra: ['#b98fb0', '#d3a5b6'], mata: ['#4f7f6a', '#6fa37c', '#3b6456'], grama: ['#7cb267', '#5f9455', '#98c978'], terra: ['#d9b27c', '#c39a66'], flor: ['#fff3c4', '#ff9eb0'] },
  dia: { nuvem: '#ffffff', serra: ['#7fb0d8', '#9cc6e6'], mata: ['#3f9a5a', '#62bd6c', '#2f7d4b'], grama: ['#79c95f', '#58ab4c', '#9be07a'], terra: ['#e6c489', '#d0a96c'], flor: ['#ffffff', '#ff8096'] },
  tarde: { nuvem: '#ffc9a3', serra: ['#8a5a86', '#a96c8d'], mata: ['#5a6a4c', '#7f8a55', '#434f40'], grama: ['#a3a04f', '#7f8443', '#c2b960'], terra: ['#d99f63', '#bf8450'], flor: ['#ffe9a8', '#ff8a6a'] },
  noite: { nuvem: '#4a5590', serra: ['#2a3264', '#36407a'], mata: ['#1c3a48', '#285260', '#142c3a'], grama: ['#2c5a56', '#214845', '#3d7368'], terra: ['#5a5470', '#4a455f'], flor: ['#c9d4ff', '#8f9be0'] },
};
const IN_TILE = 320; // largura do desenho que se repete, em pixels do desenho (na tela, 3x)
function inPintar(altura, pintar) {
  const c = document.createElement('canvas');
  c.width = IN_TILE; c.height = altura;
  const x = c.getContext('2d');
  // Um pontinho que passa da borda continua do outro lado: o desenho emenda sem corte.
  pintar((px, py, w, h, cor) => { x.fillStyle = cor; for (const d of [-IN_TILE, 0, IN_TILE]) x.fillRect(Math.round(px) + d, Math.round(py), w, h); });
  return `url(${c.toDataURL()})`;
}
function inPaisagem(periodo) {
  const cor = IN_CORES[periodo];
  let s = 11;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const onda = (i, ...f) => f.reduce((t, [n, a, d]) => t + Math.sin((i / IN_TILE) * Math.PI * 2 * n + d) * a, 0);
  const bola = (p, cx, cy, raio, c) => { for (let y = -raio; y <= raio; y++) { const l = Math.round(Math.sqrt(raio * raio - y * y)); p(cx - l, cy + y, l * 2 + 1, 1, c); } };
  return {
    nuvens: inPintar(46, (p) => { for (let i = 0; i < 6; i++) { const x = i * 54 + r() * 24, y = 10 + r() * 22; for (const [dx, dy, raio] of [[0, 0, 4], [7, -3, 6], [15, 0, 5], [21, 1, 3]]) bola(p, Math.round(x + dx), Math.round(y + dy), raio, cor.nuvem); } }),
    serra: inPintar(60, (p) => { for (let i = 0; i < IN_TILE; i++) { const h = Math.round(34 + onda(i, [2, 11, 0], [5, 6, 1.3], [11, 2.5, 2])); p(i, 60 - h, 1, h, cor.serra[0]); if (onda(i + 6, [5, 6, 1.3]) > 1) p(i, 60 - h, 1, 5, cor.serra[1]); } }),
    mata: inPintar(44, (p) => {
      for (let i = 0; i < 38; i++) { const x = Math.round(i * 8.42 + r() * 5), raio = 6 + Math.round(r() * 5), y = 24 + Math.round(r() * 7); bola(p, x, y, raio, cor.mata[2]); bola(p, x - 1, y - 1, raio - 1, cor.mata[0]); bola(p, x - 2, y - 3, Math.max(2, raio - 5), cor.mata[1]); }
      p(0, 32, IN_TILE, 12, cor.mata[2]);
    }),
    chao: inPintar(30, (p) => {
      p(0, 3, IN_TILE, 27, cor.grama[0]);
      for (let i = 0; i < IN_TILE; i += 2) if (r() > 0.35) p(i, 1 + Math.round(r() * 2), 2, 3, cor.grama[r() > 0.5 ? 2 : 0]);
      p(0, 12, IN_TILE, 13, cor.terra[0]); p(0, 23, IN_TILE, 2, cor.terra[1]);
      for (let i = 0; i < 46; i++) p(r() * IN_TILE, 14 + r() * 8, 2 + Math.round(r() * 3), 1, cor.terra[1]);
      for (let i = 0; i < 60; i++) { const x = r() * IN_TILE, y = r() > 0.5 ? 6 + r() * 4 : 26 + r() * 3; p(x, y, 1, 2, cor.grama[1]); p(x + 2, y, 1, 2, cor.grama[2]); }
      for (let i = 0; i < 18; i++) { const x = r() * IN_TILE, y = r() > 0.5 ? 6 : 26, c = cor.flor[i % 2]; p(x, y, 3, 1, c); p(x + 1, y - 1, 1, 3, c); }
    }),
  };
}
function inEstrada() {
  const p = inPeriodo(), h = $('#in-hero');
  if (h.dataset.periodo === p) return;
  h.dataset.periodo = p;
  for (const [k, v] of Object.entries(inPaisagem(p))) h.querySelector(`.in-${k}`).style.backgroundImage = v;
}
// A skin em uso puxa a fila: a de fundador primeiro, senão a da conta principal, senão a primeira que tiver.
const inSkin = (d) => (d && d.skin && imgOk(d.skin.img) ? d.skin : null);
const inTitulo = (k) => (k.fundador ? `Fundador #${k.fundador.numero}` : k.nome || '');
function inLider() {
  const l = inDados.contas.filter(inSkin);
  return l.find((d) => d.skin.fundador) || l.find((d) => d.id === state.principal) || l[0];
}
function inHeroi() {
  inEstrada();
  const dados = inDados.contas, soma = (f) => dados.reduce((s, c) => s + (f(c) || 0), 0);
  const dono = state.accounts.find((a) => a.id === state.principal) || state.accounts[0];
  const cacando = state.accounts.filter((a) => a.leitura && a.leitura.logado && a.leitura.local && Date.now() - a.leitura.em < 60000);
  const n = cacando.length;
  inClasse($('#in-hero'), 'parada', !n);
  inPor($('#in-ola'), `${saudacao(Date.now())}${dono ? `, ${esc(dono.name)}` : ''}!`);
  inPor($('#in-sub'), !state.accounts.length ? 'Adicione uma conta pra turma pegar a estrada.' : n ? `${n === 1 ? '1 conta caçando' : `${n} contas caçando`} agora` : 'A turma está descansando: nenhuma conta caçando agora.');
  inContar($('#in-xp'), soma((c) => c.hoje.xp));
  inContar($('#in-ritmo'), cacando.reduce((s, a) => s + (a.leitura.xphMedido || a.leitura.xphPainel || 0), 0));
  inContar($('#in-pegos'), soma((c) => c.hoje.capturas));
  inContar($('#in-niveis'), soma((c) => c.hoje.niveis));
  const shinys = state.accounts.reduce((s, a) => s + ((a.shinys && a.shinys.hojePegos) || 0), 0);
  inContar($('#in-shinys'), shinys);
  inClasse($('#in-shinys').parentElement, 'tem', shinys);

  const f = inLider(), b = $('#in-lider');
  b.hidden = !f;
  if (f) {
    inClasse(b, 'fundador', f.skin.fundador);
    inPor(b, `<span class="in-raios"></span>${inTitulo(f.skin) ? `<span class="in-placa">${f.skin.fundador ? '<i class="in-master"></i>' : ''}${esc(inTitulo(f.skin))}</span>` : ''}
    <span class="in-skin"><img src="${esc(f.skin.img)}" alt="${esc(`${f.nome}, com a skin em uso`)}"></span>
    <span class="in-poeira"><i></i><i></i><i></i><i></i></span><span class="in-ouro">${'<i></i>'.repeat(9)}</span>`);
  }
  // A fila: o pokémon em campo de cada conta e, atrás, os selvagens das caçadas de agora.
  const turma = state.accounts.map((a) => inFigura(dados.find((c) => c.id === a.id), 96)).filter(Boolean);
  inPor($('#in-turma'), turma.map((img, i) => `<span class="in-anda" style="--d:${-i * 0.23}s">${img}</span>`).join('') + `<span class="in-cauda">${inDados.especies.slice(0, 6).map(inMini).join('')}</span>`);
}
$('#in-lider').addEventListener('click', (e) => {
  const b = e.currentTarget;
  if (b.classList.contains('acelera') || IN_QUIETO.matches) return;
  b.classList.add('acelera');
  setTimeout(() => b.classList.remove('acelera'), 3200);
});

// ---------- Tipo do dia ----------
// O jogo dá XP a mais pros seus pokémon de um tipo, que muda à meia-noite de Brasília.
function inTipoDia() {
  const t = inDados.tipoDia, box = $('#in-dia');
  box.hidden = !t || t.ate <= Date.now();
  if (box.hidden) return;
  box.style.setProperty('--c', t.cor);
  const quem = inDados.contas.filter((d) => d.bonusDia && d.poke), min = Math.ceil((t.ate - Date.now()) / 60000);
  inPor(box, `<span class="in-dia-fig"><img src="${IN_JOGO}/ui/tipo/${encodeURIComponent(t.icone)}.png" alt=""></span>
    <div class="in-dia-txt"><small>Tipo do dia</small><b>${esc(t.nome)}</b></div>
    <div class="in-dia-bonus"><b>+${nf(t.pct)}% de XP</b><small>pros seus pokémon desse tipo; o XP do treinador não muda</small></div>
    <div class="in-dia-quem">${quem.length ? `<b>${quem.map((d) => esc(d.poke.nome)).join(', ')}</b><small>${quem.length === 1 ? 'está ganhando' : 'estão ganhando'} o bônus agora</small>` : '<b>Ninguém em campo é desse tipo</b><small>ponha um na frente pra aproveitar</small>'}</div>
    <div class="in-dia-ate"><b>${min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}min` : `${min} min`}</b><small>pra mudar de tipo</small></div>`);
}

// ---------- Metas em trilha ----------
const inFeitas = new Map(); // id da meta -> já estava cumprida? (pra festejar só na hora)
function inFesta(el) {
  if (IN_QUIETO.matches) return;
  const f = document.createElement('div');
  f.className = 'in-festa';
  f.innerHTML = Array.from({ length: 44 }, (_, i) => `<i style="--x:${Math.round((Math.random() - 0.5) * 420)}px;--y:${Math.round(-60 - Math.random() * 150)}px;--g:${Math.round(Math.random() * 900 - 450)}deg;--c:${['#ffcb3d', '#ff4d4d', '#5fb4ff', '#45e39b', '#c79bff'][i % 5]};animation-delay:${Math.round(Math.random() * 180)}ms"></i>`).join('');
  el.appendChild(f);
  setTimeout(() => f.remove(), 2600);
}
// Quem anda na trilha: o pokémon da meta ou, sem um, o que está em campo na conta.
function inAndarilho(m) {
  const c = inDados.contas.find((x) => x.id === (m.conta || state.principal)) || (m.conta ? null : inDados.contas[0]);
  return m.sp || (c && c.poke && c.poke.sp) || '';
}
function desenharTrilhas(box, lista, { apagar, editar, vazio }) {
  for (const el of [...box.children]) if (!lista.some((m) => m.id === el.dataset.id)) el.remove();
  if (!lista.length) { box.innerHTML = vazio; return; }
  lista.forEach((m, i) => {
    let el = [...box.children].find((x) => x.dataset.id === m.id);
    const nova = !el;
    if (nova) {
      el = document.createElement('article');
      el.className = 'card tri'; el.dataset.id = m.id;
      el.innerHTML = `<div class="tri-top"><div class="grow"><small></small><b></b></div><span class="tri-pct"><span>0</span>%</span>${editar ? '<button class="icon-btn tri-editar" title="Editar esta meta" aria-label="Editar esta meta">✎</button>' : ''}${apagar ? '<button class="icon-btn tri-apagar" title="Apagar esta meta" aria-label="Apagar esta meta">✕</button>' : ''}</div>
        <div class="tri-pista"><div class="tri-chao"><i class="tri-feito"></i></div><i class="tri-marco" style="left:25%"></i><i class="tri-marco" style="left:50%"></i><i class="tri-marco" style="left:75%"></i><span class="tri-fim"><i></i><span class="ball"></span></span><span class="tri-quem"></span></div>
        <div class="tri-pe"><b></b><span></span></div><div class="tri-mais"></div>`;
      if (editar) el.querySelector('.tri-editar').addEventListener('click', () => editar(m.id));
      if (apagar) {
        const b = el.querySelector('.tri-apagar');
        b.addEventListener('click', () => {
          if (b.dataset.conf) return apagar(m.id);
          b.dataset.conf = '1'; b.textContent = '?'; b.title = 'Clique de novo para apagar';
          setTimeout(() => { delete b.dataset.conf; b.textContent = '✕'; b.title = 'Apagar esta meta'; }, 4000);
        });
      }
    }
    if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null);
    const pct = Math.floor(m.pct * 100), conta = state.accounts.find((a) => a.id === m.conta), sp = inAndarilho(m);
    inPor(el.querySelector('.tri-top small'), esc(conta ? conta.name : 'Todas as contas'));
    inPor(el.querySelector('.tri-top b'), esc(m.descricao));
    inPor(el.querySelector('.tri-quem'), sp ? inMini(sp) : '<span class="ball"></span>');
    inPor(el.querySelector('.tri-pe b'), metaNumeros(m));
    inPor(el.querySelector('.tri-pe span'), `${metaPrevisao(m)}${m.periodo !== 'sempre' && m.vezes ? ` · já cumprida ${nf(m.vezes)}×` : ''}`);
    inPor(el.querySelector('.tri-mais'), m.tipo === 'bestiario' && m.cumprida ? `<button class="btn sm tri-prox" data-depois="${esc(m.id)}">⚑ Meta do próximo nível</button>` : metaSugestao(m));
    inClasse(el, 'ok', m.cumprida); inClasse(el, 'quase', !m.cumprida && pct >= 90);
    const andar = () => { el.style.setProperty('--p', m.pct.toFixed(4)); inContar(el.querySelector('.tri-pct span'), pct); };
    if (nova) { el.style.setProperty('--p', '0'); el.getBoundingClientRect(); }
    andar();
    if (m.cumprida && inFeitas.get(m.id) === false && box.offsetParent) inFesta(el);
  });
}
function inMetas() {
  const todas = (state.metas || []).slice().sort((a, b) => !!a.cumprida - !!b.cumprida || b.pct - a.pct || b.criada - a.criada), lista = todas.slice(0, 6);
  desenharTrilhas($('#home-metas'), lista, { vazio: `<div class="card in-semmeta"><span class="ball"></span><div class="grow"><b>Nenhuma meta na trilha</b><small>Escolha um nível, um tanto de XP ou um pokémon pra capturar, e ele aparece aqui andando até a chegada.</small></div><button class="btn" data-ir="metas">Criar meta</button></div>` });
  const feitas = todas.filter((m) => m.cumprida).length;
  inPor($('#home-metas-sub'), todas.length ? `${feitas ? `${feitas} de ${todas.length} cumprida${feitas > 1 ? 's' : ''}` : `${todas.length} em andamento`}` : '');
  inPor($('#home-metas-ver'), todas.length ? (todas.length > 6 ? `Ver as ${todas.length}` : 'Criar ou editar') : '');
}
// Depois de desenhar em todo lugar, guarda quem já estava cumprida.
function inAnotar() { for (const m of state.metas || []) inFeitas.set(m.id, !!m.cumprida); }

// ---------- Contas em batalha ----------
// O fundo sai do nome do local; sem pista no nome, do tipo mais comum dos selvagens.
const IN_FUNDOS = [[/cave|mt\.|moon|tunnel|victory|path|chamber|ruin|caverna|t[uú]nel/i, 'cave'], [/hideout|mansion|tower|plant\b|silph|building|dojo|house|warehouse|b\d+f|\b\d+f\b|mans[aã]o|torre/i, 'building'], [/seafoam|underwater/i, 'underwater'], [/route (19|20|21)\b|\bsea\b|water|\bmar\b/i, 'water'], [/beach|sand|desert|praia|deserto/i, 'sand'], [/lake|pond|lago/i, 'pond'], [/forest|woods|jungle|safari|floresta|route/i, 'long_grass']];
const IN_FUNDO_TIPO = { agua: 'pond', pedra: 'mountain', terrestre: 'mountain', fogo: 'mountain', planta: 'long_grass', inseto: 'long_grass', fantasma: 'building', psiquico: 'gym', eletrico: 'building' };
function inFundo(local, tipo) {
  const f = IN_FUNDOS.find(([re]) => re.test(local || ''));
  return `--fundo:url(${IN_JOGO}/pokemon/gba/battle_bg/${f ? f[1] : IN_FUNDO_TIPO[tipo] || 'plain'}.png)`;
}
function inCena(a, d) {
  const l = a.leitura || {}, cacando = l.logado && l.local, eu = inFigura(d, 118), eles = cacando && d ? d.selvagens.map((s) => s.sp) : [];
  const tipo = d && d.selvagens[0] && d.selvagens[0].tipos[0], noite = inPeriodo() === 'noite', shiny = d && d.poke && d.poke.shiny, dia = cacando && d && d.bonusDia && inDados.tipoDia;
  return `<div class="in-cena${!cacando ? ' parada' : eu && eles.length ? ' luta' : ''}" style="${inFundo(l.local, tipo)}" data-eles="${esc(eles.join(','))}"><i class="${noite ? 'in-escuro' : 'in-claro'}"></i>
    ${eles.length ? `<span class="in-quem ele"><img src="${esc(inAnimado(eles[0]))}" data-reserva="${esc(inParado(eles[0]))}" data-alto="78" alt=""></span>` : ''}
    ${inSkin(d) ? `<span class="in-dono"><img src="${esc(d.skin.img)}" alt=""></span>` : ''}
    ${eu ? `<span class="in-quem eu">${eu}</span>` : ''}<i class="in-golpe"></i>
    ${shiny ? '<span class="in-brilho"><i></i><i></i><i></i></span>' : ''}${dia ? `<span class="in-bonus" style="--c:${esc(dia.cor)}" title="Tipo do dia: ${esc(dia.nome)}"><img src="${IN_JOGO}/ui/tipo/${encodeURIComponent(dia.icone)}.png" alt="">+${nf(dia.pct)}% XP</span>` : ''}${cacando ? '' : '<span class="in-zzz"><i>z</i><i>z</i><i>z</i></span>'}</div>`;
}
// Quando o selvagem sai de cena, entra o próximo da caçada.
document.addEventListener('animationiteration', (e) => {
  if (e.animationName !== 'in-selvagem') return;
  const eles = e.target.closest('.in-cena').dataset.eles.split(','), img = e.target.firstElementChild;
  if (eles.length < 2) return;
  const n = (Number(img.dataset.n || 0) + 1) % eles.length;
  img.dataset.n = n; img.style.visibility = ''; img.dataset.reserva = inParado(eles[n]); img.src = inAnimado(eles[n]);
});
const taxa = (pegos, vistos) => vistos ? ` · ${Math.round((pegos / vistos) * 100)}%` : '';
const vistoPego = (v, p) => `${nf(v)} visto${v === 1 ? '' : 's'} · ${nf(p)} pego${p === 1 ? '' : 's'}`;
function linhaShiny(a) {
  const s = a.shinys || {};
  const dica = `Shinys que apareceram pra esta conta (pela aba Sistema do chat) e os que ela capturou.\nHoje: ${vistoPego(s.hojeVistos || 0, s.hojePegos || 0)}${taxa(s.hojePegos, s.hojeVistos)}\nEsta semana: ${vistoPego(s.semanaVistos || 0, s.semanaPegos || 0)}${taxa(s.semanaPegos, s.semanaVistos)}`;
  return `<div class="shiny-line${s.hojePegos ? ' pegou' : ''}" title="${esc(dica)}">✦ hoje: ${vistoPego(s.hojeVistos || 0, s.hojePegos || 0)}<span class="dim"> · semana: ${nf(s.semanaPegos || 0)} de ${nf(s.semanaVistos || 0)}</span></div>`;
}
function inRecorde(a, l) {
  const rec = l.local ? recordes[`${a.id}|${chave(l.local)}`] : null;
  if (!rec) return '';
  if (rec.antigo) return `<div class="rec-line antigo">🏆 Aqui, antes da 0.56: ${nf(rec.xph)} XP/h com ${esc(rec.pokemon)}. Cace 1 hora pra medir de novo.</div>`;
  const bate = l.xphPainel && l.sessaoMin >= 5 && l.xphPainel >= rec.xph;
  return `<div class="rec-line${bate ? ' bate' : ''}">🏆 Recorde aqui: ${nf(rec.xph)} XP/h com ${esc(rec.pokemon)}${bate ? ' · você está no recorde!' : l.xphPainel ? ` · agora ${Math.round((l.xphPainel / rec.xph) * 100)}%` : ''}</div>`;
}
function inConta(a) {
  const box = $('#home-cards');
  let el = [...box.children].find((x) => x.dataset.id === a.id);
  if (!el) {
    el = document.createElement('div');
    el.className = 'card in-conta'; el.dataset.id = a.id; el.tabIndex = 0;
    el.innerHTML = `<div class="in-palco"></div><div class="in-nome"><b></b><small></small></div><div class="in-topo"><span class="pill"></span><button class="icon-btn estrela"></button></div>
      <div class="in-exp"><b>EXP</b><div><i></i></div><small></small></div>
      <div class="in-corpo"><div class="in-grandes"><div><small>Próximo nível</small><b class="in-eta"></b><span class="dim"></span></div><div><small>XP/h</small><b class="in-xph">—</b><span class="dim"></span></div></div>
      <div class="in-nums"></div><div class="in-resto"></div></div>`;
    const abrir = async () => { await act('deck:select', a.id); irPara('jogo'); };
    el.addEventListener('click', abrir);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === el) abrir(); });
    el.querySelector('.estrela').addEventListener('click', (e) => { e.stopPropagation(); act('deck:principal', a.id); });
  }
  const l = a.leitura || {}, d = inDados.contas.find((c) => c.id === a.id), [cls, txt] = statusConta(a.leitura), p = l.pokemon, principal = state.principal === a.id;
  inClasse(el, 'fundador', inSkin(d) && d.skin.fundador); inClasse(el, 'com-skin', inSkin(d));
  inPor(el.querySelector('.in-palco'), inCena(a, d));
  inPor(el.querySelector('.in-nome b'), esc(a.name));
  inPor(el.querySelector('.in-nome small'), `${l.nivel ? `Nível ${esc(l.nivel)}` : 'Nível —'}${l.local ? ` · ${esc(l.local)}` : ''}`);
  const pill = el.querySelector('.pill'); pill.className = `pill ${cls}`; pill.textContent = txt;
  const est = el.querySelector('.estrela'); inClasse(est, 'on', principal); est.textContent = principal ? '★' : '☆'; est.title = principal ? 'Conta principal (clique para desmarcar)' : 'Marcar como conta principal';
  const exp = el.querySelector('.in-exp'), temPct = Number.isFinite(l.xpPct), pct = temPct ? Math.max(0, Math.min(100, l.xpPct)) : 0;
  exp.style.setProperty('--p', pct / 100); exp.querySelector('small').textContent = temPct ? `${pct}%` : '—';
  inPor(el.querySelector('.in-eta'), l.eta ? `${l.etaAprox ? '~' : ''}${esc(l.eta)}` : '—');
  const [sEta, sXph] = el.querySelectorAll('.in-grandes span');
  inPor(sEta, l.etaHora ? esc(l.etaHora) : l.logado ? 'medindo o ritmo...' : '');
  inContar(el.querySelector('.in-xph'), l.xphMedido || l.xphPainel || 0, '—');
  inPor(sXph, !l.xphMedido && l.xphPainel ? 'pelo painel do jogo' : l.xpFaltam > 0 ? `faltam ${nf(l.xpFaltam)} XP` : '');
  inPor(el.querySelector('.in-nums'), `<div><b>${p ? `${p.shiny ? '✦ ' : ''}${esc(p.nome)}` : '—'}</b><small>em campo${p && p.nivel ? ` · ${esc(p.nivel)}` : ''}</small></div><div><b>${d ? nf(d.hoje.xp) : '—'}</b><small>XP hoje</small></div><div><b>${d ? nf(d.hoje.capturas) : '—'}</b><small>capturas hoje</small></div>`);
  inPor(el.querySelector('.in-resto'), `${linhaShiny(a)}${inRecorde(a, l)}<div class="in-pe">${inSkin(d) && d.skin.fundador ? `<span class="in-selo">${esc(inTitulo(d.skin))}</span>` : ''}${a.logadoDesde ? `logada há ${fmtHoras(Date.now() - a.logadoDesde)}` : ''}${a.memMb ? `<span class="mem${memAlta(a.memMb) ? ' alta' : ''}">${fmtMem(a.memMb)}</span>` : ''}${a.limpando ? ' · 🧹 limpando' : ''}</div>`);
  return el;
}

// ---------- Pódio ----------
function inPodio() {
  const top = Object.values(recordes).sort(porRitmo).slice(0, 5), max = Math.max(1, ...top.map((r) => r.xph));
  let alto = 120; // um degrau nunca passa do anterior, mesmo com um recorde antigo maior atrás
  const degrau = (r) => (alto = Math.min(alto, Math.round(48 + (r.xph / max) * 72)));
  inPor($('#home-top'), top.length
    ? `<div class="in-podio">${top.map((r, i) => `<div class="in-lugar l${i + 1}"><div class="in-heroi">${i ? '' : '<svg class="in-coroa" viewBox="0 0 24 16" aria-hidden="true"><path d="M2 14 1 3l6 5 5-7 5 7 6-5-1 11z"/></svg>'}${imgOk(r.img) ? `<img src="${esc(r.img)}" data-alto="72" alt="">` : '<span class="ball"></span>'}</div>
      <div class="in-degrau" style="height:${degrau(r)}px;--d:${i * 90}ms"><b>${i + 1}</b><span>${nf(r.xph)}<small>XP/h</small></span></div>
      <b class="in-local">${esc(r.local)}</b>${seloAntigo(r)}<small>${r.shiny ? '✦ ' : ''}${esc(r.pokemon)} ${esc(r.nivel || '')}${nomeConta(r) ? ` · ${esc(nomeConta(r))}` : ''}</small></div>`).join('')}</div>`
    : '<div class="empty">Ainda sem recordes. Cace 1 hora num local com o mesmo pokémon que ele aparece aqui.</div>');
}

// ---------- Tela ----------
function renderHome() {
  inHeroi(); inTipoDia();
  inMetas(); inAnotar();
  const box = $('#home-cards');
  for (const el of [...box.children]) if (!state.accounts.some((a) => a.id === el.dataset.id)) el.remove();
  state.accounts.forEach((a, i) => { const el = inConta(a); if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null); });
  if (!state.accounts.length) box.innerHTML = '<div class="empty">Nenhuma conta. Clique em + Conta.</div>';
  $('#home-add').disabled = state.accounts.length >= state.max;
  inPodio();
}
async function inBuscar() {
  if (page !== 'home' || document.body.classList.contains('dorme')) return;
  const d = await window.deck.invoke('deck:inicio').catch(() => null);
  if (!d || !state) return;
  inDados = d; state.metas = d.metas;
  if (page === 'home') renderHome();
}
setInterval(inBuscar, 10000);
// Ao entrar na página, os números e as trilhas saem do zero de novo.
new MutationObserver(() => {
  if (!$('#page-home').classList.contains('on')) return;
  if (!IN_QUIETO.matches) {
    for (const el of document.querySelectorAll('#in-xp, #home-metas .tri-pct span')) el._n = 0;
    for (const el of document.querySelectorAll('#home-metas .tri')) { el.style.setProperty('--p', '0'); el.getBoundingClientRect(); }
    if (state) renderHome();
  }
  inBuscar();
}).observe($('#page-home'), { attributes: true, attributeFilter: ['class'] });
$('#page-home').addEventListener('click', (e) => { const b = e.target.closest('[data-ir]'); if (b) irPara(b.dataset.ir); });
// Janela escondida ou minimizada: nada anima.
// Com outro programa na frente há 20 s, os números continuam andando, mas os desenhos param.
window.deck.on('deck:foco', (naFrente) => inClasse(document.body, 'calmo', !naFrente));
window.deck.on('deck:janela', (visivel) => { inClasse(document.body, 'dorme', !visivel); if (visivel) inBuscar(); });
inBuscar();
