// 📖 Bestiário de uma conta: os bônus, o que está pronto pra resgatar, o que falta pouco e todas as espécies. Os números
// são do próprio jogo. Resgatar gasta PokeGold e pede dois toques; virar meta só mexe no PokeDeck. Usa as funções do app.js.
window.Bestiario = (() => {
  const dlg = $('#bestiario'), corpo = $('#bs-corpo'), rola = $('#bs-rola');
  let conta = null, d = null, vez = 0, busca = '', carta = '', depois = null, armado = 0, volta = 0;
  const arte = (n) => `${JOGO}/pokemon/bestiario/${n}.png`, item = (n) => `${JOGO}/pokemon/gba/items/${n}.png`;
  const px = (src, cls = '') => `<img class="px ${cls}" src="${esc(src)}" alt="" loading="lazy">`;
  const pct = (x) => `+${(x * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
  const ganho = (p) => (p === 'tonto' ? '+1% de chance de atordoar' : '+1% de chance de Tier A, S e shiny');
  const limpo = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const BOLA = ['poke', 'great', 'ultra', 'master'], bola = (n) => item(`${BOLA[Math.min(3, Math.floor(Math.max(0, n - 1) / 4))]}_ball`);
  const chegou = (x) => x.rank + x.prontos, parte = (x) => (x.prontos ? 1 : Math.min(1, x.no / x.tam));
  const daMeta = (x) => d.metas.find((m) => m.sp === x.sp && !m.cumprida);
  const de = (sp) => d.lista.find((x) => x.sp === sp);
  function dizer(t, erro) { const el = $('#bs-msg'); el.textContent = t || ''; el.classList.toggle('erro', !!erro); }
  const falhou = (e) => (e.message === '403' ? 'Resgatar pelo celular está desligado em Ajustes, no PC.' : e.name === 'TimeoutError' ? 'O PC demorou pra responder. Confira no jogo antes de tentar de novo.' : 'Não consegui falar com o PC.');
  async function pedir(rota, c) { try { return await pegar(`/api/bestiario${rota}`, c, 45000); } catch (e) { if (e instanceof Fora) throw e; return { ok: false, erro: falhou(e) }; } }

  // ---------- O botão da conta ----------
  function atalho(a) {
    const b = a.bestiario, sp = b && b.sp;
    return `<button data-bestiario="${esc(a.id)}" class="bs-atalho${b && b.prontos ? ' brilha' : ''}" style="--c:#e5488f" aria-haspopup="dialog"><span class="fig">${px(arte('livro'))}${sp ? mini(sp) : ''}</span><b>Bestiário</b><small>${!b ? 'Capturas' : b.prontos ? plural(b.prontos, 'nível pronto', 'níveis prontos') : b.falta != null ? `${b.falta === 1 ? 'Falta 1' : `Faltam ${n0(b.falta)}`} pro nível` : 'Capturas'}</small></button>`;
  }

  // ---------- Pedaços ----------
  const lugar = (x) => { const l = x.onde; return !l.length ? 'Não aparece nas caçadas' : d.agora && l.some((o) => o[0] === d.agora) ? `${esc(d.agora)}, onde você está agora` : `${esc(melhor(l)[0])}${l.length > 1 ? ` e mais ${plural(l.length - 1, 'caçada', 'caçadas')}` : ''}`; };
  // A caçada mais forte que o treinador já alcança, como o jogo indica; sem nenhuma, a mais fácil.
  const melhor = (l) => l.filter((o) => d.nivel != null && o[1] <= d.nivel).pop() || l[0];
  const barra = (x) => `<span class="ex-barra"><i style="width:${parte(x) * 100}%"></i></span>`;
  const botaoMeta = (x) => { const m = daMeta(x); return m ? `<span class="bs-temmeta">⚑ Meta: nível ${m.nivel}</span>` : `<button class="btn bs-virar" data-meta="${esc(x.sp)}">⚑ Virar meta</button>`; };
  const semOuro = (x) => d.ouro == null || d.ouro < x.preco;
  const botaoPegar = (x) => `<button class="btn bs-pegar" data-pegar="${esc(x.sp)}" ${!d.pode || semOuro(x) ? 'disabled' : ''}>${px(`${JOGO}/ui/ico-b/ui-moeda.png`)}<span>${n0(x.preco)}</span></button>`;
  const porque = (x) => (semOuro(x) && d.ouro != null ? `<small class="desce">Faltam ${n0(x.preco - d.ouro)} PokeGold</small>` : '');

  function tela() {
    const prontos = d.lista.filter((x) => x.prontos).sort((a, b) => a.preco - b.preco), quase = d.lista.filter((x) => x.n && !x.prontos).sort((a, b) => a.falta - b.falta || b.n - a.n);
    const ideia = quase.find((x) => !daMeta(x)), vistas = d.lista.filter((x) => x.n || x.viu).length;
    corpo.innerHTML = `<div class="bs-topo">${px(arte('livro'), 'bs-livro')}<div class="bs-bonus"><p>${px(arte('medalha'))}<b>${pct(d.total.tier)}</b><small>chance de Tier A, S e shiny</small></p><p>${px(arte('tonto'))}<b>${pct(d.total.tonto)}</b><small>chance de atordoar</small></p></div>
        <div class="bs-conta"><span><b>${n0(d.total.ranks)}</b> ${d.total.ranks === 1 ? 'nível resgatado' : 'níveis resgatados'}</span><span>${px(`${JOGO}/ui/ico-b/ui-moeda.png`)}<b>${d.ouro == null ? '–' : curto(d.ouro)}</b></span></div></div>
      ${prontos.length ? `<h3>Prontos pra resgatar <small>o bônus só vale depois</small></h3>${prontos.map((x, i) => `<div class="bs-pronto" style="--c:${esc(x.cor)};--n:${i}"><button class="bs-quem" data-sp="${esc(x.sp)}">${mini(x.sp)}<span class="cresce"><b>${esc(x.nome)}</b><small>Nível ${x.rank + 1}: ${x.prox === "tonto" ? "+1% atordoar" : "+1% A, S e shiny"}</small>${x.prontos > 1 ? `<small>Depois deste, mais ${x.prontos - 1}</small>` : ''}${porque(x)}</span></button>${botaoPegar(x)}</div>`).join('')}${d.pode ? '' : '<p class="tm-nota">Resgatar pelo celular está desligado em Ajustes, no PC.</p>'}` : ''}
      ${ideia ? `<h3>Boa pra virar meta</h3><div class="bs-ideia" style="--c:${esc(ideia.cor)}"><i class="bs-raios"></i><img class="bs-anda" src="${esc(animado(ideia.sp))}" data-reserva="${esc(sprite(ideia.sp))}" data-alto="86" alt=""><div class="cresce"><b>${esc(ideia.nome)}</b><p>${ideia.falta === 1 ? 'Falta <em>1 captura</em>' : `Faltam <em>${n0(ideia.falta)} capturas</em>`} pro nível ${chegou(ideia) + 1}</p>${barra(ideia)}<small>${lugar(ideia)}</small></div>${botaoMeta(ideia)}</div>` : ''}
      ${quase.filter((x) => x !== ideia).length ? `<h3>Quase lá</h3>${quase.filter((x) => x !== ideia).slice(0, 5).map((x, i) => `<button class="bs-quase" data-sp="${esc(x.sp)}" style="--c:${esc(x.cor)};--n:${i}">${mini(x.sp)}<span class="cresce"><b>${esc(x.nome)} <small>${daMeta(x) ? '⚑ ' : ''}nível ${chegou(x) + 1}</small></b>${barra(x)}</span><em>${n0(x.falta)}<small>${x.falta === 1 ? 'falta' : 'faltam'}</small></em></button>`).join('')}` : ''}
      ${!vistas ? '<p class="vazio">Nenhuma captura contada ainda. Cace e volte aqui.</p>' : ''}
      <h3>Todas as espécies <small>${n0(vistas)} de ${n0(d.lista.length)}</small></h3><input id="bs-busca" type="search" aria-label="Buscar pokémon ou caçada" placeholder="Buscar pokémon ou caçada" autocomplete="off" value="${esc(busca)}"><div id="bs-album"></div>`;
    album();
  }
  function album() {
    const q = limpo(busca.trim()), l = d.lista.filter((x) => !q || limpo(x.nome).includes(q) || x.onde.some((o) => limpo(o[0]).includes(q)));
    por($('#bs-album'), l.map((x) => { const n = chegou(x); return `<button data-sp="${esc(x.sp)}" class="${x.n || x.viu ? '' : 'sombra'}${x.prontos ? ' pronto' : ''}" style="--c:${esc(x.cor)};--p:${Math.round(parte(x) * 100)}%"><span class="bs-anel">${mini(x.sp)}</span><b>${esc(x.nome)}</b><small>${x.n ? `${n0(x.n)}` : 'nenhuma'}</small>${n ? `<i class="bs-nv">${px(bola(n))}${n}</i>` : ''}</button>`; }).join('') || '<p class="vazio">Nada com esse nome.</p>');
  }

  // ---------- A carta de uma espécie ----------
  function abrirCarta(sp, festa) {
    const x = de(sp), forte = melhor(x.onde.length ? x.onde : [['', 0]]), n = chegou(x);
    carta = sp;
    const lugares = [...x.onde].sort((a, b) => (b[0] === d.agora) - (a[0] === d.agora) || (b === forte) - (a === forte));
    corpo.innerHTML = `<button class="bs-voltar" data-voltar><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Bestiário</button>
      <div class="bs-cena${festa ? ' festa' : ''}" style="--c:${esc(x.cor)};${fundoDe(forte[0], x.tipo)}"><i class="bs-raios"></i><img src="${esc(animado(x.sp))}" data-reserva="${esc(sprite(x.sp))}" data-alto="130" alt="">${festa ? `<span class="bs-papel" aria-hidden="true">${Array.from({ length: 26 }, (_, i) => `<i style="--x:${(i * 41) % 100}%;--d:${(i % 9) * 0.1}s;background:hsl(${i * 47} 95% 65%)"></i>`).join('')}</span>` : ''}<div class="bs-nome"><b>${esc(x.nome)}</b><span>${x.rank ? `${px(bola(x.rank))}Nível ${x.rank}` : 'Sem nível ainda'}</span></div></div>
      ${festa ? `<p class="bs-feito">✓ Nível ${festa.nivel} resgatado: ${ganho(festa.ganho)}</p>` : ''}
      <div class="bs-ficha" style="--c:${esc(x.cor)}"><p><span>${figura('poke_ball')}Capturas</span><b>${n0(x.n)}</b></p>${barra(x)}<p><span>${x.prontos ? `${plural(x.prontos, 'nível pronto', 'níveis prontos')}` : `Nível ${n + 1}`}</span><b>${x.prontos ? 'Pronto!' : `${n0(x.no)} de ${n0(x.tam)}`}</b></p><p><span>${px(arte(x.prox === 'tonto' ? 'tonto' : 'medalha'))}Nível ${x.rank + 1}</span><b>${ganho(x.prox)}</b></p><p><span>${px(`${JOGO}/ui/ico-b/ui-moeda.png`)}Resgate</span><b>${n0(x.preco)}</b></p></div>
      ${x.prontos ? `<div class="bs-acoes">${botaoPegar(x)}${porque(x)}${d.pode ? '' : '<p class="tm-nota">Resgatar pelo celular está desligado em Ajustes, no PC.</p>'}</div>` : ''}
      <div class="bs-acoes">${botaoMeta(x)}</div>
      <h3>Onde caçar</h3>${lugares.length ? `<div class="bs-lugares">${lugares.map((o, i) => `<div style="${fundoDe(o[0], x.tipo)};--n:${Math.min(i, 8)}"><b>${esc(o[0])}</b><span>nível ${o[1]}</span>${o[0] === d.agora ? '<em>Você está aqui</em>' : o === forte && d.nivel != null && o[1] <= d.nivel ? '<em class="boa">Boa pro seu nível</em>' : d.nivel != null && o[1] > d.nivel ? `<em class="forte">Acima do seu nível</em>` : ''}</div>`).join('')}</div>` : '<p class="tm-nota">Não aparece em nenhuma caçada. Vem por evolução, ovo ou evento.</p>'}`;
    rola.scrollTop = 0;
  }
  function refazer(festa) { if (carta) abrirCarta(carta, festa); else tela(); }

  // ---------- Tocar ----------
  const leu = () => { try { return !!localStorage.getItem('leu-termos-extras'); } catch { return false; } };
  function termos(f) {
    if (!comTermos || leu()) return f();
    depois = f; dizer(''); rola.scrollTop = 0;
    corpo.innerHTML = '<div class="tm-termos"><h3>Antes da primeira vez</h3><p>Quando você confirma, o PokeDeck manda ao jogo o pedido que você escolheu, uma vez só. É o mesmo pedido que o botão do jogo faz.</p><p>O Pokehunt pode ter regras sobre programas que agem no lugar do jogador. Leia os termos do jogo antes: usar isso é por sua conta.</p><button class="btn" data-entendi>Entendi</button></div>';
  }
  function desarmar() { clearTimeout(armado); for (const b of corpo.querySelectorAll('.certeza')) { b.classList.remove('certeza'); b.querySelector('span').textContent = b.dataset.antes; } }
  async function resgatar(b) {
    const x = de(b.dataset.pegar), txt = b.querySelector('span');
    if (!b.classList.contains('certeza')) { // o primeiro toque só pergunta
      desarmar(); b.dataset.antes = txt.textContent; txt.textContent = `Gastar ${n0(x.preco)}?`; b.classList.add('certeza'); armado = setTimeout(desarmar, 5000);
      return;
    }
    clearTimeout(armado);
    const minha = ++vez;
    for (const y of corpo.querySelectorAll('[data-pegar]')) y.disabled = true;
    b.classList.remove('certeza'); txt.textContent = 'Resgatando'; dizer('');
    const r = await pedir('/pegar', { conta, sp: x.sp, at: x.rank, preco: x.preco });
    setTimeout(() => atualizar(true), 1500);
    if (minha !== vez) return;
    if (r.ok) { d = r; abrirCarta(x.sp, r.pego); return; }
    const novo = await pedir('', { conta });
    if (minha !== vez) return;
    if (novo.ok) d = novo;
    refazer(); dizer(r.erro, true); rola.scrollTop = 0;
  }
  async function criarMeta(b) {
    b.disabled = true; dizer('');
    const minha = vez, r = await pedir('/meta', { conta, sp: b.dataset.meta });
    if (r.ok) atualizar(true);
    if (minha !== vez) return;
    if (!r.ok) { b.disabled = false; rola.scrollTop = 0; return dizer(r.erro, true); }
    const x = de(b.dataset.meta), fica = rola.scrollTop;
    d.metas.push({ sp: x.sp, nivel: chegou(x) + 1, cumprida: false });
    refazer(); rola.scrollTop = fica;
  }
  async function carregar() {
    const minha = ++vez;
    dizer(''); corpo.innerHTML = '<div class="tm-espera"><i class="bola"></i>Abrindo o Bestiário...</div>';
    const r = await pedir('', { conta }).catch(() => null);
    if (minha !== vez || !r) return;
    if (!r.ok) { corpo.innerHTML = '<button class="btn fraco" data-reler>Tentar de novo</button>'; return dizer(r.erro, true); }
    d = r; refazer();
  }
  function abrir(id, sp = '') {
    conta = id; d = null; busca = ''; carta = sp; depois = null; volta = 0;
    $('#bs-titulo').textContent = `Bestiário de ${contaDe(id).nome}`;
    if (!dlg.open) dlg.showModal();
    rola.scrollTop = 0; carregar();
  }
  // ---------- A meta cumprida na tela Agora ----------
  const daLista = (m) => (m.tipo !== 'bestiario' ? '' : m.cumprida
    ? `<div class="bs-metapronta"><small>Resgate por ${n0(m.preco)} PokeGold</small><button class="btn" data-proxima="${esc(m.id)}">Meta do próximo nível</button></div>` : `<small class="bs-metanum">${n0(m.feito)} de ${n0(m.limite)} capturas</small>`);
  document.querySelector('main').addEventListener('click', async (ev) => {
    const a = ev.target.closest('[data-bestiario]'), p = ev.target.closest('[data-proxima]');
    if (a) return abrir(a.dataset.bestiario);
    if (!p) return;
    p.disabled = true;
    const r = await pedir('/meta', { depois: p.dataset.proxima }).catch(() => null);
    if (r && r.ok) return atualizar(true);
    if (r) { p.textContent = r.erro; setTimeout(() => { p.textContent = 'Meta do próximo nível'; p.disabled = false; }, 4000); }
  });
  dlg.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (ev.target === dlg || (b && b.id === 'bs-fechar')) return dlg.close();
    if (!b) return;
    const x = b.dataset;
    if (x.pegar) return comTermos && !leu() ? termos(refazer) : resgatar(b);
    desarmar();
    if (x.entendi !== undefined) { try { localStorage.setItem('leu-termos-extras', '1'); } catch {} comTermos = false; const f = depois; depois = null; return f(); }
    if (x.reler !== undefined) return carregar();
    if (x.meta) return criarMeta(b);
    if (x.voltar !== undefined) { carta = ''; dizer(''); tela(); rola.scrollTop = volta; return; }
    if (x.sp) { volta = rola.scrollTop; dizer(''); abrirCarta(x.sp); }
  });
  dlg.addEventListener('input', (ev) => { if (ev.target.id === 'bs-busca') { busca = ev.target.value; album(); } });
  dlg.addEventListener('close', () => { vez++; depois = null; clearTimeout(armado); });
  return { abrir, atalho, daLista };
})();
