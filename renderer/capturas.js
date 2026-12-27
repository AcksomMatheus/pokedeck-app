// PokeDeck — aba Capturas: o histórico, com busca, filtro e ordem. Quem lê e filtra é o app (capturas.js).
const capImg = (sp) => `https://pokehunt.com.br/assets/pokemon/gba/front/${encodeURIComponent(sp)}.png`;
const CAP_IV = ['HP', 'Ataque', 'Defesa', 'Atq. Esp.', 'Def. Esp.', 'Velocidade'];
let capOrdem = { col: 'quando', dir: -1 }, capPagina = 0, capPedido = 0, capTimer = null;

async function carregarSorte() {
  const conta = $('#cap-conta').value, dias = $('#cap-dias').value;
  const d = await window.deck.invoke('deck:sorte', { conta, dias: Number(dias) });
  if (d && page === 'capturas' && conta === $('#cap-conta').value && dias === $('#cap-dias').value) Sorte.desenhar($('#cap-sorte'), d);
}
setInterval(() => { if (page === 'capturas') carregarSorte(); }, 20000);
async function carregarCapturas() {
  const n = ++capPedido;
  const r = await window.deck.invoke('deck:capturas', {
    conta: $('#cap-conta').value, busca: $('#cap-busca').value, tier: $('#cap-tier').value, shiny: $('#cap-shiny').checked,
    local: $('#cap-local').value, dias: Number($('#cap-dias').value), ...capOrdem, pagina: capPagina,
  });
  if (n !== capPedido || page !== 'capturas' || !r) return; // já tem um pedido mais novo
  capPagina = r.pagina;
  desenharCapturas(r);
}
function desenharCapturas(r) {
  const loc = $('#cap-local');
  if (document.activeElement !== loc) {
    const atual = loc.value, lista = atual && !r.locais.includes(atual) ? [atual, ...r.locais] : r.locais;
    loc.innerHTML = `<option value="">Todos os locais</option>${lista.map((l) => `<option value="${esc(l)}">${esc(l)}</option>`).join('')}`;
    loc.value = atual;
  }
  const num = (rot, val, pe = '') => `<div class="card cap-num"><small>${rot}</small><b>${val}</b>${pe ? `<span class="dim">${pe}</span>` : ''}</div>`;
  $('#cap-resumo').innerHTML = [
    num('Capturas', nf(r.total), r.especies ? `${nf(r.especies)} espécie${r.especies > 1 ? 's' : ''}` : ''),
    num('Shinys', `✦ ${nf(r.shinys)}`),
    num('Tier S e A', `${nf(r.tiers.S)} e ${nf(r.tiers.A)}`),
    num('Melhor IV', r.melhor ? `${r.melhor.iv}/186` : '—', r.melhor ? esc(r.melhor.nome) : ''),
    num('Mais capturado', r.maisPego ? esc(r.maisPego.nome) : '—', r.maisPego ? `${nf(r.maisPego.n)}×` : ''),
  ].join('');
  const { col, dir } = capOrdem;
  const th = (c, t) => `<th data-col="${c}">${t}${col === c ? (dir < 0 ? ' ▾' : ' ▴') : ''}</th>`;
  $('#cap-tbl').innerHTML = `<thead><tr>${th('pokemon', 'Pokémon')}${th('nivel', 'Nível')}${th('tier', 'Tier')}${th('iv', 'IV')}${th('local', 'Local')}${th('conta', 'Conta')}${th('quando', 'Quando')}</tr></thead><tbody>${
    r.linhas.map((x, i) => `<tr data-ficha="${i}"${x.shiny ? ' class="cap-shiny"' : ''}><td><span class="pk"><img src="${capImg(x.sp)}" alt="" loading="lazy">${x.shiny ? '<span class="tp-shiny">✦</span>' : ''}<button class="cap-nome" title="Ver detalhes">${esc(x.nome)}</button></span></td>
      <td>${x.nivel ?? '—'}</td><td>${x.tier ? `<span class="cap-tier t${esc(x.tier)}">${esc(x.tier)}</span>` : '—'}</td>
      <td${x.iv ? ` title="${CAP_IV.map((n, i) => `${n}: ${Number(x.iv[i])}`).join('\n')}"` : ''}>${x.soma === null ? '—' : `${x.soma}<span class="dim">/186 · ${Math.round((x.soma / 186) * 100)}%</span>`}</td>
      <td>${esc(x.local || '—')}</td><td>${esc(x.conta)}</td><td class="dim">${fmtData(x.t)}</td></tr>`).join('')
    || `<tr><td colspan="7" class="empty">${r.geral ? 'Nenhuma captura com esses filtros.' : 'Ainda sem capturas nesse período. Elas entram aqui sozinhas, a partir desta versão do PokeDeck.'}</td></tr>`}</tbody>`;
  $('#cap-tbl').querySelectorAll('.pk img').forEach((i) => i.addEventListener('error', () => { i.style.visibility = 'hidden'; }));
  $('#cap-tbl').querySelectorAll('th[data-col]').forEach((h) => h.addEventListener('click', () => {
    const c = h.dataset.col;
    capOrdem = { col: c, dir: col === c ? -dir : ['pokemon', 'local', 'conta'].includes(c) ? 1 : -1 };
    capPagina = 0; carregarCapturas();
  }));
  $('#cap-tbl').querySelectorAll('tr[data-ficha]').forEach((tr) => tr.addEventListener('click', () => Ficha.abrir(r.linhas, Number(tr.dataset.ficha), (x) => window.deck.invoke('deck:ficha', { t: x.t, c: x.c, sp: x.sp }))));
  $('#cap-pag').hidden = r.paginas < 2;
  $('#cap-pag-txt').textContent = `Página ${r.pagina + 1} de ${nf(r.paginas)}`;
  $('#cap-ant').disabled = r.pagina === 0;
  $('#cap-prox').disabled = r.pagina >= r.paginas - 1;
}
function renderCapturas() {
  const sel = $('#cap-conta');
  if (document.activeElement !== sel) {
    const filtro = sel.value;
    sel.innerHTML = `<option value="">Todas as contas</option>${state.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}`;
    sel.value = state.accounts.some((a) => a.id === filtro) ? filtro : '';
  }
  carregarSorte();
  carregarCapturas();
}
const capFiltrou = () => { capPagina = 0; carregarCapturas(); };
for (const id of ['#cap-conta', '#cap-tier', '#cap-shiny', '#cap-local', '#cap-dias']) $(id).addEventListener('change', capFiltrou);
for (const id of ['#cap-conta', '#cap-dias']) $(id).addEventListener('change', carregarSorte);
$('#cap-busca').addEventListener('input', () => { clearTimeout(capTimer); capTimer = setTimeout(capFiltrou, 200); });
$('#cap-ant').addEventListener('click', () => { capPagina--; carregarCapturas(); });
$('#cap-prox').addEventListener('click', () => { capPagina++; carregarCapturas(); });
// Captura nova com a aba aberta: junta as que chegarem em 2 s e lê de novo.
let capNova = null;
window.deck.on('deck:captura', () => { if (page === 'capturas' && !capNova) capNova = setTimeout(() => { capNova = null; if (page === 'capturas') carregarCapturas(); }, 2000); });
