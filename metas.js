// PokeDeck — metas.
// Quatro tipos: chegar num nível, ganhar XP, capturar pokémon (de um tier pra cima, só shiny ou de uma espécie) e chegar
// num nível do Bestiário. A do Bestiário anda pelo total de capturas que o próprio jogo conta (bestiario.js).
// XP e capturas podem valer por dia, por semana (segunda a domingo) ou até conseguir. Fica tudo em metas.json.
// O jogo só conta quanto falta pro próximo nível, não o XP dos níveis seguintes. A "curva" guarda o tamanho de cada
// nível que as suas contas já mostraram, e a previsão dos níveis de depois é uma estimativa em cima dela.
const TIERS = ['D', 'C', 'B', 'A', 'S'];
const MAX_METAS = 20, HORA = 3600000;
const inteiro = (n, max) => { const x = Math.round(Number(n)); return x > 0 && x <= max ? x : 0; };

function inicioDo(periodo, t = Date.now()) {
  const d = new Date(t); d.setHours(0, 0, 0, 0);
  if (periodo === 'semana') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}
function fimDo(periodo, t = Date.now()) {
  const d = new Date(inicioDo(periodo, t));
  d.setDate(d.getDate() + (periodo === 'semana' ? 7 : 1)); // pelo calendário, por causa do horário de verão
  return d.getTime();
}

function criarMetas({ readJson, writeJson, notify, account, contas, leituras, avisar, nomeDaEspecie, inicial, mudou, bestiario = null, avisarBest = notify }) {
  const lido = readJson('metas.json', { metas: [], curva: {} });
  const metas = Array.isArray(lido.metas) ? lido.metas.filter((m) => m && m.id && m.alvo > 0) : [];
  const curva = lido.curva && typeof lido.curva === 'object' ? lido.curva : {};
  let sujo = false;
  const salvar = (ja = false) => { if (sujo || ja) { writeJson('metas.json', { metas, curva }); sujo = false; } };
  const noEscopo = (m, id) => !m.conta || m.conta === id;

  // Virou o dia ou a semana: a meta recomeça do zero. `ult` guarda quanto ela fez em cada período seguido em que foi
  // batida; um período sem bater (ou com o PokeDeck fechado o tempo todo) zera a sequência.
  function virar(m) {
    if (m.periodo === 'sempre') return;
    const ini = inicioDo(m.periodo);
    if (m.inicio === ini) return;
    m.ult = m.cumprida && fimDo(m.periodo, m.inicio) === ini ? [...(m.ult || []), m.feito].slice(-30) : [];
    Object.assign(m, { inicio: ini, feito: 0, ms: 0, cumprida: null });
    sujo = true;
  }
  // Meta que se ajusta: batida 3 dias (ou 2 semanas) seguidos, sugere um número maior. Ele sai do meio-termo do que foi
  // feito nesses períodos, entre 20% a mais e o dobro, arredondado. Só muda se a pessoa aceitar.
  function sugestao(m) {
    if (m.periodo !== 'dia' && m.periodo !== 'semana') return null;
    const feitos = [...(m.ult || []), ...(m.cumprida ? [m.feito] : [])], seguidas = feitos.length;
    if (seguidas < (m.periodo === 'dia' ? 3 : 2)) return null;
    const ord = feitos.slice(-7).sort((a, b) => a - b), meio = ord[Math.floor((ord.length - 1) / 2)];
    const n = Math.min(m.alvo * 2, Math.max(m.alvo * 1.2, meio)), casa = 10 ** Math.floor(Math.log10(n)), passo = Math.max(1, n < casa * 2 ? casa / 10 : casa / 2);
    let alvo = Math.round(n / passo) * passo;
    if (alvo <= m.alvo) alvo = (Math.floor(m.alvo / passo) + 1) * passo;
    return alvo <= 1e12 ? { alvo, seguidas } : null;
  }
  function descrever(m) {
    if (m.tipo === 'nivel') return `Chegar no nível ${m.alvo}`;
    const n = m.alvo.toLocaleString('pt-BR'), quando = { dia: ' por dia', semana: ' por semana', sempre: '' }[m.periodo];
    if (m.tipo === 'bestiario') return `Bestiário de ${nomeDaEspecie(m.sp)}: nível ${m.alvo}`;
    if (m.tipo === 'xp') return `Ganhar ${n} XP${quando}`;
    const oque = m.sp ? nomeDaEspecie(m.sp) : 'pokémon';
    return `Capturar ${n} ${oque}${m.shiny ? ' shiny' : ''}${m.tier ? ` Tier ${m.tier}${m.tier === 'S' ? '' : ' ou melhor'}` : ''}${quando}`;
  }
  function conferir(m) {
    if (m.cumprida || m.feito < (m.limite || m.alvo)) return;
    m.cumprida = Date.now(); m.vezes = (m.vezes || 0) + 1; sujo = true;
    salvar();
    const a = account(m.conta), s = sugestao(m);
    if (avisar() && m.tipo === 'bestiario') avisarBest('🏁 Meta do Bestiário cumprida!', `${a ? a.name : ''}: ${nomeDaEspecie(m.sp)}, nível ${m.alvo} pronto. Resgate por ${m.preco.toLocaleString('pt-BR')} PokeGold.`, `best-${m.conta}`);
    else if (avisar()) notify('🏁 Meta cumprida!', `${a ? a.name : 'Todas as contas'}: ${descrever(m)}.${s ? ` Já são ${s.seguidas} ${m.periodo === 'dia' ? 'dias seguidos' : 'semanas seguidas'}: que tal subir para ${s.alvo.toLocaleString('pt-BR')}?` : ''}`);
    mudou();
  }
  function somar(m, n) { virar(m); m.feito += n; sujo = true; conferir(m); }

  // ---------- O que chega das contas ----------
  function xp(id, n) { for (const m of metas) if (m.tipo === 'xp' && noEscopo(m, id)) somar(m, n); }
  function tempo(id, ms) { for (const m of metas) if ((m.tipo === 'captura' || (m.tipo === 'bestiario' && !m.cumprida)) && noEscopo(m, id)) { virar(m); m.ms = (m.ms || 0) + ms; sujo = true; } }
  const serve = (m, x) => noEscopo(m, x.c) && (!m.sp || m.sp === x.sp) && (!m.shiny || !!x.sh) && (!m.tier || TIERS.indexOf(x.tr) >= TIERS.indexOf(m.tier));
  function captura(x) { for (const m of metas) if (m.tipo === 'captura' && serve(m, x)) somar(m, 1); }
  // O total de capturas de cada espécie, lido do jogo. Devolve as espécies de metas que se cumpriram agora e já avisaram.
  function doBestiario(id, total) {
    const feitas = new Set();
    for (const m of metas) {
      if (m.tipo !== 'bestiario' || m.conta !== id || m.cumprida) continue;
      const n = total.get(m.sp) || 0;
      if (n !== m.feito) { m.feito = n; sujo = true; }
      conferir(m);
      if (m.cumprida && avisar()) feitas.add(m.sp);
    }
    return feitas;
  }
  // Nível com a fração do nível atual: 30,5 = no meio do caminho entre o 30 e o 31.
  const nivelDe = (l) => (l && l.logado && Number(l.nivel) > 0 ? Number(l.nivel) + (Number.isFinite(l.xpPct) ? Math.min(99, Math.max(0, l.xpPct)) / 100 : 0) : null);
  function leitura(id, l) {
    const nivel = nivelDe(l);
    if (nivel === null) return;
    // Tamanho do nível = o que falta ÷ a parte que falta. A porcentagem vem arredondada: quanto mais no começo do nível, melhor a conta.
    if (l.xpFaltam > 0 && Number.isFinite(l.xpPct) && l.xpPct >= 0 && l.xpPct <= 90) {
      const k = String(Math.floor(nivel)), c = curva[k];
      if (!c || l.xpPct < c.pct) { curva[k] = { xp: Math.round(l.xpFaltam / (1 - l.xpPct / 100)), pct: l.xpPct }; sujo = true; }
    }
    for (const m of metas) {
      if (m.tipo !== 'nivel' || m.conta !== id) continue;
      if (m.base == null) { m.base = nivel; sujo = true; }
      if (m.feito !== nivel) { m.feito = nivel; sujo = true; }
      conferir(m);
    }
  }

  // ---------- Previsão ----------
  // Tamanho dos níveis que ainda não vimos: curva do tipo c × nível^p pelos que já vimos (com um só, p = 2).
  function tamanhos() {
    const pts = Object.entries(curva).map(([n, c]) => [Number(n), c.xp]).filter(([n, v]) => n > 0 && v > 0).sort((a, b) => a[0] - b[0]);
    if (!pts.length) return null;
    const [n0, v0] = pts[0], ult = pts[pts.length - 1];
    let p = 2;
    if (ult[0] >= n0 + 3) p = Math.min(4, Math.max(1, Math.log(ult[1] / v0) / Math.log(ult[0] / n0)));
    return (n) => {
      if (curva[n]) return curva[n].xp;
      const perto = pts.reduce((a, b) => (Math.abs(b[0] - n) < Math.abs(a[0] - n) ? b : a));
      return perto[1] * Math.pow(n / perto[0], p);
    };
  }
  const ritmo = (id) => { const l = leituras.get(id); return l && l.logado && Date.now() - l.em < 60000 ? l.xphMedido || l.xphPainel || 0 : 0; };
  const doEscopo = (m) => (m.conta ? [m.conta] : contas().map((a) => a.id));
  // { ms, estimado } até cumprir no ritmo de agora, ou null se ainda não dá pra saber.
  function previsao(m) {
    if (m.cumprida) return null;
    if (m.tipo === 'nivel') {
      const l = leituras.get(m.conta), r = ritmo(m.conta);
      if (!r || !(l.xpFaltam >= 0) || l.xpFaltam === null) return null;
      let falta = l.xpFaltam;
      const atual = Number(l.nivel), t = tamanhos();
      if (m.alvo > atual + 1) { if (!t) return null; for (let n = atual + 1; n < m.alvo; n++) falta += t(n); }
      return { ms: (falta / r) * HORA, estimado: m.alvo > atual + 1 };
    }
    if (m.tipo === 'bestiario') {
      const pegas = m.feito - m.base;
      return (leituras.get(m.conta) || {}).logado && pegas > 0 && m.ms > HORA / 2 ? { ms: ((m.limite - m.feito) * m.ms) / pegas, estimado: true } : null;
    }
    const falta = m.alvo - m.feito;
    if (m.tipo === 'xp') {
      const r = doEscopo(m).reduce((s, id) => s + ritmo(id), 0);
      return r ? { ms: (falta / r) * HORA, estimado: false } : null;
    }
    const ligadas = doEscopo(m).filter((id) => (leituras.get(id) || {}).logado).length;
    if (!ligadas || !(m.feito > 0) || !(m.ms > HORA / 2)) return null;
    return { ms: (falta / ((m.feito / m.ms) * ligadas)), estimado: true };
  }
  function snapshot() {
    return metas.map((m) => {
      virar(m);
      const p = previsao(m), fim = m.periodo === 'sempre' ? null : fimDo(m.periodo);
      const pct = m.tipo === 'nivel' ? (m.base == null || m.feito == null ? 0 : (m.feito - m.base) / Math.max(0.01, m.alvo - m.base)) : m.tipo === 'bestiario' ? m.feito / Math.max(1, m.limite) : m.feito / m.alvo;
      return { id: m.id, conta: m.conta, tipo: m.tipo, periodo: m.periodo, alvo: m.alvo, feito: m.feito, base: m.base ?? null, sp: m.sp || '', tier: m.tier || '', shiny: !!m.shiny, limite: m.limite || null, preco: m.preco ?? null, descricao: descrever(m), pct: m.cumprida ? 1 : Math.min(1, Math.max(0, pct)), cumprida: m.cumprida || null, vezes: m.vezes || 0, sugestao: sugestao(m), criada: m.criada, faltaMs: p ? Math.round(p.ms) : null, estimado: !!(p && p.estimado), fim, naoFecha: !!(p && fim && Date.now() + p.ms > fim) };
    });
  }

  // ---------- Criar, editar e apagar ----------
  const FALTA_ALVO = { nivel: 'Escreva o nível que você quer alcançar.', bestiario: 'Escreva o nível do Bestiário que você quer alcançar.', xp: 'Escreva quanto XP você quer ganhar.', captura: 'Escreva quantas capturas você quer fazer.' };
  // Metas de XP e de captura: o número, o prazo e o que entra na conta.
  const oQueConta = (tipo, d) => ({
    alvo: inteiro(d.alvo, 1e12), periodo: ['dia', 'semana'].includes(d.periodo) ? d.periodo : 'sempre',
    ...(tipo === 'captura' ? { tier: TIERS.includes(d.tier) && d.tier !== 'D' ? d.tier : '', shiny: d.shiny === true, sp: String(d.sp || '').slice(0, 40) } : {}),
  });
  // "Por dia" e "por semana" já contam o que as contas fizeram desde o começo do período.
  async function doZero(m) {
    if (m.periodo === 'sempre') return { feito: 0, ms: 0 };
    const c = { ...m, inicio: inicioDo(m.periodo) };
    return { feito: 0, ms: 0, inicio: c.inicio, ...(await inicial(c, (x) => serve(c, x))) };
  }
  async function criar(d = {}) {
    // "Próximo nível" troca a meta cumprida pela seguinte, da mesma espécie.
    const velha = d.depois ? metas.find((m) => m.id === d.depois && m.tipo === 'bestiario' && m.cumprida) : null;
    if (d.depois) { if (!velha) return { ok: false, erro: 'Essa meta não está mais na lista.' }; d = { tipo: 'bestiario', conta: velha.conta, sp: velha.sp }; }
    if (!velha && metas.length >= MAX_METAS) return { ok: false, erro: `São no máximo ${MAX_METAS} metas. Apague uma antes.` };
    const tipo = ['nivel', 'xp', 'captura', 'bestiario'].includes(d.tipo) ? d.tipo : null;
    const conta = d.conta ? String(d.conta) : '';
    if (!tipo || (conta && !account(conta))) return { ok: false, erro: 'Escolha a conta da meta.' };
    const m = { id: `m${Date.now()}`, tipo, conta, criada: Date.now(), cumprida: null, vezes: 0 };
    if (tipo === 'nivel') {
      if (!conta) return { ok: false, erro: 'Escolha a conta da meta.' };
      m.alvo = inteiro(d.alvo, 5000);
      if (!m.alvo) return { ok: false, erro: FALTA_ALVO.nivel };
      const nivel = nivelDe(leituras.get(conta));
      if (nivel !== null && nivel >= m.alvo) return { ok: false, erro: `Essa conta já está no nível ${Math.floor(nivel)}.` };
      Object.assign(m, { periodo: 'sempre', base: nivel, feito: nivel });
    } else if (tipo === 'bestiario') {
      if (!conta || !bestiario) return { ok: false, erro: 'Escolha a conta da meta.' };
      m.sp = String(d.sp || '').slice(0, 40);
      const r = await bestiario(conta, m.sp, inteiro(d.alvo, 100));
      if (!r.ok) return r;
      if (r.n >= r.limite) return { ok: false, erro: `O nível ${r.nivel} de ${nomeDaEspecie(m.sp)} já está pronto. Escolha um nível maior.` };
      if (metas.some((x) => x.tipo === 'bestiario' && x.conta === conta && x.sp === m.sp && x.alvo === r.nivel)) return { ok: false, erro: 'Essa meta já existe.' };
      Object.assign(m, { periodo: 'sempre', alvo: r.nivel, limite: r.limite, preco: r.preco, base: r.n, feito: r.n, ms: 0 });
      if (velha) apagar(velha.id);
    } else {
      Object.assign(m, oQueConta(tipo, d));
      if (!m.alvo) return { ok: false, erro: FALTA_ALVO[tipo] };
      Object.assign(m, await doZero(m));
    }
    metas.push(m); salvar(true); conferir(m);
    return { ok: true };
  }
  // Muda uma meta sem perder o que ela já contou. Só recomeça a contagem quando muda o que ela conta: a conta, o prazo,
  // o tier, o shiny ou a espécie. O tipo não muda, e nas de nível (treinador e Bestiário) só o nível muda.
  async function editar(id, d = {}) {
    const m = metas.find((x) => x.id === id), sumiu = { ok: false, erro: 'Essa meta não está mais na lista.' };
    if (!m) return sumiu;
    virar(m);
    let novo, recomecou = false;
    if (m.tipo === 'nivel' || m.tipo === 'bestiario') {
      novo = { alvo: inteiro(d.alvo, m.tipo === 'nivel' ? 5000 : 100) };
      if (!novo.alvo) return { ok: false, erro: FALTA_ALVO[m.tipo] };
      if (novo.alvo === m.alvo) return { ok: true, recomecou };
      if (m.tipo === 'nivel') {
        const nivel = nivelDe(leituras.get(m.conta)) ?? m.feito;
        if (nivel != null && nivel >= novo.alvo) return { ok: false, erro: `Essa conta já está no nível ${Math.floor(nivel)}.` };
      } else {
        if (metas.some((x) => x !== m && x.tipo === 'bestiario' && x.conta === m.conta && x.sp === m.sp && x.alvo === novo.alvo)) return { ok: false, erro: 'Essa meta já existe.' };
        const r = await bestiario(m.conta, m.sp, novo.alvo);
        if (!r.ok) return r;
        if (r.n >= r.limite) return { ok: false, erro: `O nível ${r.nivel} de ${nomeDaEspecie(m.sp)} já está pronto. Escolha um nível maior.` };
        // Depois de cumprida ela parou de medir o ritmo: a previsão recomeça daqui.
        Object.assign(novo, { alvo: r.nivel, limite: r.limite, preco: r.preco, feito: r.n }, m.cumprida ? { base: r.n, ms: 0 } : {});
      }
    } else {
      const conta = d.conta ? String(d.conta) : '';
      if (conta && !account(conta)) return { ok: false, erro: 'Escolha a conta da meta.' };
      novo = { conta, ...oQueConta(m.tipo, d) };
      if (!novo.alvo) return { ok: false, erro: FALTA_ALVO[m.tipo] };
      recomecou = ['conta', 'periodo', 'tier', 'shiny', 'sp'].some((k) => (novo[k] || '') !== (m[k] || ''));
      if (recomecou) Object.assign(novo, await doZero({ ...m, ...novo }), { vezes: 0, cumprida: null });
    }
    if (!metas.includes(m)) return sumiu; // apagada enquanto o jogo ou o histórico respondia
    if (recomecou || novo.alvo !== m.alvo) m.ult = []; // número novo, sequência nova
    Object.assign(m, novo);
    // Alvo maior que o já feito: a meta volta a andar, e a vez que ela tinha cumprido neste período não conta em dobro.
    if (m.cumprida && m.feito < (m.limite || m.alvo)) { m.cumprida = null; m.vezes = Math.max(0, (m.vezes || 0) - 1); }
    salvar(true); conferir(m);
    return { ok: true, recomecou };
  }
  // Resposta à sugestão: com o número, sobe a meta; sem ele ("Agora não"), só volta a sugerir depois de outra sequência.
  async function ajustar(id, alvo) {
    const m = metas.find((x) => x.id === id);
    if (!m) return { ok: false, erro: 'Essa meta não está mais na lista.' };
    if (alvo) return editar(id, { ...m, alvo });
    m.ult = []; salvar(true);
    return { ok: true };
  }
  function apagar(id) { const i = metas.findIndex((m) => m.id === id); if (i >= 0) { metas.splice(i, 1); salvar(true); } }
  function contaSaiu(id) { for (const m of metas.filter((x) => x.conta === id)) apagar(m.id); }
  return { xp, tempo, captura, leitura, bestiario: doBestiario, snapshot, criar, editar, ajustar, apagar, contaSaiu, salvar };
}
module.exports = { criarMetas };
