// Barra da janela da Chrome Web Store: o botão da própria loja só funciona no Chrome, então o "Adicionar" fica aqui.
const $ = (s) => document.querySelector(s);
let est = null, baixando = false, aviso = '';
function desenhar() {
  if (!est) return;
  $('#voltar').disabled = !est.voltar;
  $('#add').disabled = !est.id || baixando;
  $('#add').textContent = baixando ? 'Baixando...' : 'Adicionar';
  $('#txt').textContent = aviso || est.erro || (est.id ? 'Use este Adicionar; o botão da página da loja só funciona no Chrome.' : 'Abra a página da extensão que você quer.');
  const sel = $('#conta');
  sel.replaceChildren(...est.contas.map((c) => new Option(c.nome, c.id, false, c.id === est.conta)));
}
window.deck.on('deck:loja', (e) => { est = e; aviso = ''; desenhar(); });
$('#voltar').addEventListener('click', () => window.deck.invoke('deck:loja:voltar'));
$('#conta').addEventListener('change', (e) => { est.conta = e.target.value; window.deck.invoke('deck:loja:conta', e.target.value); });
$('#add').addEventListener('click', async () => {
  baixando = true; aviso = ''; desenhar();
  const r = await window.deck.invoke('deck:loja:adicionar');
  baixando = false; aviso = r.ok ? 'Pronto: confira as permissões na janela do PokeDeck.' : `Não deu: ${r.erro}.`; desenhar();
});
window.deck.invoke('deck:loja:estado').then((e) => { est = e; desenhar(); });
