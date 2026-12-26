// PokeDeck, aba Metas: o Bestiário de cada conta. Aqui é só ver e virar meta: o resgate é no jogo ou pelo celular.
let bsConta = '', bsDados = null, bsVez = 0, bsBusca = '', bsTodas = false, bsLidoEm = 0, bsAberta = '';
const bsArte = (n) => `${IN_JOGO}/pokemon/bestiario/${n}.png`, bsItem = (n) => `${IN_JOGO}/pokemon/gba/items/${n}.png`;
const bsPct = (x) => `+${(x * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
const bsGanho = (p) => (p === 'tonto' ? '+1% de chance de atordoar' : '+1% de chance de Tier A, S e shiny');
const bsNivel = (x) => x.rank + x.prontos, bsParte = (x) => (x.prontos ? 100 : Math.min(100, (x.no / x.tam) * 100));
const bsDaMeta = (x) => (state.metas || []).find((m) => m.tipo === 'bestiario' && m.conta === bsConta && m.sp === x.sp && !m.cumprida);
const bsFundo = (x, local) => { const f = IN_FUNDOS.find(([re]) => re.test(local || '')); return `--fundo:url(${IN_JOGO}/pokemon/gba/battle_bg/${f ? f[1] : 'plain'}.png)`; };
const bsMelhor = (l) => l.filter((o) => bsDados.nivel != null && o[1] <= bsDados.nivel).pop() || l[0];
function bsLugar(x) {
  if (!x.onde.length) return 'Não aparece nas caçadas';
  const mais = x.onde.length > 1 ? ` e mais ${x.onde.length - 1}` : '';
  return bsDados.agora && x.onde.some((o) => o[0] === bsDados.agora) ? `${esc(bsDados.agora)}, onde a conta está agora` : `${esc(bsMelhor(x.onde)[0])}${mais}`;
}
const bsBotao = (x) => { const m = bsDaMeta(x); return m ? `<span class="bs-tem">⚑ Meta: nível ${m.alvo}</span>` : `<button class="btn sm" data-bsmeta="${esc(x.sp)}">⚑ Virar meta</button>`; };
const bsFalta = (n) => `${n === 1 ? 'falta 1' : `faltam ${nf(n)}`}`;

function desenharBestiario() {
  const box = $('#bs-corpo');
  if (!bsDados) return;
  if (!bsDados.ok) return inPor(box, `<div class="empty">${esc(bsDados.erro)}</div>`);
  const d = bsDados, prontos = d.lista.filter((x) => x.prontos).sort((a, b) => a.preco - b.preco), quase = d.lista.filter((x) => x.n && !x.prontos).sort((a, b) => a.falta - b.falta || b.n - a.n), ideia = quase.find((x) => !bsDaMeta(x));
  const q = chave(bsBusca), achadas = d.lista.filter((x) => (q ? chave(x.nome).includes(q) || x.onde.some((o) => chave(o[0]).includes(q)) : bsTodas || x.n));
  inPor(box, `<div class="bs-topo"><img class="bs-livro" src="${bsArte('livro')}" alt=""><div><img src="${bsArte('medalha')}" alt=""><b>${bsPct(d.total.tier)}</b><small>chance de Tier A, S e shiny</small></div><div><img src="${bsArte('tonto')}" alt=""><b>${bsPct(d.total.tonto)}</b><small>chance de atordoar</small></div><div><b>${nf(d.total.ranks)}</b><small>${d.total.ranks === 1 ? 'nível resgatado' : 'níveis resgatados'}</small></div></div>
    <div class="bs-duas">${ideia ? `<div class="bs-ideia" style="--c:${esc(ideia.cor)}"><i class="bs-raios"></i><span class="bs-anda"><img src="${esc(inAnimado(ideia.sp))}" alt=""></span><div class="grow"><small>Boa pra virar meta</small><b>${esc(ideia.nome)}</b><p><em>${bsFalta(ideia.falta)}</em> pro nível ${bsNivel(ideia) + 1}</p><span class="bs-barra"><i style="width:${bsParte(ideia)}%"></i></span><small>${bsLugar(ideia)}</small></div>${bsBotao(ideia)}</div>` : ''}
    ${prontos.length ? `<div class="card bs-prontos"><h3>Prontos pra resgatar <small>o bônus só vale depois</small></h3>${prontos.slice(0, 4).map((x) => `<button class="bs-linha" data-bs="${esc(x.sp)}">${inMini(x.sp)}<span class="grow"><b>${esc(x.nome)}</b><small>Nível ${x.rank + 1}: ${bsGanho(x.prox)}</small></span><span class="bs-preco"><img src="${bsItem('pokedolar')}" alt="">${nf(x.preco)}</span></button>`).join('')}${prontos.length > 4 ? `<small>e mais ${prontos.length - 4}, marcados embaixo</small>` : ''}<p class="sub">Resgate no jogo, na Pokédex, ou pelo celular.</p></div>` : ''}
    ${quase.length > 1 ? `<div class="card bs-prontos quase"><h3>Quase lá</h3>${quase.filter((x) => x !== ideia).slice(0, 4).map((x) => `<button class="bs-linha" data-bs="${esc(x.sp)}" style="--c:${esc(x.cor)}">${inMini(x.sp)}<span class="grow"><b>${esc(x.nome)} <small>nível ${bsNivel(x) + 1}</small></b><span class="bs-barra"><i style="width:${bsParte(x)}%"></i></span></span><span class="bs-falta">${bsFalta(x.falta)}</span></button>`).join('')}</div>` : ''}</div>
    <div class="bs-album">${achadas.map((x) => { const n = bsNivel(x); return `<button data-bs="${esc(x.sp)}" class="${x.n || x.viu ? '' : 'sombra'}${x.prontos ? ' pronto' : ''}" style="--c:${esc(x.cor)};--p:${Math.round(bsParte(x))}%" title="${esc(x.nome)}"><span class="bs-anel">${inMini(x.sp)}</span><b>${esc(x.nome)}</b><small>${x.n ? `${nf(x.n)} capturas` : 'nenhuma'}</small>${n ? `<i>nv ${n}</i>` : ''}</button>`; }).join('') || `<div class="empty">${q ? 'Nenhum pokémon ou caçada com esse nome.' : 'Nenhuma captura contada ainda.'}</div>`}</div>`);
  const b = $('#bs-todas'); b.hidden = !!q; b.textContent = bsTodas ? 'Só as que já capturei' : `Mostrar as ${d.lista.length}`;
}
function abrirBestiario(sp) {
  const x = bsDados.lista.find((y) => y.sp === sp), dlg = $('#bs-ver'), forte = x.onde.length ? bsMelhor(x.onde) : ['', 0], n = bsNivel(x);
  bsAberta = sp;
  const lugares = [...x.onde].sort((a, b) => (b[0] === bsDados.agora) - (a[0] === bsDados.agora) || (b === forte) - (a === forte));
  inPor(dlg, `<div class="bs-cena" style="${bsFundo(x, forte[0])}"><img src="${esc(inAnimado(x.sp))}" alt=""><b>${esc(x.nome)}</b><button class="icon-btn" data-bsfecha title="Fechar">✕</button></div>
    <div class="bs-dentro"><p><span>Capturas</span><b>${nf(x.n)}</b></p><span class="bs-barra" style="--c:${esc(x.cor)}"><i style="width:${bsParte(x)}%"></i></span>
    <p><span>${x.prontos ? `Nível ${x.rank + 1}` : `Pro nível ${n + 1}`}</span><b>${x.prontos ? 'Pronto pra resgatar' : `${nf(x.no)} de ${nf(x.tam)}`}</b></p><p><span>Dá</span><b>${bsGanho(x.prox)}</b></p><p><span>Resgate</span><b>${nf(x.preco)} PokeGold</b></p>
    <div class="bs-virar">${bsBotao(x)}</div><h3>Onde caçar</h3>${lugares.length ? `<div class="bs-lugares">${lugares.map((o) => `<div style="${bsFundo(x, o[0])}"><b>${esc(o[0])}</b><small>nível ${o[1]}</small>${o[0] === bsDados.agora ? '<em>Aqui agora</em>' : o === forte && o[1] <= (bsDados.nivel || 0) ? '<em class="boa">Boa pro nível da conta</em>' : ''}</div>`).join('')}</div>` : '<p class="sub">Não aparece em nenhuma caçada. Vem por evolução, ovo ou evento.</p>'}</div>`);
  if (!dlg.open) dlg.showModal();
}
async function lerBestiario(novo) {
  if (!bsConta) return;
  const vez = ++bsVez;
  bsLidoEm = Date.now();
  if (novo) { bsDados = null; inPor($('#bs-corpo'), '<div class="empty">Lendo o Bestiário no jogo...</div>'); }
  const r = await window.deck.invoke('deck:bestiario', bsConta);
  if (vez !== bsVez || (!r.ok && !novo && bsDados && bsDados.ok)) return;
  bsDados = r; desenharBestiario();
  if (r.ok && $('#bs-ver').open) abrirBestiario(bsAberta);
}
function renderBestiario() {
  const sel = $('#bs-conta'), html = state.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
  $('#bestiario').hidden = !state.accounts.length;
  if (document.activeElement !== sel) { inPor(sel, html); if (!state.accounts.some((a) => a.id === bsConta)) { bsConta = state.accounts.some((a) => a.id === state.selected) ? state.selected : (state.accounts[0] || {}).id || ''; bsLidoEm = 0; bsDados = null; } sel.value = bsConta; }
  if (Date.now() - bsLidoEm > 60000) lerBestiario(!bsDados || !bsDados.ok); else desenharBestiario();
}
async function criarMetaBestiario(d) {
  const r = await window.deck.invoke('deck:meta:criar', { tipo: 'bestiario', ...d });
  state.metas = r.metas; desenharMetas(); desenharBestiario(); if (page === 'home') inMetas();
  if ($('#bs-ver').open) abrirBestiario(bsAberta);
  toast(r.ok ? 'Meta criada.' : r.erro);
}
$('#bs-conta').addEventListener('change', (e) => { bsConta = e.target.value; lerBestiario(true); });
$('#bs-busca').addEventListener('input', (e) => { bsBusca = e.target.value; desenharBestiario(); });
$('#bs-todas').addEventListener('click', () => { bsTodas = !bsTodas; desenharBestiario(); });
for (const el of [$('#bs-corpo'), $('#bs-ver')]) el.addEventListener('click', (e) => {
  const m = e.target.closest('[data-bsmeta]'), b = e.target.closest('[data-bs]');
  if (m) { m.disabled = true; return criarMetaBestiario({ conta: bsConta, sp: m.dataset.bsmeta }); }
  if (b) return abrirBestiario(b.dataset.bs);
  if (e.target === $('#bs-ver') || e.target.closest('[data-bsfecha]')) $('#bs-ver').close();
});
setInterval(() => { if (page === 'metas' && state) renderBestiario(); }, 20000);
