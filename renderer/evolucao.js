// PokeDeck — aba Diário, parte 📈 Evolução: XP por dia, XP por hora e o calendário dos melhores dias.
// Os números vêm do diário (app.js carrega em `diario`). O XP por hora fica em `horas` de cada dia: { "14": [xp, ms] }.
// Dias de contas que não estão mais no app entram juntos, em cinza, até você apagar os dados delas.
const EVO_CORES = ['#4a9bf5', '#e0632f', '#1fa877', '#b07cf0'], EVO_CINZA = '#6d748c';
const EVO_FORA = '#fora'; // as contas excluídas, juntas
const EVO_NIVEIS = 5;
let evoAba = 'evolucao', evoDias = 30, evoDia = null, evoMes = null, evoHtml = {}, evoAnimar = true, evoForcar = false;

const evoData = (d) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd); };
const evoMais = (d, n) => { const x = evoData(d); x.setDate(x.getDate() + n); return diaDe(x); };
const evoCurto = (d) => evoData(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const evoPlural = (n, um, varios) => `${nf(n)} ${n === 1 ? um : varios}`;
function evoNum(n) {
  const casas = (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: v < 10 ? 1 : 0 });
  if (n >= 999500000) return `${casas(n / 1e9)} bi`;
  if (n >= 999500) return `${casas(n / 1e6)} mi`;
  if (n >= 1000) return `${casas(n / 1e3)} mil`;
  return nf(n);
}
// A cor é da conta, não da posição dela no gráfico: fica guardada, pra não trocar quando outra conta sai.
function evoCoresDasContas() {
  let cores = {};
  try { cores = JSON.parse(localStorage.getItem('evo-cores')) || {}; } catch {}
  const novo = {};
  for (const a of state.accounts) if (cores[a.id] >= 0 && cores[a.id] < EVO_CORES.length && !Object.values(novo).includes(cores[a.id])) novo[a.id] = cores[a.id];
  for (const a of state.accounts) if (novo[a.id] === undefined) {
    const livre = EVO_CORES.findIndex((_, i) => !Object.values(novo).includes(i));
    if (livre >= 0) novo[a.id] = livre;
  }
  try { localStorage.setItem('evo-cores', JSON.stringify(novo)); } catch {}
  return (id) => EVO_CORES[novo[id]] || EVO_CINZA;
}

// ---------- Contas ----------
// Um dia somado: total e, por conta, o XP. `conta` vazio = todas.
function evoSomaDia(d, conta) {
  const r = { d, xp: 0, ms: 0, niveis: 0, shinys: 0, locais: {}, contas: {}, horas: null };
  for (const [id, e] of Object.entries(diario.dias[d] || {})) {
    if (conta && id !== conta) continue;
    const quem = state.accounts.some((a) => a.id === id) ? id : EVO_FORA;
    const xp = e.xp || 0;
    r.xp += xp; r.ms += e.ms || 0; r.niveis += e.niveis || 0; r.shinys += e.shinys || 0;
    r.contas[quem] = (r.contas[quem] || 0) + xp;
    for (const [l, ms] of Object.entries(e.locais || {})) r.locais[l] = (r.locais[l] || 0) + ms;
    if (e.horas) {
      r.horas ||= {};
      for (const [h, v] of Object.entries(e.horas)) {
        const x = (r.horas[h] ||= { xp: 0, ms: 0, contas: {} });
        x.xp += v[0] || 0; x.ms += v[1] || 0;
        x.contas[quem] = (x.contas[quem] || 0) + (v[0] || 0);
      }
    }
  }
  return r;
}
const evoIntervalo = (de, ate, conta) => { const l = []; for (let d = de; d <= ate; d = evoMais(d, 1)) l.push(evoSomaDia(d, conta)); return l; };
const evoTotal = (dias, k) => dias.reduce((s, x) => s + x[k], 0);
// Dias seguidos com XP até hoje. Hoje ainda sem XP não quebra a sequência.
function evoSequencia(hoje, conta) {
  let n = 0, d = evoSomaDia(hoje, conta).xp > 0 ? hoje : evoMais(hoje, -1);
  while (diario.dias[d] && evoSomaDia(d, conta).xp > 0) { n++; d = evoMais(d, -1); }
  return n;
}
function evoDados(conta) {
  const hoje = diaDe(Date.now());
  const comDados = Object.keys(diario.dias).filter((d) => d <= hoje && evoSomaDia(d, conta).ms > 0).sort();
  const primeiro = comDados[0] || hoje;
  const pedido = evoMais(hoje, 1 - evoDias), de = primeiro > pedido ? primeiro : pedido;
  const dias = evoIntervalo(de, hoje, conta);
  // Com menos de uma semana guardada, sobram lugares vazios para os próximos dias, e a curva vai se formando ali.
  const proximos = dias.length < 7 ? evoIntervalo(evoMais(hoje, 1), evoMais(de, 6), conta) : [];
  const antesDe = evoMais(pedido, -evoDias);
  const antes = primeiro <= antesDe ? evoTotal(evoIntervalo(antesDe, evoMais(pedido, -1), conta), 'xp') : 0;
  return { hoje, primeiro, vazio: !comDados.length, dias, proximos, antes, conta };
}

// ---------- Desenho ----------
function evoEscala(max) {
  if (!(max > 0)) return { topo: 1, marcas: [] };
  const bruto = max / 4, p = 10 ** Math.floor(Math.log10(bruto));
  const passo = Math.max(1, [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= bruto));
  const n = Math.ceil(max / passo);
  return { topo: passo * n, marcas: Array.from({ length: n + 1 }, (_, i) => i * passo) };
}
const evoOrdem = () => [...state.accounts.map((a) => a.id), EVO_FORA];
const evoNome = (id) => (id === EVO_FORA ? 'Contas excluídas' : (state.accounts.find((a) => a.id === id) || {}).name || '');
// Colunas empilhadas por conta. itens: [{ rotulo, eixo, dica, xp, contas, dia?, marcado? }]
function evoColunas(itens, cor, classe) {
  const { topo, marcas } = evoEscala(Math.max(0, ...itens.map((x) => x.xp)));
  const ordem = evoOrdem();
  return `<div class="evo-graf ${classe}">
    <div class="evo-eixo-y">${marcas.map((m) => `<span style="bottom:${(m / topo) * 100}%">${evoNum(m)}</span>`).join('')}</div>
    <div class="evo-area">
      ${marcas.map((m) => `<i class="evo-linha" style="bottom:${(m / topo) * 100}%"></i>`).join('')}
      <div class="evo-cols">${itens.map((x, i) => {
        const partes = ordem.filter((id) => x.contas[id] > 0);
        return `<button class="evo-col${x.marcado ? ' marcado' : ''}" type="button"${x.dia ? ` data-dia="${x.dia}"` : ''} data-dica="${esc(x.dica)}" aria-label="${esc(`${x.rotulo}: ${nf(x.xp)} XP`)}">
          <span class="evo-pilha" style="height:${(x.xp / topo) * 100}%;animation-delay:${Math.round((i / itens.length) * 350)}ms">${partes.reverse().map((id) => `<i style="flex-grow:${x.contas[id]};background:${cor(id)}"></i>`).join('')}</span>
        </button>`;
      }).join('')}</div>
    </div>
    <div class="evo-eixo-x">${itens.map((x) => `<span>${x.eixo ? `<em>${esc(x.eixo)}</em>` : ''}</span>`).join('')}</div>
  </div>`;
}
function evoDicaTxt(titulo, x, cor, extra = []) {
  const ids = evoOrdem().filter((id) => x.contas[id] > 0);
  const linhas = ids.length > 1 ? ids.map((id) => `<div><i style="background:${cor(id)}"></i><b>${nf(x.contas[id])}</b> ${esc(evoNome(id))}</div>`).join('') : '';
  return `<small>${esc(titulo)}</small><strong>${nf(x.xp)} XP</strong>${linhas}${extra.filter(Boolean).map((e) => `<small>${esc(e)}</small>`).join('')}`;
}
// Mais de 90 dias: uma coluna por semana (segunda a domingo).
function evoPorSemana(dias) {
  const sem = [];
  for (const x of dias) {
    if (!sem.length || evoData(x.d).getDay() === 1) sem.push({ d: x.d, fim: x.d, xp: 0, ms: 0, contas: {} });
    const s = sem[sem.length - 1];
    s.fim = x.d; s.xp += x.xp; s.ms += x.ms;
    for (const [id, v] of Object.entries(x.contas)) s.contas[id] = (s.contas[id] || 0) + v;
  }
  return sem;
}
function evoHeroi(dd) {
  const total = evoTotal(dd.dias, 'xp');
  const rec = Object.values(recordes).filter((r) => (dd.conta ? r.contaId === dd.conta : state.accounts.some((a) => a.id === r.contaId))).sort(porRitmo)[0];
  const dif = dd.antes > 0 ? Math.round((total / dd.antes - 1) * 100) : null;
  const nome = { 7: 'nos últimos 7 dias', 30: 'nos últimos 30 dias', 90: 'nos últimos 90 dias', 365: 'no último ano' }[evoDias];
  return `<div class="evo-palco">${rec && imgOk(rec.img) ? `<img src="${esc(rec.img)}" alt="">` : '<span class="ball"></span>'}<i></i></div>
    <div class="evo-total"><small>XP ganho ${nome}</small><b data-conta="${total}">${nf(total)}</b>
      ${dif === null ? '' : `<span class="evo-dif ${dif >= 0 ? 'sobe' : 'desce'}">${dif >= 0 ? '▲' : '▼'} ${nf(Math.abs(dif))}% a ${dif >= 0 ? 'mais' : 'menos'} que ${evoDias === 365 ? 'no ano anterior' : `nos ${evoDias} dias anteriores`}</span>`}
      ${rec ? `<span class="evo-rec">${rec.shiny ? '✦ ' : ''}<b>${esc(rec.pokemon)}</b> ${rec.antigo ? 'tinha' : 'tem'} o seu melhor ritmo${rec.antigo ? ' antes da 0.56' : ''}: ${nf(rec.xph)} XP/h em ${esc(rec.local)}</span>` : ''}</div>`;
}
function evoNumeros(dd) {
  const total = evoTotal(dd.dias, 'xp'), ms = evoTotal(dd.dias, 'ms'), jogados = dd.dias.filter((x) => x.ms > 0).length;
  const melhor = dd.dias.reduce((m, x) => (x.xp > (m ? m.xp : 0) ? x : m), null), seq = evoSequencia(dd.hoje, dd.conta);
  const t = (rot, val, pe) => `<div class="card evo-num"><small>${rot}</small><b>${val}</b><span class="dim">${pe}</span></div>`;
  return t('Melhor dia', melhor ? evoNum(melhor.xp) : '—', melhor ? esc(fmtDia(melhor.d)) : 'ainda sem XP')
    + t('Média por dia jogado', jogados ? evoNum(total / jogados) : '—', evoPlural(jogados, 'dia jogado', 'dias jogados'))
    + t('Ritmo médio', ms > 60000 ? evoNum(total / (ms / 3600000)) : '—', 'XP por hora logada')
    + t('Dias seguidos', `${seq >= 3 ? '🔥 ' : ''}${nf(seq)}`, 'ganhando XP');
}
function evoGrafDias(dd, cor) {
  const semanas = evoDias > 90 && dd.dias.length > 90;
  const base = semanas ? evoPorSemana(dd.dias) : [...dd.dias, ...dd.proximos];
  const passo = Math.ceil(base.length / 12);
  const itens = base.map((x, i) => ({
    rotulo: semanas ? `Semana de ${evoCurto(x.d)}` : fmtDia(x.d),
    eixo: (base.length - 1 - i) % passo === 0 ? evoCurto(x.d) : '',
    dica: x.d > dd.hoje ? `<small>${esc(fmtDia(x.d))}</small>ainda não chegou` : evoDicaTxt(semanas ? `${evoCurto(x.d)} a ${evoCurto(x.fim)}` : fmtDia(x.d), x, cor, [x.ms ? `${fmtHoras(x.ms)} logadas` : 'sem jogar', x.niveis ? `+${evoPlural(x.niveis, 'nível', 'níveis')}` : '']),
    xp: x.xp, contas: x.contas, dia: semanas ? '' : x.d, marcado: !semanas && x.d === evoDia,
  }));
  const ids = evoOrdem().filter((id) => dd.dias.some((x) => x.contas[id] > 0));
  return `<div class="evo-cab"><div><h3>XP por ${semanas ? 'semana' : 'dia'}</h3>${semanas ? '' : '<p class="sub">Clique num dia para ver as horas dele.</p>'}</div>
    ${ids.length > 1 ? `<div class="evo-leg">${ids.map((id) => `<span><i style="background:${cor(id)}"></i>${esc(evoNome(id))}</span>`).join('')}</div>` : ''}</div>
    ${evoColunas(itens, cor, 'alto')}`;
}
function evoCalendario(dd) {
  const mesHoje = dd.hoje.slice(0, 7), mesMin = dd.primeiro.slice(0, 7);
  if (!evoMes || evoMes > mesHoje) evoMes = mesHoje;
  if (evoMes < mesMin) evoMes = mesMin;
  const ini = evoData(`${evoMes}-01`), n = new Date(ini.getFullYear(), ini.getMonth() + 1, 0).getDate();
  const dias = evoIntervalo(`${evoMes}-01`, `${evoMes}-${String(n).padStart(2, '0')}`, dd.conta);
  const max = Math.max(0, ...dias.map((x) => x.xp));
  const podio = dias.filter((x) => x.xp > 0).sort((a, b) => b.xp - a.xp).slice(0, 3).map((x) => x.d);
  const titulo = ini.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return `<div class="evo-cab"><div><h3>Melhores dias</h3><p class="sub">${titulo.charAt(0).toUpperCase() + titulo.slice(1)}</p></div>
      <div class="row"><button class="icon-btn" data-mes="-1" title="Mês anterior"${evoMes <= mesMin ? ' disabled' : ''}>‹</button><button class="icon-btn" data-mes="1" title="Próximo mês"${evoMes >= mesHoje ? ' disabled' : ''}>›</button></div></div>
    <div class="evo-cal">${['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map((x) => `<small>${x}</small>`).join('')}${'<span></span>'.repeat((ini.getDay() + 6) % 7)}${dias.map((x, i) => {
      const nivel = x.xp > 0 ? Math.max(1, Math.ceil((x.xp / max) * EVO_NIVEIS)) : 0, medalha = ['🥇', '🥈', '🥉'][podio.indexOf(x.d)] || '';
      const dica = `<small>${esc(fmtDia(x.d))}${medalha ? ` · ${medalha} do mês` : ''}</small><strong>${nf(x.xp)} XP</strong><small>${x.ms ? `${fmtHoras(x.ms)} logadas` : 'sem jogar'}</small>`;
      return `<button type="button" class="evo-dia n${nivel}${x.d === dd.hoje ? ' hoje' : ''}${x.d === evoDia ? ' marcado' : ''}" data-dia="${x.d}" data-dica="${esc(dica)}" aria-label="${esc(`${fmtDia(x.d)}: ${nf(x.xp)} XP`)}"${x.d > dd.hoje ? ' disabled' : ''} style="animation-delay:${i * 12}ms"><span>${i + 1}</span>${medalha ? `<em>${medalha}</em>` : ''}${x.xp > 0 ? `<b>${evoNum(x.xp)}</b>` : ''}</button>`;
    }).join('')}</div>
    <div class="evo-escala"><span>menos XP</span>${Array.from({ length: EVO_NIVEIS }, (_, i) => `<i class="n${i + 1}"></i>`).join('')}<span>mais XP</span></div>`;
}
function evoGrafHoras(dd, cor) {
  const um = evoDia ? evoSomaDia(evoDia, dd.conta) : null;
  const fonte = um ? [um].filter((x) => x.horas) : dd.dias.filter((x) => x.horas);
  const horas = Array.from({ length: 24 }, (_, h) => {
    const r = { xp: 0, ms: 0, contas: {} };
    for (const x of fonte) {
      const v = x.horas[h];
      if (!v) continue;
      r.xp += v.xp / fonte.length; r.ms += v.ms / fonte.length;
      for (const [id, n] of Object.entries(v.contas)) r.contas[id] = (r.contas[id] || 0) + n / fonte.length;
    }
    return r;
  });
  const h2 = (h) => `${String(h).padStart(2, '0')}h`;
  const melhor = horas.reduce((m, x, h) => (x.xp > (m === null ? 0 : horas[m].xp) ? h : m), null);
  const cab = `<div class="evo-cab"><div><h3>${um ? `Hora a hora: ${esc(fmtDia(evoDia))}` : 'XP por hora do dia'}</h3><p class="sub">${
    melhor === null ? '&nbsp;' : `${um ? 'Melhor hora' : `Média de ${evoPlural(fonte.length, 'dia', 'dias')} · melhor hora`}: ${h2(melhor)} às ${h2((melhor + 1) % 24)}, com ${evoNum(horas[melhor].xp)} XP`}</p></div>
    ${um ? '<button class="btn ghost sm" data-media>Ver a média</button>' : ''}</div>`;
  const resumo = um ? `<div class="evo-dia-resumo"><span><small>XP</small>${nf(um.xp)}</span><span><small>${dd.conta || state.accounts.length < 2 ? 'Horas logada' : 'Horas somadas'}</small>${fmtHoras(um.ms)}</span><span><small>Níveis</small>${um.niveis ? `+${nf(um.niveis)}` : '0'}</span><span><small>Shinys pegos</small>${um.shinys ? `✦ ${nf(um.shinys)}` : '0'}</span></div>
    ${topLocais(um.locais).length ? `<p class="dim evo-locais">${topLocais(um.locais).map(([l, ms]) => `${esc(l)} (${fmtHoras(ms)})`).join(' · ')}</p>` : ''}` : '';
  if (melhor === null) return `${cab}${resumo}<div class="evo-vazio"><span class="ball"></span><p>${
    um && um.xp > 0 ? 'Esse dia não tem o XP separado por hora. As horas começaram a ser guardadas na versão 0.9.4 e ficam por 90 dias.' : um ? 'Nenhum XP nesse dia.' : 'O XP de cada hora começa a ser guardado agora. Deixe uma conta caçando e este gráfico vai se enchendo.'}</p></div>`;
  return `${cab}${resumo}${evoColunas(horas.map((x, h) => ({ rotulo: h2(h), eixo: h % 3 === 0 ? h2(h) : '', dica: evoDicaTxt(`${h2(h)} às ${h2((h + 1) % 24)}${um ? '' : ' (média)'}`, x, cor), xp: x.xp, contas: x.contas })), cor, 'baixo')}`;
}

// ---------- Tela ----------
// Só troca o pedaço que mudou, e nunca o que está embaixo do mouse: o diário é relido a toda hora.
function evoPor(sel, html) {
  const el = $(sel);
  if (evoHtml[sel] === html && !evoAnimar) return;
  if (!evoAnimar && !evoForcar && el.matches(':hover')) return;
  evoHtml[sel] = html;
  el.innerHTML = html;
  el.classList.toggle('anima', evoAnimar);
  el.querySelectorAll('.evo-palco img').forEach((i) => i.addEventListener('error', () => { i.replaceWith(Object.assign(document.createElement('span'), { className: 'ball' })); }));
}
function renderEvolucao() {
  $('#dia-lista').hidden = evoAba !== 'lista';
  $('#evolucao').hidden = evoAba !== 'evolucao';
  document.querySelectorAll('#dia-abas [data-aba]').forEach((b) => { b.classList.toggle('on', b.dataset.aba === evoAba); b.setAttribute('aria-pressed', b.dataset.aba === evoAba); });
  document.querySelectorAll('#evo-periodo [data-dias]').forEach((b) => { b.classList.toggle('on', Number(b.dataset.dias) === evoDias); b.setAttribute('aria-pressed', Number(b.dataset.dias) === evoDias); });
  $('#evo-periodo').hidden = evoAba !== 'evolucao';
  if (evoAba !== 'evolucao' || !diario.pronto) return;
  const dd = evoDados($('#dia-conta').value), cor = evoCoresDasContas();
  if (evoDia && (evoDia > dd.hoje || !diario.dias[evoDia])) evoDia = null;
  $('#evo-nada').hidden = !dd.vazio;
  $('#evo-tudo').hidden = dd.vazio;
  if (dd.vazio) return;
  evoPor('#evo-heroi', evoHeroi(dd));
  evoPor('#evo-numeros', evoNumeros(dd));
  evoPor('#evo-dias', evoGrafDias(dd, cor));
  evoPor('#evo-cal', evoCalendario(dd));
  evoPor('#evo-horas', evoGrafHoras(dd, cor));
  if (evoAnimar) evoContar();
  evoAnimar = evoForcar = false;
}
// Redesenha por causa de um clique: troca tudo, mesmo com o mouse em cima.
function evoMudou(animar = false) {
  evoDicaSome();
  evoForcar = true;
  if (animar) evoAnimar = true;
  renderEvolucao();
}
function evoContar() {
  const el = $('#evo-heroi [data-conta]');
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const fim = Number(el.dataset.conta), t0 = performance.now();
  const passo = (t) => { const p = Math.min(1, Math.max(0, (t - t0) / 700)); el.textContent = nf(fim * (1 - (1 - p) ** 3)); if (p < 1 && el.isConnected) requestAnimationFrame(passo); };
  requestAnimationFrame(passo);
}
const evoDica = $('#evo-dica');
function evoDicaSome() { evoDica.hidden = true; }
function evoDicaMostra(e) {
  const b = e.target.closest('[data-dica]');
  if (!b) return evoDicaSome();
  evoDica.innerHTML = b.dataset.dica; // montada aqui em cima, com os nomes já escapados
  evoDica.hidden = false;
  const r = (b.querySelector('.evo-pilha') || b).getBoundingClientRect(), d = evoDica.getBoundingClientRect();
  evoDica.style.left = `${Math.max(84, Math.min(innerWidth - d.width - 8, r.left + r.width / 2 - d.width / 2))}px`;
  evoDica.style.top = `${r.top - d.height - 8 < 8 ? Math.min(innerHeight - d.height - 8, r.bottom + 8) : r.top - d.height - 8}px`;
}
$('#evolucao').addEventListener('pointerover', evoDicaMostra);
$('#evolucao').addEventListener('pointerleave', evoDicaSome);
$('#evolucao').addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) evoDicaMostra(e); });
$('#evolucao').addEventListener('focusout', evoDicaSome);
$('#page-diario').addEventListener('scroll', evoDicaSome);
$('#evolucao').addEventListener('click', (e) => {
  const mes = e.target.closest('[data-mes]'), dia = e.target.closest('[data-dia]');
  if (mes) { const d = evoData(`${evoMes}-01`); d.setMonth(d.getMonth() + Number(mes.dataset.mes)); evoMes = diaDe(d).slice(0, 7); evoMudou(); }
  else if (e.target.closest('[data-media]')) { evoDia = null; evoMudou(); }
  else if (dia && diario.dias[dia.dataset.dia]) {
    evoDia = evoDia === dia.dataset.dia ? null : dia.dataset.dia;
    if (evoDia) evoMes = evoDia.slice(0, 7);
    evoMudou();
  }
});
$('#dia-abas').addEventListener('click', (e) => { const b = e.target.closest('[data-aba]'); if (b) { evoAba = b.dataset.aba; evoMudou(true); } });
$('#evo-periodo').addEventListener('click', (e) => { const b = e.target.closest('[data-dias]'); if (b) { evoDias = Number(b.dataset.dias); evoMudou(true); } });
$('#dia-conta').addEventListener('change', () => evoMudou(true));
document.querySelector('.nav[data-page=diario]').addEventListener('click', () => evoMudou(true));
