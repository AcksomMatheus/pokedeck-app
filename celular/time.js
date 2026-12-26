// 🎒 O time de uma conta: ver os status de cada pokémon, trocar o principal e montar o time, com a sinergia e os combos
// de tipo de antes e de depois. Nada muda no jogo até você confirmar. Usa as funções do app.js e a ficha do ficha.js.
window.Time = (() => {
  const dlg = $('#time'), corpo = $('#tm-corpo'), rola = $('#tm-rola');
  const VEZ = 40; // quantos da caixa aparecem de cada vez
  const PREMIO = {
    forca: (n) => `+${n}% de dano`, critico: (n) => `+${n}% de chance de crítico`, duro: (n) => `leva ${n}% menos dano`, esquiva: (n) => `${n}% de chance de escapar de um golpe`,
    regen: (n) => `recupera vida ${n}% mais rápido fora de luta`, drena: (n) => `cura ${n}% do dano que dá`, efeito: (n) => `+${n}% pra queimar, paralisar, adormecer ou confundir`,
    xp: (n) => `+${n}% de XP só pros pokémon`, doce: (n) => `+${n}% de chance de Doce Raro`, veloz: (n) => `o treinador anda ${n}% mais rápido`,
  };
  const ORDENS = [['fo', 'Força'], ['d', 'DPS'], ['lv', 'Nível'], ['soma', 'IV']];
  let conta = null, d = null, uids = [], entrando = null, ordem = 'fo', tipo = '', busca = '', limite = VEZ, depois = null, vez = 0;

  // ---------- As contas do jogo ----------
  const doTime = () => d.time.map((m) => m.u);
  const mon = (u) => d.por.get(u);
  const esp = (m) => d.especies[m.sp] || { nome: m.sp, tipos: [] };
  const nome = (m) => m.n || esp(m).nome;
  const cor = (m) => (d.tipos[esp(m).tipos[0]] || {}).cor || '#5fb4ff';
  const iguais = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  const mudou = () => !iguais(uids, doTime());
  function sinergia(lista) {
    if (!d.regras.degraus) return null;
    const n = new Map(), passos = d.regras.degraus;
    for (const u of lista) for (const t of new Set(esp(mon(u)).tipos)) n.set(t, (n.get(t) || 0) + 1);
    return [...n].filter(([t]) => d.tipos[t]).map(([t, q]) => {
      const grau = passos.filter((p) => q >= p.n).length, p = (d.regras.premios || {})[t];
      return { t, n: q, grau, pct: grau ? passos[grau - 1].pct : 0, prox: passos[grau] || null, premio: grau && p && PREMIO[p.k] ? PREMIO[p.k](p.v[grau - 1]) : '' };
    }).sort((a, b) => b.grau - a.grau || b.n - a.n);
  }
  // Quem já tem pro combo. Nos que pedem pokémon diferentes, cada um só vale por um dos tipos.
  function tem(c, especies) {
    if (!c.distinct) return c.need.map(([t, n]) => Math.min(n, especies.filter((e) => e.tipos.includes(t)).length));
    const vagas = c.need.flatMap(([t, n], i) => Array(n).fill([t, i])), usados = new Set();
    let melhor = [];
    (function tentar(k, feito) {
      if (feito.length > melhor.length) melhor = [...feito];
      if (k === vagas.length) return;
      especies.forEach((e, i) => { if (!usados.has(i) && e.tipos.includes(vagas[k][0])) { usados.add(i); tentar(k + 1, [...feito, vagas[k][1]]); usados.delete(i); } });
      tentar(k + 1, feito);
    })(0, []);
    return c.need.map((_, i) => melhor.filter((x) => x === i).length);
  }
  function combos(lista) {
    const { combos: todos, teto, dexMax } = d.regras;
    if (!todos || !teto) return null;
    const especies = [...new Set(lista.map((u) => mon(u).sp))].map((sp) => d.especies[sp]).filter((e) => e && e.dex >= 1 && e.dex <= dexMax);
    const l = todos.map((c) => { const q = tem(c, especies); return { ...c, tem: q, on: c.need.every(([, n], i) => q[i] >= n) }; });
    return { l, pct: Math.min(teto, l.reduce((s, c) => s + (c.on ? c.pct : 0), 0)), teto };
  }
  const forca = (lista) => (lista.every((u) => mon(u).fo != null) ? lista.reduce((s, u) => s + mon(u).fo, 0) : null);

  // ---------- Pedaços da tela ----------
  const icone = (t) => `<img src="${JOGO}/ui/tipo/${esc(d.tipos[t].jogo)}.png" alt="${esc(d.tipos[t].nome)}">`;
  const vida = (m) => (m.mx ? Math.max(0, Math.min(100, Math.round((m.hp / m.mx) * 100))) : m.hp > 0 ? null : 0);
  const barraVida = (m) => { const v = vida(m); return v == null ? '' : `<span class="tm-hp ${v > 50 ? '' : v > 20 ? 'meio' : 'pouco'}"><i style="width:${v}%"></i></span>`; };
  const selo = (m) => (m.tier ? `<span class="tier ${esc(m.tier)}">${esc(m.tier)}</span>` : '');
  const mais = (n) => `${n > 0 ? '+' : ''}${n0(n)}`;
  const orbe = (s, extra = '') => `<span class="tm-orbe g${s.grau}${extra}" style="--c:${d.tipos[s.t].cor}">${icone(s.t)}<em>${d.regras.degraus.map((_, i) => `<i class="${i < s.grau ? 'on' : ''}"></i>`).join('')}</em></span>`;
  function vaga(u, i) {
    const m = u && mon(u);
    if (!m) return '<span class="tm-vaga vazia">vaga</span>';
    const novo = !doTime().includes(u), dif = entrando && entrando.fo != null && m.fo != null ? entrando.fo - m.fo : null;
    return `<button class="tm-vaga${u === d.campo ? ' campo' : ''}${novo ? ' novo' : ''}${m.hp > 0 ? '' : ' caido'}" data-vaga="${u}" style="--c:${cor(m)};--n:${i}"${entrando ? '' : ' aria-haspopup="dialog"'}>
      <span class="tm-foto"><img src="${esc(animado(m.sp, m.sh))}" data-reserva="${esc(sprite(m.sp))}" data-alto="64" alt=""></span>
      ${u === d.campo ? '<em class="tm-selo">Principal</em>' : novo ? '<em class="tm-selo novo">Novo</em>' : ''}
      <b>${m.sh ? '<span class="shiny">✦</span> ' : ''}${esc(nome(m))}</b><small>${selo(m)} Lv ${m.lv}</small>${barraVida(m)}
      ${dif != null ? `<small class="${dif >= 0 ? 'sobe' : 'desce'}">Força ${mais(dif)}</small>` : ''}${entrando && entrando.soma != null && m.soma != null ? `<small class="${entrando.soma >= m.soma ? 'sobe' : 'desce'}">IV ${mais(entrando.soma - m.soma)}</small>` : ''}</button>`;
  }
  function blocoSinergia(lista, antes) {
    const s = sinergia(lista);
    if (!s) return '<h3>Sinergia</h3><p class="tm-nota">Não consegui ler a sinergia no jogo desta vez.</p>';
    const era = new Map((antes ? sinergia(antes) : s).map((x) => [x.t, x])), sumiu = antes ? [...era.values()].filter((x) => x.grau && !s.some((y) => y.t === x.t && y.grau)) : [];
    const on = s.filter((x) => x.grau), quase = s.filter((x) => !x.grau && x.prox && x.prox.n - x.n === 1);
    return `<h3>Sinergia</h3>${on.map((x) => {
      const g = (era.get(x.t) || { grau: 0 }).grau, muda = x.grau > g ? ' sobe' : x.grau < g ? ' desce' : '';
      return `<div class="tm-sin${muda}">${orbe(x, ' bate')}<div class="cresce"><b>${esc(d.tipos[x.t].nome)} × ${x.n}</b><small>+${x.pct}% nos golpes desse tipo${x.premio ? `. Também ${esc(x.premio)}` : ''}</small>${x.prox ? `<small class="tm-falta">${x.prox.n - x.n === 1 ? 'Falta 1' : `Faltam ${x.prox.n - x.n}`} pra +${x.prox.pct}%</small>` : ''}</div>${muda ? `<span class="tm-seta">${x.grau > g ? '▲' : '▼'}</span>` : ''}</div>`;
    }).join('')}${sumiu.map((x) => `<div class="tm-sin perdeu">${orbe({ ...x, grau: 0 })}<div class="cresce"><b>${esc(d.tipos[x.t].nome)}</b><small>Perde +${x.pct}% nos golpes desse tipo${x.premio ? ` e ${esc(x.premio)}` : ''}</small></div><span class="tm-seta">▼</span></div>`).join('')}${on.length || sumiu.length ? '' : '<p class="tm-nota">Nenhuma ativa. Começa com 2 pokémon do mesmo tipo.</p>'}
      ${quase.length ? `<p class="tm-quase"><small>Falta 1 pra ligar:</small>${quase.map((x) => orbe(x)).join('')}</p>` : ''}`;
  }
  function blocoCombos(lista, antes) {
    const c = combos(lista);
    if (!c) return '<h3>Combos de tipo</h3><p class="tm-nota">Não consegui ler os combos no jogo desta vez.</p>';
    const era = antes ? combos(antes) : c, l = c.l.map((x) => ({ ...x, era: era.l.find((y) => y.id === x.id).on })).sort((a, b) => b.on - a.on || b.era - a.era);
    return `<h3>Combos de tipo <span class="tm-pct${c.pct > era.pct ? ' sobe' : c.pct < era.pct ? ' desce' : ''}">${antes && c.pct !== era.pct ? `+${era.pct}% → ` : ''}+${c.pct}% de dano</span><small>máx. ${c.teto}%</small></h3>
      <div class="tm-combos">${l.map((x) => `<span class="tm-combo${x.on ? ' on' : ''}${x.on && !x.era ? ' ganhou' : !x.on && x.era ? ' perdeu' : ''}"><b>${esc(x.nome)}</b><small>+${x.pct}%</small><em>${x.need.map(([t, n], i) => Array.from({ length: n }, (_, k) => `<i class="${k < x.tem[i] ? 'on' : ''}">${icone(t)}</i>`).join('')).join('')}</em>${x.on && !x.era ? '<u>ligou</u>' : !x.on && x.era ? '<u>desligou</u>' : ''}</span>`).join('')}</div>
      ${lista.some((u) => (esp(mon(u)).dex || 0) > d.regras.dexMax) ? `<p class="tm-nota">Só os pokémon até o nº ${d.regras.dexMax} contam pros combos.</p>` : ''}`;
  }
  const contra = () => (d.cacada ? `contra os selvagens de ${esc(d.cacada)}` : 'sem contar os tipos de uma caçada');
  function blocoForca(lista, antes) {
    const f = forca(lista), a = antes ? forca(antes) : f;
    if (f == null || a == null) return '';
    const pct = a ? Math.round((f / a - 1) * 100) : 0;
    return `<div class="tm-forca"><small>Força do time</small><b>${antes && f !== a ? `${n0(a)} → ` : ''}${n0(f)}</b>${pct ? `<span class="${pct > 0 ? 'sobe' : 'desce'}">${mais(pct)}%</span>` : ''}<small>A conta do próprio jogo, ${contra()}</small></div>`;
  }
  // Os seis IVs, na ordem do jogo: 28 ou mais em dourado, 31 é o máximo.
  const ivs = (m) => (m.iv ? `<span class="tm-ivs">${[['HP', 'HP'], ['Ataque', 'Atq'], ['Defesa', 'Def'], ['Ataque especial', 'AtE'], ['Defesa especial', 'DeE'], ['Velocidade', 'Vel']].map(([t, c], i) => `<span class="${m.iv[i] >= 28 ? 'ouro' : m.iv[i] < 10 ? 'baixo' : ''}" style="--v:${Math.round((m.iv[i] / 31) * 100)}%"><small aria-label="${t}">${c}</small><b>${m.iv[i]}</b></span>`).join('')}</span>` : '<small class="tm-semiv">O jogo não mandou os IVs deste</small>');
  const NUMEROS = { fo: ['Força', (m) => m.fo], d: ['DPS', (m) => m.d], soma: ['IV', (m) => m.soma] };
  const linhaDaCaixa = (m) => {
    const no = uids.includes(m.u), [grande, ...resto] = [...new Set([ordem in NUMEROS ? ordem : 'fo', 'soma', 'fo', 'd'])], valor = (k) => (NUMEROS[k][1](m) != null ? n0(NUMEROS[k][1](m)) : '–');
    return `<button class="tm-linha${m.hp > 0 ? '' : ' caido'}${no ? ' no' : ''}" data-mon="${m.u}" aria-haspopup="dialog" style="--c:${cor(m)}"><span class="tm-foto"><img src="${esc(sprite(m.sp))}" alt="" loading="lazy"></span>
      <span class="cresce"><b>${m.sh ? '<span class="shiny">✦</span> ' : ''}${esc(nome(m))} <small>Lv ${m.lv}</small></b><span class="tm-tipos">${esp(m).tipos.map(icone).join('')}${selo(m)}${no ? '<small class="tm-no">no time</small>' : m.hp > 0 ? '' : '<small class="desce">desmaiado</small>'}</span>${barraVida(m)}</span>
      <span class="dir"><b>${valor(grande)}</b><small>${NUMEROS[grande][0]}${grande === 'soma' ? ' de 186' : ''}</small>${resto.map((k) => `<small>${NUMEROS[k][0]} ${valor(k)}</small>`).join('')}</span>${ivs(m)}</button>`;
  };
  function escolhidos() {
    const q = semAcento(busca.trim());
    return [...d.por.values()].filter((m) => (!tipo || esp(m).tipos.includes(tipo)) && (!q || semAcento(`${m.n} ${esp(m).nome}`).includes(q))).sort((a, b) => (b[ordem] ?? -1) - (a[ordem] ?? -1) || a.u - b.u);
  }
  function listar() {
    const l = escolhidos();
    por($('#tm-lista'), l.slice(0, limite).map(linhaDaCaixa).join('') || '<p class="vazio">Nenhum pokémon com esses filtros.</p>');
    $('#tm-mais').hidden = l.length <= limite;
  }
  // ---------- As telas ----------
  function dizer(t, erro) { const el = $('#tm-msg'); el.textContent = t || ''; el.classList.toggle('erro', !!erro); }
  function esperar(txt) { corpo.innerHTML = `<div class="tm-espera"><i class="bola"></i>${esc(txt)}</div>`; $('#tm-pe').hidden = true; }
  function pe(html) { const el = $('#tm-pe'); el.hidden = !html; el.innerHTML = html; }
  function principal() {
    const m = d.campo && mon(d.campo), t = m && esp(m).tipos[0];
    return m ? cena({ sp: m.sp, shiny: m.sh }, [], d.cacada || '', t, { mais: `<div class="nome"><b>${m.sh ? '✦ ' : ''}${esc(nome(m))} Lv ${m.lv}</b><small>principal da caçada</small></div><span class="estado ok">em campo</span>` }) : '<p class="tm-nota">Nenhum pokémon em campo agora.</p>';
  }
  function montar() {
    entrando = null;
    corpo.innerHTML = `<div id="tm-palco"></div><h3>Time <small>toque pra ver os status e trocar</small></h3><div id="tm-vagas"></div><div id="tm-efeitos"></div><div class="ex-atalhos">${Regras.atalhos({ id: conta })}</div>
      <h3 id="tm-caixa">Seus pokémon <small>${d.time.length} no time e ${n0(d.caixa.length)} no PC do jogo</small></h3>
      <div class="filtros"><select id="tm-ordem" aria-label="Ordenar por">${ORDENS.map(([k, n]) => `<option value="${k}"${k === ordem ? ' selected' : ''}>Maior ${n}</option>`).join('')}</select>
      <select id="tm-tipo" aria-label="Tipo"><option value="">Todos os tipos</option>${Object.entries(d.tipos).filter(([k]) => [...d.por.values()].some((m) => esp(m).tipos.includes(k))).map(([k, t]) => `<option value="${k}"${k === tipo ? ' selected' : ''}>${esc(t.nome)}</option>`).join('')}</select></div>
      <input id="tm-busca" type="search" aria-label="Buscar pokémon" placeholder="Buscar pokémon" value="${esc(busca)}"><p class="tm-nota">Cada IV vai de 0 a 31. Quem está à venda no Mercado não aparece aqui.</p><div id="tm-lista"></div><button class="btn fraco" id="tm-mais">Mostrar mais</button>`;
    pintar(); listar();
  }
  function pintar() {
    por($('#tm-palco'), entrando ? `<div class="tm-quem" style="--c:${cor(entrando)}"><img src="${esc(animado(entrando.sp, entrando.sh))}" data-reserva="${esc(sprite(entrando.sp))}" data-alto="90" alt=""><b>Quem sai pra ${esc(nome(entrando))} entrar?</b><button class="btn fraco" data-acao="desistir">Cancelar</button></div>` : principal());
    const v = $('#tm-vagas');
    v.classList.toggle('escolher', !!entrando);
    por(v, Array.from({ length: 6 }, (_, i) => vaga(uids[i], i)).join(''));
    const antes = mudou() ? doTime() : null;
    por($('#tm-efeitos'), `${blocoForca(uids, antes)}${blocoSinergia(uids, antes)}${blocoCombos(uids, antes)}`);
    const n = uids.filter((u) => !doTime().includes(u)).length || doTime().length - uids.length;
    pe(mudou() && !entrando ? `<span>${plural(n, 'mudança', 'mudanças')}<small>nada mudou no jogo ainda</small></span><button class="btn fraco" data-acao="desfazer">Desfazer</button><button class="btn" data-acao="revisar">Revisar</button>` : '');
  }
  async function carregar(recado) {
    const minha = ++vez;
    dizer(''); esperar('Lendo o time no jogo...');
    try {
      const r = await pegar('/api/time', { conta }, 45000);
      if (minha !== vez) return;
      if (!r.ok) { corpo.innerHTML = '<button class="btn fraco" data-acao="reler">Tentar de novo</button>'; return dizer(r.erro, true); }
      d = r; d.por = new Map([...r.time, ...r.caixa].map((m) => [m.u, m])); uids = doTime(); limite = VEZ;
      // A conta daqui precisa bater com a do jogo pro time de agora. Se não bater, a regra mudou: melhor não mostrar.
      const c = combos(uids);
      if (c && (!d.regras.combosJogo || !iguais(c.l.filter((x) => x.on).map((x) => x.id), d.regras.combosJogo))) d.regras.combos = null;
      montar();
      dizer(recado || (d.pode ? '' : 'A troca pelo celular está desligada em Ajustes, no PC. Aqui dá só pra ver.'));
    } catch (e) { if (minha === vez && !(e instanceof Fora)) { corpo.innerHTML = '<button class="btn fraco" data-acao="reler">Tentar de novo</button>'; dizer('Não consegui falar com o PC.', true); } }
  }
  function abrir(id) {
    conta = id; d = null; busca = ''; tipo = ''; depois = null;
    $('#tm-titulo').textContent = `Time de ${contaDe(id).nome}`;
    if (!dlg.open) dlg.showModal();
    rola.scrollTop = 0;
    carregar();
  }

  // ---------- A ficha de um pokémon ----------
  function abrirFicha(lista, i) {
    Ficha.abrir(lista, i, async (m) => {
      const e = esp(m), no = uids.includes(m.u), noJogo = doTime().includes(m.u);
      const { nota } = m.iv ? await pegar('/api/nota', { iv: m.iv, tb: m.tb }) : { nota: null }, acoes = [];
      if (d.pode && noJogo && no && !mudou() && m.u !== d.campo) acoes.push(m.hp > 0 ? ['campo', 'Mandar pra campo'] : ['', 'Desmaiado, não pode ir pra campo']);
      if (d.pode && !no) acoes.push(['entra', 'Pôr no time']);
      if (d.pode && no && uids.length > 1) acoes.push(['sai', 'Tirar do time']);
      return {
        sp: m.sp, nome: nome(m), nivel: m.lv, shiny: m.sh, tier: m.tier, dex: e.dex, raridade: e.raridade, tipos: e.tipos.map((t) => d.tipos[t]), iv: m.iv, nota, bola: m.bola,
        meu: { hp: m.hp, mx: m.mx, dps: m.d, forca: m.fo, contra: d.cacada ? `contra ${d.cacada}` : '', limite: m.ef < m.lv ? m.ef : null, onde: m.u === d.campo ? 'Principal, em campo' : noJogo ? 'No time' : 'No PC do jogo' },
        acoes, fazer: (a) => fazer(a, m),
      };
    });
  }
  function fazer(a, m) {
    if (a === 'campo') return comTermo(() => confirmarCampo(m));
    if (a === 'sai') uids = uids.filter((u) => u !== m.u);
    if (a === 'entra') {
      const igual = uids.findIndex((u) => mon(u).sp === m.sp); // o jogo não aceita dois da mesma espécie
      if (igual >= 0) uids = uids.map((u, i) => (i === igual ? m.u : u));
      else if (uids.length < 6) uids = [...uids, m.u];
      else entrando = m;
      if (igual >= 0 && !iguais(uids, doTime())) dizer(`${nome(m)} entra no lugar do outro ${esp(m).nome}: o jogo só aceita um de cada espécie no time.`); else dizer('');
    }
    pintar(); listar(); rola.scrollTop = 0;
  }

  // ---------- Confirmar ----------
  const leu = () => { try { return !!localStorage.getItem('leu-termos-time'); } catch { return false; } };
  function comTermo(f) {
    if (!comTermos || leu()) return f();
    depois = f; dizer(''); pe('');
    corpo.innerHTML = `<div class="tm-termos"><h3>Antes da primeira troca</h3><p>Quando você confirma, o PokeDeck manda ao jogo a troca que você escolheu, uma vez só. É o mesmo pedido que a janela Equipe do jogo faz.</p><p>O Pokehunt pode ter regras sobre programas que agem no lugar do jogador. Leia os termos do jogo antes: usar a troca é por sua conta.</p><button class="btn" data-acao="entendi">Entendi, continuar</button><button class="btn fraco" data-acao="voltar">Agora não</button></div>`;
    rola.scrollTop = 0;
  }
  const grande = (m, c, i, rot) => `<div class="tm-troca ${c}" style="--c:${cor(m)};--n:${i}"><span class="tm-foto"><img src="${esc(animado(m.sp, m.sh))}" data-reserva="${esc(sprite(m.sp))}" data-alto="96" alt=""></span><em>${rot}</em><b>${m.sh ? '✦ ' : ''}${esc(nome(m))}</b><small>${selo(m)} Lv ${m.lv}</small><small>${[m.fo != null && `Força ${n0(m.fo)}`, m.soma != null && `IV ${m.soma}`].filter(Boolean).join(' · ')}</small></div>`;
  function confirmarCampo(m) {
    const de = d.campo && mon(d.campo);
    dizer('');
    corpo.innerHTML = `<h2 class="tm-pergunta">Mandar ${esc(nome(m))} pra campo?</h2><div class="tm-duelo">${de ? grande(de, 'sai', 0, 'Volta pra bola') : ''}<i class="tm-vs">➜</i>${grande(m, 'entra', 0, 'Vai pra campo')}</div>
      <table class="tm-compara"><tbody>${[['HP', 'hp'], ['DPS', 'd'], ['Força', 'fo'], ['IV (de 186)', 'soma']].filter(([, k]) => m[k] != null).map(([n, k]) => `<tr><td>${de && de[k] != null ? n0(de[k]) : ''}</td><th>${n}</th><td class="${de && de[k] != null ? (m[k] >= de[k] ? 'sobe' : 'desce') : ''}">${n0(m[k])}</td></tr>`).join('')}</tbody></table>
      <p class="tm-nota">O time continua o mesmo, então a sinergia e os combos não mudam.</p>`;
    pe('<button class="btn fraco" data-acao="voltar">Cancelar</button><button class="btn" data-acao="sim">Mandar pra campo</button>');
    depois = () => mandar('/api/time/principal', { uid: m.u }, `Mandando ${nome(m)} pra campo...`, m, `${nome(m)} está em campo!`);
    rola.scrollTop = 0;
  }
  function confirmarTime() {
    const de = doTime(), entra = uids.filter((u) => !de.includes(u)).map(mon), sai = de.filter((u) => !uids.includes(u)).map(mon);
    dizer('');
    corpo.innerHTML = `<h2 class="tm-pergunta">Mudar o time de ${esc(contaDe(conta).nome)}?</h2><div class="tm-lados"><div>${sai.map((m, i) => grande(m, 'sai', i, 'Sai')).join('') || '<p class="tm-nota">Ninguém sai</p>'}</div><i class="tm-vs">➜</i><div>${entra.map((m, i) => grande(m, 'entra', i, 'Entra')).join('') || '<p class="tm-nota">Ninguém entra</p>'}</div></div>
      ${sai.some((m) => m.u === d.campo) ? '<p class="tm-aviso">O seu principal sai do time. Quem fica em campo depois, o jogo escolhe. Dá pra trocar em seguida.</p>' : ''}
      ${blocoForca(uids, de)}${blocoSinergia(uids, de)}${blocoCombos(uids, de)}<p class="tm-nota">Os escolhidos ficam fixos no time, como quando você confirma no jogo: o piloto não troca eles.</p>`;
    pe('<button class="btn fraco" data-acao="voltar">Voltar</button><button class="btn" data-acao="sim">Mudar o time</button>');
    depois = () => mandar('/api/time/mudar', { uids, antes: de }, 'Mudando o time...', entra[0] || mon(uids[0]), 'Time trocado!');
    rola.scrollTop = 0;
  }
  async function mandar(rota, pedido, texto, m, pronto) {
    const minha = ++vez;
    esperar(texto);
    let r;
    try { r = await pegar(rota, { conta, ...pedido }, 50000); }
    catch (e) { if (e instanceof Fora || minha !== vez) return; r = { ok: false, erro: e.name === 'TimeoutError' ? 'O PC demorou pra responder. Confira o time antes de tentar de novo.' : e.message === '403' ? 'A troca pelo celular está desligada em Ajustes, no PC.' : 'Não consegui falar com o PC. Confira o time antes de tentar de novo.' }; }
    if (minha !== vez) return;
    setTimeout(() => atualizar(true), 1500);
    if (!r.ok) { corpo.innerHTML = '<button class="btn fraco" data-acao="reler">Ver o time de agora</button>'; return dizer(r.erro, true); }
    corpo.innerHTML = `<div class="tm-festa" style="--c:${cor(m)}"><i class="tm-raios"></i><img src="${esc(animado(m.sp, m.sh))}" data-reserva="${esc(sprite(m.sp))}" data-alto="150" alt=""><span aria-hidden="true">${Array.from({ length: 26 }, (_, i) => `<i style="--x:${(i * 41) % 100}%;--d:${(i % 9) * 0.12}s;background:hsl(${i * 47} 95% 65%)"></i>`).join('')}</span></div><h2 class="tm-pergunta">${esc(pronto)}</h2>`;
    pe('<button class="btn" data-acao="reler">Ver o time</button>');
    rola.scrollTop = 0;
  }

  // ---------- Toques ----------
  const ACOES = {
    reler: () => carregar(), desistir: () => { entrando = null; pintar(); }, desfazer: () => { uids = doTime(); dizer(''); pintar(); listar(); },
    revisar: () => comTermo(confirmarTime), voltar: () => { depois = null; dizer(''); montar(); rola.scrollTop = 0; },
    entendi: () => { try { localStorage.setItem('leu-termos-time', '1'); } catch {} const f = depois; depois = null; comTermos = false; f(); },
    // Sem o depois, um segundo toque não manda de novo.
    sim: () => { const f = depois; depois = null; if (f) f(); },
  };
  dlg.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (ev.target === dlg || (b && b.id === 'tm-fechar')) return dlg.close();
    if (!b) return;
    if (b.dataset.regras) { dlg.close(); return Regras.abrir(b.dataset.regras, conta); }
    if (b.dataset.acao) return ACOES[b.dataset.acao]();
    if (b.id === 'tm-mais') { limite += VEZ; return listar(); }
    if (b.dataset.vaga) {
      const u = Number(b.dataset.vaga);
      if (!entrando) return abrirFicha(uids.map(mon), uids.indexOf(u));
      uids = uids.map((x) => (x === u ? entrando.u : x)); entrando = null;
      pintar(); listar();
    }
    if (b.dataset.mon) { const l = escolhidos().slice(0, limite); abrirFicha(l, l.findIndex((m) => m.u === Number(b.dataset.mon))); }
  });
  corpo.addEventListener('input', (ev) => {
    if (ev.target.id === 'tm-busca') busca = ev.target.value; else if (ev.target.id === 'tm-ordem') ordem = ev.target.value; else if (ev.target.id === 'tm-tipo') tipo = ev.target.value; else return;
    limite = VEZ; listar();
  });
  dlg.addEventListener('close', () => { vez++; depois = null; });
  return { abrir };
})();
