// 📸 Álbum de raros: a galeria do que apareceu e do que foi capturado, do tier escolhido pra cima, e todo shiny (album.js no app).
const alSprite = (sp) => `https://pokehunt.com.br/assets/pokemon/gba/front/${encodeURIComponent(sp)}.png`;
const AL_POR_VEZ = 60;
let alItens = [], alMostrar = AL_POR_VEZ;
let alEscolhendo = false;        // escolhendo várias pra excluir
const alEscolhidos = new Set();  // ids marcados
const alMinis = new Map(); // "<id>|<momento>" -> miniatura já lida

const alMomento = (x) => ((x.fotos || []).includes('pego') ? 'pego' : (x.fotos || []).includes('visto') ? 'visto' : null);
const alFigura = (x) => (x.sp ? `<img class="al-sprite" src="${esc(alSprite(x.sp))}" alt="">` : '<span class="ball"></span>');
const alConta = (x) => (state.accounts.find((a) => a.id === x.contaId) || { name: x.conta }).name; // o nome de agora, se ela mudou
const alTier = (x) => (!x.tier ? '' : `<span class="al-tier t-${esc(x.tier)}">${esc(x.tier)}</span>`);

function alFiltrados() {
  const conta = $('#al-conta').value, tier = $('#al-tier').value, tipo = $('#al-tipo').value, busca = chave($('#al-busca').value);
  return alItens.filter((x) => (!conta || x.contaId === conta) && (!tier || x.tier === tier)
    && (!tipo || (tipo === 'pego' ? x.pego : tipo === 'shiny' ? x.shiny : !x.pego))
    && (!busca || chave(`${x.nome} ${x.local}`).includes(busca)));
}
async function carregarAlbum() {
  alItens = (await window.deck.invoke('deck:album')) || [];
  const existem = new Set(alItens.map((x) => x.id));
  for (const id of alEscolhidos) if (!existem.has(id)) alEscolhidos.delete(id);
  for (const k of alMinis.keys()) if (!existem.has(k.split('|')[0])) alMinis.delete(k);
  if (page === 'album') renderAlbum();
}
function renderAlbum() {
  if (!state) return;
  const guardar = $('#al-guardar');
  if (document.activeElement !== guardar) guardar.innerHTML = OPCOES_TIER.map(([v, t]) => `<option value="${v}"${v === (state.album ?? 'A') ? ' selected' : ''}>${v ? t : 'Desligado'}</option>`).join('');
  const sel = $('#al-conta'), atual = sel.value;
  if (document.activeElement !== sel) {
    const contas = new Map(state.accounts.map((a) => [a.id, a.name]));
    for (const x of alItens) if (!contas.has(x.contaId)) contas.set(x.contaId, x.conta); // conta que já saiu do PokeDeck
    sel.innerHTML = '<option value="">Todas as contas</option>' + [...contas].map(([id, n]) => `<option value="${esc(id)}"${id === atual ? ' selected' : ''}>${esc(n)}</option>`).join('');
  }
  const lista = alFiltrados(), pegos = lista.filter((x) => x.pego).length;
  $('#al-total').textContent = lista.length ? `${nf(lista.length)} no álbum · ${nf(pegos)} capturado${pegos === 1 ? '' : 's'}` : '';
  renderEscolha(lista);
  // As leituras das contas chegam toda hora: só redesenha quando a lista muda.
  const box = $('#al-lista'), mostrados = lista.slice(0, alMostrar);
  const sig = JSON.stringify([state.album, alEscolhendo, lista.length, mostrados.map((x) => [x.id, x.pego, x.fotos])]);
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  if (!lista.length) {
    box.innerHTML = `<div class="card al-vazio">${alItens.length ? 'Nada com esses filtros.' : state.album ? 'Ainda vazio. Quando um shiny ou um pokémon do tier escolhido aparecer ou for capturado, o print dele entra aqui sozinho.' : 'O álbum está desligado. Escolha um tier em "Guardar" pra começar.'}</div>`;
    return;
  }
  box.innerHTML = `<div class="al-grade">${mostrados.map((x) => `
    <div class="al-cel${alEscolhidos.has(x.id) ? ' marcado' : ''}"><button class="al-item t-${esc(x.tier)}" data-id="${esc(x.id)}">
      <span class="al-foto">${alFigura(x)}${alTier(x)}${x.pego ? '<span class="al-pego">Capturado</span>' : ''}</span>
      <b>${x.shiny ? '<i class="al-shiny">✦</i> ' : ''}${esc(x.nome)}${x.nivel ? ` <small>Lv ${esc(x.nivel)}</small>` : ''}</b>
      <small>${esc(alConta(x))}${x.local ? ` · ${esc(x.local)}` : ''}</small>
      <small class="dim">${fmtData(x.visto || x.pego)}</small>
    </button>${alEscolhendo ? '<span class="al-marca">✓</span>' : `<button class="al-lixo" data-excluir="${esc(x.id)}" title="Excluir do álbum">🗑</button>`}</div>`).join('')}</div>${lista.length > alMostrar ? '<div class="al-mais"><button class="btn ghost" id="al-mais">Mostrar mais</button></div>' : ''}`;
  box.querySelectorAll('[data-excluir]').forEach((b) => alConfirmar(b, 'Excluir?', () => excluirRaros([b.dataset.excluir])));
  if ($('#al-mais')) $('#al-mais').onclick = () => { alMostrar += AL_POR_VEZ; renderAlbum(); };
  box.querySelectorAll('.al-item').forEach((el) => {
    const x = alItens.find((i) => i.id === el.dataset.id);
    el.onclick = () => {
      if (!alEscolhendo) return abrirRaro(x.id);
      if (!alEscolhidos.delete(x.id)) alEscolhidos.add(x.id);
      el.parentElement.classList.toggle('marcado', alEscolhidos.has(x.id));
      renderEscolha(alFiltrados());
    };
    alPorMini(el.querySelector('.al-foto'), x);
  });
}
// Excluir não tem volta: o primeiro clique pergunta no próprio botão e o segundo exclui.
function alConfirmar(b, pergunta, fazer) {
  const antes = b.textContent;
  b.onclick = () => {
    if (b.dataset.conf) { delete b.dataset.conf; b.textContent = antes; return fazer(); }
    b.dataset.conf = '1'; b.textContent = pergunta;
    setTimeout(() => { if (b.dataset.conf) { delete b.dataset.conf; b.textContent = antes; } }, 4000);
  };
}
async function excluirRaros(ids) {
  const n = await window.deck.invoke('deck:album:apagar', ids);
  if (n) toast(n === 1 ? 'Excluído do álbum.' : `${nf(n)} excluídos do álbum.`);
}
// A barra de escolher várias. "Marcar todos" vale pra tudo que passa nos filtros, mesmo o que ainda não foi mostrado.
let alBarra = '';
function renderEscolha(lista) {
  const box = $('#al-escolha'), todos = lista.length > 0 && lista.every((x) => alEscolhidos.has(x.id)), n = alEscolhidos.size;
  $('#al-varias').hidden = alEscolhendo || !alItens.length;
  box.hidden = !alEscolhendo;
  const cara = [alEscolhendo, n, [...alEscolhidos].join(), todos, lista.length].join('|');
  if (cara === alBarra) return; // as leituras das contas não podem apagar o "Excluir de vez?"
  alBarra = cara;
  if (!alEscolhendo) return;
  box.innerHTML = `<b>${n ? `${nf(n)} marcado${n === 1 ? '' : 's'}` : 'Clique nas imagens pra marcar'}</b><span class="grow"></span>
    <button class="btn ghost sm" id="al-todos"${lista.length ? '' : ' disabled'}>${todos ? 'Desmarcar todos' : `Marcar todos (${nf(lista.length)})`}</button>
    <button class="btn sm" id="al-excluir"${n ? '' : ' disabled'}>🗑 Excluir${n ? ` ${nf(n)}` : ''}</button>
    <button class="btn ghost sm" id="al-cancelar">Cancelar</button>`;
  $('#al-todos').onclick = () => { for (const x of lista) if (todos) alEscolhidos.delete(x.id); else alEscolhidos.add(x.id); redesenharAlbum(); };
  $('#al-cancelar').onclick = () => escolherVarias(false);
  alConfirmar($('#al-excluir'), `Excluir ${nf(n)} de vez?`, async () => { await excluirRaros([...alEscolhidos]); escolherVarias(false); });
}
function redesenharAlbum() { $('#al-lista').dataset.sig = ''; renderAlbum(); }
function escolherVarias(on) { alEscolhendo = on; alEscolhidos.clear(); redesenharAlbum(); }
$('#al-varias').addEventListener('click', () => escolherVarias(true));

async function alPorMini(el, x) {
  const m = alMomento(x);
  if (!m) return;
  const k = `${x.id}|${m}`;
  if (!alMinis.has(k)) alMinis.set(k, await window.deck.invoke('deck:album:foto', x.id, m, true));
  const src = alMinis.get(k);
  if (!src || !el.isConnected) return;
  const img = document.createElement('img');
  img.className = 'al-print'; img.src = src; img.alt = '';
  el.prepend(img);
  el.classList.add('com-print');
}

// O raro aberto: print grande, com o de quando apareceu e o da captura.
async function abrirRaro(id, momento) {
  const x = alItens.find((i) => i.id === id), d = $('#al-ver');
  if (!x) return;
  const m = momento || alMomento(x);
  const src = m ? await window.deck.invoke('deck:album:foto', id, m, false) : null;
  const aba = (q, t) => ((x.fotos || []).includes(q) ? `<button class="tab-modo${q === m ? ' on' : ''}" data-m="${q}">${t}</button>` : '');
  d.innerHTML = `
    <div class="al-ver-foto">${src ? `<img src="${src}" alt="">` : `<div class="al-sem">${alFigura(x)}<p class="dim">Este ficou sem print.</p></div>`}</div>
    <div class="al-ver-info">
      ${alTier(x)}
      <div class="grow"><b>${x.shiny ? '<i class="al-shiny">✦</i> ' : ''}${esc(x.nome)}${x.nivel ? ` Lv ${esc(x.nivel)}` : ''}</b>
        <small>${esc(alConta(x))}${x.local ? ` · ${esc(x.local)}` : ''}</small>
        <small>${x.visto ? `Apareceu em ${fmtData(x.visto)}` : ''}${x.visto && x.pego ? ' · ' : ''}${x.pego ? `Capturado em ${fmtData(x.pego)}` : ''}</small></div>
      ${(x.fotos || []).length > 1 ? `<div class="modos">${aba('visto', 'Apareceu')}${aba('pego', 'Captura')}</div>` : ''}
    </div>
    <div class="row al-ver-acoes">
      ${src ? '<button class="btn ghost sm" id="al-copiar">Copiar imagem</button>' : ''}
      <button class="btn ghost sm" id="al-pasta">Mostrar na pasta</button>
      <button class="btn ghost sm" id="al-apagar">🗑 Excluir</button>
      <span class="grow"></span><button class="btn sm" id="al-fechar">Fechar</button>
    </div>`;
  d.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => abrirRaro(id, b.dataset.m); });
  if (src) $('#al-copiar').onclick = async () => { if (await window.deck.invoke('deck:album:copiar', id, m)) toast('Imagem copiada. É só colar (Ctrl+V) no Discord ou no WhatsApp.'); };
  $('#al-pasta').onclick = () => window.deck.invoke('deck:album:pasta', id, m);
  $('#al-fechar').onclick = () => d.close();
  alConfirmar($('#al-apagar'), 'Excluir de vez?', async () => { await excluirRaros([id]); d.close(); });
  if (!d.open) d.showModal();
}
// Figura que não carregou (sem internet ou espécie sem imagem): some, em vez de deixar o ícone quebrado.
document.addEventListener('error', (e) => { if (e.target.classList?.contains('al-sprite')) e.target.remove(); }, true);
$('#al-ver').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$('#al-guardar').addEventListener('change', async (e) => { const v = e.target.value; e.target.blur(); await act('deck:settings', { album: v }); });
for (const id of ['al-conta', 'al-tier', 'al-tipo']) $(`#${id}`).addEventListener('change', (e) => { e.target.blur(); alMostrar = AL_POR_VEZ; alEscolhidos.clear(); redesenharAlbum(); });
$('#al-busca').addEventListener('input', () => { alMostrar = AL_POR_VEZ; alEscolhidos.clear(); redesenharAlbum(); });
$('#al-abrir').addEventListener('click', () => window.deck.invoke('deck:album:pasta'));
window.deck.on('deck:album', carregarAlbum);
carregarAlbum();
