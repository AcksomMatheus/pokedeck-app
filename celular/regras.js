// 🧭 Quem entra em campo e a prioridade dos golpes. São as regras do próprio jogo (as janelas "Quem entra em campo" e
// "Prioridade dos golpes"). Você mexe num rascunho, e nada muda lá até confirmar. Usa as funções do app.js.
window.Regras = (() => {
  const dlg = $('#regras'), corpo = $('#rg-corpo'), rola = $('#rg-rola');
  // tela: 'campo' ou 'golpes'. l: o rascunho (os cartões ou os golpes). auto: nos golpes, o jogo escolhe sozinho.
  let tela = 'campo', conta = null, d = null, l = [], sel = 0, eu = null, auto = false, busca = null, caixa = null, depois = null, vez = 0;

  // ---------- As regras ----------
  const copia = (x) => JSON.parse(JSON.stringify(x));
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const era = () => (tela === 'campo' ? d.cartoes : eu.regras);
  const mudou = () => (tela === 'campo' ? !igual(l, d.cartoes) : !!eu && !!eu.regras && (auto !== !eu.proprias || (!auto && !igual(l, eu.regras))));
  const doTime = (u) => d.time.find((m) => m.u === u);
  const nomeSp = (sp) => d.nomes.get(sp) || sp;
  const tp = (t) => d.tipos[t] || { nome: t, cor: '#5fb4ff' };
  const golpeDe = (id) => eu.golpes.find((g) => g.id === id);
  const conhece = (c) => c && ['alvos', 'vida', 'alvo', 'tela'].includes(c.se) && d.regras.tipos.includes(c.se) && d.regras.ops.includes(c.op);
  const PCT = ['vida', 'alvo'];
  const OPS = { '<': 'abaixo de', '<=': 'no máximo', '=': 'exatamente', '>=': 'pelo menos', '>': 'acima de' };
  // O valor com que cada condição começa, igual ao do jogo.
  const nova = (se) => (se === 'vida' ? (tela === 'campo' ? { se, op: '>', v: 70 } : { se, op: '>=', v: 50 }) : { alvos: { se, op: '>=', v: 2 }, alvo: { se, op: '<=', v: 50 }, tela: { se, op: '>=', v: 3 } }[se]);
  const umSo = (g) => !g || g.alvos === 1; // num golpe de um alvo só, o jogo conta os selvagens na tela
  const NOMES = (g) => ({ alvos: umSo(g) ? 'Selvagens na tela' : 'Alvos que acerta', vida: 'Vida própria', alvo: 'Vida do selvagem', tela: 'Selvagens na tela' });
  const junta = (x, e) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} ${e} ${x[x.length - 1]}`);
  const conta1 = (c, um, varios) => `${OPS[c.op]} ${plural(c.v, um, varios)}`;
  function parte(c, g) {
    if (!conhece(c)) return 'bater uma condição que o PokeDeck ainda não conhece';
    if (c.se === 'vida') return `a própria vida estiver em ${OPS[c.op]} ${c.v}%`.replace('em abaixo', 'abaixo').replace('em acima', 'acima');
    if (c.se === 'alvo') return `a vida do selvagem estiver em ${OPS[c.op]} ${c.v}%`.replace('em abaixo', 'abaixo').replace('em acima', 'acima');
    if (c.se === 'alvos' && !umSo(g)) return `acertar ${conta1(c, 'alvo', 'alvos')}`;
    return `houver ${conta1(c, 'selvagem', 'selvagens')} na tela`;
  }
  const contra = (c) => [(c.tipos || []).length ? `um selvagem ${junta(c.tipos.map((t) => `do tipo ${tp(t).nome}`), 'ou')}` : '', ...(c.perto || []).map(nomeSp)].filter(Boolean);
  const semNada = (c) => !(c.se || []).length && !(c.tipos || []).length && !(c.perto || []).length;
  const maiuscula = (s) => s[0].toUpperCase() + s.slice(1);
  function frase(c) { // de um cartão
    const quem = contra(c), p = [...(quem.length ? [`houver ${junta(quem, 'ou')}`] : []), ...(c.se || []).map((x) => parte(x))];
    return !p.length ? 'Entra sempre que estiver de pé' : `Entra quando ${junta(p, 'e')}`;
  }
  const fraseGolpe = (r) => ((r.se || []).length ? `Sai quando ${junta(r.se.map((x) => parte(x, golpeDe(r.id))), 'e')}` : 'Sai sempre que estiver pronto');
  const resumo = (x) => (x.off ? (tela === 'campo' && semNada(x) ? 'Desligado' : 'Desligado, com a regra guardada') : tela === 'campo' ? frase(x) : fraseGolpe(x));
  // Um cartão que entra sempre fecha a fila: quem vem depois dele só entra se ele desmaiar.
  const fecha = (ate) => l.slice(0, ate).find((c) => !c.off && semNada(c) && !doTime(c.uid).caido);

  // ---------- Pedaços da tela ----------
  const xis = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const icone = (t) => `<img class="px" src="${JOGO}/ui/tipo/${encodeURIComponent(t)}.png" alt="">`;
  const retrato = (m) => `<img src="${esc(sprite(m.sp))}" alt="">`;
  const liga = (on, nome) => `<label class="bl-liga"><input type="checkbox" data-on role="switch" aria-label="Usar ${esc(nome)}"${on ? ' checked' : ''}><i></i></label>`;
  function pe(html) { const el = $('#rg-pe'); el.hidden = !html; el.innerHTML = html || ''; }
  function dizer(t, erro) { const el = $('#rg-msg'); el.textContent = t || ''; el.classList.toggle('erro', !!erro); }
  function esperar(txt) { corpo.innerHTML = `<div class="tm-espera"><i class="bola"></i>${esc(txt)}</div>`; pe(''); }
  function condicao(c, k, g) {
    const tira = `<button class="bl-tira" data-del="${k}" aria-label="Tirar condição">${xis}</button>`;
    if (!conhece(c)) return `<div class="bl-cond" data-c="${k}"><span class="cresce">Uma condição nova do jogo, que o PokeDeck ainda não conhece. Ela fica como está.</span>${tira}</div>`;
    const nomes = NOMES(g), passo = PCT.includes(c.se) ? 5 : 1;
    return `<div class="bl-cond" data-c="${k}"><select data-t class="cresce" aria-label="Condição">${d.regras.tipos.filter((t) => nomes[t]).map((t) => `<option value="${t}"${t === c.se ? ' selected' : ''}>${nomes[t]}</option>`).join('')}</select>${tira}
      <div class="bl-valor"><select data-op aria-label="Comparação">${d.regras.ops.filter((o) => OPS[o]).map((o) => `<option value="${esc(o)}"${o === c.op ? ' selected' : ''}>${OPS[o]}</option>`).join('')}</select><span class="bl-passo rg-passo"><button data-passo="-${passo}" aria-label="Menos ${passo}">−</button><input data-v inputmode="numeric" maxlength="3" aria-label="Valor" value="${c.v}">${passo === 5 ? '<u>%</u>' : ''}<button data-passo="${passo}" aria-label="Mais ${passo}">+</button></span></div></div>`;
  }
  const blocoCondicoes = (x, titulo, g) => `<div class="bl-regra"><h4>${titulo}${(x.se || []).length > 1 ? '<small>precisa bater tudo</small>' : ''}</h4>${(x.se || []).map((c, k) => condicao(c, k, g)).join('')}${(x.se || []).length < d.regras.condicoes ? '<button class="bl-mais" data-mais>+ Condição</button>' : ''}</div>`;

  // ---------- 🧭 Quem entra em campo ----------
  function vaga(c, i) {
    const m = doTime(c.uid);
    return `<button class="bl-vaga rg-vaga ${c.off ? 'off' : 'on'}${i === sel ? ' sel' : ''}" data-sel="${i}" aria-pressed="${i === sel}" style="--n:${i}"><em>${i + 1}º</em><span class="bl-foto">${retrato(m)}</span><b>${m.sh ? '✦ ' : ''}${esc(m.nome)}</b><small>${m.caido ? 'Desmaiado' : c.off ? 'Desligado' : semNada(c) ? 'Entra sempre' : 'Ligado'}</small><span class="rg-sinais">${c.off ? '' : `${(c.tipos || []).slice(0, 4).map(icone).join('')}${(c.perto || []).slice(0, 2).map(mini).join('')}`}</span>${!c.off && fecha(i) ? '<i class="bl-alerta" aria-label="Tem aviso">!</i>' : ''}</button>`;
  }
  function achados(c) {
    const q = semAcento(busca.trim()), daqui = d.cacada ? d.cacada.eles : [], tem = c.perto || [];
    const r = (q ? [...d.nomes].filter(([, n]) => semAcento(n).includes(q)).sort((a, b) => semAcento(b[1]).startsWith(q) - semAcento(a[1]).startsWith(q)).map(([sp]) => sp) : daqui).filter((sp) => !tem.includes(sp)).slice(0, 12);
    return `${!q && r.length ? '<small>Desta caçada:</small>' : ''}${r.map((sp) => `<button class="bl-chip" data-poe="${esc(sp)}">${mini(sp)}${esc(nomeSp(sp))}</button>`).join('') || (q ? '<small>Nenhum pokémon com esse nome.</small>' : '')}`;
  }
  function cartao() {
    const c = l[sel], m = doTime(c.uid), f = !c.off && fecha(sel), perto = c.perto || [];
    return `<section class="bl-cartao rg-cartao${c.off ? ' off' : ''}"><header><span class="bl-foto">${retrato(m)}</span><span class="cresce"><b>${m.sh ? '✦ ' : ''}${esc(m.nome)}</b><small>Lv ${m.lv}${m.u === d.campo ? ' · em campo agora' : ''}${m.caido ? ' · desmaiado' : ''}</small></span>${liga(!c.off, m.nome)}</header>
      <p class="rg-frase">${c.off ? (semNada(c) ? 'Desligado: não entra sozinho. Escolha quando ele entra e o cartão liga.' : `Desligado. A regra fica guardada: ${esc(frase(c)[0].toLowerCase() + frase(c).slice(1))}.`) : `${esc(frase(c))}.`}</p>
      ${f ? `<p class="bl-aviso">${esc(doTime(f.uid).nome)} vem antes e entra sempre. Este só entra se ele desmaiar.</p>` : ''}
      ${!c.off && semNada(c) && l.slice(sel + 1).some((x) => !x.off) ? '<p class="bl-aviso">Sem condição, ele entra sempre e os cartões depois dele ficam esperando.</p>' : ''}
      <div class="bl-regra"><h4>Contra quem<small>${(c.tipos || []).length || perto.length ? 'basta um destes' : 'qualquer selvagem'}</small></h4>
        <div class="rg-tipos" role="group" aria-label="Tipos do selvagem">${d.regras.tiposPokemon.map((t) => `<button data-tipo="${esc(t)}" aria-pressed="${(c.tipos || []).includes(t)}" style="--c:${tp(t).cor}">${icone(t)}<span>${esc(tp(t).nome)}</span></button>`).join('')}</div>
        <div class="bl-esp">${perto.map((sp) => `<button class="bl-chip" data-tira="${esc(sp)}" aria-label="Tirar ${esc(nomeSp(sp))}">${mini(sp)}${esc(nomeSp(sp))}${xis}</button>`).join('')}${perto.length >= d.regras.especies ? `<small>O jogo aceita até ${d.regras.especies}.</small>` : busca !== null ? `<input type="search" class="bl-busca" aria-label="Buscar pokémon" placeholder="Nome do pokémon" value="${esc(busca)}"><div class="bl-achados">${achados(c)}</div>` : '<button class="bl-chip mais" data-busca>+ Pokémon</button>'}</div></div>
      ${blocoCondicoes(c, 'E também quando')}
      ${semNada(c) ? '' : '<button class="bl-mais rg-limpa" data-limpa>Limpar este cartão</button>'}</section>`;
  }
  function telaCampo(chegando) {
    corpo.innerHTML = `<p class="bl-nota">Na caçada, entra o primeiro cartão que vale, do 1º pro último. Se nenhum vale, fica quem já está em campo.</p>
      <div class="rg-vagas${chegando ? ' chega' : ''}">${l.map(vaga).join('')}</div>
      ${l.length > 1 ? `<div class="bl-mover"><button data-mv="-1"${sel === 0 ? ' disabled' : ''}>◂ Olhar antes</button><button data-mv="1"${sel >= l.length - 1 ? ' disabled' : ''}>Olhar depois ▸</button></div>` : ''}
      ${cartao()}${d.guardados ? `<p class="bl-nota rg-guardados">${plural(d.guardados, 'cartão', 'cartões')} de pokémon fora do time ${d.guardados === 1 ? 'fica guardado' : 'ficam guardados'} no jogo, sem mudar.</p>` : ''}`;
  }

  // ---------- ⚔️ Prioridade dos golpes ----------
  const seg = (x) => `${x.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`;
  const dados = (g) => [tp(g.tipo).nome, g.poder ? `poder ${n0(g.poder)}` : '', g.recarga ? `recarga ${seg(g.recarga)}` : '', g.alvos ? (g.alvos === 1 ? '1 alvo' : `até ${g.alvos} alvos`) : ''].filter(Boolean).join(' · ');
  function linhaGolpe(r, i) {
    const g = golpeDe(r.id), on = !r.off, aberto = sel === i;
    return `<div class="rg-golpe${on ? '' : ' off'}${aberto ? ' sel' : ''}" data-i="${i}" style="--c:${tp(g.tipo).cor};--n:${i}"><div class="rg-topo"><span class="rg-ordem"><button data-sobe="-1" aria-label="Subir ${esc(g.nome)}"${i ? '' : ' disabled'}><svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg></button><b>${i + 1}º</b><button data-sobe="1" aria-label="Descer ${esc(g.nome)}"${i < l.length - 1 ? '' : ' disabled'}><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button></span>
      <button class="rg-abre" data-abre="${i}" aria-expanded="${aberto}"><span class="rg-orbe">${icone(g.tipo)}</span><span class="cresce"><b>${esc(g.nome)}</b><small>${esc(dados(g))}</small></span></button>${liga(on, g.nome)}</div>
      <p class="rg-frase">${auto ? 'O jogo decide quando usar' : esc(resumo(r))}.</p>${aberto ? blocoCondicoes(r, 'Usar quando', g) : ''}</div>`;
  }
  function telaGolpes(chegando) {
    const fora = d.fora && eu && eu.u === d.fora.u, faixa = [...d.time, ...(d.fora ? [d.fora] : [])];
    corpo.innerHTML = `<div class="rg-quem" role="group" aria-label="Pokémon">${faixa.map((m) => `<button data-quem="${m.u}" aria-pressed="${!!eu && eu.u === m.u}">${mini(m.sp)}<span>${esc(m.nome)}</span>${m.proprias ? '<i aria-label="Tem prioridade sua"></i>' : ''}</button>`).join('')}<button class="mais" data-pc aria-expanded="${caixa !== null}"><img class="px" src="${JOGO}/pokemon/gba/items/pokemon_box_link.png" alt=""><span>Do PC</span></button></div>
      ${caixa !== null ? `<div class="rg-caixa"><input type="search" class="bl-busca" aria-label="Buscar no PC do jogo" placeholder="Buscar no PC do jogo" value="${esc(caixa)}"><div class="bl-achados">${daCaixa()}</div></div>` : ''}
      ${!eu ? '' : !eu.golpes ? '<p class="bl-aviso">Não consegui ler os golpes deste pokémon no jogo.</p>' : `<div class="rg-modo${auto ? ' auto' : ''}"><span class="rg-heroi"><img src="${esc(animado(eu.sp, eu.sh))}" data-reserva="${esc(sprite(eu.sp))}" data-alto="64" alt=""></span><span class="cresce"><b>${eu.sh ? '✦ ' : ''}${esc(eu.nome)} <small>Lv ${eu.lv}</small></b><small>${auto ? 'No Auto: ele escolhe os golpes sozinho. Mexa em qualquer um pra montar a sua prioridade.' : 'Com a sua prioridade: sai o primeiro golpe pronto cuja regra vale.'}</small></span>${auto ? '<em>Auto</em>' : '<button class="btn fraco" data-auto>Voltar pro Auto</button>'}</div>
      ${fora ? '<p class="bl-nota">Este está no PC do jogo. A prioridade vale quando ele for pro time.</p>' : ''}${!auto && l.length && l.every((r) => r.off) ? `<p class="bl-aviso ruim">Todos desligados: só vai sair ${esc(eu.fixo ? eu.fixo.nome : 'o golpe básico')}.</p>` : ''}
      <div class="rg-golpes${chegando ? ' chega' : ''}">${l.map(linhaGolpe).join('')}${eu.fixo ? `<div class="rg-golpe fixo" style="--c:${tp(eu.fixo.tipo).cor}"><div class="rg-topo"><span class="rg-ordem"><b>Fim</b></span><span class="rg-abre"><span class="rg-orbe">${icone(eu.fixo.tipo)}</span><span class="cresce"><b>${esc(eu.fixo.nome)}</b><small>${esc(dados(eu.fixo))}</small></span></span></div><p class="rg-frase">Sai quando nenhum dos outros pode sair.</p></div>` : ''}</div>`}`;
    for (const x of corpo.querySelectorAll('.rg-quem [aria-pressed=true]')) x.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  function daCaixa() {
    const q = semAcento(caixa.trim()), r = d.caixa.filter((m) => !q || semAcento(`${m.n} ${nomeSp(m.sp)}`).includes(q)).sort((a, b) => b.r - a.r || b.lv - a.lv);
    return `${r.slice(0, 12).map((m) => `<button class="bl-chip" data-quem="${m.u}">${mini(m.sp)}${m.sh ? '✦ ' : ''}${esc(m.n || nomeSp(m.sp))}<small>Lv ${m.lv}</small></button>`).join('')}${r.length > 12 ? `<small>e mais ${n0(r.length - 12)}. Escreva o nome pra achar.</small>` : r.length ? '' : '<small>Nenhum no PC com esse nome.</small>'}`;
  }

  // ---------- Montar e ler ----------
  function montar(chegando) {
    if (tela === 'campo') telaCampo(chegando); else telaGolpes(chegando);
    if (!d.pode || !d.mexe) for (const el of corpo.querySelectorAll('button:not([data-sel], [data-quem], [data-abre], [data-pc]), select, input:not([type=search])')) el.disabled = true;
    pe(mudou() ? '<span>Regras mudadas<small>nada mudou no jogo ainda</small></span><button class="btn fraco" data-acao="desfazer">Desfazer</button><button class="btn" data-acao="revisar">Revisar</button>' : '');
  }
  function rascunho() {
    if (tela === 'campo') l = copia(d.cartoes); else { l = copia((eu && eu.regras) || []); auto = !!eu && !eu.proprias; }
    busca = null;
  }
  async function carregar(uid) {
    const minha = ++vez;
    dizer(''); esperar(tela === 'campo' ? 'Lendo quem entra em campo...' : 'Lendo os golpes no jogo...');
    let r;
    try { r = await pegar('/api/regras', { conta, op: tela, ...(uid ? { uid } : {}) }, 45000); }
    catch (e) { if (e instanceof Fora) return; r = { ok: false, erro: 'Não consegui falar com o PC.' }; }
    if (minha !== vez) return;
    if (!r.ok) { corpo.innerHTML = '<button class="btn fraco" data-acao="reler">Tentar de novo</button>'; return dizer(r.erro, true); }
    d = r; d.nomes = new Map(r.especies); caixa = null;
    if (!d.regras) { d.mexe = false; d.regras = { ops: [], tipos: [], tiposPokemon: [], condicoes: 0, especies: 0 }; }
    if (!d.time.length) { corpo.innerHTML = '<p class="vazio">Essa conta ainda não tem time.</p>'; return; }
    if (tela === 'campo') sel = Math.max(0, d.cartoes.findIndex((c) => !c.off));
    else { eu = (uid && [...d.time, d.fora].find((m) => m && m.u === uid)) || doTime(d.campo) || d.time[0]; sel = -1; }
    rascunho(); montar(true);
    dizer(!d.pode ? 'Mudar pelo celular está desligado em Ajustes, no PC. Aqui dá só pra ver.' : !d.mexe ? 'O jogo mudou essa parte. Até o PokeDeck atualizar, aqui dá só pra ver.' : '');
  }
  function abrir(qual, id, uid) {
    tela = qual === 'golpes' ? 'golpes' : 'campo'; conta = id; d = null; eu = null; depois = null;
    $('#rg-titulo').textContent = `${tela === 'campo' ? 'Quem entra' : 'Golpes'} de ${contaDe(id).nome}`;
    if (!dlg.open) dlg.showModal();
    rola.scrollTop = 0; carregar(uid);
  }
  function atalhos(a) {
    const id = esc(a.id), fig = (n) => `<img class="px" src="${JOGO}/pokemon/gba/items/${n}.png" alt="">`;
    return `<button data-regras="campo" data-conta="${id}" style="--c:#22c3d6" aria-haspopup="dialog"><span class="fig">${fig('vs_seeker')}</span><b>Quem entra</b><small>Na caçada</small></button>
      <button data-regras="golpes" data-conta="${id}" style="--c:#ff8a3d" aria-haspopup="dialog"><span class="fig">${fig('tm_fire')}</span><b>Golpes</b><small>Prioridade</small></button>`;
  }

  // ---------- Mexer ----------
  // Como no jogo: mexer nas regras de um cartão ou golpe desligado liga ele.
  const mexeu = (x) => { delete x.off; for (const k of ['se', 'tipos', 'perto']) if (x[k] && !x[k].length) delete x[k]; if (tela === 'golpes') auto = false; };
  const limite = (c, v) => Math.max(0, Math.min(d.regras.maximos[c.se], Math.round(v)));
  // Na ordem do jogo, senão a mesma regra pareceria mudada.
  const arruma = (x) => { const y = {}; for (const k of ['uid', 'id', 'off', 'se', 'perto', 'tipos']) if (x[k] !== undefined) y[k] = x[k]; return y; };
  function trocarOrdem(i, passo) { const p = i + passo; if (p < 0 || p >= l.length) return i; l.splice(p, 0, l.splice(i, 1)[0]); return p; }
  function tocar(b) {
    const s = b.dataset;
    if (s.quem) {
      const u = Number(s.quem);
      if (eu && eu.u === u) return;
      if (mudou()) { dizer(`Revise ou desfaça as mudanças de ${eu.nome} antes de ver outro.`, true); rola.scrollTop = 0; return; }
      dizer('');
      const m = [...d.time, d.fora].find((x) => x && x.u === u);
      if (!m) return carregar(u);
      eu = m; sel = -1; caixa = null; rascunho(); return montar(true);
    }
    if ('pc' in s) { caixa = caixa === null ? '' : null; montar(); const el = corpo.querySelector('.bl-busca'); if (el) el.focus(); return; }
    if (s.sel) { sel = Number(s.sel); busca = null; return montar(); }
    if (s.abre) { sel = sel === Number(s.abre) ? -1 : Number(s.abre); return montar(); }
    if ('auto' in s) { auto = true; l = eu.golpes.map((g) => ({ id: g.id })); sel = -1; return montar(); }
    if (s.mv) sel = trocarOrdem(sel, Number(s.mv));
    else if (s.sobe) {
      const i = Number(b.closest('.rg-golpe').dataset.i), p = trocarOrdem(i, Number(s.sobe));
      if (sel === i) sel = p; else if (sel === p) sel = i;
      auto = false; montar();
      const x = corpo.querySelector(`.rg-golpe[data-i="${p}"]`); x.classList.add('moveu'); return;
    } else {
      const x = l[sel];
      if (s.tipo) x.tipos = (x.tipos || []).includes(s.tipo) ? x.tipos.filter((t) => t !== s.tipo) : [...(x.tipos || []), s.tipo];
      else if (s.tira) x.perto = x.perto.filter((sp) => sp !== s.tira);
      else if (s.poe) { x.perto = [...(x.perto || []), s.poe]; busca = ''; }
      else if ('busca' in s) { busca = ''; montar(); return corpo.querySelector('.bl-busca').focus(); }
      else if ('mais' in s) { const tem = x.se || []; x.se = [...tem, nova(d.regras.tipos.find((t) => nova(t) && !tem.some((c) => c.se === t)) || 'vida')]; }
      else if (s.del) x.se.splice(Number(s.del), 1);
      else if (s.passo) { const c = x.se[Number(b.closest('.bl-cond').dataset.c)], p = Number(s.passo); c.v = limite(c, Math.abs(p) === 5 ? Math.round((c.v + p) / 5) * 5 : c.v + p); }
      else if ('limpa' in s) { l[sel] = { uid: x.uid, off: true }; busca = null; return montar(); }
      else return;
      mexeu(x);
      // Tirar a última condição deixaria o cartão valendo sempre sem você querer: ele volta a ficar desligado.
      if (tela === 'campo' && semNada(x) && (s.tira || s.del || s.tipo)) x.off = true;
      l[sel] = arruma(x);
    }
    montar();
  }

  // ---------- Confirmar ----------
  const leu = () => { try { return !!localStorage.getItem('leu-termos-regras'); } catch { return false; } };
  function comTermo(f) {
    if (!comTermos || leu()) return f();
    depois = f; dizer(''); pe('');
    corpo.innerHTML = '<div class="tm-termos"><h3>Antes da primeira mudança</h3><p>Quando você confirma, o PokeDeck manda ao jogo as regras que você escolheu, uma vez só. É o mesmo pedido que a janela do jogo faz.</p><p>O Pokehunt pode ter regras sobre programas que agem no lugar do jogador. Leia os termos do jogo antes: usar isso é por sua conta.</p><button class="btn" data-acao="entendi">Entendi, continuar</button><button class="btn fraco" data-acao="voltar">Agora não</button></div>';
    rola.scrollTop = 0;
  }
  function item(x, i, foto, nome, cor) {
    const antes = era(), onde = antes.findIndex((y) => (tela === 'campo' ? y.uid === x.uid : y.id === x.id)), a = antes[onde], notas = [onde !== i ? `era o ${onde + 1}º` : '', a && resumo(a) !== resumo(x) ? `antes: ${resumo(a)}` : ''].filter(Boolean);
    return `<div class="bl-item rg-item${notas.length ? ' mudou' : ''}${x.off ? ' off' : ''}" style="--n:${i};--c:${cor}"><em>${i + 1}º</em>${foto}<span class="cresce"><b>${esc(nome)}</b><span>${esc(resumo(x))}</span>${notas.length ? `<small>${esc(notas.join(' · '))}</small>` : ''}</span></div>`;
  }
  function confirmar() {
    dizer('');
    if (tela === 'campo') {
      corpo.innerHTML = `<h2 class="tm-pergunta">Mudar quem entra em campo em ${esc(contaDe(conta).nome)}?</h2><div class="bl-lista">${l.map((c, i) => { const m = doTime(c.uid); return item(c, i, `<span class="bl-foto">${retrato(m)}</span>`, m.nome, '#22c3d6'); }).join('')}</div>${l.every((c) => c.off) ? '<p class="bl-nota">Todos desligados: ninguém troca sozinho por estas regras.</p>' : ''}`;
    } else {
      corpo.innerHTML = auto ? `<h2 class="tm-pergunta">Voltar ${esc(eu.nome)} pro Auto?</h2><div class="tm-festa rg-festa"><img src="${esc(animado(eu.sp, eu.sh))}" data-reserva="${esc(sprite(eu.sp))}" data-alto="130" alt=""></div><p class="bl-aviso">A sua prioridade é apagada e ele volta a escolher os golpes sozinho.</p>`
        : `<h2 class="tm-pergunta">Mudar os golpes de ${esc(eu.nome)}?</h2><div class="bl-lista">${l.map((r, i) => { const g = golpeDe(r.id); return item(r, i, `<span class="rg-orbe">${icone(g.tipo)}</span>`, g.nome, tp(g.tipo).cor); }).join('')}</div>${eu.proprias ? '' : '<p class="bl-nota">Ele sai do Auto e passa a seguir a sua prioridade.</p>'}${l.length && l.every((r) => r.off) ? `<p class="bl-aviso ruim">Todos desligados: só vai sair ${esc(eu.fixo ? eu.fixo.nome : 'o golpe básico')}.</p>` : ''}`;
    }
    pe('<button class="btn fraco" data-acao="voltar">Voltar</button><button class="btn" data-acao="sim">Mudar no jogo</button>');
    depois = mandar; rola.scrollTop = 0;
  }
  async function mandar() {
    const minha = ++vez, uid = eu && eu.u, quem = tela === 'campo' ? doTime((l.find((c) => !c.off) || l[0]).uid) : eu;
    const pedido = tela === 'campo' ? { op: 'salvar-campo', cartoes: l, antes: d.cartoes } : { op: 'salvar-golpes', uid, regras: auto ? [] : l, antes: { proprias: eu.proprias, regras: eu.regras } };
    esperar('Mudando as regras...');
    let r;
    try { r = await pegar('/api/regras/fazer', { conta, ...pedido }, 50000); }
    catch (e) { if (e instanceof Fora || minha !== vez) return; r = { ok: false, erro: e.name === 'TimeoutError' ? 'O PC demorou pra responder. Confira as regras antes de tentar de novo.' : e.message === '403' ? 'Mudar coisas pelo celular está desligado em Ajustes, no PC.' : 'Não consegui falar com o PC. Confira as regras antes de tentar de novo.' }; }
    if (minha !== vez) return;
    if (!r.ok) { corpo.innerHTML = '<button class="btn fraco" data-acao="reler">Ver as regras de agora</button>'; return dizer(r.erro, true); }
    corpo.innerHTML = `<div class="tm-festa rg-festa" style="--c:${tela === 'campo' ? '#22c3d6' : '#ff8a3d'}"><i class="tm-raios"></i><img src="${esc(animado(quem.sp, quem.sh))}" data-reserva="${esc(sprite(quem.sp))}" data-alto="140" alt=""></div><h2 class="tm-pergunta">Regras mudadas no jogo!</h2>`;
    pe('<button class="btn" data-acao="reler">Ver as regras</button>'); rola.scrollTop = 0;
  }

  // ---------- Toques ----------
  const ACOES = {
    reler: () => carregar(eu ? eu.u : 0), desfazer: () => { rascunho(); dizer(''); montar(); }, revisar: () => comTermo(confirmar),
    voltar: () => { depois = null; dizer(''); montar(); rola.scrollTop = 0; },
    entendi: () => { try { localStorage.setItem('leu-termos-regras', '1'); } catch {} const f = depois; depois = null; comTermos = false; f(); },
    sim: () => { const f = depois; depois = null; if (f) f(); }, // sem o depois, um segundo toque não manda de novo
  };
  dlg.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (ev.target === dlg || (b && b.id === 'rg-fechar')) return dlg.close();
    if (!b) return;
    if (b.dataset.acao) return ACOES[b.dataset.acao]();
    tocar(b);
  });
  corpo.addEventListener('change', (ev) => {
    const el = ev.target;
    if ('on' in el.dataset) {
      const i = tela === 'campo' ? sel : Number(el.closest('.rg-golpe').dataset.i), x = l[i];
      if (el.checked) delete x.off; else x.off = true;
      l[i] = arruma(x);
      if (tela === 'golpes') auto = false;
      return montar();
    }
    const k = el.closest('.bl-cond'), x = l[sel], c = k && x.se[Number(k.dataset.c)];
    if (!c) return;
    if ('t' in el.dataset) x.se[Number(k.dataset.c)] = nova(el.value);
    else if ('op' in el.dataset) c.op = el.value;
    else if ('v' in el.dataset) { const n = parseInt(el.value, 10); if (Number.isFinite(n)) c.v = limite(c, n); }
    else return;
    mexeu(x); l[sel] = arruma(x); montar();
  });
  corpo.addEventListener('input', (ev) => { // só os resultados: refazer a tela fecharia o teclado
    if (!ev.target.matches('.bl-busca')) return;
    if (tela === 'campo') { busca = ev.target.value; ev.target.nextElementSibling.innerHTML = achados(l[sel]); } else { caixa = ev.target.value; ev.target.nextElementSibling.innerHTML = daCaixa(); }
  });
  dlg.addEventListener('close', () => { vez++; depois = null; });
  return { abrir, atalhos };
})();
