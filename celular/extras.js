// 🎁 Prêmios, PC do jogo, Árvore do Treinador e ginásios. As regras e as contas são as do próprio jogo, lidas na página
// dele. Nada muda lá até você confirmar, e cada confirmação é uma ação só. Usa as funções do app.js.
window.Extras = (() => {
  const dlg = $('#extras'), corpo = $('#ex-corpo'), rola = $('#ex-rola');
  let tela = null, conta = null, d = null, vez = 0, depois = null;
  const naMao = (id) => (skins.get(id) || {}).extras || null; // o que veio com o painel
  const LIDER = 0.8; // a chance em que o próprio jogo considera o time pronto

  // ---------- Pedaços comuns ----------
  const item = (nome) => `${JOGO}/pokemon/gba/items/${nome}.png`;
  const px = (src, cls = '') => `<img class="px ${cls}" src="${esc(src)}" alt="" loading="lazy">`;
  const pct = (x) => `${Math.round(x * 100)}%`;
  const dec = (x) => x.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const selo = (t) => (t ? `<span class="tier ${esc(t)}">${esc(t)}</span>` : '');
  function dizer(t, erro) { const el = $('#ex-msg'); el.textContent = t || ''; el.classList.toggle('erro', !!erro); }
  function pe(html) { const el = $('#ex-pe'); el.hidden = !html; el.innerHTML = html || ''; }
  function esperar(txt) { corpo.innerHTML = `<div class="tm-espera"><i class="bola"></i>${esc(txt)}</div>`; pe(''); }
  const papel = () => `<span aria-hidden="true">${Array.from({ length: 26 }, (_, i) => `<i style="--x:${(i * 41) % 100}%;--d:${(i % 9) * 0.12}s;background:hsl(${i * 47} 95% 65%)"></i>`).join('')}</span>`;
  const naoFalou = (e) => (e.name === 'TimeoutError' ? 'O PC demorou pra responder. Confira no jogo antes de tentar de novo.' : e.message === '403' ? 'Mudar coisas pelo celular está desligado em Ajustes, no PC.' : 'Não consegui falar com o PC. Confira no jogo antes de tentar de novo.');
  async function pedir(corpoDoPedido, fazer) {
    try { return await pegar(fazer ? '/api/extras/fazer' : '/api/extras', corpoDoPedido, 35000); }
    catch (e) { if (e instanceof Fora) throw e; return { ok: false, erro: fazer ? naoFalou(e) : 'Não consegui falar com o PC.' }; }
  }
  const leu = () => { try { return !!localStorage.getItem('leu-termos-extras'); } catch { return false; } };
  function comTermo(f) {
    if (!comTermos || leu()) return f();
    depois = f; dizer(''); pe('');
    corpo.innerHTML = '<div class="tm-termos"><h3>Antes da primeira vez</h3><p>Quando você confirma, o PokeDeck manda ao jogo o pedido que você escolheu, uma vez só. É o mesmo pedido que o botão do jogo faz.</p><p>O Pokehunt pode ter regras sobre programas que agem no lugar do jogador. Leia os termos do jogo antes: usar isso é por sua conta.</p><button class="btn" data-acao="entendi">Entendi, continuar</button><button class="btn fraco" data-acao="reler">Agora não</button></div>';
    rola.scrollTop = 0;
  }

  // ---------- O que aparece na tela Agora ----------
  const quantos = (x) => (x ? x.premios : 0);
  function faixa(lista) {
    const n = lista.reduce((s, a) => s + quantos(a.extras), 0), com = lista.filter((a) => quantos(a.extras)).map((a) => a.nome);
    if (!lista.some((a) => a.extras)) return '';
    return `<button class="ex-faixa${n ? ' tem' : ''}" data-premios aria-haspopup="dialog">${px(`${JOGO}/pokemon/ui/chest-closed.png`)}<span class="cresce"><b>${n ? `${plural(n, 'prêmio esperando', 'prêmios esperando')}` : 'Prêmios'}</b><small>${n ? esc(com.join(', ')) : 'Nada esperando agora'}</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`;
  }
  const estadoPC = (p) => (p.auto && p.n < p.max ? '' : p.n >= p.max ? 'cheio' : p.max - p.n <= 20 ? 'quase' : '');
  function atalhos(a) {
    const x = a.extras;
    if (!x) return '';
    const p = x.pc, e = p && estadoPC(p), g = x.ginasio;
    return `<button data-extra="box" data-conta="${esc(a.id)}" class="${e || ''}" style="--c:#a06bff" aria-haspopup="dialog"><span class="fig">${px(item('pokemon_box_link'))}</span><b>PC do jogo</b><small>${p ? (e === 'cheio' ? 'Lotado' : e === 'quase' ? `Só ${plural(p.max - p.n, 'vaga', 'vagas')}` : `${n0(p.n)} de ${n0(p.max)}`) : 'Abrir'}</small>${p ? `<span class="ex-barra"><i style="width:${Math.min(100, (p.n / p.max) * 100)}%"></i></span>` : ''}</button>
      <button data-extra="arvore" data-conta="${esc(a.id)}" class="${x.arvore ? 'brilha' : ''}" style="--c:#8fce3f" aria-haspopup="dialog"><span class="fig">${px(`${JOGO}/pokemon/arvore/ovo.png`)}</span><b>Árvore</b><small>${x.arvore ? plural(x.arvore, 'ponto', 'pontos') : 'Sem ponto'}</small></button>
      <button data-extra="ginasios" data-conta="${esc(a.id)}" class="${g && g.chance >= LIDER ? 'brilha' : ''}" style="--c:#ffb02e" aria-haspopup="dialog"><span class="fig">${px(`${JOGO}/ui/tipo/${encodeURIComponent(g ? g.tipo : 'normal')}.png`, 'tipo')}</span><b>Ginásio</b><small>${g ? (g.chance == null ? `${esc(g.lider)}, nv ${g.rec}` : `${pct(g.chance)} de chance`) : x.fim ? 'Todos vencidos' : 'Abrir'}</small></button>`;
  }
  const alerta = (a) => (a.extras && a.extras.pc && estadoPC(a.extras.pc) === 'cheio' ? '<p class="ex-alerta">O PC lotou. O time segue caçando, mas não captura mais.</p>' : '');

  // ---------- 🎁 Prêmios de todas as contas ----------
  const PEDRAS = { fire: 'Pedra do Fogo', water: 'Pedra da Água', thunder: 'Pedra do Trovão', leaf: 'Pedra da Folha', moon: 'Pedra da Lua' };
  const BOLAS = { free: 'Free Ball', poke: 'Poké Ball', great: 'Great Ball', ultra: 'Ultra Ball', master: 'Master Ball' };
  function coisas(k) {
    if (!k) return [];
    const l = [];
    if (k.candy) l.push([`${JOGO}/pokemon/ui/rare-candy.png`, `×${n0(k.candy)}`, 'Doce Raro']);
    for (const b of ['master', 'ultra', 'great', 'poke', 'free']) if (k.bolas && k.bolas[b]) l.push([item(b === 'free' ? 'poke_ball' : `${b}_ball`), `×${n0(k.bolas[b])}`, BOLAS[b]]);
    if (k.gold) l.push([`${JOGO}/ui/ico-b/ui-moeda.png`, n0(k.gold), 'PokeGold']);
    if (k.xp) l.push([item('exp_share'), `+${n0(k.xp)}`, 'XP de treinador']);
    if (k.xpDias) l.push([item('lucky_egg'), '+30%', `XP por ${plural(k.xpDias, 'dia', 'dias')}`]);
    if (k.shinyDias) l.push([item('shiny_charm'), '+30%', `Shiny por ${plural(k.shinyDias, 'dia', 'dias')}`]);
    if (k.premiumDays) l.push(['', plural(k.premiumDays, 'dia', 'dias'), 'Premium']);
    for (const [p, n] of Object.entries(k.pedras || {})) l.push([Object.hasOwn(PEDRAS, p) ? item(`${p}_stone`) : '', `×${n0(n)}`, PEDRAS[p] || 'Pedra']);
    if (k.outros) l.push(['', '', plural(k.outros, 'outro item', 'outros itens')]);
    return l;
  }
  const saco = (k) => coisas(k).map(([src, n, nome]) => `<span class="ex-coisa">${src ? px(src) : ''}<b>${esc(n)}</b> ${esc(nome)}</span>`).join('');
  function linhasDe(a) {
    const e = a.extras && a.extras.espera, l = [];
    if (!e) return null;
    if (e.presente) l.push({ qual: 'presente', src: `${JOGO}/pokemon/gba/trainers/professor_oak.png`, nome: 'Presente do dia', texto: 'Do Prof. Carvalho' });
    if (e.nivel && e.nivel.pronto) l.push({ qual: 'nivel', id: e.nivel.nivel, src: item('rare_candy'), nome: `Prêmio do nível ${e.nivel.nivel}`, texto: e.nivel.esperando > 1 ? `Mais ${e.nivel.esperando - 1} depois deste` : '', kit: e.nivel.kit });
    if (e.baus) l.push({ qual: 'baus', src: `${JOGO}/pokemon/ui/chest-closed.png`, nome: plural(e.baus, 'baú', 'baús'), texto: e.baus > 1 ? 'O jogo abre todos juntos' : 'O que tem dentro só aparece ao abrir', botao: 'Abrir' });
    for (const c of e.cartas) l.push({ qual: 'carta', id: c.id, src: item('letter'), nome: c.titulo, texto: c.de, kit: c.kit });
    return l;
  }
  let abertos = new Map(); // o que já saiu nesta visita: fica na tela até fechar
  function telaPremios() {
    const todas = [...skins.values()];
    corpo.innerHTML = todas.map((a) => {
      const l = linhasDe(a), saiu = abertos.get(a.id) || [];
      return `<h3>${esc(a.nome)}</h3>${saiu.map((s) => `<div class="ex-premio saiu">${px(s.baus ? `${JOGO}/pokemon/ui/chest-open.png` : s.src, 'grande')}<span class="cresce"><b>${esc(s.nome)}</b><span class="ex-saco">${saco(s.kit) || '<small>Já está na sua conta</small>'}</span></span><em>✓ Pego</em></div>`).join('')}${!l ? '<p class="tm-nota">Essa conta está fora do jogo ou ainda não foi lida.</p>' : l.map((p, i) => `<div class="ex-premio" style="--n:${i}">${px(p.src, 'grande')}<span class="cresce"><b>${esc(p.nome)}</b>${p.texto ? `<small>${esc(p.texto)}</small>` : ''}<span class="ex-saco">${saco(p.kit)}</span></span>${podeTrocar ? `<button class="btn" data-premio="${esc(p.qual)}" data-id="${p.id ?? ''}" data-conta="${esc(a.id)}">${p.botao || 'Pegar'}</button>` : ''}</div>`).join('') || (saiu.length ? '' : '<p class="tm-nota">Nada esperando agora.</p>')}`;
    }).join('') + (podeTrocar ? '' : '<p class="tm-nota">Pegar pelo celular está desligado em Ajustes, no PC.</p>');
  }
  let armado = 0;
  async function tocarPremio(b) {
    if (!b.classList.contains('certeza')) { // o primeiro toque só pergunta
      for (const x of corpo.querySelectorAll('.certeza')) { x.classList.remove('certeza'); x.textContent = x.dataset.antes; }
      b.dataset.antes = b.textContent; b.textContent = 'Confirmar'; b.classList.add('certeza');
      clearTimeout(armado); armado = setTimeout(() => { if (b.isConnected && b.classList.contains('certeza')) { b.classList.remove('certeza'); b.textContent = b.dataset.antes; } }, 5000);
      return;
    }
    clearTimeout(armado);
    const minha = ++vez, id = b.dataset.conta, qual = b.dataset.premio, a = skins.get(id), p = (linhasDe(a) || []).find((x) => x.qual === qual && String(x.id ?? '') === b.dataset.id);
    for (const x of corpo.querySelectorAll('[data-premio]')) x.disabled = true;
    b.textContent = qual === 'baus' ? 'Abrindo' : 'Pegando'; dizer('');
    const r = await pedir({ conta: id, op: 'pegar', qual, ...(b.dataset.id ? { id: Number(b.dataset.id) } : {}) }, true);
    if (r.ok && p) abertos.set(id, [{ ...p, baus: qual === 'baus', kit: r.kit }, ...(abertos.get(id) || [])]);
    const novo = await pedir({ conta: id, op: 'resumo' });
    if (novo.ok && skins.get(id)) skins.get(id).extras = novo;
    if (minha !== vez) return;
    telaPremios();
    if (!r.ok) dizer(r.erro, true);
    else { const el = corpo.querySelector('.saiu'); if (el) el.classList.add('agora'); }
    setTimeout(() => atualizar(true), 300);
  }

  // ---------- 📦 PC do jogo ----------
  const TRAVAS = { shiny: 'shiny', skin: 'com skin', s: 'Tier S', starter: 'seu inicial', refined: 'refinados', fused: 'fundidos', legend: 'lendários', best: 'o melhor da espécie', above: 'tier alto', locked: 'travados por você no jogo', fav: 'favoritos' };
  const TIERS = ['D', 'C', 'B', 'A'], chaveDe = (m) => `${m.sp}|${m.tier}`;
  let marcados = new Set(), aberto = '', filtro = 'D';
  const deCuidado = (m) => m.melhor || !!m.n; // melhor que o do time, ou com apelido: só vai se você marcar um por um
  const soma = (l) => l.reduce((s, m) => s + m.ouro, 0);
  const escolhidos = () => d.lista.filter((m) => marcados.has(m.u));
  function telaBox() {
    const vaga = d.max - d.n, e = estadoPC(d), livres = d.lista.filter((m) => !m.trava), presos = {};
    for (const m of d.lista) if (m.trava) presos[m.trava] = (presos[m.trava] || 0) + 1;
    if (!livres.some((m) => m.tier === filtro)) filtro = (TIERS.find((t) => livres.some((m) => m.tier === t))) || 'D';
    corpo.innerHTML = `<div class="ex-pc ${e}"><div><b>${n0(d.n)}</b><small> de ${n0(d.max)} no PC</small></div><span class="ex-barra"><i style="width:${Math.min(100, (d.n / d.max) * 100)}%"></i></span><p>${e === 'cheio' ? 'Lotado. O time segue caçando, mas não captura mais.' : `${plural(Math.max(0, vaga), 'vaga livre', 'vagas livres')}. Com o PC cheio, o time caça mas não captura.`}${d.auto ? ' O envio automático do jogo está ligado.' : ''}</p></div>
      <h3>Mandar pro Prof. Carvalho</h3><p class="tm-nota">Ele paga em PokeGold e o pokémon não volta. ${livres.length ? 'Escolha por tier:' : ''}</p>
      ${livres.length ? `<div class="ex-abas" role="group" aria-label="Tier">${TIERS.map((t) => { const n = livres.filter((m) => m.tier === t).length; return n ? `<button data-tier="${t}" aria-pressed="${t === filtro}">${selo(t)}<small>${n0(n)}</small></button>` : ''; }).join('')}</div><div id="ex-tudo"></div><div id="ex-grupos"></div>` : '<p class="vazio">Ninguém do PC pode ir agora.</p>'}
      ${Object.keys(presos).length ? `<h3>Ficam no PC <small>o jogo protege e o PokeDeck também</small></h3><div class="ex-presos">${Object.entries(presos).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<span><b>${n0(n)}</b> ${esc(TRAVAS[k] || 'protegidos')}</span>`).join('')}</div>` : ''}`;
    grupos();
  }
  function grupos() {
    const alvo = $('#ex-grupos');
    if (alvo) {
      const l = d.lista.filter((m) => !m.trava && m.tier === filtro), por1 = new Map(), faceis = l.filter((m) => !deCuidado(m)), todos = faceis.length && faceis.every((m) => marcados.has(m.u));
      for (const m of l) por1.set(chaveDe(m), [...(por1.get(chaveDe(m)) || []), m]);
      por($('#ex-tudo'), faceis.length ? `<button class="btn fraco" data-tudo="${todos ? '' : '1'}">${todos ? 'Desmarcar' : 'Marcar'} ${faceis.length === l.length ? 'todos' : `${n0(faceis.length)}`} do Tier ${filtro}</button>` : '');
      por(alvo, [...por1].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([k, ms]) => {
        const n = ms.filter((m) => marcados.has(m.u)).length, um = ms.length === 1, m0 = ms[0];
        return `<div class="ex-grupo${n ? ' sim' : ''}"><button class="ex-marca" data-grupo="${esc(k)}" aria-pressed="${n === ms.length ? 'true' : n ? 'mixed' : 'false'}" aria-label="Marcar ${esc(d.nomes[m0.sp])}"><i></i></button>${mini(m0.sp)}<button class="ex-abre" data-abre="${esc(k)}" aria-expanded="${aberto === k}"><span class="cresce"><b>${um && m0.n ? esc(m0.n) : esc(d.nomes[m0.sp])}${um ? ` <small>Lv ${m0.lv}</small>` : ` × ${ms.length}`}</b><small>${n && n < ms.length ? `${n} marcados · ` : ''}${ms.some((m) => m.melhor) ? '<span class="alerta">melhor que o do time</span>' : `+${n0(soma(ms))} PokeGold`}</small></span>${um ? '' : `<svg viewBox="0 0 24 24"><path d="${aberto === k ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'}"/></svg>`}</button>
          ${aberto === k && !um ? `<div class="ex-uns">${[...ms].sort((a, b) => b.lv - a.lv).map((m) => `<button data-um="${m.u}" aria-pressed="${marcados.has(m.u)}"><i></i><span class="cresce">${m.n ? `${esc(m.n)} ` : ''}Lv ${m.lv}${m.iv != null ? ` <small>IV ${m.iv} de 186</small>` : ''}${m.melhor ? ' <small class="alerta">melhor que o do time</small>' : ''}</span><small>+${n0(m.ouro)}</small></button>`).join('')}</div>` : ''}</div>`;
      }).join(''));
    }
    const s = escolhidos();
    pe(s.length ? (d.pode ? `<span>${plural(s.length, 'marcado', 'marcados')}<small>+${n0(soma(s) + d.bolsa)} PokeGold</small></span><button class="btn fraco" data-acao="limpar">Limpar</button><button class="btn" data-acao="revisar">Revisar</button>` : '<span>O envio pelo celular está desligado em Ajustes, no PC.</span>') : '');
  }
  function confirmarEnvio() {
    const s = escolhidos(), esp = new Map(), bons = s.filter((m) => m.tier === 'A' || m.tier === 'B').length, cuidado = s.filter(deCuidado).length, ganho = soma(s) + d.bolsa;
    for (const m of s) esp.set(m.sp, (esp.get(m.sp) || 0) + 1);
    dizer('');
    corpo.innerHTML = `<h2 class="tm-pergunta">Mandar ${plural(s.length, 'pokémon', 'pokémon')} de ${esc(contaDe(conta).nome)} pro Prof. Carvalho?</h2>
      <div class="ex-envio">${[...esp].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([sp, n], i) => `<span style="--n:${i}">${mini(sp)}<small>${n > 1 ? `×${n}` : ''}</small></span>`).join('')}${esp.size > 24 ? `<span><small>e mais ${plural(esp.size - 24, 'espécie', 'espécies')}</small></span>` : ''}</div>
      <div class="ex-ganho">${px(`${JOGO}/ui/ico-b/ui-moeda.png`)}<b>+${n0(ganho)}</b><small>PokeGold${d.bolsa ? `, já com ${n0(d.bolsa)} do primeiro envio` : ''}</small></div>
      <p class="tm-aviso">Eles não voltam. Depois de confirmar, não dá pra desfazer.</p>
      ${bons ? `<p class="tm-aviso">Tem ${plural(bons, 'pokémon', 'pokémon')} de Tier A ou B no meio.</p>` : ''}${cuidado ? `<p class="tm-aviso">Tem ${plural(cuidado, 'pokémon', 'pokémon')} com apelido ou melhor que o do seu time.</p>` : ''}
      <p class="tm-nota">O PC fica com ${n0(d.n - s.length)} de ${n0(d.max)}.</p>`;
    pe('<button class="btn fraco" data-acao="voltar">Voltar</button><button class="btn" data-acao="sim">Mandar</button>');
    const uids = s.map((m) => m.u);
    depois = async () => {
      const minha = ++vez;
      esperar(`Mandando ${plural(uids.length, 'pokémon', 'pokémon')}...`);
      const r = await pedir({ conta, op: 'enviar', uids }, true);
      if (minha !== vez) return;
      marcados = new Set();
      setTimeout(() => atualizar(true), 1500);
      if (!r.ok) { corpo.innerHTML = '<button class="btn fraco" data-acao="reler">Ver o PC de agora</button>'; return dizer(r.erro, true); }
      corpo.innerHTML = `<div class="tm-festa ex-festa" style="--c:#e8a700"><i class="tm-raios"></i>${px(`${JOGO}/pokemon/gba/trainers/professor_oak.png`)}${papel()}</div><h2 class="tm-pergunta">+${n0(r.ouro)} PokeGold</h2><p class="tm-nota centro">${plural(r.foram, 'pokémon foi', 'pokémon foram')} pro Prof. Carvalho.${r.max ? ` O PC está com ${n0(r.n)} de ${n0(r.max)}.` : ''}</p>`;
      pe('<button class="btn" data-acao="reler">Ver o PC</button>'); rola.scrollTop = 0;
    };
    rola.scrollTop = 0;
  }

  // ---------- 🌳 Árvore do Treinador ----------
  const RAMOS = { cacada: ['Caçada', '#f0473c'], ouro: ['Ouro', '#e8a700'], equipe: ['Equipe', '#e5488f'], dex: ['Pokédex', '#8b5cf6'] };
  const EFEITOS = {
    dano: ['Dano', (x) => `+${dec(x * 100)}% de dano na caçada`], xp: ['XP', (x) => `+${dec(x * 100)}% de XP pra você e pro time`], crit: ['Crítico', (x) => `+${dec(x * 100)}% de chance de crítico na caçada`],
    bolas: ['Poké Balls', (x) => `−${dec(x * 100)}% no preço das bolas`], banco: ['Exp. Share', (x) => `+${dec(x * 100)}% de XP pro time fora de campo`], cura: ['Cura', (x) => `+${dec((x / 0.04) * 100)}% de cura fora de luta`],
    pocoes: ['Poções', (x) => `−${dec(x / 1000)} s de espera entre poções`], revive: ['Revive', (x) => `−${dec(x / 1000)} s de espera do Revive`], aviso: ['Espécie nova', (x) => `+${dec(x)} PokeGold por espécie nova`],
  };
  const FIGURA = { dano2: 'certeiro', cura2: 'espirito', xp3: 'professor' };
  const RAIO = [0, 17, 27, 36.5, 43.5], GIRO = [0, 0, 14, 27, 0]; // onde fica cada anel: % do quadro e graus pro lado
  let no = '';
  const nomeNo = (x) => `${(EFEITOS[x.ef] || ['Melhoria'])[0]}${/3$/.test(x.id) ? ' III' : /2$/.test(x.id) ? ' II' : ''}`;
  const efeito = (x, n) => (EFEITOS[x.ef] ? EFEITOS[x.ef][1](x.passo * n) : `nível ${n}`);
  const figuraNo = (x) => `${JOGO}/pokemon/arvore/${encodeURIComponent(FIGURA[x.id] || x.ef)}.png`;
  function lugares() {
    const ramos = Object.keys(RAMOS).filter((r) => d.nos.some((x) => x.ramo === r)), pos = {};
    for (const x of d.nos) {
      const g = ((-90 + (ramos.indexOf(x.ramo) * 360) / ramos.length + x.lado * (GIRO[x.anel] || 0)) * Math.PI) / 180, r = RAIO[x.anel] || 43;
      pos[x.id] = [50 + r * Math.cos(g), 50 + r * Math.sin(g)];
    }
    return pos;
  }
  function telaArvore(subiu) {
    const pos = lugares(), por1 = new Map(d.nos.map((x) => [x.id, x]));
    if (!por1.has(no)) no = (d.nos.find((x) => x.pode) || d.nos[0]).id;
    const x = por1.get(no), cor = (y) => (RAMOS[y.ramo] || ['', '#5fb4ff'])[1], fim = x.tem >= x.niveis;
    corpo.innerHTML = `<div class="ex-arvore"><svg viewBox="0 0 100 100" aria-hidden="true">${d.nos.map((y) => (y.pede.length ? y.pede : [null]).map((p) => { const [a, b] = p ? pos[p] : [50, 50], [c, e] = pos[y.id], ok = p ? por1.get(p).tem >= por1.get(p).niveis : true; return `<path d="M${a} ${b}L${c} ${e}" class="${y.tem ? 'cheio' : ok ? 'aberto' : ''}" style="--c:${cor(y)}"/>`; }).join('')).join('')}</svg>
      <span class="ex-centro${d.livres ? ' tem' : ''}"><b>${n0(d.livres)}</b><small>${d.livres === 1 ? 'livre' : 'livres'}</small></span>
      ${d.nos.map((y) => `<button class="ex-no${y.id === no ? ' sel' : ''}${y.pode ? ' pode' : ''}${y.tem ? ' tem' : y.motivo === 'fechado' ? ' fechado' : ''}${subiu === y.id ? ' subiu' : ''}" data-no="${esc(y.id)}" aria-pressed="${y.id === no}" aria-label="${esc(nomeNo(y))}, ${y.tem} de ${y.niveis}" style="left:${pos[y.id][0]}%;top:${pos[y.id][1]}%;--c:${cor(y)};--p:${(y.tem / y.niveis) * 100}%">${px(figuraNo(y))}${y.tem ? `<em>${y.tem >= y.niveis ? '✓' : y.tem}</em>` : ''}</button>`).join('')}</div>
      <p class="ex-legenda">${Object.entries(RAMOS).filter(([k]) => d.nos.some((y) => y.ramo === k)).map(([, [n, c]]) => `<span style="--c:${c}">${n}</span>`).join('')}</p>
      ${d.livres ? `<p class="ex-resta">${plural(d.livres, 'ponto livre', 'pontos livres')} pra gastar</p>` : ''}<div class="ex-ficha" style="--c:${cor(x)}">${px(figuraNo(x), 'grande')}<div class="cresce"><b>${esc(nomeNo(x))} <small>${x.tem} de ${x.niveis}</small></b><span class="ex-pontos">${Array.from({ length: x.niveis }, (_, i) => `<i class="${i < x.tem ? 'on' : ''}"></i>`).join('')}</span></div>
        <p>Agora: <b>${x.tem ? efeito(x, x.tem) : 'nada ainda'}</b></p>${fim ? '' : `<p>Com mais ${x.custo === 1 ? '1 ponto' : `${x.custo} pontos`}: <b class="sobe">${efeito(x, x.tem + 1)}</b></p>`}
        ${x.motivo === 'fechado' ? `<p class="ex-falta">Primeiro complete ${x.pede.map((p) => esc(nomeNo(por1.get(p)))).join(' e ')}.</p>` : x.motivo === 'pontos' ? '<p class="ex-falta">Você ganha 1 ponto a cada nível de treinador.</p>' : x.ouro ? '<p class="ex-falta">O jogo está cobrando PokeGold por este. Gaste no PC.</p>' : ''}</div>
      <p class="tm-nota">Ponto gasto só volta zerando a Árvore no jogo, e isso custa PokeGold.</p>`;
    pe(x.pode && !x.ouro ? (d.pode ? `<span>${esc(nomeNo(x))}<small>vai pra ${x.tem + 1} de ${x.niveis}</small></span><button class="btn" data-acao="ponto">Gastar ${plural(x.custo, 'ponto', 'pontos')}</button>` : '<span>Gastar pelo celular está desligado em Ajustes, no PC.</span>') : '');
  }
  async function gastar() {
    const x = d.nos.find((y) => y.id === no), minha = ++vez, b = $('#ex-pe .btn');
    if (b) { b.disabled = true; b.textContent = 'Gastando'; }
    const r = await pedir({ conta, op: 'ponto', no, tem: x.tem }, true);
    if (minha !== vez) return;
    if (r.ok) { d = { ...d, ...r }; telaArvore(no); dizer(''); setTimeout(() => atualizar(true), 1500); } else { telaArvore(); dizer(r.erro, true); }
  }

  // ---------- 🏅 Ginásios ----------
  const INSIGNIAS = ['boulder', 'cascade', 'thunder', 'rainbow', 'soul', 'marsh', 'volcano', 'earth'];
  const insignia = (g) => { const k = String(g.insignia).split(' ')[0].toLowerCase(); return INSIGNIAS.includes(k) ? `${JOGO}/pokemon/gba/badges/${k}.png` : ''; };
  const tipoIcone = (t) => (d.tipos[t] ? `<img src="${JOGO}/ui/tipo/${esc(d.tipos[t].jogo)}.png" alt="${esc(d.tipos[t].nome)}">` : '');
  const situacao = (c) => (c == null ? ['', 'Não consegui calcular'] : c >= LIDER ? ['ok', 'Seu time está pronto'] : c >= 0.5 ? ['warn', 'Dá pra ganhar, mas é arriscado'] : ['bad', 'Ainda não dá']);
  function telaGinasios() {
    const g = d.proximo && d.todos.find((x) => x.id === d.proximo.id), feitos = d.todos.filter((x) => x.tem).length;
    const trilha = `<div class="ex-insignias">${d.todos.map((x) => `<span class="${x.tem ? 'tem' : g && x.id === g.id ? 'agora' : ''}">${px(insignia(x))}<small>${esc(x.lider)}</small></span>`).join('')}</div>`;
    if (!g) { corpo.innerHTML = `<h2 class="tm-pergunta">Todos os ${d.todos.length} ginásios vencidos!</h2>${trilha}`; return pe(''); }
    const forte = d.proximo.time.reduce((a, b) => (b.lv >= a.lv ? b : a)), eu = d.time[0], [cor, texto] = situacao(d.chance), entram = d.time.filter((m) => m.entra);
    corpo.innerHTML = `${cena(eu ? { sp: eu.sp, shiny: eu.sh } : null, [forte.sp], 'gym', '', { mais: `<div class="nome"><b>${esc(g.lider)}</b><small>Ginásio de ${esc(g.cidade)}</small></div><span class="estado">${feitos + 1}º de ${d.todos.length}</span>` }).replace(/battle_bg\/\w+\.png/, 'battle_bg/gym.png')}
      <div class="ex-chance ${cor}"><span class="ex-anel" style="--p:${d.chance == null ? 0 : Math.round(d.chance * 100)}"><b>${d.chance == null ? '?' : pct(d.chance)}</b></span><div class="cresce"><b>${texto}</b><small>${d.nivel < g.rec ? `O jogo recomenda treinador nível ${g.rec}. Você está no ${Math.floor(d.nivel)}.` : 'Chance de vitória pela simulação do próprio jogo.'}</small>${d.taxa ? `<small>Cada desafio custa ${n0(d.taxa)} PokeGold${d.ouro != null ? `. Você tem ${n0(d.ouro)}` : ''}.</small>` : ''}</div></div>
      <h3>Time de ${esc(g.lider)}</h3><div class="ex-lutadores">${d.proximo.time.map((m) => lutador(m)).join('')}</div>
      <h3>Quem luta por você <small>${entram.length === 1 ? 'o 1º do time' : `os ${entram.length} primeiros do time`}</small></h3><div class="ex-lutadores">${entram.map((m) => lutador(m, true)).join('') || '<p class="tm-nota">O time está vazio.</p>'}</div>
      <h3>O que falta</h3><div id="ex-dicas"><p class="tm-nota"><i class="bola pequena"></i> Simulando trocas com o seu PC...</p></div>
      <button class="btn fraco" data-acao="time">Abrir Time e status</button>
      <h3>Insígnias <small>${feitos} de ${d.todos.length}</small></h3>${trilha}<p class="tm-nota">Aqui é só pra ver. O desafio é no jogo: com o piloto ligado, ele desafia sozinho quando a chance passa de 80%.</p>`;
    pe(''); dicas();
  }
  function lutador(m, meu) {
    const bom = meu && m.bate.some((x) => x > 1), mau = meu && m.leva.some((x) => x > 1);
    return `<div class="ex-lutador" style="--c:${(d.tipos[m.tipos[0]] || {}).cor || '#5fb4ff'}"><span class="tm-foto"><img src="${esc(animado(m.sp, m.sh))}" data-reserva="${esc(sprite(m.sp))}" data-alto="58" alt=""></span><b>${m.sh ? '✦ ' : ''}${esc(m.nome)}</b><small>Lv ${m.lv} ${m.tipos.map(tipoIcone).join('')}</small>${bom ? '<small class="sobe">▲ bate forte</small>' : ''}${mau ? '<small class="desce">▼ apanha forte</small>' : ''}</div>`;
  }
  async function dicas() {
    const minha = vez, r = await pedir({ conta, op: 'dicas' }), el = $('#ex-dicas');
    if (minha !== vez || !el || tela !== 'ginasios') return;
    if (!r.ok) { el.innerHTML = `<p class="tm-nota">${esc(r.erro)}</p>`; return; }
    const l = [];
    if (r.base >= LIDER && !r.trocas.length) l.push('<p class="ex-dica ok">Nada. Seu time já ganha quase sempre.</p>');
    if (r.nivel) l.push(`<p class="ex-dica"><b>Subir de nível</b>Se quem entra chegar no <b>nível ${r.nivel}</b>, a chance passa de 80%.${r.nivel > d.nivel ? ` Seu treinador também precisa chegar no ${r.nivel}, porque o pokémon luta no máximo no nível dele.` : ''}</p>`);
    for (const t of r.trocas) l.push(`<div class="ex-dica troca">${mini(t.entra.sp)}<span class="cresce"><b>${esc(t.entra.nome)} no lugar de ${esc(t.sai.nome)}</b><small>${t.noTime ? 'Já está no time, mas fora dos que entram' : `Está no PC, Lv ${t.entra.lv}`}</small></span><span class="ex-sobe">${pct(r.base)} → <b>${pct(t.chance)}</b></span></div>`);
    el.innerHTML = l.join('') || '<p class="ex-dica">Nenhuma troca sozinha resolve. O caminho é subir o nível do time e do treinador.</p>';
  }

  // ---------- Abrir e tocar ----------
  const TELAS = { box: ['caixa', 'PC de', 'Lendo o PC do jogo...', () => telaBox()], arvore: ['arvore', 'Árvore de', 'Lendo a Árvore do Treinador...', () => telaArvore()], ginasios: ['ginasios', 'Ginásios de', 'Lendo os ginásios...', () => telaGinasios()] };
  async function carregar() {
    const minha = ++vez;
    dizer(''); depois = null;
    if (tela === 'premios') { telaPremios(); return pe(''); }
    esperar(TELAS[tela][2]);
    const r = await pedir({ conta, op: TELAS[tela][0] }).catch(() => null);
    if (minha !== vez || !r) return;
    if (!r.ok) { corpo.innerHTML = '<button class="btn fraco" data-acao="reler">Tentar de novo</button>'; return dizer(r.erro, true); }
    d = r; TELAS[tela][3](); rola.scrollTop = 0;
  }
  function abrir(qual, id) {
    tela = qual; conta = id || null; d = null; marcados = new Set(); aberto = ''; filtro = 'D'; no = ''; abertos = new Map();
    $('#ex-titulo').textContent = qual === 'premios' ? 'Prêmios' : `${TELAS[qual][1]} ${contaDe(id).nome}`;
    if (!dlg.open) dlg.showModal();
    rola.scrollTop = 0; carregar();
  }
  const ACOES = {
    reler: carregar, limpar: () => { marcados = new Set(); grupos(); }, revisar: () => comTermo(confirmarEnvio), voltar: () => { depois = null; dizer(''); telaBox(); }, ponto: () => comTermo(() => { if (!$('.ex-arvore')) telaArvore(); gastar(); }),
    entendi: () => { try { localStorage.setItem('leu-termos-extras', '1'); } catch {} const f = depois; depois = null; comTermos = false; f(); },
    sim: () => { const f = depois; depois = null; if (f) f(); }, // sem o depois, um segundo toque não manda de novo
    time: () => { const id = conta; dlg.close(); Time.abrir(id); },
  };
  dlg.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (ev.target === dlg || (b && b.id === 'ex-fechar')) return dlg.close();
    if (!b) return;
    const x = b.dataset, alterna = (ms) => { const todos = ms.every((m) => marcados.has(m.u)); for (const m of ms) if (todos) marcados.delete(m.u); else marcados.add(m.u); grupos(); };
    if (x.acao) return ACOES[x.acao]();
    if (x.premio) { if (comTermos && !leu()) return comTermo(telaPremios); return tocarPremio(b); }
    if (x.tier) { filtro = x.tier; aberto = ''; for (const y of corpo.querySelectorAll('[data-tier]')) y.setAttribute('aria-pressed', y.dataset.tier === filtro); return grupos(); }
    if (x.tudo !== undefined) { for (const m of d.lista) if (!m.trava && m.tier === filtro && !deCuidado(m)) if (x.tudo) marcados.add(m.u); else marcados.delete(m.u); return grupos(); }
    if (x.grupo) return alterna(d.lista.filter((m) => !m.trava && chaveDe(m) === x.grupo));
    if (x.abre) { const ms = d.lista.filter((m) => !m.trava && chaveDe(m) === x.abre); if (ms.length === 1) return alterna(ms); aberto = aberto === x.abre ? '' : x.abre; return grupos(); }
    if (x.um) return alterna(d.lista.filter((m) => m.u === Number(x.um)));
    if (x.no) { no = x.no; dizer(''); telaArvore(); }
  });
  dlg.addEventListener('close', () => { vez++; depois = null; });
  return { abrir, faixa, atalhos, alerta };
})();
