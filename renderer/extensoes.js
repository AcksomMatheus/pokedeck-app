// PokeDeck — aba 🧩 Extensões: as extensões do Chrome de cada conta (extensoes.js no processo principal).
// Usa $, esc, state, page, act, toast e irPara do app.js.
let exConta = null, exSig = '', exOcupado = false;
const exDe = (id) => (state && state.extensoes && state.extensoes.contas[id]) || [];
const exIcone = (x) => (x.icone ? `<img src="${esc(x.icone)}" alt="">` : '<span class="ex-semicone">🧩</span>');

// Chama o app e mostra o erro, se houver. Devolve a resposta, ou undefined quando deu erro.
async function exChamar(ch, ...args) {
  const r = await window.deck.invoke(ch, ...args);
  if (r && r.ok) return r.r;
  toast(`Não deu: ${(r && r.erro) || 'erro desconhecido'}.`);
  return undefined;
}

// Botões das extensões na barra da conta, em Jogar.
function botoesExt(conta) {
  return exDe(conta).filter((x) => x.ativa && x.acao && !x.erro).map((x) => `<button class="icon-btn ex-btn" data-ext="${esc(x.id)}" title="${esc(x.nome)}">${exIcone(x)}</button>`).join('');
}
function clicarExt(conta, b) {
  const r = b.getBoundingClientRect();
  exChamar('deck:ext:clicar', conta, b.dataset.ext, { x: r.left, y: r.top, width: r.width, height: r.height });
}

function exCard(x) {
  const fortes = x.permissoes.filter((p) => p.forte).length;
  return `<div class="card ex-card${x.ativa ? '' : ' off'}" data-id="${esc(x.id)}">
    <div class="ex-topo">${exIcone(x)}
      <div class="grow"><b>${esc(x.nome)}</b> <span class="dim">${esc(x.versao)}</span>${x.origem === 'pasta' ? ' <span class="pill warn">pasta do computador</span>' : ''}
        <small>${esc(x.desc || '')}</small></div>
      <label class="switch" title="${x.ativa ? 'Desligar' : 'Ligar'} nesta conta"><input type="checkbox" data-ligar${x.ativa ? ' checked' : ''}><span></span></label></div>
    ${x.erro ? `<div class="ex-erro">Não carregou: ${esc(x.erro)}</div>` : ''}
    ${x.origem === 'pasta' ? `<div class="ex-pasta dim" title="${esc(x.pasta)}">${esc(x.pasta)}</div>` : ''}
    <details><summary>${x.permissoes.length ? `O que ela pode fazer (${x.permissoes.length})${fortes ? ' ⚠' : ''}` : 'Não pede nenhuma permissão importante'}</summary>${exPerms(x)}</details>
    <div class="row">
      ${x.ativa && x.acao && !x.erro ? '<button class="btn ghost sm" data-clicar>Abrir</button>' : ''}
      ${x.ativa && x.opcoes && !x.erro ? '<button class="btn ghost sm" data-opcoes>Opções</button>' : ''}
      ${x.origem === 'pasta' ? (x.ativa ? '<button class="btn ghost sm" data-reler title="Lê de novo os arquivos da pasta">⟳ Reler a pasta</button>' : '') : '<button class="btn ghost sm" data-atualizar>Atualizar</button>'}
      <button class="btn ghost sm" data-remover>Remover</button>
    </div></div>`;
}
const exPerms = (x) => `<ul class="ex-perms">${x.permissoes.map((p) => `<li class="${p.forte ? 'forte' : ''}">${esc(p.txt)}</li>`).join('')}</ul>${x.faltam && x.faltam.length ? `<p class="ex-faltam">Ela usa funções que o PokeDeck não tem: ${esc(x.faltam.join(', '))}. Pode não funcionar, ou funcionar só em parte.</p>` : ''}`;

function renderExtensoes() {
  const el = $('#extensoes'), ex = state && state.extensoes;
  if (!el || !ex) return;
  if (!state.accounts.some((a) => a.id === exConta)) exConta = state.selected || (state.accounts[0] || {}).id || null;
  $('#ex-dev').checked = ex.dev;
  if (!exConta) { exSig = ''; el.innerHTML = '<div class="card">Adicione uma conta primeiro.</div>'; return; }
  // O estado chega toda hora: só redesenha quando algo desta aba mudou (não fecha o que você abriu nem apaga o link digitado).
  const sig = JSON.stringify([exConta, exOcupado, ex, state.accounts.map((a) => [a.id, a.name])]);
  if (sig === exSig) return;
  exSig = sig;
  const link = $('#ex-link') ? $('#ex-link').value : '';
  const lista = exDe(exConta), nome = (state.accounts.find((a) => a.id === exConta) || {}).name;
  el.innerHTML = `
    <div class="ex-abas">${state.accounts.map((a) => `<button class="tab${a.id === exConta ? ' on' : ''}" data-conta="${esc(a.id)}">${esc(a.name)} <span class="dim">${exDe(a.id).length || ''}</span></button>`).join('')}</div>
    ${ex.recarregar.includes(exConta) ? `<div class="card ex-recarregar"><span class="grow">A página de <b>${esc(nome)}</b> ainda está como antes. Recarregue pra mudança valer; ela volta a caçar sozinha.</span><button class="btn sm" id="ex-reload">⟳ Recarregar ${esc(nome)}</button></div>` : ''}
    <div class="card ex-add">
      <button class="btn" id="ex-loja"${exOcupado ? ' disabled' : ''}>Abrir a Chrome Web Store</button>
      <form id="ex-form" class="row grow"><input type="text" id="ex-link" placeholder="ou cole o link da extensão na loja" spellcheck="false"><button class="btn ghost"${exOcupado ? ' disabled' : ''}>${exOcupado ? 'Baixando...' : 'Adicionar'}</button></form>
      ${ex.dev ? `<button class="btn ghost" id="ex-pasta"${exOcupado ? ' disabled' : ''}>Carregar pasta do computador</button>` : ''}
    </div>
    <div class="ex-lista">${lista.map(exCard).join('') || `<div class="empty">${esc(nome)} ainda não tem extensões.</div>`}</div>`;
  $('#ex-link').value = link;
  el.querySelectorAll('[data-conta]').forEach((b) => { b.onclick = () => { exConta = b.dataset.conta; renderExtensoes(); }; });
  if ($('#ex-reload')) $('#ex-reload').onclick = () => { act('deck:reload', exConta); toast(`Recarregando ${nome}...`); };
  $('#ex-loja').onclick = () => exChamar('deck:ext:abrirLoja', exConta);
  $('#ex-form').onsubmit = async (e) => { e.preventDefault(); if (exOcupado || !$('#ex-link').value.trim()) return; const r = await exEsperar('deck:ext:loja', exConta, $('#ex-link').value); if (r) { $('#ex-link').value = ''; exRevisar(r); } };
  if ($('#ex-pasta')) $('#ex-pasta').onclick = async () => { const r = await exEsperar('deck:ext:pasta', exConta); if (r) exRevisar(r); };
  el.querySelectorAll('.ex-card').forEach((c) => {
    const id = c.dataset.id, conta = exConta, em = (s, fn) => { const b = c.querySelector(s); if (b) b.onclick = () => fn(b); };
    c.querySelector('[data-ligar]').onchange = (e) => exChamar('deck:ext:ligar', conta, id, e.target.checked);
    em('[data-clicar]', (b) => { b.dataset.ext = id; clicarExt(conta, b); });
    em('[data-opcoes]', () => exChamar('deck:ext:opcoes', conta, id));
    em('[data-reler]', async () => { if ((await exChamar('deck:ext:reler', conta, id)) !== undefined) toast('Pasta lida de novo.'); });
    em('[data-atualizar]', async () => { const r = await exEsperar('deck:ext:atualizar', conta, id); if (r && r.igual) toast(`Você já está na versão mais nova (${r.versao}).`); else if (r) exRevisar(r); });
    em('[data-remover]', (b) => {
      if (b.dataset.conf) { exChamar('deck:ext:remover', conta, id); return; }
      b.dataset.conf = '1'; b.textContent = 'Confirmar'; setTimeout(() => { if (b.isConnected) { delete b.dataset.conf; b.textContent = 'Remover'; } }, 4000);
    });
  });
}
async function exEsperar(ch, ...args) {
  exOcupado = true; renderExtensoes();
  try { return await exChamar(ch, ...args); } finally { exOcupado = false; renderExtensoes(); }
}

// Antes de instalar: o que ela pode fazer e em quais contas entra.
function exRevisar(r) {
  const d = $('#ex-rev');
  if (d.open) { exChamar('deck:ext:cancelar', d.dataset.token); d.close(); }
  irPara('extensoes'); // sai de Jogar: a página do jogo é desenhada por cima da tela do app
  d.dataset.token = r.token;
  d.innerHTML = `<div class="ex-topo">${exIcone(r)}<div class="grow"><h2>${r.atualiza ? 'Atualizar' : 'Adicionar'} ${esc(r.nome)}?</h2><small>Versão ${esc(r.versao)} · ${r.origem === 'pasta' ? esc(r.pasta) : 'Chrome Web Store'}</small></div></div>
    <h4>${r.permissoes.length ? 'Ela vai poder:' : 'Ela não pede nenhuma permissão importante.'}</h4>${exPerms(r)}
    ${r.noJogo ? '<p class="dim">Só continue se você confia em quem fez: ela age dentro da sua conta logada.</p>' : ''}
    ${r.atualiza ? '' : `<h4>Em quais contas?</h4><div class="ex-contas">${state.accounts.map((a) => `<label><input type="checkbox" value="${esc(a.id)}"${a.id === r.conta ? ' checked' : ''}> ${esc(a.name)}${r.jaTem.includes(a.id) ? ' <span class="dim">(já tem: instala por cima)</span>' : ''}</label>`).join('')}</div>`}
    <div class="row ex-fim"><button class="btn ghost" id="ex-nao">Cancelar</button><button class="btn" id="ex-sim">${r.atualiza ? 'Atualizar' : 'Adicionar'}</button></div>`;
  const fechar = () => { exChamar('deck:ext:cancelar', r.token); d.close(); };
  d.oncancel = (e) => { e.preventDefault(); fechar(); };
  $('#ex-nao').onclick = fechar;
  $('#ex-sim').onclick = async () => {
    const contas = r.atualiza ? [r.conta] : [...d.querySelectorAll('.ex-contas input:checked')].map((i) => i.value);
    if (!contas.length) return toast('Escolha pelo menos uma conta.');
    $('#ex-sim').disabled = $('#ex-nao').disabled = true;
    const ok = await exChamar('deck:ext:confirmar', r.token, contas);
    d.close();
    if (ok !== undefined) toast(`${r.nome} ${r.atualiza ? 'atualizada' : 'adicionada'}.`);
    exConta = contas[0]; renderExtensoes();
  };
  d.showModal();
  $('#ex-nao').focus();
}
$('#ex-dev').addEventListener('change', (e) => exChamar('deck:ext:dev', e.target.checked));
window.deck.on('deck:ext:revisar', (r) => exRevisar(r));
