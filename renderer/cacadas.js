// PokeDeck, aba 🗺 Caçadas. O desenho é o mesmo do celular (celular/caca.js); aqui ficam só a conta escolhida e a releitura.
let caConta = '', caLidoEm = 0, caLendo = 0, caVolta = null;
const caTela = Caca.montar($('#ca-corpo'), { rola: $('#page-cacadas'), conta: () => caConta, pedir: (p) => window.deck.invoke('deck:cacadas', p),
  nome: () => (state.accounts.find((a) => a.id === caConta) || { name: 'a conta' }).name, podeIr: () => true, montar: (p) => window.deck.invoke('deck:cacadas', { op: 'montar', conta: caConta, ...p }), rodar: (p) => window.deck.invoke('deck:cacadas', { op: 'rodar', conta: caConta, ...p }), mudar: (id) => window.deck.invoke('deck:cacadas', { op: 'ir', conta: caConta, id }) });
function caLer(novo) { caLidoEm = Date.now(); return caTela.carregar(novo); }
function renderCacadas() {
  const sel = $('#ca-conta');
  if (document.activeElement !== sel) {
    inPor(sel, state.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join(''));
    if (!state.accounts.some((a) => a.id === caConta)) { caConta = state.accounts.some((a) => a.id === state.selected) ? state.selected : (state.accounts[0] || {}).id || ''; caLidoEm = 0; }
    sel.value = caConta;
  }
  if (!caLendo && Date.now() - caLidoEm > 24000) caLer();
}
$('#ca-conta').addEventListener('change', (e) => { caConta = e.target.value; caBotao(); caLer(); e.target.blur(); });
// O botão mostra a leitura do começo ao fim: gira enquanto lê, e no final diz se deu certo ou por que não deu.
function caBotao(jeito = '', texto = 'Ler de novo', dica = '') {
  const b = $('#ca-ler');
  clearTimeout(caVolta); if (jeito !== 'lendo') caLendo = 0;
  b.disabled = jeito === 'lendo'; b.className = `btn ghost${jeito ? ` ${jeito}` : ''}`; $('#ca-corpo').classList.toggle('relendo', jeito === 'lendo');
  $('i', b).textContent = { ok: '✓', falhou: '!' }[jeito] || '⟳'; $('span', b).textContent = texto; if (dica) b.title = dica;
}
$('#ca-ler').addEventListener('click', async () => {
  const minha = Date.now(); caBotao('lendo', 'Lendo...'); caLendo = minha;
  // Às vezes a leitura é instantânea: segura um pouco, senão parece que o clique não fez nada.
  const [erro] = await Promise.all([caLer(true).catch(() => 'Não consegui ler agora. Tente de novo.'), new Promise((r) => setTimeout(r, 700))]);
  if (caLendo !== minha) return; // trocou de conta no meio
  if (erro === null) return caBotao();
  const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  caBotao(erro ? 'falhou' : 'ok', erro ? 'Não deu pra ler' : 'Lido agora', erro || `Ler o time e o PC do jogo de novo. Última leitura às ${hora}`);
  caVolta = setTimeout(caBotao, erro ? 5000 : 3000);
});
setInterval(() => { if (page === 'cacadas' && state) renderCacadas(); }, 20000);
