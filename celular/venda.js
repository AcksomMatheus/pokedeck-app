// 💰 Venda automática pro Prof. Carvalho e ✨ evolução. As regras e as contas são as do próprio jogo, lidas na página dele.
// Nada muda lá até você confirmar. Vender e evoluir não têm volta, e a tela diz isso antes. Usa as funções do app.js.
window.Venda = (() => {
  const dlg = $('#venda'), corpo = $('#vd-corpo'), rola = $('#vd-rola');
  let tela = 'venda', conta = null, d = null, vez = 0, depois = null, recebido = 0;
  const item = (nome) => `${JOGO}/pokemon/gba/items/${nome}.png`, icone = (nome) => `${JOGO}/ui/ico-b/${nome}.png`;
  const px = (src, cls = '') => `<img class="px ${cls}" src="${esc(src)}" alt="" loading="lazy">`;
  const selo = (t) => (t ? `<span class="tier ${esc(t)}">${esc(t)}</span>` : '');
  function dizer(t, erro) { const el = $('#vd-msg'); el.textContent = t || ''; el.classList.toggle('erro', !!erro); }
  function pe(html) { const el = $('#vd-pe'); el.hidden = !html; if (el._html !== html) { el._html = html; el.innerHTML = html || ''; } }
  function esperar(txt) { corpo.innerHTML = `<div class="tm-espera"><i class="bola"></i>${esc(txt)}</div>`; pe(''); }
  const papel = () => `<span aria-hidden="true">${Array.from({ length: 26 }, (_, i) => `<i style="--x:${(i * 41) % 100}%;--d:${(i % 9) * 0.12}s;background:hsl(${i * 47} 95% 65%)"></i>`).join('')}</span>`;
  const naoFalou = (e) => (e.name === 'TimeoutError' ? 'O PC demorou pra responder. Confira no jogo antes de tentar de novo.' : e.message === '403' ? 'Mudar coisas pelo celular está desligado em Ajustes, no PC.' : 'Não consegui falar com o PC. Confira no jogo antes de tentar de novo.');
  async function pedir(c, fazer) {
    try { return await pegar(fazer ? '/api/venda/fazer' : '/api/venda', { conta, ...c }, fazer ? 45000 : 35000); }
    catch (e) { if (e instanceof Fora) throw e; return { ok: false, erro: fazer ? naoFalou(e) : 'Não consegui falar com o PC.' }; }
  }
  // O termo é o mesmo dos prêmios e do PC: quem já leu lá não lê de novo.
  const leu = () => { try { return !!localStorage.getItem('leu-termos-extras'); } catch { return false; } };
  function comTermo(f) {
    if (!comTermos || leu()) return f();
    depois = f; dizer(''); pe('');
    corpo.innerHTML = '<div class="tm-termos"><h3>Antes da primeira vez</h3><p>Quando você confirma, o PokeDeck manda ao jogo o pedido que você escolheu, uma vez só. É o mesmo pedido que o botão do jogo faz.</p><p>O Pokehunt pode ter regras sobre programas que agem no lugar do jogador. Leia os termos do jogo antes: usar isso é por sua conta.</p><button class="btn" data-acao="entendi">Entendi</button><button class="btn fraco" data-acao="reler">Voltar</button></div>';
    rola.scrollTop = 0;
  }
  const DESLIGADO = '<span>Mudar pelo celular está desligado em Ajustes, no PC.</span>';
  const minutos = (ms) => { const m = Math.max(1, Math.ceil(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };

  // ---------- Os botões da conta ----------
  function atalhos(a) {
    const x = a.venda, v = x && x.venda, e = x && x.evoluir, id = esc(a.id);
    const quando = v && (v.ligada ? (v.ate > Date.now() ? `Em ${minutos(v.ate - Date.now())}` : v.n ? `${n0(v.n)} pra vender` : 'Ligada') : 'Desligada');
    return `${v ? `<button data-venda="venda" data-conta="${id}" class="${v.ligada && v.n && !v.ate ? 'brilha' : ''}" style="--c:#e8a700" aria-haspopup="dialog"><span class="fig">${px(icone('ui-moeda'))}</span><b>Venda</b><small>${quando}</small></button>` : ''}
      ${e ? `<button data-venda="evoluir" data-conta="${id}" class="${e.n ? 'brilha' : ''}" style="--c:#ff7ac8" aria-haspopup="dialog"><span class="fig">${e.sp ? mini(e.sp) : px(item('moon_stone'))}</span><b>Evoluir</b><small>${e.n ? plural(e.n, 'pronto', 'prontos') : 'Ninguém pronto'}</small></button>` : ''}`;
  }

  // ---------- 💰 Venda automática ----------
  const TIERS = ['D', 'C', 'B', 'A'], ORDEM = { D: 0, C: 1, B: 2, A: 3 };
  const FICA = { best: ['Melhor da espécie', icone('ui-stats')], team: ['Tier maior que o do time', icone('team')], fuse: ['Cópias pra fusão', item('dna_splicers')] };
  let regra = null, aberta = '', todas = false;
  const copia = (r) => ({ ...r, sp: { ...r.sp }, nao: [...r.nao], fica: [...r.fica] });
  const chave = (r) => JSON.stringify([r.tudo, Object.entries(r.sp).sort(([a], [b]) => (a < b ? -1 : 1)), [...r.nao].sort(), [...r.fica].sort(), r.pc]);
  const mudou = () => chave(regra) !== chave(d.regra), ligada = (r) => r.tudo !== 'off' || Object.keys(r.sp).length > 0;
  // Até que tier essa espécie vai: a regra própria manda, depois o "nunca", depois a geral.
  const ate = (r, sp) => r.sp[sp] || (r.tudo === 'off' || r.nao.includes(sp) ? '' : r.tudo);
  const vai = (r, g) => { const t = ate(r, g.sp); return !!t && ORDEM[g.t] <= ORDEM[t] && !g.fica.some((x) => r.fica.includes(x)); };
  function conta1(r, sp) { const l = d.grupos.filter((g) => (!sp || g.sp === sp) && vai(r, g)), n = l.reduce((s, g) => s + g.n, 0); return { n, ouro: l.reduce((s, g) => s + g.ouro, 0) + (n && !sp ? d.bolsa : 0) }; }
  const falta = () => (d.falta ? Math.max(0, d.falta - (Date.now() - recebido)) : 0);
  const tempo = (ms) => { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), z = (n) => String(n).padStart(2, '0'); return h ? `${h}:${z(Math.floor((s % 3600) / 60))}:${z(s % 60)}` : `${Math.floor(s / 60)}:${z(s % 60)}`; };
  const cada = () => (d.ritmo ? `Vende a cada ${d.ritmo === 3600000 ? '1 hora' : minutos(d.ritmo)}${d.premium ? ', com seu Premium' : ''}.` : '');
  function relogio() {
    const on = ligada(d.regra), f = falta(), anda = on && f > 0 && !d.parada;
    const [t, s] = !on ? ['Desligada', 'Nada é vendido sozinho.'] : anda ? [`<span id="vd-tempo">${tempo(f)}</span>`, `até a próxima venda. ${cada()}`] : d.parada && f > 0 ? ['Pausada', 'O time está fora da caçada.'] : ['Ligada', 'O relógio começa quando você vender agora.'];
    return `<div class="vd-topo ${on ? 'on' : ''}"><span class="vd-anel" id="vd-anel" style="--p:${anda && d.ritmo ? Math.min(100, (f / d.ritmo) * 100) : 0}">${px(icone('ui-moeda'))}</span><div class="cresce"><small>Venda automática</small><b>${t}</b><p>${s}</p></div></div>`;
  }
  const chips = (nome, valor, op0, attr = '') => `<div class="vd-tiers" role="group" aria-label="${esc(nome)}">${op0}${TIERS.map((t) => `<button data-${attr} data-valor="${t}" aria-pressed="${valor === t}" class="${valor && valor !== 'off' && ORDEM[t] < ORDEM[valor] ? 'junto' : ''}">${selo(t)}</button>`).join('')}</div>`;
  const zero = (attr, valor, on, txt) => `<button data-${attr} data-valor="${valor}" aria-pressed="${on}" class="nao">${txt}</button>`;
  function frase(t) { return t === 'off' ? 'Nenhum vai, só os que você escolher por espécie.' : t === 'D' ? 'Só os de Tier D vão.' : `Vão do Tier D até o ${t}.`; }
  function telaVenda() {
    corpo.innerHTML = '<div id="vd-relogio"></div><div id="vd-agora"></div><h3>Vender até qual Tier</h3><div id="vd-geral"></div><h3>O que sempre fica no PC</h3><div id="vd-fica"></div><h3>Regra por espécie</h3><div id="vd-especies"></div><h3>Quando o PC lotar</h3><div id="vd-lotar"></div>';
    pintar();
  }
  function pintar() {
    if (!$('#vd-geral')) return;
    const m = mudou(), r = regra, c = conta1(r);
    por($('#vd-relogio'), relogio());
    const sps = new Map(); for (const g of d.grupos) if (vai(r, g)) sps.set(g.sp, (sps.get(g.sp) || 0) + g.n);
    const l = [...sps].sort((a, b) => b[1] - a[1]);
    por($('#vd-agora'), `<div class="vd-agora"><div class="vd-soma"><span><b>${n0(c.n)}</b><small>${m ? 'sairiam com a regra nova' : ligada(r) ? 'sairiam agora' : 'sairiam agora, está desligada'}</small></span><span class="ouro">${px(icone('ui-moeda'))}<b>+${n0(c.ouro)}</b><small>PokeGold</small></span></div>${l.length ? `<div class="vd-fila">${l.slice(0, 12).map(([sp, n]) => `<span>${mini(sp)}<small>${n > 1 ? `×${n0(n)}` : ''}</small></span>`).join('')}${l.length > 12 ? `<span class="mais">+${l.length - 12}</span>` : ''}</div>` : ''}${!m && c.n && ligada(r) && d.pode ? `<button class="btn vd-ja" data-acao="vender">Vender ${n0(c.n)} agora</button>` : ''}</div>`);
    por($('#vd-geral'), `${chips('Vender até qual Tier', r.tudo, zero('geral', 'off', r.tudo === 'off', 'Não'), 'geral')}<p class="tm-nota">${frase(r.tudo)} Tier S nunca vai.</p>`);
    por($('#vd-fica'), `<div class="vd-ficam">${Object.entries(FICA).map(([k, [n, src]]) => `<button data-fica="${k}" aria-pressed="${r.fica.includes(k)}">${px(src)}<span>${n}</span></button>`).join('')}</div><p class="vd-cofre">${px(item('master_ball'))}<span>Time, favoritos, shinys, skins, refinados e fundidos ficam sempre.</span></p>`);
    const comRegra = (sp) => !!r.sp[sp] || r.nao.includes(sp), quantos = (sp) => d.grupos.filter((g) => g.sp === sp).reduce((s, g) => s + g.n, 0);
    const esp = [...new Set([...Object.keys(r.sp), ...r.nao, ...Object.keys(d.regra.sp), ...d.regra.nao, ...d.tem])].map((sp) => [sp, quantos(sp)]).sort((a, b) => comRegraAntes(b[0]) - comRegraAntes(a[0]) || b[1] - a[1] || d.nomes[a[0]].localeCompare(d.nomes[b[0]]));
    const mostra = todas ? esp : esp.slice(0, Math.max(6, esp.filter(([sp]) => comRegraAntes(sp) || comRegra(sp)).length));
    por($('#vd-especies'), mostra.length ? `${mostra.map(([sp]) => {
      const c1 = conta1(r, sp), t = r.sp[sp], nunca = !t && r.nao.includes(sp), ab = aberta === sp;
      const diz = t ? `Até o Tier ${t}` : nunca ? 'Nunca vende' : r.tudo === 'off' ? 'Não vende' : 'Segue a regra geral';
      return `<div class="vd-esp${t || nunca ? ' propria' : ''}${nunca ? ' nunca' : ''}"><button class="vd-linha" data-esp="${esc(sp)}" aria-expanded="${ab}">${mini(sp)}<span class="cresce"><b>${esc(d.nomes[sp])}</b><small>${diz}</small></span><em>${c1.n ? `${n0(c1.n)} ${c1.n === 1 ? 'vai' : 'vão'}` : ''}</em>${seta}</button>${ab ? `<div class="vd-abre">${chips(`Regra de ${d.nomes[sp]}`, t || (nunca || r.tudo === 'off' ? '' : r.tudo), `${r.tudo === 'off' ? '' : zero('regra', 'geral', !t && !nunca, 'Geral')}${zero('regra', 'nunca', r.tudo === 'off' ? !t : nunca, 'Nunca')}`, 'regra').replace(/(data-valor="[DCBA]" aria-pressed=")true/, t ? '$1true' : '$1false')}</div>` : ''}</div>`;
    }).join('')}${esp.length > mostra.length ? `<button class="btn fraco" data-acao="todas">Ver mais ${plural(esp.length - mostra.length, 'espécie', 'espécies')}</button>` : ''}` : '<p class="vazio">O PC está vazio.</p>');
    por($('#vd-lotar'), `${chips('Quando o PC lotar', r.pc, zero('pc', 'off', r.pc === 'off', 'Não'), 'pc')}<p class="tm-nota">${r.pc === 'off' ? 'Com o PC cheio, o time para de capturar e o jogo espera você.' : `Se lotar, o jogo manda sozinho os piores ${r.pc === 'D' ? 'de Tier D' : `até o Tier ${r.pc}`} pra abrir vaga. Quem tem apelido ou é favorito fica.`} É uma regra separada da venda por tempo.</p>`);
    pe(!d.pode ? DESLIGADO : m ? '<button class="btn fraco" data-acao="desfazer">Desfazer</button><button class="btn" data-acao="revisar">Revisar</button>' : ligada(r) ? '<button class="btn fraco vd-largo" data-acao="desligar">Desligar a venda</button>' : '');
  }
  // A ordem da lista segue a regra que já vale no jogo, pra linha não fugir do dedo enquanto você mexe.
  const comRegraAntes = (sp) => (d.regra.sp[sp] || d.regra.nao.includes(sp) ? 1 : 0);
  function diferencas() {
    const a = d.regra, b = regra, l = [], T = (t) => (t === 'off' ? '<i>não vende</i>' : `até ${selo(t)}`);
    const muda = (fig, nome, de, para) => l.push(`<div class="vd-muda">${fig}<span class="cresce"><b>${nome}</b><span class="de">${de}</span> <span class="para">${para}</span></span></div>`);
    if (a.tudo !== b.tudo) muda(px(icone('ui-caixa')), 'Regra geral', T(a.tudo), T(b.tudo));
    for (const k of Object.keys(FICA)) if (a.fica.includes(k) !== b.fica.includes(k)) muda(px(FICA[k][1]), FICA[k][0], a.fica.includes(k) ? 'fica no PC' : 'pode ir', b.fica.includes(k) ? 'fica no PC' : 'pode ir');
    const diz = (r, sp) => (r.sp[sp] ? T(r.sp[sp]) : r.nao.includes(sp) ? 'nunca vende' : 'segue a geral');
    for (const sp of new Set([...Object.keys(a.sp), ...a.nao, ...Object.keys(b.sp), ...b.nao])) if (diz(a, sp) !== diz(b, sp)) muda(mini(sp), esc(d.nomes[sp]), diz(a, sp), diz(b, sp));
    if (a.pc !== b.pc) muda(px(item('pokemon_box_link')), 'Quando o PC lotar', T(a.pc).replace('não vende', 'o jogo espera'), T(b.pc).replace('não vende', 'o jogo espera'));
    return l.join('');
  }
  const bons = (t) => (t.A || 0) + (t.B || 0);
  function saida(r, titulo) {
    const sps = Object.entries(r.sps).sort((a, b) => b[1] - a[1]);
    return `<div class="vd-sai"><div class="vd-soma"><span><b>${n0(r.n)}</b><small>${titulo}</small></span><span class="ouro">${px(icone('ui-moeda'))}<b>+${n0(r.ouro)}</b><small>PokeGold</small></span></div>${sps.length ? `<div class="vd-fila">${sps.slice(0, 18).map(([sp, n]) => `<span>${mini(sp)}<small>${n > 1 ? `×${n0(n)}` : ''}</small></span>`).join('')}${sps.length > 18 ? `<span class="mais">+${sps.length - 18}</span>` : ''}</div>` : ''}</div>
      ${bons(r.tiers) ? `<p class="tm-aviso">Tem ${n0(bons(r.tiers))} de Tier A ou B no meio.</p>` : ''}${r.apelido ? `<p class="tm-aviso">Tem ${n0(r.apelido)} com apelido. Apelido não protege da venda, favorito sim.</p>` : ''}`;
  }
  async function revisar() {
    const nova = copia(regra), antes = copia(d.regra), minha = ++vez, muda = diferencas();
    dizer(''); esperar('Fazendo as contas com a regra nova...');
    const r = await pedir({ op: 'prever', regra: nova });
    if (minha !== vez) return;
    if (!r.ok) { telaVenda(); return dizer(r.erro, true); }
    const quando = !r.n ? 'Ninguém do PC sairia agora. A regra vale pros próximos.' : r.falta && !r.parada ? `Eles saem sozinhos na próxima venda, em ${minutos(r.falta)}, se nada mudar.` : r.falta ? 'Eles saem quando o time voltar pra caçada e o relógio acabar.' : 'Eles não saem já. O relógio só começa quando você vender agora.';
    corpo.innerHTML = `<h2 class="tm-pergunta">${r.ligada ? 'Salvar essa regra de venda?' : 'Desligar a venda automática?'}</h2><div class="vd-mudas">${muda}</div>
      ${r.ligada ? `<h3>O efeito agora</h3>${saida(r, r.n === 1 ? 'sairia do PC' : 'sairiam do PC')}<p class="tm-nota">${quando}</p><p class="tm-aviso">A venda é pra sempre. O jogo passa a vender sozinho por essa regra, e quem sai não volta.</p>` : '<p class="tm-nota centro">O jogo para de vender sozinho por tempo. O que já saiu não volta.</p>'}`;
    if (nova.pc !== 'off' && nova.pc !== antes.pc) corpo.insertAdjacentHTML('beforeend', '<p class="tm-aviso">Quando o PC lotar, o jogo também manda pokémon sozinho, e esses não voltam.</p>');
    pe(`<button class="btn fraco" data-acao="voltar">Voltar</button><button class="btn" data-acao="sim">${r.ligada ? 'Salvar' : 'Desligar'}</button>`); rola.scrollTop = 0;
    depois = async () => {
      const m2 = ++vez;
      esperar('Salvando no jogo...');
      const s = await pedir({ op: 'salvar', regra: nova, antes }, true);
      if (m2 !== vez) return;
      await carregar(); setTimeout(() => atualizar(true), 1500);
      if (vez === m2 + 1) dizer(s.ok ? '✓ Regra salva no jogo.' : s.erro, !s.ok);
    };
  }
  async function venderAgora() {
    const antes = copia(d.regra), minha = ++vez;
    dizer(''); esperar('Conferindo quem vai...');
    const r = await pedir({ op: 'prever', regra: antes });
    if (minha !== vez) return;
    if (!r.ok || !r.n) { telaVenda(); return dizer(r.ok ? 'Ninguém do PC pode ir agora.' : r.erro, !r.ok); }
    corpo.innerHTML = `<h2 class="tm-pergunta">Vender ${plural(r.n, 'pokémon', 'pokémon')} de ${esc(contaDe(conta).nome)} agora?</h2>${saida(r, r.n === 1 ? 'vai pro Prof. Carvalho' : 'vão pro Prof. Carvalho')}
      <p class="tm-aviso">Eles não voltam. Depois de confirmar, não dá pra desfazer.</p><p class="tm-nota">O relógio recomeça daqui: a próxima venda automática é em ${r.ritmo ? minutos(r.ritmo) : 'até 1 hora'}.</p>`;
    pe('<button class="btn fraco" data-acao="voltar">Voltar</button><button class="btn" data-acao="sim">Vender</button>'); rola.scrollTop = 0;
    depois = async () => {
      const m2 = ++vez;
      esperar(`Vendendo ${plural(r.n, 'pokémon', 'pokémon')}...`);
      const v = await pedir({ op: 'vender', antes, n: r.n }, true);
      if (m2 !== vez) return;
      setTimeout(() => atualizar(true), 1500);
      if (!v.ok) { corpo.innerHTML = '<button class="btn fraco" data-acao="reler">Ver a venda de agora</button>'; return dizer(v.erro, true); }
      corpo.innerHTML = `<div class="tm-festa ex-festa" style="--c:#e8a700"><i class="tm-raios"></i>${px(`${JOGO}/pokemon/gba/trainers/professor_oak.png`)}${papel()}</div><h2 class="tm-pergunta">+${n0(v.ouro)} PokeGold</h2><p class="tm-nota centro">${plural(v.foram, 'pokémon foi', 'pokémon foram')} pro Prof. Carvalho.</p>`;
      pe('<button class="btn vd-largo" data-acao="reler">Pronto</button>'); rola.scrollTop = 0;
    };
  }
  function escolher(attr, valor, el) {
    const r = regra;
    if (attr === 'geral') { r.tudo = valor; if (valor === 'off') r.nao = []; }
    if (attr === 'pc') r.pc = valor;
    if (attr === 'fica') r.fica = r.fica.includes(valor) ? r.fica.filter((x) => x !== valor) : Object.keys(FICA).filter((x) => x === valor || r.fica.includes(x));
    if (attr === 'regra') {
      const sp = el.closest('.vd-esp').querySelector('[data-esp]').dataset.esp, cheia = (n) => n >= d.max && (dizer(`O jogo guarda no máximo ${d.max} espécies com regra própria.`, true), true);
      if (TIERS.includes(valor) ? !r.sp[sp] && cheia(Object.keys(r.sp).length) : valor === 'nunca' && r.tudo !== 'off' && !r.nao.includes(sp) && cheia(r.nao.length)) return;
      delete r.sp[sp]; r.nao = r.nao.filter((x) => x !== sp);
      if (TIERS.includes(valor)) r.sp[sp] = valor; else if (valor === 'nunca' && r.tudo !== 'off') r.nao.push(sp);
    }
    dizer(''); pintar();
  }
  setInterval(() => { // o relógio anda sozinho com a tela aberta
    const el = dlg.open && tela === 'venda' && d && $('#vd-tempo');
    if (!el || !corpo.contains(el)) return;
    const f = falta();
    if (f > 0) { el.textContent = tempo(f); $('#vd-anel').style.setProperty('--p', d.ritmo ? Math.min(100, (f / d.ritmo) * 100) : 0); } else if (!mudou()) { d.falta = 0; setTimeout(() => { if (dlg.open && tela === 'venda' && d && !depois && !mudou()) carregar(true); }, 4000); }
  }, 1000);

  // ---------- ✨ Evoluir ----------
  const PEDRAS = { fire: ['Pedra do Fogo', 'fire_stone'], water: ['Pedra da Água', 'water_stone'], thunder: ['Pedra do Trovão', 'thunder_stone'], leaf: ['Pedra da Folha', 'leaf_stone'], moon: ['Pedra da Lua', 'moon_stone'], token: ['Token Mágico', 'magic_token'] };
  const pedra = (p) => PEDRAS[p] || ['Item', 'moon_stone'];
  const QUAL = { S: 4, A: 3, B: 2, C: 1, D: 0 };
  let sel = null, grupo = '';
  const melhores = (l) => [...l].sort((a, b) => b.time - a.time || (QUAL[b.tier] ?? -1) - (QUAL[a.tier] ?? -1) || (b.iv || 0) - (a.iv || 0) || b.lv - a.lv);
  const porEspecie = (l) => { const m = new Map(); for (const x of l) m.set(x.sp, [...(m.get(x.sp) || []), x]); return [...m].map(([sp, v]) => [sp, melhores(v)]); };
  const custo = (x) => (x.item ? `<span class="vd-pede ${x.tem ? '' : 'falta'}">${px(item(pedra(x.item)[1]))}${x.tem ? `Você tem ${n0(x.tem)}` : pedra(x.item)[0]}</span>` : '');
  const formasDe = (l) => { const m = new Map(); for (const x of l) for (const y of x.para) if (!m.has(y.sp) || !y.motivo) m.set(y.sp, y); return [...m.values()]; };
  const quem = (m) => `${m.time ? '<em class="time">no time</em>' : ''}${m.sh ? '✦ ' : ''}${esc(m.n || d.nomes[m.sp])}`;
  const caminho = (sp, f, sh) => `<span class="vd-caminho"><img src="${esc(animado(sp, sh))}" data-reserva="${esc(sprite(sp))}" data-alto="54" alt="">${seta}${f.slice(0, 3).map((y) => `<img class="futuro" src="${esc(animado(y.sp, sh))}" data-reserva="${esc(sprite(y.sp))}" data-alto="58" alt="">`).join('')}</span>`;
  function telaEvoluir() {
    const g = porEspecie(d.prontos).sort((a, b) => b[1][0].time - a[1][0].time || (QUAL[b[1][0].tier] ?? -1) - (QUAL[a[1][0].tier] ?? -1) || b[1].length - a[1].length);
    const perto = porEspecie(d.quase).map(([sp, l]) => { const m = [...l].sort((a, b) => b.lv - a.lv || (b.iv || 0) - (a.iv || 0))[0]; return [sp, l, m, formasDe([m])]; }).filter(([sp]) => !d.prontos.some((m) => m.sp === sp)).sort((a, b) => a[3][0].nivel - a[2].lv - (b[3][0].nivel - b[2].lv));
    corpo.innerHTML = `<div class="vd-pedras">${Object.entries(PEDRAS).map(([k, [nome, img]]) => { const n = d.pedras[k] || 0; return `<span class="${n ? 'tem' : ''}">${px(item(img))}<b>${n0(n)}</b><small>${nome.replace(/^Pedra d[oa] /, '')}</small></span>`; }).join('')}</div>
      <h3>Prontos pra evoluir ${d.prontos.length ? `<small>${n0(d.prontos.length)}</small>` : ''}</h3>
      ${g.map(([sp, l]) => { const f = formasDe(l), ab = grupo === sp && l.length > 1, m = l[0]; return `<div class="vd-evo${ab ? ' aberto' : ''}"><button class="vd-cartao" data-grupo="${esc(sp)}"${l.length > 1 ? ` aria-expanded="${ab}"` : ''}>${caminho(sp, f, m.sh)}<span class="cresce"><b>${esc(d.nomes[sp])}${l.length > 1 ? ` <small>×${n0(l.length)}</small>` : ''}</b><small>vira ${f.map((y) => esc(d.nomes[y.sp])).join(' ou ')}</small><span class="vd-marcas">${m.time ? '<em class="time">no time</em>' : ''}${selo(m.tier)}${f.filter((y, i) => y.item && f.findIndex((z) => z.item === y.item) === i).map(custo).join('')}</span></span></button>
        ${ab ? `<div class="vd-uns">${l.map((x) => `<button data-um="${x.u}">${selo(x.tier)}<span class="cresce"><b>${quem(x)}</b><small>Lv ${x.lv}${x.iv != null ? ` · IV ${x.iv} de 186` : ''}${x.fus ? ` · fusão ${x.fus}` : ''}</small></span>${seta}</button>`).join('')}</div>` : ''}</div>`; }).join('') || '<div class="vd-vazio"><i class="bola"></i><p>Ninguém pode evoluir agora.</p></div>'}
      ${perto.length ? `<h3>Quase lá</h3>${perto.slice(0, 20).map(([sp, l, m, f]) => { const nv = f[0].nivel - m.lv; return `<div class="vd-perto">${mini(sp)}<span class="cresce"><b>${esc(m.n || d.nomes[sp])} <small>Lv ${m.lv}</small></b><small>vira ${f.map((y) => esc(d.nomes[y.sp])).join(' ou ')}</small></span><span class="vd-falta">${nv > 0 ? `<em>${nv === 1 ? 'Falta 1 nível' : `Faltam ${nv} níveis`}</em>` : ''}${[...new Set(f.filter((y) => y.item && !y.tem).map((y) => y.item))].map((i) => `<em class="pedra">${px(item(pedra(i)[1]))}${pedra(i)[0]}</em>`).join('')}</span></div>`; }).join('')}` : ''}`;
    pe('');
  }
  const ICO = (t) => `<img src="${JOGO}/ui/tipo/${encodeURIComponent(t)}.png" alt="">`;
  const curtoN = (v) => (v == null ? '?' : n0(v));
  function medida(nome, a, b) {
    if (a == null || b == null) return '';
    const p = a > 0 ? Math.round((b / a - 1) * 100) : 0, mx = Math.max(a, b, 1);
    return `<div class="vd-med"><span>${nome}</span><i class="b"><i style="width:${(a / mx) * 100}%"></i></i><i class="b nova ${b < a ? 'desce' : ''}"><i style="width:${(b / mx) * 100}%"></i></i><b>${curtoN(a)} → ${curtoN(b)}</b><em class="${b < a ? 'desce' : 'sobe'}">${p >= 0 ? '+' : ''}${p}%</em></div>`;
  }
  async function abrirUm(uid, para) {
    const m = d.prontos.find((x) => x.u === uid), l = m && m.para.filter((x) => !x.motivo);
    if (!m || !l.length) return;
    sel = { uid, para: para || l[0].sp, de: m.sp };
    const minha = ++vez; dizer(''); depois = null; esperar('Comparando antes e depois...');
    const r = await pedir({ op: 'detalhe', uid, para: sel.para });
    if (minha !== vez) return;
    if (!r.ok) { telaEvoluir(); return dizer(r.erro, true); }
    const eu = r.n || r.antes.nome, bicho = (x, c, em) => `<div class="tm-troca ${c}" style="--c:${c === 'sai' ? '#6f78a6' : '#ff7ac8'};--n:0"><span class="tm-foto"><img src="${esc(animado(x.sp, r.sh))}" data-reserva="${esc(sprite(x.sp))}" data-alto="96" alt=""></span><em>${em}</em><b>${esc(x.nome)}</b><span class="vd-tipos">${x.tipos.map(ICO).join('')}</span></div>`;
    corpo.innerHTML = `<h2 class="tm-pergunta">Evoluir ${esc(eu)} pra ${esc(r.depois.nome)}?</h2>
      ${m.para.length > 1 ? `<div class="vd-escolhe" role="group" aria-label="Pra qual forma">${m.para.map((x) => `<button data-para="${esc(x.sp)}" aria-pressed="${x.sp === r.sp}"${x.motivo ? ' disabled' : ''}>${mini(x.sp)}<span>${esc(d.nomes[x.sp])}</span>${x.item ? px(item(pedra(x.item)[1])) : ''}</button>`).join('')}</div>` : ''}
      <div class="vd-duelo">${bicho(r.antes, 'agora', 'Agora')}${seta}${bicho(r.depois, 'nova', 'Depois')}</div>
      <div class="vd-meds">${medida('DPS', r.antes.dps, r.depois.dps)}${medida('Vida', r.antes.vida, r.depois.vida)}<p>${selo(r.tier)} O Tier e os IVs continuam os mesmos. ${r.lv < r.real ? `Conta no nível ${r.lv}, o máximo que seu treinador deixa usar.` : `Conta no nível ${r.lv}.`}</p></div>
      ${r.item ? `<div class="vd-gasta">${px(item(pedra(r.item)[1]))}<span class="cresce"><b>Gasta 1 ${pedra(r.item)[0]}</b><small>Você tem ${n0(r.tem)}. Fica com ${n0(r.tem - 1)}.</small></span></div>` : ''}
      ${{ perde: `<p class="tm-aviso">${esc(r.depois.nome)} não tem a skin que ele usa. A aparência some, mas a força extra dela fica.</p>`, volta: `<p class="tm-aviso">${esc(r.depois.nome)} não usa a skin dele. Ela volta pra sua coleção.</p>`, talvez: '<p class="tm-aviso">Ele usa uma skin, e não consegui ver se a forma nova também tem. Pode perder a aparência.</p>' }[r.skin] || ''}
      ${r.dupla ? `<p class="tm-aviso">Já tem ${esc(r.depois.nome)} no seu time, e o jogo só aceita um de cada espécie. Pode ser que ele recuse.</p>` : ''}
      ${r.depois.dps != null && r.antes.dps > r.depois.dps ? '<p class="tm-aviso">O DPS cai com os golpes que ele tem agora.</p>' : ''}
      <p class="tm-aviso">Evoluir não tem volta.</p>`;
    pe(d.pode ? '<button class="btn fraco" data-acao="voltar">Voltar</button><button class="btn" data-acao="evoluir">Evoluir</button>' : DESLIGADO); rola.scrollTop = 0;
  }
  async function evoluirJa() {
    const { uid, para, de } = sel, sh = (d.prontos.find((x) => x.u === uid) || {}).sh, minha = ++vez;
    corpo.innerHTML = `<div class="tm-festa vd-brilho" style="--c:#ff7ac8"><i class="tm-raios"></i><img src="${esc(animado(de, sh))}" data-reserva="${esc(sprite(de))}" data-alto="150" alt=""></div><h2 class="tm-pergunta">Evoluindo...</h2>`; pe(''); dizer(''); rola.scrollTop = 0;
    const r = await pedir({ op: 'evoluir', uid, de, para }, true);
    if (minha !== vez) return;
    setTimeout(() => atualizar(true), 1500);
    if (!r.ok) { corpo.innerHTML = '<button class="btn fraco" data-acao="reler">Ver quem pode evoluir</button>'; return dizer(r.erro, true); }
    corpo.innerHTML = `<div class="tm-festa" style="--c:#ff7ac8"><i class="tm-raios"></i><img src="${esc(animado(para, sh))}" data-reserva="${esc(sprite(para))}" data-alto="150" alt="">${papel()}</div><h2 class="tm-pergunta">${esc(r.de)} virou ${esc(d.nomes[para])}!</h2>`;
    pe('<button class="btn vd-largo" data-acao="reler">Pronto</button>');
  }

  // ---------- Abrir e tocar ----------
  async function carregar(quieto) {
    const minha = ++vez, y = rola.scrollTop;
    depois = null; sel = null;
    if (quieto !== true) { dizer(''); esperar(tela === 'venda' ? 'Lendo a venda automática...' : 'Vendo quem pode evoluir...'); }
    const r = await pedir({ op: tela }).catch(() => null);
    if (minha !== vez || !r) return;
    if (!r.ok) { corpo.innerHTML = '<button class="btn fraco" data-acao="reler">Tentar de novo</button>'; pe(''); return dizer(r.erro, true); }
    d = r; recebido = Date.now();
    if (tela === 'venda') { regra = copia(d.regra); telaVenda(); } else telaEvoluir();
    rola.scrollTop = quieto === true ? y : 0;
  }
  function abrir(qual, id) {
    tela = qual; conta = id; d = null; regra = null; aberta = ''; todas = false; grupo = '';
    $('#vd-titulo').textContent = `${qual === 'venda' ? 'Venda de' : 'Evoluir em'} ${contaDe(id).nome}`;
    if (!dlg.open) dlg.showModal();
    rola.scrollTop = 0; carregar();
  }
  const ACOES = {
    reler: () => carregar(), todas: () => { todas = true; pintar(); }, desfazer: () => { regra = copia(d.regra); dizer(''); pintar(); }, desligar: () => { regra = { ...copia(d.regra), tudo: 'off', sp: {}, nao: [] }; comTermo(revisar); },
    revisar: () => comTermo(revisar), vender: () => comTermo(venderAgora), voltar: () => { vez++; depois = null; dizer(''); if (tela === 'venda') telaVenda(); else telaEvoluir(); },
    evoluir: () => comTermo(evoluirJa), entendi: () => { try { localStorage.setItem('leu-termos-extras', '1'); } catch {} const f = depois; depois = null; comTermos = false; f(); },
    sim: () => { const f = depois; depois = null; if (f) f(); }, // sem o depois, um segundo toque não manda de novo
  };
  dlg.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (ev.target === dlg || (b && b.id === 'vd-fechar')) return dlg.close();
    if (!b || b.disabled) return;
    const x = b.dataset;
    if (x.acao) { if (x.acao === 'evoluir') b.disabled = true; return ACOES[x.acao](); }
    if (x.esp) { aberta = aberta === x.esp ? '' : x.esp; return pintar(); }
    if (x.fica) return escolher('fica', x.fica, b);
    if (x.valor) return escolher(['geral', 'pc', 'regra'].find((k) => x[k] !== undefined), x.valor, b);
    if (x.um) return abrirUm(Number(x.um));
    if (x.para) return abrirUm(sel.uid, x.para);
    if (x.grupo) { const l = d.prontos.filter((m) => m.sp === x.grupo); if (l.length === 1) return abrirUm(l[0].u); grupo = grupo === x.grupo ? '' : x.grupo; const y = rola.scrollTop; telaEvoluir(); rola.scrollTop = y; }
  });
  dlg.addEventListener('close', () => { vez++; depois = null; });
  document.querySelector('main').addEventListener('click', (e) => { const b = e.target.closest('[data-venda]'); if (b) abrir(b.dataset.venda, b.dataset.conta); });
  return { abrir, atalhos };
})();
