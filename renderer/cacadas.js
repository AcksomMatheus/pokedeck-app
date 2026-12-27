// PokeDeck, aba 🗺 Caçadas. O desenho é o mesmo do celular (celular/caca.js); aqui ficam só a conta escolhida e a releitura.
let caConta = '', caLidoEm = 0;
const caTela = Caca.montar($('#ca-corpo'), { rola: $('#page-cacadas'), conta: () => caConta, pedir: (p) => window.deck.invoke('deck:cacadas', p),
  nome: () => (state.accounts.find((a) => a.id === caConta) || { name: 'a conta' }).name, podeIr: () => true, montar: (p) => window.deck.invoke('deck:cacadas', { op: 'montar', conta: caConta, ...p }), mudar: (id) => window.deck.invoke('deck:cacadas', { op: 'ir', conta: caConta, id }) });
function caLer(novo) { caLidoEm = Date.now(); return caTela.carregar(novo); }
function renderCacadas() {
  const sel = $('#ca-conta');
  if (document.activeElement !== sel) {
    inPor(sel, state.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join(''));
    if (!state.accounts.some((a) => a.id === caConta)) { caConta = state.accounts.some((a) => a.id === state.selected) ? state.selected : (state.accounts[0] || {}).id || ''; caLidoEm = 0; }
    sel.value = caConta;
  }
  if (Date.now() - caLidoEm > 24000) caLer();
}
$('#ca-conta').addEventListener('change', (e) => { caConta = e.target.value; caLer(); e.target.blur(); });
$('#ca-ler').addEventListener('click', async (e) => { const b = e.currentTarget; b.disabled = true; await caLer(true); b.disabled = false; });
setInterval(() => { if (page === 'cacadas' && state) renderCacadas(); }, 20000);
