// PokeDeck — 🧹 zerar a lista de capturas e apagar o histórico de contas excluídas. Quem apaga é o app (limpeza.js e capturas.js).
const lpDlg = $('#lp-dlg');
const plural = (n, um, varios) => `${nf(n)} ${n === 1 ? um : varios}`;

// ---------- Zerar a lista de capturas ----------
async function abrirZerar() {
  const sel = $('#cap-conta').value;
  lpDlg.innerHTML = `<h2>Zerar a lista de capturas</h2>
    <select id="lp-conta" title="De qual conta"><option value="">Todas as contas, até as excluídas</option>${state.accounts.map((a) => `<option value="${esc(a.id)}">Só ${esc(a.name)}</option>`).join('')}</select>
    <label class="lp-op"><input type="radio" name="lp-oque" value="tudo" checked><span>Apagar tudo<small id="lp-tudo"></small></span></label>
    <label class="lp-op"><input type="radio" name="lp-oque" value="comuns"><span>Apagar só as comuns<small id="lp-comuns"></small></span></label>
    <p>Vale pro histórico inteiro, não só pro filtro que está na tela, e não dá pra desfazer. Recordes, metas, álbum, diário e Wrapped não mudam. Só o resumo do dia do celular perde o número dessas capturas.</p>
    <div class="row"><button class="btn ghost" id="lp-nao">Cancelar</button><button class="btn perigo" id="lp-sim" disabled>Apagar</button></div>`;
  $('#lp-conta').value = sel;
  let vez = 0, q = null;
  const texto = () => {
    const n = q ? ($('[name=lp-oque]:checked', lpDlg).value === 'tudo' ? q.total : q.total - q.raras) : 0;
    $('#lp-sim').disabled = !n;
    $('#lp-sim').textContent = n ? `Apagar ${plural(n, 'captura', 'capturas')}` : 'Nada pra apagar';
  };
  const contar = async () => {
    const eu = ++vez;
    q = null; texto();
    const r = await window.deck.invoke('deck:capturas:quantas', { conta: $('#lp-conta').value });
    if (eu !== vez || !$('#lp-tudo')) return;
    q = r;
    $('#lp-tudo').textContent = r.raras ? `${plural(r.total, 'captura', 'capturas')}, com ${plural(r.raras, 'rara', 'raras')} (shiny, Tier S ou A)` : plural(r.total, 'captura', 'capturas');
    $('#lp-comuns').textContent = `${plural(r.total - r.raras, 'captura', 'capturas')}. Shiny, Tier S e Tier A ficam na lista`;
    texto();
  };
  $('#lp-conta').addEventListener('change', contar);
  lpDlg.querySelectorAll('[name=lp-oque]').forEach((r) => r.addEventListener('change', texto));
  $('#lp-nao').addEventListener('click', () => lpDlg.close());
  $('#lp-sim').addEventListener('click', async () => {
    const pedido = { conta: $('#lp-conta').value, manterRaras: $('[name=lp-oque]:checked', lpDlg).value === 'comuns' };
    $('#lp-sim').disabled = true;
    const r = await window.deck.invoke('deck:capturas:zerar', pedido);
    lpDlg.close();
    toast(r.ok ? `${plural(r.n, 'captura apagada', 'capturas apagadas')}.` : r.erro);
    capPagina = 0;
    if (page === 'capturas') carregarCapturas();
  });
  lpDlg.showModal();
  contar();
}
$('#cap-zerar').addEventListener('click', abrirZerar);

// ---------- Contas excluídas ----------
const oqueTem = (x) => [x.dias && `${plural(x.dias, 'dia', 'dias')} no diário (${fmtHoras(x.ms)}, ${nf(x.xp)} XP)`, x.recordes && plural(x.recordes, 'recorde', 'recordes'), x.capturas && plural(x.capturas, 'captura', 'capturas'), x.album && `${nf(x.album)} no álbum`].filter(Boolean).join(' · ');
async function abrirSaiu() {
  const l = await window.deck.invoke('deck:saiu');
  if (!l.length) { toast('Nenhuma conta excluída tem dados guardados.'); return; }
  const fotos = l.reduce((s, x) => s + x.album, 0);
  const linha = (x) => {
    const igual = !x.junto && state.accounts.some((a) => a.name === x.nome);
    const obs = x.junto ? `Esses dias aparecem somados na conta ${esc(x.junto)}. Se você só trocou o nome dela, não marque.` : igual ? 'É de quando você removeu essa conta. A que está no app agora não muda.' : '';
    return `<label class="lp-op"><input type="checkbox" data-chave="${esc(x.chave)}"${x.junto || igual ? '' : ' checked'}><span><b>${esc(x.nome)}</b><small>${oqueTem(x)}</small>${obs ? `<small>⚠ ${obs}</small>` : ''}</span></label>`;
  };
  lpDlg.innerHTML = `<h2>Apagar o histórico de contas excluídas</h2>
    <div class="lp-lista">${l.map(linha).join('')}</div>
    ${fotos ? `<label class="lp-op"><input type="checkbox" id="lp-album"><span>Apagar também do álbum<small>${plural(fotos, 'registro', 'registros')} dessas contas, com os prints. Sem marcar, eles ficam.</small></span></label>` : ''}
    <p>Não dá pra desfazer. Somem o diário, a parte delas no Wrapped, os recordes e as capturas. As contas que estão no app e as metas ficam como estão, e nada muda no jogo.</p>
    <div class="row"><button class="btn ghost" id="lp-nao">Cancelar</button><button class="btn perigo" id="lp-sim"></button></div>`;
  const marcadas = () => [...lpDlg.querySelectorAll('[data-chave]:checked')].map((c) => c.dataset.chave);
  const texto = () => {
    const n = marcadas().length;
    $('#lp-sim').disabled = !n;
    $('#lp-sim').textContent = n ? `Apagar o histórico de ${plural(n, 'conta', 'contas')}` : 'Escolha uma conta';
  };
  lpDlg.querySelectorAll('[data-chave]').forEach((c) => c.addEventListener('change', texto));
  $('#lp-nao').addEventListener('click', () => lpDlg.close());
  $('#lp-sim').addEventListener('click', async () => {
    const quais = marcadas(), album = !!($('#lp-album') && $('#lp-album').checked);
    $('#lp-sim').disabled = true;
    const ok = await window.deck.invoke('deck:saiu:apagar', quais, album);
    lpDlg.close();
    toast(ok ? `Histórico de ${plural(quais.length, 'conta apagado', 'contas apagado')}.` : 'O Windows não deixou apagar uma parte das capturas. Tente de novo.');
    recordes = await window.deck.invoke('deck:recordes');
    await carregarDiario();
    render();
  });
  texto();
  lpDlg.showModal();
}
// No Diário e no Wrapped: avisa que tem conta excluída ali, com o atalho pra apagar.
async function avisarSaiu() {
  const l = (await window.deck.invoke('deck:saiu')).filter((x) => x.dias && !x.junto);
  for (const el of document.querySelectorAll('[data-saiu]')) {
    el.hidden = !l.length;
    if (!l.length) continue;
    el.innerHTML = `<span>${l.length === 1 ? 'Uma conta que você excluiu ainda aparece' : `${nf(l.length)} contas que você excluiu ainda aparecem`} aqui: ${l.map((x) => esc(x.nome)).join(', ')}.</span><button class="btn ghost sm">Ver e apagar</button>`;
    el.querySelector('button').addEventListener('click', abrirSaiu);
  }
}
