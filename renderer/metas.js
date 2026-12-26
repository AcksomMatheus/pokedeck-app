// PokeDeck — aba Metas: criar, acompanhar e apagar. As contas e a previsão são do app (metas.js).
let metaEspecies = null;
function fmtFalta(ms) {
  const min = Math.max(1, Math.round(ms / 60000));
  if (min < 60) return `${min} min`;
  if (min < 48 * 60) return `${Math.floor(min / 60)}h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}min` : ''}`;
  const h = Math.round(min / 60);
  return h < 60 * 24 ? `${Math.floor(h / 24)} dias${h % 24 ? ` e ${h % 24}h` : ''}` : `${nf(h / 24)} dias`;
}
function metaPrevisao(m) {
  if (m.cumprida && m.tipo === 'bestiario') return `✅ Nível pronto. Resgate por ${nf(m.preco)} PokeGold no jogo ou pelo celular`;
  if (m.cumprida) return `✅ Cumprida ${fmtData(m.cumprida)}`;
  if (m.faltaMs === null && m.tipo === 'bestiario') return 'A previsão aparece depois de meia hora no jogo, com pelo menos uma captura nova dessa espécie.';
  if (m.faltaMs === null) return m.tipo === 'captura' ? 'A previsão aparece depois de meia hora contando, com pelo menos uma captura.' : 'A previsão aparece quando a conta estiver ganhando XP.';
  if (m.naoFecha) return `⚠ Neste ritmo não fecha ${m.periodo === 'dia' ? 'hoje' : 'esta semana'}: faltariam mais ${fmtFalta(m.faltaMs)} de caçada.`;
  return `${m.estimado ? 'Cerca de ' : ''}${fmtFalta(m.faltaMs)} neste ritmo${m.faltaMs < 60 * 86400000 ? ` · ${fmtData(Date.now() + m.faltaMs)}` : ''}`;
}
function metaNumeros(m) {
  if (m.tipo === 'bestiario') return `${nf(m.feito)} de ${nf(m.limite)} capturas`;
  if (m.tipo !== 'nivel') return `${nf(m.feito)} de ${nf(m.alvo)}`;
  return m.feito ? `nível ${Math.floor(m.feito)} de ${m.alvo}` : `até o nível ${m.alvo}`;
}
function desenharMetas() {
  const lista = (state.metas || []).slice().sort((a, b) => !!a.cumprida - !!b.cumprida || b.criada - a.criada);
  desenharTrilhas($('#metas'), lista, {
    vazio: '<div class="empty">Nenhuma meta ainda. Crie a primeira aí em cima.</div>',
    apagar: async (id) => { state.metas = await window.deck.invoke('deck:meta:apagar', id); desenharMetas(); },
  });
  inAnotar();
}
// Meta do Bestiário cumprida: um toque troca pela do nível seguinte.
document.addEventListener('click', (e) => { const b = e.target.closest('.tri-prox'); if (b) { b.disabled = true; criarMetaBestiario({ depois: b.dataset.depois }); } });
function metaCampos() {
  const t = $('#mt-tipo').value;
  document.querySelectorAll('#mt-form [data-so]').forEach((el) => { el.hidden = !el.dataset.so.split(' ').includes(t); });
  $('#mt-alvo').placeholder = { nivel: 'Nível, ex.: 50', xp: 'XP, ex.: 500.000', captura: 'Quantas, ex.: 100' }[t];
  const todas = $('#mt-conta').querySelector('option[value=""]');
  if (todas) { todas.hidden = todas.disabled = t === 'nivel'; if (t === 'nivel' && !$('#mt-conta').value) $('#mt-conta').value = state.selected || (state.accounts[0] || {}).id || ''; }
}
function renderMetas() {
  const sel = $('#mt-conta');
  if (!$('#mt-form').contains(document.activeElement)) {
    const antes = sel.options.length ? sel.value : state.selected;
    sel.innerHTML = `${state.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}<option value="">Todas as contas</option>`;
    sel.value = antes === '' || state.accounts.some((a) => a.id === antes) ? antes : state.selected;
    metaCampos();
  }
  if (!metaEspecies) {
    metaEspecies = [];
    window.deck.invoke('deck:especies').then((l) => { metaEspecies = l || []; $('#mt-especies').innerHTML = metaEspecies.map((e) => `<option value="${esc(e[2])}"></option>`).join(''); });
  }
  desenharMetas(); renderBestiario();
}
$('#mt-tipo').addEventListener('change', metaCampos);
$('#mt-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const tipo = $('#mt-tipo').value, nome = chave($('#mt-sp').value);
  const esp = nome && tipo === 'captura' ? metaEspecies.find((x) => chave(x[2]) === nome || chave(x[0]) === nome) : null;
  if (nome && tipo === 'captura' && !esp) return toast('Não achei esse pokémon. Escolha um nome da lista.');
  // "500.000", "500 mil" e "1,5 milhão" também valem.
  const txt = $('#mt-alvo').value.trim().toLowerCase(), vezes = /mi(lh|$)|kk/.test(txt) ? 1e6 : /mil$|k$/.test(txt) ? 1e3 : 1;
  const alvo = Number(txt.replace(/[^\d.,]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) * vezes;
  const r = await window.deck.invoke('deck:meta:criar', { tipo, conta: $('#mt-conta').value, alvo, periodo: $('#mt-periodo').value, tier: $('#mt-tier').value, shiny: $('#mt-shiny').checked, sp: esp ? esp[0] : '' });
  if (!r.ok) return toast(r.erro);
  $('#mt-alvo').value = ''; $('#mt-sp').value = '';
  state.metas = r.metas; desenharMetas(); toast('Meta criada.');
});
// Aba aberta: os números andam junto com as leituras das contas.
setInterval(async () => { if (page !== 'metas' || !state) return; state.metas = await window.deck.invoke('deck:metas'); if (page === 'metas') desenharMetas(); }, 5000);
