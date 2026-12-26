// 🔴 As pokébolas de uma conta: quais ficam na barra, em que ordem o jogo tenta e quando cada uma é jogada. São as regras
// do próprio jogo (a janela Poké Balls). Nada muda lá até você confirmar. Usa as funções do app.js.
window.Bolas = (() => {
  const dlg = $('#bolas'), corpo = $('#bl-corpo'), rola = $('#bl-rola');
  const NA_BARRA = 3, MAX_REGRAS = 3, MAX_CONDICOES = 5, MAX_ESPECIES = 20, NIVEL_MAX = 200;
  const FORCA = { free: 0, poke: 1, great: 2, ultra: 3, master: 4 };
  const RARIDADES = ['Comum', 'Incomum', 'Semi-raro', 'Muito raro', 'Lendário', 'Mítico'], TIERS = ['D', 'C', 'B', 'A', 'S'];
  const TIPOS = { nv: 'Nível do selvagem', rar: 'Raridade da espécie', tier: 'Tier sorteado', shiny: 'Shiny ou skin', nova: 'Espécie nova na Pokédex', so: 'Só estes pokémon', nao: 'Nunca estes pokémon' };
  // O valor com que cada condição começa, igual ao do jogo.
  const nova = (t) => ({ nv: { t, op: 'ge', v: 20 }, rar: { t, v: 2 }, tier: { t, v: 3 }, so: { t, sp: [] }, nao: { t, sp: [] } }[t] || { t });
  let conta = null, d = null, bolas = [], sel = 0, buscando = null, depois = null, vez = 0;

  // ---------- As regras ----------
  const copia = (l) => JSON.parse(JSON.stringify(l));
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const mudou = () => !igual(bolas, d.bolas);
  const info = (b) => d.info[b.bola];
  const nomeDe = (sp) => d.nomes.get(sp) || sp;
  const conhece = (c) => Object.hasOwn(TIPOS, c.t);
  function frase(c) {
    const l = (c.sp || []).map(nomeDe).join(', ');
    switch (c.t) {
      case 'nv': return `nível ${c.v} ou ${c.op === 'le' ? 'menor' : 'maior'}`;
      case 'rar': return c.v >= 5 ? 'mítico' : `${(RARIDADES[c.v] || '?').toLowerCase()} ou mais raro`;
      case 'tier': return c.v >= 4 ? 'Tier S' : `Tier ${TIERS[c.v] || '?'} ou melhor`;
      case 'shiny': return 'shiny ou skin';
      case 'nova': return 'espécie nova na Pokédex';
      case 'so': return l ? `só ${l}` : 'só estes (nenhum escolhido)';
      case 'nao': return l ? `nunca ${l}` : 'nunca estes (nenhum escolhido)';
      default: return 'uma condição que o PokeDeck ainda não conhece';
    }
  }
  const maiuscula = (s) => s[0].toUpperCase() + s.slice(1);
  const resumo = (b) => (!b.on ? 'Desligada' : !b.ou.length ? 'Sempre' : maiuscula(b.ou.map((g) => g.map(frase).join(' e ')).join(', OU ')));
  // Uma bola mais fraca na frente que serve pra tudo o que esta serviria: esta nunca sai (ou só sai se faltar dinheiro pra outra).
  const contem = (a, b) => b.every((x) => a.includes(x));
  function cobre(o, c) { // a condição `o` da bola da frente já vale sempre que `c` vale
    const v = (x) => x.v ?? 0, lo = o.sp || [], lc = c.sp || [];
    if (o.t === 'nv') return c.t === 'nv' && (o.op === 'le' ? c.op === 'le' && v(c) <= v(o) : c.op !== 'le' && v(c) >= v(o));
    if (o.t === 'rar' || o.t === 'tier') return c.t === o.t && v(c) >= v(o);
    if (o.t === 'shiny' || o.t === 'nova') return c.t === o.t;
    if (o.t === 'so') return c.t === 'so' && lc.length > 0 && contem(lo, lc);
    if (o.t === 'nao') return (c.t === 'nao' && contem(lc, lo)) || (c.t === 'so' && lc.length > 0 && !lc.some((x) => lo.includes(x)));
    return false;
  }
  const valeSempre = (c) => (c.t === 'nv' && c.op !== 'le' && c.v <= 1) || (c.t === 'rar' && c.v <= 0) || (c.t === 'nao' && !c.sp.length);
  const engole = (a, b) => !a.length || (b.length ? b : [[]]).every((r) => a.some((s) => s.every((o) => valeSempre(o) || r.some((c) => cobre(o, c)))));
  function tapada(i) {
    const b = bolas[i];
    if (!b.on || i >= NA_BARRA) return null;
    const antes = bolas.slice(0, i).filter((x) => x.on && engole(x.ou, b.ou));
    return antes.find((x) => FORCA[x.bola] === 0) || antes.find((x) => FORCA[x.bola] < FORCA[b.bola]) || null;
  }
  // A Master Ball sai em quase tudo quando uma das regras dela só fala de nível, "nunca estes" ou do mais comum.
  const fraca = (c) => ((c.t === 'rar' || c.t === 'tier') && c.v <= 0) || c.t === 'nv' || c.t === 'nao';
  const masterSolta = (b) => b.bola === 'master' && b.on && (!b.ou.length || b.ou.some((g) => g.every(fraca)));
  function semComoPagar(b) {
    const i = info(b);
    if (i.tem > 0) return false;
    if (b.bola === 'master') return true;
    if (!i.preco || d.ouro == null) return false;
    const custo = Math.ceil(i.preco);
    return d.ouro < custo + (d.reserva ? d.reserva.ouro : 0);
  }
  // O que impede de salvar: o jogo joga fora a lista vazia sem avisar.
  const vazia = () => bolas.find((b) => b.ou.some((g) => g.some((c) => (c.t === 'so' || c.t === 'nao') && !c.sp.length)));

  // ---------- Pedaços da tela ----------
  const img = (b) => `<img src="${JOGO}/pokemon/ui/${encodeURIComponent(b.bola)}.png" alt="">`;
  const custo = (b) => { const i = info(b); return i.tem > 0 || b.bola === 'master' ? `${n0(i.tem)} na mochila` : i.preco === 0 ? 'Grátis' : i.preco ? `${i.preco.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} por arremesso` : ''; };
  const xis = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  function vaga(b, i) {
    return `<button class="bl-vaga ${b.on ? 'on' : 'off'}${i === sel ? ' sel' : ''}" data-sel="${i}" aria-pressed="${i === sel}" style="--n:${i}"><em>${i + 1}ª</em><span class="bl-foto">${img(b)}</span><b>${esc(info(b).nome)}</b><small>${b.on ? esc(custo(b)) : 'Desligada'}</small>${b.on && (tapada(i) || semComoPagar(b)) ? '<i class="bl-alerta" aria-label="Tem aviso">!</i>' : ''}</button>`;
  }
  const opcoes = (l, v) => l.map((n, i) => `<option value="${i}"${i === v ? ' selected' : ''}>${n}</option>`).join('');
  function escolherEspecies(c, g, k) {
    const aberto = buscando && buscando.g === g && buscando.k === k;
    return `<div class="bl-esp">${c.sp.map((sp) => `<button class="bl-chip" data-tira="${esc(sp)}" aria-label="Tirar ${esc(nomeDe(sp))}">${mini(sp)}${esc(nomeDe(sp))}${xis}</button>`).join('')}
      ${c.sp.length >= MAX_ESPECIES ? `<small>O jogo aceita até ${MAX_ESPECIES}.</small>` : aberto ? `<input type="search" class="bl-busca" aria-label="Buscar pokémon" placeholder="Nome do pokémon" value="${esc(buscando.q)}"><div class="bl-achados">${achados(c)}</div>` : `<button class="bl-chip mais" data-busca>+ Pokémon</button>`}</div>`;
  }
  function achados(c) {
    const q = semAcento(buscando.q.trim()), daqui = d.cacada ? d.cacada.eles.map((e) => e.sp) : [];
    const l = (q ? [...d.nomes].filter(([, n]) => semAcento(n).includes(q)).sort((a, b) => semAcento(b[1]).startsWith(q) - semAcento(a[1]).startsWith(q)).map(([sp]) => sp) : daqui).filter((sp) => !c.sp.includes(sp)).slice(0, 12);
    return `${!q && l.length ? '<small>Desta caçada:</small>' : ''}${l.map((sp) => `<button class="bl-chip" data-poe="${esc(sp)}">${mini(sp)}${esc(nomeDe(sp))}</button>`).join('') || (q ? '<small>Nenhum pokémon com esse nome.</small>' : '')}`;
  }
  function condicao(c, g, k, grupo) {
    const tira = `<button class="bl-tira" data-del aria-label="Tirar condição">${xis}</button>`;
    if (!conhece(c)) return `<div class="bl-cond" data-g="${g}" data-c="${k}"><span class="cresce">Uma condição nova do jogo, que o PokeDeck ainda não conhece. Ela fica como está.</span>${tira}</div>`;
    const livres = Object.keys(TIPOS).filter((t) => t === c.t || !grupo.some((x) => x.t === t)); // o jogo guarda uma de cada tipo por regra
    const valor = c.t === 'nv' ? `<select data-op aria-label="Comparação"><option value="ge"${c.op !== 'le' ? ' selected' : ''}>ou maior</option><option value="le"${c.op === 'le' ? ' selected' : ''}>ou menor</option></select><span class="bl-passo"><button data-passo="-5" aria-label="Menos 5">−</button><input data-nv inputmode="numeric" aria-label="Nível" maxlength="3" value="${c.v}"><button data-passo="5" aria-label="Mais 5">+</button></span>`
      : c.t === 'rar' ? `<select data-v aria-label="Raridade">${opcoes(RARIDADES, c.v)}</select><span>ou mais raro</span>`
      : c.t === 'tier' ? `<select data-v aria-label="Tier">${opcoes(TIERS, c.v)}</select><span>ou melhor</span>` : '';
    return `<div class="bl-cond" data-g="${g}" data-c="${k}"><select data-t class="cresce" aria-label="Condição">${livres.map((t) => `<option value="${t}"${t === c.t ? ' selected' : ''}>${TIPOS[t]}</option>`).join('')}</select>${tira}${valor ? `<div class="bl-valor">${valor}</div>` : ''}${c.t === 'so' || c.t === 'nao' ? escolherEspecies(c, g, k) : ''}</div>`;
  }
  function cartao() {
    const b = bolas[sel], i = info(b), capa = tapada(sel);
    return `<section class="bl-cartao${b.on ? '' : ' off'}"><header><span class="bl-foto">${img(b)}</span><span class="cresce"><b>${esc(i.nome)}</b><small>${[i.vezes && `Captura ×${i.vezes.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}`, custo(b)].filter(Boolean).map(esc).join(' · ')}</small></span>
        <label class="bl-liga"><input type="checkbox" data-on role="switch" aria-label="Usar a ${esc(i.nome)}"${b.on ? ' checked' : ''}><i></i></label></header>
      ${capa ? `<p class="bl-aviso">A ${esc(info(capa).nome)} na frente pega antes. ${FORCA[capa.bola] === 0 ? 'Esta nunca sai.' : 'Esta só sai quando falta PokeGold pra outra.'}</p>` : ''}
      ${b.on && semComoPagar(b) ? `<p class="bl-aviso">${b.bola === 'master' ? 'Nenhuma na mochila' : 'Sem PokeGold pra ela agora'}: passa a vez.${b.bola !== 'master' && d.reserva && d.ouro >= Math.ceil(i.preco) ? ` O jogo está guardando ${n0(d.reserva.ouro)} pra desafiar ${esc(d.reserva.lider)}.` : ''}</p>` : ''}
      ${masterSolta(b) ? '<p class="bl-aviso ruim">Assim a Master Ball vai sair em quase todo pokémon.</p>' : ''}
      ${b.ou.length ? b.ou.map((g, n) => `<div class="bl-regra"><h4>${n ? 'OU quando' : 'Jogar quando'}${g.length > 1 ? '<small>precisa bater tudo</small>' : ''}</h4>${g.map((c, k) => condicao(c, n, k, g)).join('')}${g.length < MAX_CONDICOES && Object.keys(TIPOS).some((t) => !g.some((c) => c.t === t)) ? `<button class="bl-mais" data-mais="${n}">+ Condição</button>` : ''}</div>`).join('')
        : '<div class="bl-regra"><h4>Jogar quando</h4><p class="bl-sempre">Sempre, em qualquer selvagem.</p></div>'}
      ${b.ou.length < MAX_REGRAS ? `<button class="bl-mais" data-regra>${b.ou.length ? '+ OU outra regra' : '+ Condição'}</button>` : ''}</section>`;
  }
  function tabela() {
    const c = d.cacada;
    if (!c || !c.eles.length) return '<h3>Chance de captura</h3><p class="bl-nota">Entre numa caçada pra ver a chance de cada bola.</p>';
    if (c.eles.some((e) => bolas.some((b) => e.chances[b.bola] == null))) return '';
    const pct = (n) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: n < 10 ? 1 : 0 })}%`;
    return `<h3>Chance de captura <small>em ${esc(c.nome)}</small></h3><div class="bl-tabela"><table><thead><tr><th></th>${bolas.map((b, i) => `<th class="${i === sel ? 'sel' : ''}${b.on ? '' : ' off'}"><img src="${JOGO}/pokemon/ui/${encodeURIComponent(b.bola)}.png" alt="${esc(info(b).nome)}"></th>`).join('')}</tr></thead><tbody>${c.eles.map((e) => `<tr><th>${mini(e.sp)}<span>${esc(nomeDe(e.sp))}</span></th>${bolas.map((b, i) => `<td class="${i === sel ? 'sel' : ''}${b.on ? '' : ' off'}">${pct(e.chances[b.bola])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function pe(html) { const el = $('#bl-pe'); el.hidden = !html; el.innerHTML = html; }
  function dizer(t, erro) { const el = $('#bl-msg'); el.textContent = t || ''; el.classList.toggle('erro', !!erro); }
  function esperar(txt) { corpo.innerHTML = `<div class="tm-espera"><i class="bola"></i>${esc(txt)}</div>`; pe(''); }
  function montar(chegando) {
    const barra = bolas.slice(0, NA_BARRA), fora = bolas.slice(NA_BARRA), tapadas = barra.some((_, i) => tapada(i));
    corpo.innerHTML = `<p class="bl-nota">O jogo tenta da 1ª pra 3ª. Sai a primeira bola que serve, ou o selvagem vai embora.</p>
      <div id="bl-barra"${chegando ? ' class="chega"' : ''}>${barra.map(vaga).join('')}</div>
      <div class="bl-mover"><button data-mv="-1"${sel === 0 ? ' disabled' : ''}>◂ Tentar antes</button><button data-mv="1"${sel >= barra.length - 1 ? ' disabled' : ''}>Tentar depois ▸</button></div>
      ${tapadas ? '<button class="bl-mais" data-forte>Pôr a mais forte na frente</button>' : ''}
      ${barra.some((b) => b.on) ? '' : '<p class="bl-aviso ruim">Nenhuma bola ligada: nada vai ser capturado.</p>'}
      ${fora.length ? `<div class="bl-fora"><small>Fora da barra. Toque pra pôr no lugar da ${esc(info(bolas[sel]).nome)}:</small><div>${fora.map((b) => `<button data-troca="${esc(b.bola)}">${img(b)}<span>${esc(info(b).nome)}<small>${esc(custo(b))}</small></span></button>`).join('')}</div></div>` : ''}
      ${cartao()}${tabela()}`;
    if (!d.pode) for (const el of corpo.querySelectorAll('button:not([data-sel]), select, input')) el.disabled = true;
    pe(mudou() ? '<span>Regras mudadas<small>nada mudou no jogo ainda</small></span><button class="btn fraco" data-acao="desfazer">Desfazer</button><button class="btn" data-acao="revisar">Revisar</button>' : '');
  }
  async function carregar() {
    const minha = ++vez;
    dizer(''); esperar('Lendo as pokébolas no jogo...');
    try {
      const r = await pegar('/api/bolas', { conta }, 45000);
      if (minha !== vez) return;
      if (!r.ok) { corpo.innerHTML = '<button class="btn fraco" data-acao="reler">Tentar de novo</button>'; return dizer(r.erro, true); }
      d = r; d.nomes = new Map(r.especies); bolas = copia(d.bolas); sel = 0; buscando = null;
      montar(true);
      if (!d.pode) dizer('A troca pelo celular está desligada em Ajustes, no PC. Aqui dá só pra ver.');
    } catch (e) { if (minha === vez && !(e instanceof Fora)) { corpo.innerHTML = '<button class="btn fraco" data-acao="reler">Tentar de novo</button>'; dizer('Não consegui falar com o PC.', true); } }
  }
  function abrir(id) {
    conta = id; d = null; depois = null;
    $('#bl-titulo').textContent = `Pokébolas de ${contaDe(id).nome}`;
    if (!dlg.open) dlg.showModal();
    rola.scrollTop = 0;
    carregar();
  }

  // ---------- Mexer nas regras ----------
  // Como no jogo: mexer nas regras de uma bola desligada liga ela, menos a Master, que só liga no botão.
  const mexeu = (b) => { if (b.bola !== 'master') b.on = true; };
  const cond = (el) => { const x = el.closest('.bl-cond'); return x && { g: +x.dataset.g, k: +x.dataset.c, c: bolas[sel].ou[+x.dataset.g][+x.dataset.c] }; };
  const nivel = (n) => Math.max(1, Math.min(NIVEL_MAX, Math.round(n)));
  function tocar(b) {
    const eu = bolas[sel], s = b.dataset;
    if (s.sel) { sel = +s.sel; buscando = null; }
    else if (s.mv) { const para = sel + +s.mv; if (para < 0 || para >= Math.min(NA_BARRA, bolas.length)) return; bolas.splice(para, 0, bolas.splice(sel, 1)[0]); sel = para; }
    else if (s.troca) {
      const i = bolas.findIndex((x) => x.bola === s.troca), entra = bolas[i];
      bolas[sel] = { ...entra, on: eu.on && entra.bola !== 'master' }; bolas[i] = { ...eu, on: false }; buscando = null;
      if (eu.on && entra.bola === 'master') dizer('A Master Ball entra desligada, pra não gastar sem querer. Ligue no botão dela se quiser.'); else dizer('');
    } else if ('forte' in s) { const q = eu.bola; bolas = [...bolas.slice(0, NA_BARRA).sort((x, y) => FORCA[y.bola] - FORCA[x.bola]), ...bolas.slice(NA_BARRA)]; sel = bolas.findIndex((x) => x.bola === q); }
    else if ('regra' in s) { eu.ou.push([nova(eu.bola === 'master' ? 'tier' : 'nv')]); mexeu(eu); }
    else if (s.mais) { const g = eu.ou[+s.mais]; g.push(nova(Object.keys(TIPOS).find((t) => !g.some((c) => c.t === t)))); mexeu(eu); }
    else {
      const x = cond(b);
      if (!x) return;
      if ('del' in s) {
        eu.ou[x.g].splice(x.k, 1); buscando = null;
        if (!eu.ou[x.g].length) eu.ou.splice(x.g, 1);
        if (eu.bola === 'master' && !eu.ou.length) eu.on = false; // sem regra nenhuma, a Master sairia em tudo
        else mexeu(eu);
      } else if (s.passo) { x.c.v = nivel(Math.round((x.c.v + +s.passo) / 5) * 5); mexeu(eu); }
      else if (s.tira) { x.c.sp = x.c.sp.filter((sp) => sp !== s.tira); mexeu(eu); }
      else if (s.poe) { x.c.sp.push(s.poe); buscando.q = ''; mexeu(eu); }
      else if ('busca' in s) buscando = { g: x.g, k: x.k, q: '' };
    }
    montar();
    if ('busca' in s) corpo.querySelector('.bl-busca').focus();
  }

  // ---------- Confirmar ----------
  const leu = () => { try { return !!localStorage.getItem('leu-termos-bolas'); } catch { return false; } };
  function comTermo(f) {
    if (!comTermos || leu()) return f();
    depois = f; dizer(''); pe('');
    corpo.innerHTML = `<div class="tm-termos"><h3>Antes da primeira mudança</h3><p>Quando você confirma, o PokeDeck manda ao jogo as regras que você escolheu, uma vez só. É o mesmo pedido que a janela Poké Balls do jogo faz.</p><p>O Pokehunt pode ter regras sobre programas que agem no lugar do jogador. Leia os termos do jogo antes: usar a troca é por sua conta.</p><button class="btn" data-acao="entendi">Entendi, continuar</button><button class="btn fraco" data-acao="voltar">Agora não</button></div>`;
    rola.scrollTop = 0;
  }
  function revisar() {
    const falta = vazia();
    if (falta) { sel = bolas.indexOf(falta); montar(); rola.scrollTop = 0; return dizer(`Na ${info(falta).nome} tem uma lista de pokémon vazia. Escolha pelo menos um ou tire a condição.`, true); }
    comTermo(confirmar);
  }
  function confirmar() {
    const era = d.bolas, barra = bolas.slice(0, NA_BARRA), master = bolas.find((b) => masterSolta(b));
    dizer('');
    corpo.innerHTML = `<h2 class="tm-pergunta">Mudar as pokébolas de ${esc(contaDe(conta).nome)}?</h2><div class="bl-lista">${barra.map((b, i) => {
      const onde = era.findIndex((x) => x.bola === b.bola), antes = era[onde], notas = [onde >= NA_BARRA ? 'entrou na barra' : onde !== i ? `era a ${onde + 1}ª` : '', resumo(antes) !== resumo(b) ? `antes: ${resumo(antes)}` : ''].filter(Boolean);
      return `<div class="bl-item${notas.length ? ' mudou' : ''}${b.on ? '' : ' off'}" style="--n:${i}"><em>${i + 1}ª</em><span class="bl-foto">${img(b)}</span><span class="cresce"><b>${esc(info(b).nome)}</b><span>${esc(resumo(b))}</span>${notas.length ? `<small>${esc(notas.join(' · '))}</small>` : ''}</span></div>`;
    }).join('')}</div>${era.slice(0, NA_BARRA).filter((x) => !barra.some((b) => b.bola === x.bola)).map((x) => `<p class="bl-nota">A ${esc(info(x).nome)} sai da barra.</p>`).join('')}
      ${barra.some((b) => b.on) ? '' : '<p class="bl-aviso ruim">Nenhuma bola ligada: nada vai ser capturado.</p>'}${master ? `<p class="bl-aviso ruim">A Master Ball vai sair em quase todo pokémon. Você tem ${n0(info(master).tem)}.</p>` : ''}`;
    pe(`<button class="btn fraco" data-acao="voltar">Voltar</button><button class="btn" data-acao="sim">${master ? 'Gastar assim mesmo' : 'Mudar no jogo'}</button>`);
    depois = mandar;
    rola.scrollTop = 0;
  }
  async function mandar() {
    const minha = ++vez, primeira = bolas.find((b) => b.on) || bolas[0];
    esperar('Mudando as regras...');
    let r;
    try { r = await pegar('/api/bolas/mudar', { conta, bolas, antes: d.bolas }, 50000); }
    catch (e) { if (e instanceof Fora || minha !== vez) return; r = { ok: false, erro: e.name === 'TimeoutError' ? 'O PC demorou pra responder. Confira as regras antes de tentar de novo.' : e.message === '403' ? 'A troca pelo celular está desligada em Ajustes, no PC.' : 'Não consegui falar com o PC. Confira as regras antes de tentar de novo.' }; }
    if (minha !== vez) return;
    if (!r.ok) { corpo.innerHTML = '<button class="btn fraco" data-acao="reler">Ver as regras de agora</button>'; return dizer(r.erro, true); }
    corpo.innerHTML = `<div class="tm-festa bl-festa"><i class="tm-raios"></i>${img(primeira)}</div><h2 class="tm-pergunta">Regras mudadas no jogo!</h2>`;
    pe('<button class="btn" data-acao="reler">Ver as regras</button>');
    rola.scrollTop = 0;
  }

  // ---------- Toques ----------
  const ACOES = {
    reler: () => carregar(), desfazer: () => { bolas = copia(d.bolas); buscando = null; dizer(''); montar(); }, revisar,
    voltar: () => { depois = null; dizer(''); montar(); rola.scrollTop = 0; },
    entendi: () => { try { localStorage.setItem('leu-termos-bolas', '1'); } catch {} const f = depois; depois = null; f(); },
    // Sem o depois, um segundo toque não manda de novo.
    sim: () => { const f = depois; depois = null; if (f) f(); },
  };
  dlg.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (ev.target === dlg || (b && b.id === 'bl-fechar')) return dlg.close();
    if (!b) return;
    if (b.dataset.acao) return ACOES[b.dataset.acao]();
    tocar(b);
  });
  corpo.addEventListener('change', (ev) => {
    const el = ev.target, eu = bolas[sel];
    if ('on' in el.dataset) { eu.on = el.checked; return montar(); }
    const x = cond(el);
    if (!x) return;
    if ('t' in el.dataset) { eu.ou[x.g][x.k] = nova(el.value); buscando = null; }
    else if ('op' in el.dataset) x.c.op = el.value;
    else if ('v' in el.dataset) x.c.v = Number(el.value);
    else if ('nv' in el.dataset) { const n = parseInt(el.value, 10); if (n) x.c.v = nivel(n); }
    else return;
    mexeu(eu); montar();
  });
  corpo.addEventListener('input', (ev) => {
    if (!ev.target.matches('.bl-busca')) return;
    buscando.q = ev.target.value;
    ev.target.nextElementSibling.innerHTML = achados(cond(ev.target).c); // só os resultados: refazer a tela fecharia o teclado
  });
  dlg.addEventListener('close', () => { vez++; depois = null; });
  return { abrir };
})();
