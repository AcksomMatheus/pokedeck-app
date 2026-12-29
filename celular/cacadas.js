// 🗺 Caçadas no celular: a entrada na aba Caçadas e a janela com o planejador, a lista, as skins e o IV e fusão (caca.js).
const Cacadas = (() => {
  const dlg = $('#caca'), sel = $('#ca-conta'), rola = $('#ca-rola');
  let conta = '';
  const tela = Caca.montar($('#ca-corpo'), {
    rola, conta: () => conta, pedir: (p) => pegar('/api/caca', p, 45000),
    nome: () => contaDe(conta).nome, podeIr: () => podeTrocar, mudar: (id) => pegar('/api/trocar', { conta, mapa: '*', local: id }, 45000).finally(() => setTimeout(() => atualizar(true), 1500)),
    montar: (p) => pegar('/api/caca/montar', { conta, ...p }, 100000).finally(() => setTimeout(() => atualizar(true), 1500)),
    rodar: (p) => pegar('/api/regras/fazer', { op: 'salvar-campo', conta, ...p }, 60000),
    antes: () => { if (!comTermos || leuTermos()) return true; dlg.close(); abrirRotas(conta); return false; }, // o aviso dos termos vem primeiro
  });
  const ENTRADAS = [['plano', 'Planejador', 'a melhor pro seu time', 'town_map', '#35c98a'], ['time', 'Melhor time', 'com o seu PC do jogo', 'exp_share', '#ffb23d'], ['rota', 'Rotação', 'quem entra contra quem', 'vs_seeker', '#ff6b5e'], ['todas', 'Todas as caçadas', 'e quem aparece', 'poke_ball', '#4d8dff'], ['skins', 'Skins', 'da temporada', 'premier_ball', '#ff5fa2'], ['meus', 'IV e fusão', 'dos seus pokémon', 'dna_splicers', '#a86bff']];
  function entrada() {
    const el = $('#cc-entrada');
    if (el.firstElementChild) return;
    el.innerHTML = `<div class="ex-atalhos">${ENTRADAS.map(([k, nome, sub, fig, cor]) => `<button data-cc="${k}" style="--c:${cor}" aria-haspopup="dialog"><span class="fig">${figura(fig)}</span><b>${nome}</b><small>${sub}</small></button>`).join('')}</div>`;
  }
  function abrir(aba) {
    if (!contas.some((c) => c.id === conta)) conta = ((contas.find((c) => c.agora) || contas[0]) || {}).id || '';
    sel.innerHTML = contas.map((a) => `<option value="${esc(a.id)}">${esc(a.nome)}</option>`).join('');
    sel.value = conta; sel.hidden = contas.length < 2;
    tela.abrir(aba); rola.scrollTop = 0; tela.carregar();
    dlg.showModal(); dlg.focus(); // sem isso o foco vai pra escolha da conta
  }
  $('#cc-entrada').addEventListener('click', (e) => { const b = e.target.closest('[data-cc]'); if (b) abrir(b.dataset.cc); });
  sel.addEventListener('change', () => { conta = sel.value; tela.carregar(); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('#ca-fechar')) dlg.close(); });
  setInterval(() => { if (dlg.open && document.visibilityState === 'visible') tela.carregar(); }, 25000); // insígnia nova, nível e lugar mudam com a janela aberta
  return { entrada, abrir };
})();
