// 🗺 Caçadas: o desenho, igual no PC (aba Caçadas) e no celular. As contas são feitas no app (caca.js).
// Caca.montar(el, { pedir, conta, nome, podeIr, mudar }) desenha dentro de el; "pedir" leva o pedido pro app e devolve a
// resposta, e "mudar" troca a caçada da conta depois da confirmação.
window.Caca = (() => {
  const J = 'https://pokehunt.com.br/assets';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (n) => Math.round(n).toLocaleString('pt-BR'), n1 = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const curto = (n) => (n >= 999500 ? `${n1(n / 1e6)} mi` : n >= 10000 ? `${n0(n / 1000)} mil` : n >= 1000 ? `${n1(n / 1000)} mil` : n0(n));
  const limpo = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const mini = (sp) => `<i class="cc-mini" style="--i:url(${J}/pokemon/gba/icons/${encodeURIComponent(sp)}.png)"></i>`;
  const anda = (sp, shiny) => `<img src="${J}/pokemon/battle/${shiny ? 'shiny/' : ''}${encodeURIComponent(sp)}.gif" alt="">`;
  const item = (n) => `<img class="cc-item" src="${J}/pokemon/gba/items/${n}.png" alt="">`;
  const figuraSkin = (skin) => `${J}/pokemon/skins/${encodeURIComponent(skin)}/front.png`;
  const FUNDOS = [[/cave|mt\.|moon|tunnel|victory|path|chamber|ruin|canyon/i, 'cave'], [/hideout|mansion|tower|plant\b|silph|building|dojo|house|warehouse|b\d+f|\b\d+f\b/i, 'building'], [/seafoam|underwater/i, 'underwater'], [/route (19|20|21)\b|\bsea\b|water/i, 'water'], [/beach|island|sevii/i, 'sand'], [/safari|forest|woods|grass/i, 'long_grass']];
  const fundo = (nome) => `--fundo:url(${J}/pokemon/gba/battle_bg/${(FUNDOS.find(([re]) => re.test(nome)) || [0, 'plain'])[1]}.png)`;
  const CLIMAS = [['à noite', 'noite'], ['ao amanhecer', 'aurora'], ['na chuva', 'chuva'], ['na neve', 'neve'], ['na névoa', 'nevoa'], ['na tempestade de areia', 'areia'], ['no outono', 'folhas']];
  const clima = (nome) => (CLIMAS.find(([t]) => nome.endsWith(t)) || [0, ''])[1];
  const classe = (nome) => (clima(nome) ? `cl-${clima(nome)}` : ''); // com prefixo: o painel do celular já usa .chuva e .noite
  const METAS = { xp: ['XP', 'exp_share', '#ffcb3d'], tier: ['Tier A e S', 'scope_lens', '#c78bff'], nova: ['Espécie nova', 'poke_radar', '#5fd0ff'], skin: ['Skin', 'premier_ball', '#ff7ab8'] };
  const ABAS = { plano: ['Planejador', 'town_map', '#35c98a'], time: ['Melhor time', 'exp_share', '#ffb23d'], rota: ['Rotação', 'vs_seeker', '#ff6b5e'], todas: ['Todas as caçadas', 'poke_ball', '#4d8dff'], skins: ['Skins', 'premier_ball', '#ff5fa2'], meus: ['IV e fusão', 'dna_splicers', '#a86bff'] };
  const STATUS = ['HP', 'Ataque', 'Defesa', 'Ataque Esp.', 'Defesa Esp.', 'Velocidade'], PAGINA = 24;

  function montar(el, op) {
    const e = { aba: 'plano', meta: 'xp', busca: '', clima: '', pesadas: false, soMeu: false, abertas: false, vant: '', quantas: PAGINA, skin: '', ordem: 'nota', pares: false, buscaMeus: '', quantosMeus: PAGINA, dentro: null, pra: '', qualTime: 0, praRota: '' };
    let d = null, meus = null, fo = null, foVez = 0, ro = null, roVez = 0, vez = 0, dono = null;
    const tipo = (t) => { const x = (d || meus).tipos[t]; return x ? `<span class="cc-tipo" style="--c:${esc(x.cor)}">${esc(x.nome)}</span>` : ''; };
    const nomeDe = (sp) => (d.especies[sp] || (d.temporada && d.temporada.lista.find((x) => x.sp === sp)) || { nome: sp }).nome;
    const doTime = (u) => d.time.find((m) => m.u === u);
    const por = (html) => { if (el.dataset.html === html) return; el.dataset.html = html; el.innerHTML = html; };
    const aviso = (t) => `<p class="cc-vazio">${t}</p>`;
    const abas = () => `<div class="cc-abas" role="tablist">${Object.entries(ABAS).filter(([k]) => k !== 'skins' || (d && d.temporada)).map(([k, [nome, fig, cor]]) => `<button role="tab" aria-selected="${k === e.aba}" data-aba="${k}" style="--c:${cor}">${k === 'skins' && d.temporada ? `<img class="cc-item" src="${figuraSkin(d.temporada.lista[0].skin)}" alt="">` : item(fig)}<b>${nome}</b></button>`).join('')}</div>`;
    const voltar = '<button class="cc-voltar" data-voltar><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Voltar</button>';

    // ---------- Uma caçada na lista ----------
    const TRAVAS = { jogo: 'Fechada no jogo', insignia: 'Falta insígnia' }, RISCOS = { acima: 'Acima do seu nível', pesada: 'Pesada pro time', cansa: 'Time pode desmaiar' };
    const segura = (h) => !h.trava && h.risco !== 'pesada' && h.risco !== 'acima';
    function selos(h) {
      const l = [];
      if (h.id === d.agora) l.push('<em class="aqui">Aqui agora</em>');
      if (h.trava) l.push(`<em class="ruim">${h.trava === 'insignia' && h.lider ? `Pede a insígnia de ${esc(h.lider)}` : TRAVAS[h.trava]}</em>`);
      else if (RISCOS[h.risco]) l.push(`<em class="cuidado">${RISCOS[h.risco]}</em>`);
      if (h.s) l.push('<em class="s">Tier S</em>'); else if (h.a) l.push('<em class="a">Tier A</em>');
      if (h.skins.length) l.push(`<em class="skin">${h.skins.length} ${h.skins.length === 1 ? 'skin' : 'skins'}</em>`);
      return l.join('');
    }
    // Os tipos de quem aparece e os tipos de golpe que batem dobrado em boa parte deles, do maior pro menor.
    const emOrdem = (o, min = 1) => Object.entries(o || {}).filter(([, p]) => p >= min).sort((a, b) => b[1] - a[1]);
    const sinal = (h) => (!h.eu ? '' : h.eu.bate >= 50 ? 'bom' : h.eu.fraco >= 50 ? 'ruim' : '');
    const tiposDela = (h, quantos = 3) => { const v = emOrdem(h.forte, 40).slice(0, quantos); return `<span class="cc-linha"><small>Tipos</small><span>${emOrdem(h.tipos).slice(0, quantos).map(([t]) => tipo(t)).join('')}</span></span><span class="cc-linha"><small>Bom usar</small><span>${v.map(([t]) => tipo(t)).join('') || '<em>nenhum tipo se destaca</em>'}</span></span>`; };
    function doPrincipal(h) {
      const p = d.principal, x = h.eu;
      if (!p || !x) return '';
      const l = [x.bate >= 50 ? `<b class="bom">▲ ${esc(p.nome)} pega forte em ${x.bate}%</b>` : x.fraco >= 50 ? `<b class="ruim">▼ ${esc(p.nome)} pega fraco em ${x.fraco}%</b>` : x.bate ? `<b>${esc(p.nome)} pega forte em ${x.bate}%</b>` : ''];
      if (x.leva >= 50) l.push(`<b class="ruim">▼ ${x.leva}% batem forte nele</b>`);
      return l.filter(Boolean).length ? `<span class="cc-duelo">${l.join('')}</span>` : '';
    }
    const podeIr = (h) => !!op.mudar && op.podeIr() && d.dentro && !h.trava && h.id !== d.agora;
    const cartao = (h) => `<article class="cc-caca ${classe(h.nome)}${h.trava ? ' presa' : ''}${sinal(h) === 'bom' ? ' forte' : ''}" style="${fundo(h.nome)}"><button class="cc-nome" data-caca="${esc(h.id)}"><b>${esc(h.nome)}</b><i>Lv ${h.nivel}</i></button><span class="cc-eles">${h.sps.map(([sp]) => mini(sp)).join('')}</span>${tiposDela(h)}${doPrincipal(h)}<span class="cc-base"><span class="cc-selos">${selos(h)}</span>${podeIr(h) ? `<button class="cc-vai" data-ir="${esc(h.id)}" aria-label="Ir pra ${esc(h.nome)}">Ir</button>` : ''}</span></article>`;

    // ---------- Planejador ----------
    const temMeta = (m) => m !== 'skin' || !!(d.temporada && d.temporada.lista.some((x) => !x.tem));
    const VALOR = {
      xp: (h) => h.xp || 0,
      tier: (h) => Math.round(h.dia.a * 10) + Math.round(h.dia.s * 100) + (h.xp || 0) / 1e9, // quase todas empatam: aí vale o XP
      nova: (h) => h.novasPct * (h.novas.length ? 1 : 0) + h.novas.length / 100 + (h.xp || 0) / 1e9,
      skin: (h) => h.skinDia,
    };
    function ganho(h, m) {
      if (m === 'xp') return h.xp === null ? ['–', 'sem tabela'] : [curto(h.xp), 'XP/h'];
      if (m === 'tier') return h.s ? [n1(h.dia.s * 7), 'Tier S por semana'] : [n1(h.dia.a), 'Tier A por dia'];
      if (m === 'nova') return [String(h.novas.length), h.novas.length === 1 ? 'espécie nova' : 'espécies novas'];
      return [n0(h.skinCada), 'vencidos por skin'];
    }
    function porque(h, m) {
      const eu = doTime(h.quem), l = [];
      if (m === 'nova') l.push(h.novas.map(nomeDe).join(', '));
      if (m === 'skin') l.push(h.skinFalta.map(nomeDe).join(', '));
      if (m === 'tier') l.push(h.s ? `e ${n1(h.dia.a)} Tier A por dia` : 'aqui ainda não nasce Tier S');
      if (eu) l.push(h.encaixe >= 1.25 ? `${esc(eu.nome)} pega forte` : h.encaixe < 0.8 ? `${esc(eu.nome)} pega fraco` : `${esc(eu.nome)} pega normal`);
      if (m !== 'xp' && h.fator === 0) l.push('sem XP no seu nível');
      if (m === 'xp' && h.fator < 1) l.push(`seu nível já corta ${n0((1 - h.fator) * 100)}% do XP`); else if (m === 'xp' && h.fator > 1) l.push(`+${n0((h.fator - 1) * 100)}% por estar acima do seu nível`);
      return l.join(' · ');
    }
    const servem = (m) => d.cacadas.filter((h) => VALOR[m](h) > 0 && (m !== 'nova' || h.novas.length) && (m !== 'tier' || h.a)).sort((a, b) => VALOR[m](b) - VALOR[m](a));
    function plano() {
      if (!d.dentro || !d.nivel) return aviso(d.erro ? esc(d.erro) : 'Entre no jogo com essa conta pra comparar as caçadas pro time dela. A lista e as skins funcionam mesmo fora do jogo.');
      if (!temMeta(e.meta)) e.meta = 'xp';
      const lista0 = servem(e.meta).filter((h) => e.pesadas || segura(h) || (h.id === d.agora && !h.trava)), t = lista0.find((h) => !h.trava && h.risco === 'ok') || lista0[0], l = t ? [t, ...lista0.filter((h) => h !== t)] : [], eu = t && doTime(t.quem), aqui = l.findIndex((h) => h.id === d.agora);
      const metas = `<div class="cc-metas" role="group" aria-label="Objetivo">${Object.entries(METAS).filter(([k]) => temMeta(k)).map(([k, [nome, fig, cor]]) => `<button data-meta="${k}" aria-pressed="${k === e.meta}" style="--c:${cor}">${item(fig)}<span>${nome}</span></button>`).join('')}</div>`;
      const chave = `<label class="cc-chave"><input type="checkbox" data-pesadas${e.pesadas ? ' checked' : ''}><span>Mostrar também as fechadas e as pesadas pro time</span></label>`;
      if (!t) return `${metas}${aviso(e.meta === 'nova' ? 'Nenhuma caçada aberta e segura tem espécie que falta na sua Pokédex.' : e.meta === 'tier' ? `Tier A só nasce em caçada de nível ${d.aDe} pra cima, e nenhuma delas está segura pro seu time ainda.` : 'Nenhuma caçada aberta serve pra esse objetivo agora.')}${chave}`;
      const [num, un] = ganho(t, e.meta);
      return `${metas}<button class="cc-melhor" data-caca="${esc(t.id)}" style="${fundo(t.nome)};--c:${METAS[e.meta][2]}"><span class="cc-coroa">Melhor pra você</span><span class="cc-cena ${classe(t.nome)}">${eu ? `<span class="eu">${anda(eu.sp, eu.sh)}</span>` : ''}<span class="ele">${anda((e.meta === 'nova' ? t.novas : e.meta === 'skin' ? t.skinFalta : [])[0] || t.sps[0][0])}</span></span>
        <span class="cc-pe"><span><b>${esc(t.nome)}</b><small>Lv ${t.nivel} · ${porque(t, e.meta)}</small></span><span class="cc-num"><b>${num}</b><small>${un}</small></span></span></button>
        ${podeIr(t) ? `<button class="cc-ir" data-ir="${esc(t.id)}">Ir pra ${esc(t.nome)}</button>` : ''}
        ${e.meta === 'xp' ? '<button class="cc-mais" data-aba="time">Ver o melhor time com o que você tem no PC do jogo</button>' : ''}
        ${aqui > 0 ? `<p class="cc-aqui">A caçada de agora, ${esc(l[aqui].nome)}, é a ${aqui + 1}ª da lista, com ${ganho(l[aqui], e.meta).join(' ')}.</p>` : aqui === 0 ? '<p class="cc-aqui bom">É onde a conta já está. Continue aí.</p>' : ''}
        <ol class="cc-rank">${l.slice(1, 12).map((h, i) => { const [v, u] = ganho(h, e.meta); return `<li><button data-caca="${esc(h.id)}" class="${h.id === d.agora ? 'aqui' : ''}" style="${fundo(h.nome)}"><i>${i + 2}</i><span class="cc-quem"><b>${esc(h.nome)}</b><small>Lv ${h.nivel} · ${porque(h, e.meta)}</small><span class="cc-eles">${h.sps.slice(0, 6).map(([sp]) => mini(sp)).join('')}</span>${h.trava || h.risco !== 'ok' ? `<span class="cc-selos">${selos({ ...h, a: false, s: false, skins: [] })}</span>` : ''}</span><span class="cc-num"><b>${v}</b><small>${u}</small></span></button></li>`; }).join('')}</ol>${chave}
        <details class="cc-como"><summary>De onde saem os números</summary>${{
    xp: `<p>É uma estimativa: a tabela de XP por hora que o próprio jogo usa pra recomendar caçada, corrigida pelo seu nível e pelo quanto os golpes do seu time pegam em cada espécie. ${d.medido ? 'O valor já está ajustado pelos seus recordes medidos no PokeDeck.' : 'Quando você tiver recordes de 1 hora medidos no PokeDeck, o valor passa a seguir o seu ritmo.'}</p>`,
    tier: '<p>O jogo acerta a chance pra que quase toda caçada dê o mesmo tanto de Tier A e S por hora. Por isso, entre as que empatam, a primeira é a que dá mais XP. É uma média de 24 horas caçando: pode vir mais ou menos.</p>',
    nova: '<p>São as espécies que ainda não estão na sua Pokédex. Vem primeiro onde elas são a maior parte do que aparece.</p>',
    skin: `<p>Cada selvagem de uma espécie com skin tem 1 chance em ${d.temporada ? n0(d.temporada.veste) : ''} de já aparecer vestido e 1 em ${d.temporada ? n0(d.temporada.cai) : ''} de deixar a skin cair quando é vencido. Só contam as skins que você ainda não tem. A ordem também olha onde se vence mais rápido.</p>`,
  }[e.meta]}</details>`;
    }

    // ---------- Melhor time: o principal, os companheiros e a caçada ----------
    const PREMIO = {
      forca: (n) => `+${n}% de dano`, critico: (n) => `+${n}% de chance de crítico`, duro: (n) => `leva ${n}% menos dano`, esquiva: (n) => `${n}% de chance de escapar de um golpe`, regen: (n) => `recupera vida ${n}% mais rápido fora da luta`,
      drena: (n) => `cura ${n}% do dano que dá`, efeito: (n) => `+${n}% de chance de queimar, paralisar, adormecer ou confundir`, xp: (n) => `+${n}% de XP pros pokémon`, veloz: (n) => `o treinador anda ${n}% mais rápido`,
    };
    const tipoFo = (t) => { const x = fo.tipos[t]; return x ? `<span class="cc-tipo" style="--c:${esc(x.cor)}">${esc(x.nome)}</span>` : ''; };
    function doMembro(m, i) {
      const traz = [...new Set(m.traz.map((x) => (x.tipo === 'combo' ? `Combo ${x.nome}` : x.tipo === 'sinergia' ? `Sinergia ${(fo.tipos[x.t] || { nome: x.t }).nome}` : `+${n1(x.v)}% de ${x.k === 'critico' ? 'crítico' : 'dano'}`)))];
      return `<div class="cc-membro${i ? '' : ' lider'}" style="--c:${esc((fo.tipos[m.tipos[0]] || {}).cor || '#888')};--n:${i}"><span class="cc-pose">${anda(m.sp, m.sh)}</span><b>${m.sh ? '<i class="shiny">✦</i> ' : ''}${esc(m.nome)}${m.fu ? ` <i class="fu">+${m.fu}</i>` : ''}</b><small>Lv ${m.lv}${m.tier ? ` · Tier ${esc(m.tier)}` : ''}</small><span>${m.tipos.map(tipoFo).join('')}</span><em>${i ? traz.map(esc).join('<br>') || 'Reserva forte' : 'É quem luta'}</em>${m.novo ? '<u>do PC do jogo</u>' : ''}</div>`;
    }
    function melhorTime() {
      if (!fo) return `<div class="cc-pensa"><i class="cc-bola"></i><p>Testando os seus pokémon em cada caçada...</p></div>`;
      const todasBt = e.pra ? '<button class="cc-voltar" data-timepra=""><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Ver em todas as caçadas</button>' : '';
      if (!fo.ok) return `${todasBt}${aviso(esc(fo.erro))}<button class="cc-mais" data-refazer>Tentar de novo</button>`;
      const x = fo.lista[Math.min(e.qualTime, fo.lista.length - 1)], lider = x.time[0], h = d.cacadas.find((y) => y.id === x.id), certo = x.mesmo && lider.u === fo.campo;
      const dif = fo.hoje && fo.hoje.xp ? Math.round((x.xp / fo.hoje.xp - 1) * 100) : 0, difDano = Math.round((x.dano / x.danoHoje - 1) * 100);
      const compara = certo ? `O seu time de agora já é o melhor${fo.qual ? ' pra essa caçada' : ` pra ${esc(x.nome)}`}.` : x.mesmo ? `O time já está certo. Só falta pôr ${esc(lider.nome)} como principal.` : fo.qual ? `<b>+${difDano}% de dano</b> nessa caçada em cima do seu time de hoje.` : fo.hoje && dif > 0 ? `<b>+${dif}% de XP/h.</b> Com o time de hoje, o melhor seria ${esc(fo.hoje.nome)}, com ${curto(fo.hoje.xp)} XP/h.` : `<b>+${difDano}% de dano</b> nessa caçada em cima do seu time de hoje.`;
      const caidos = x.time.filter((m) => m.caido).map((m) => m.nome), pode = !!op.montar && op.podeIr() && d.dentro;
      return `${todasBt}<button class="cc-melhor" data-caca="${esc(x.id)}" style="${fundo(x.nome)};--c:#ffb23d"><span class="cc-coroa">${e.pra ? 'Melhor time pra cá' : e.qualTime ? `${e.qualTime + 1}ª opção` : 'Melhor time e caçada'}</span><span class="cc-cena ${classe(x.nome)}"><span class="eu">${anda(lider.sp, lider.sh)}</span><span class="ele">${anda(x.sps[0])}</span></span>
        <span class="cc-pe"><span><b>${esc(x.nome)}</b><small>Lv ${x.nivel} · ${esc(lider.nome)} em campo</small></span><span class="cc-num"><b>${x.xp ? curto(x.xp) : '–'}</b><small>XP/h</small></span></span></button>
        <p class="cc-aqui${certo ? ' bom' : ''}">${compara}</p>${x.trava ? `<p class="cc-aqui">${x.trava === 'insignia' && x.lider ? `Essa caçada pede a insígnia de ${esc(x.lider)}.` : 'Essa caçada está fechada no jogo.'}</p>` : x.risco !== 'ok' ? `<p class="cc-aqui">${x.risco === 'pesada' ? 'O jogo diz que mesmo esse time não aguenta essa caçada.' : 'Nessa caçada o time pode desmaiar de vez em quando.'}</p>` : ''}
        <div class="cc-time">${x.time.map(doMembro).join('')}</div>${caidos.length ? `<p class="cc-aqui">${esc(caidos.join(', '))} ${caidos.length === 1 ? 'está desmaiado' : 'estão desmaiados'}. Cure no jogo antes.</p>` : ''}
        ${pode && !certo ? '<button class="cc-ir" data-montar>Usar este time</button>' : ''}${certo && h && podeIr(h) ? `<button class="cc-ir" data-ir="${esc(x.id)}">Ir pra ${esc(x.nome)}</button>` : ''}
        <h3>O que esse time liga <small>${x.mais > 0 ? `+${x.mais}% de dano pro ${esc(lider.nome)}` : ''}</small></h3><div class="cc-liga-l">${x.combos.map((c) => `<p style="--c:#ffb23d"><b>Combo ${esc(c.nome)}</b><small>+${c.pct}% de dano na caçada</small></p>`).join('')}${x.sinergia.map((s) => `<p style="--c:${esc((fo.tipos[s.t] || {}).cor || '#888')}"><b>${esc((fo.tipos[s.t] || { nome: s.t }).nome)} × ${s.n}</b><small>+${s.pct}% nos golpes desse tipo${PREMIO[s.k] ? ` e ${PREMIO[s.k](s.v)}` : ''}</small></p>`).join('') || (x.combos.length ? '' : aviso('Nenhum combo nem sinergia: a força do principal vale mais aqui.'))}</div>
        ${fo.lista.length > 1 ? `<h3>Outras opções <small>toque pra ver o time</small></h3><ol class="cc-rank">${fo.lista.map((y, i) => (i === e.qualTime ? '' : `<li><button data-opcao="${i}" class="${y.id === fo.agora ? 'aqui' : ''}" style="${fundo(y.nome)}"><i>${i + 1}</i><span class="cc-quem"><b>${esc(y.nome)}</b><small>Lv ${y.nivel} · ${esc(y.time[0].nome)} em campo</small><span class="cc-eles">${y.time.map((m) => mini(m.sp)).join('')}</span></span><span class="cc-num"><b>${curto(y.xp)}</b><small>XP/h</small></span></button></li>`)).join('')}</ol>` : ''}
        <button class="cc-mais" data-refazer>Refazer a conta</button>
        <details class="cc-como"><summary>De onde saem os números</summary><p>O PokeDeck comparou os seus ${n0(fo.quantos)} pokémon, do time e do PC do jogo. Só quem está em campo luta, então primeiro vem quem bate mais nos selvagens da caçada, com nível, Tier, IV, fusão, golpes e tipos. Depois vêm os cinco que mais aumentam o dano dele, com a sinergia, os combos (até 15%) e as passivas do banco. No empate, entra o mais forte.</p><p>O XP/h é uma estimativa, com a conta do Planejador mais a força do time. O Planejador sozinho não conta sinergia nem combo, então depois da troca o número se ajusta e pode mudar um pouco. Quem está à venda no Mercado ou no Rancho não entra. Se você usa regras em Quem entra em campo, no jogo, elas podem trocar o principal.</p></details>`;
    }
    async function lerTime(novo) {
      const minha = ++foVez, conta = op.conta(), qualTime = e.qualTime;
      fo = null; desenhar();
      const r = await pedir({ op: 'formacao', id: e.pra || undefined, novo: !!novo });
      if (minha !== foVez || conta !== op.conta()) return;
      fo = r || { ok: false, erro: 'Não consegui montar o time. Tente de novo.' };
      if (qualTime === e.qualTime) e.qualTime = 0;
      if (e.aba === 'time') desenhar();
    }

    // ---------- Rotação: os cartões de "Quem entra em campo", do próprio jogo, pra uma caçada ----------
    const tipoRo = (t) => { const x = ro.tipos[t]; return x ? `<span class="cc-tipo" style="--c:${esc(x.cor)}">${esc(x.nome)}</span>` : ''; };
    const juntar = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`);
    function cartaoRota(m, i, l) {
      const base = !m.contra.length, golpes = [...new Map(m.contra.map((c) => [c.golpe.nome, c.golpe])).values()];
      return `<li class="${base ? 'base' : ''}" style="--c:${esc((ro.tipos[m.tipos[0]] || {}).cor || '#888')}"><i class="cc-vezdele">${i + 1}</i><span class="cc-pose">${anda(m.sp, m.sh)}</span><span class="cc-quem"><b>${m.sh ? '<i class="shiny">✦</i> ' : ''}${esc(m.nome)}</b><small>Lv ${m.lv} · luta ${m.luta < 1 ? 'menos de 1' : m.luta}% do tempo</small>${base ? `<em>${l.length > 1 ? 'Entra quando nenhum dos de cima vale' : 'Fica em campo o tempo todo'}</em>` : `<em>Entra contra</em><span class="cc-contra">${m.contra.map((c) => `<span>${mini(c.sp)}${esc(ro.especies[c.sp].nome)}</span>`).join('')}</span><small>com ${esc(juntar(golpes.map((g) => g.nome)))}</small>`}</span></li>`;
    }
    function rotacao() {
      const outra = e.praRota ? '<button class="cc-voltar" data-rotapra=""><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Ver a da caçada de agora</button>' : '';
      if (!ro) return '<div class="cc-pensa"><i class="cc-bola"></i><p>Simulando o seu time nessa caçada...</p></div>';
      if (!ro.ok) return `${outra}${aviso(esc(ro.erro))}<button class="cc-mais" data-refazrota>Tentar de novo</button>`;
      const pode = !!op.rodar && op.podeIr() && d.dentro && ro.mexe, um = ro.lista[0], mesmo = ro.sozinho && um.nome === ro.principal;
      const ganho = ro.sozinho ? (mesmo ? `Nessa caçada não vale a pena trocar: ${esc(um.nome)} sozinho já é o mais rápido desse time.` : `Nessa caçada não vale a pena ficar trocando. ${esc(um.nome)} sozinho é o mais rápido desse time${ro.ganho > 0 ? `: <b>+${ro.ganho}% de velocidade</b> em cima de ${esc(ro.principal)}` : ''}.`)
        : `<b>+${ro.ganho === null ? ro.ganhoSo : ro.ganho}% de velocidade</b> pra derrubar os selvagens, em cima de deixar só ${esc(ro.ganho === null ? ro.melhorSo : ro.principal)} em campo.`;
      return `${outra}<div class="cc-capa ${classe(ro.nome)}" style="${fundo(ro.nome)}">${ro.sps.slice(0, 4).map(([sp]) => anda(sp)).join('')}<span><b>${esc(ro.nome)}</b><i>Lv ${ro.nivel}</i></span></div>
        <p class="cc-aqui${ro.certo ? ' bom' : ''}">${ro.certo ? 'Essa rotação já está salva no jogo.' : ganho}</p>${ro.arriscado ? '<p class="cc-aqui">O jogo diz que ninguém do time aguenta essa caçada direito: eles podem desmaiar.</p>' : ''}
        <h3>A ordem <small>o jogo lê de cima pra baixo e usa o primeiro que vale</small></h3><ol class="cc-rota">${ro.lista.map(cartaoRota).join('')}</ol>
        ${ro.fora.length ? `<p class="cc-nota">${esc(juntar(ro.fora.map((m) => m.nome + (m.porque === 'caido' ? ' (desmaiado)' : m.porque === 'fraco' ? ' (não aguenta essa caçada)' : ''))))} ${ro.fora.length === 1 ? 'fica desligado' : 'ficam desligados'}: não ${ro.fora.length === 1 ? 'deixa' : 'deixam'} a caçada mais rápida.</p>` : ''}
        ${pode && !ro.certo ? '<button class="cc-ir" data-rodar>Usar esta rotação</button>' : !ro.mexe ? aviso('O jogo mudou a janela Quem entra em campo. O PokeDeck precisa de uma atualização pra salvar daqui.') : ''}<button class="cc-mais" data-refazrota>Refazer a conta</button>
        <h3>Quem aparece</h3><div class="cc-bichos">${ro.sps.map(([sp, p]) => { const x = ro.especies[sp], m = ro.lista.find((y) => y.contra.some((c) => c.sp === sp)) || ro.lista[ro.lista.length - 1]; return `<div style="--c:${esc((ro.tipos[x.tipos[0]] || {}).cor || '#888')}">${mini(sp)}<span class="cc-quem"><b>${esc(x.nome)}</b><span>${x.tipos.map(tipoRo).join('')}</span></span><span class="cc-num"><b>${p}%</b><small>${esc(m.nome)}</small></span></div>`; }).join('')}</div>
        <details class="cc-como"><summary>De onde sai essa conta</summary><p>O PokeDeck simula centenas de bandos dessa caçada com os golpes, o nível, o Tier e os IVs do seu time, e testa quem deve entrar contra cada selvagem e em que ordem. No jogo, o cartão vale enquanto houver um desses selvagens na tela, e quem entra fica pelo menos 3 segundos: por isso às vezes compensa ter menos trocas.</p><p>É uma estimativa: o jogo não mostra onde cada selvagem aparece. Só quem está em campo ganha o XP dos pokémon, então a rotação também divide esse XP pelo time. Ela é feita pra essa caçada: em outra, ou se você trocar o time, monte de novo.</p></details>`;
    }
    async function lerRota(novo) {
      const minha = ++roVez, conta = op.conta();
      ro = null; desenhar();
      const r = await pedir({ op: 'rotacao', id: e.praRota || undefined, novo: !!novo });
      if (minha !== roVez || conta !== op.conta()) return;
      ro = r || { ok: false, erro: 'Não consegui montar a rotação. Tente de novo.' };
      if (e.aba === 'rota') desenhar();
    }

    // ---------- Todas ----------
    function filtradas() {
      const q = limpo(e.busca);
      return d.cacadas.filter((h) => (!e.clima || (e.clima === 'normal' ? !clima(h.nome) : clima(h.nome) === e.clima)) && (!e.soMeu || (segura(h) && h.fator > 0)) && (!e.abertas || !h.trava) && (!e.vant || valeVant(h) >= 50)
        && (!q || limpo(h.nome).includes(q) || h.sps.some(([sp]) => limpo(d.especies[sp].nome).includes(q) || d.especies[sp].tipos.some((t) => limpo(d.tipos[t].nome) === q)))).sort((a, b) => (e.vant ? !!a.trava - !!b.trava || (e.vant === 'eu' ? b.eu.media - a.eu.media : valeVant(b) - valeVant(a)) || (b.xp || 0) - (a.xp || 0) : 0) || a.nivel - b.nivel || a.nome.localeCompare(b.nome));
    }
    // A vantagem escolhida: a do principal, com os golpes que ele tem agora, ou a de um tipo de golpe.
    const valeVant = (h) => (e.vant === 'eu' ? (h.eu ? h.eu.bate : 0) : (h.forte && h.forte[e.vant]) || 0);
    function listaTodas() {
      const l = filtradas(), abertas = l.filter((h) => !h.trava).length;
      return `<p class="cc-conta">${l.length === d.cacadas.length ? `${l.length} caçadas` : `${l.length} de ${d.cacadas.length} caçadas`}${d.dentro ? `, <b>${abertas} ${abertas === 1 ? 'aberta' : 'abertas'} pra você</b> com ${d.insignias} ${d.insignias === 1 ? 'insígnia' : 'insígnias'}` : ''}</p><div class="cc-grade">${l.slice(0, e.quantas).map(cartao).join('') || aviso('Nenhuma caçada com esse filtro.')}</div>${l.length > e.quantas ? '<button class="cc-mais" data-mais>Mostrar mais</button>' : ''}`;
    }
    function doPrincipalBotao() {
      const p = d.principal;
      if (!p) return '';
      const n = d.cacadas.filter((h) => !h.trava && h.eu && h.eu.bate >= 50).length, cor = (d.tipos[p.tipos[0]] || {}).cor || '#888';
      return `<button class="cc-principal" data-vanteu aria-pressed="${e.vant === 'eu'}" style="--c:${esc(cor)}"><span class="cc-pose">${anda(p.sp, p.sh)}</span><span class="cc-quem"><small>Seu principal, Lv ${p.lv}</small><b>${esc(p.nome)}</b><span>${p.tipos.map(tipo).join('')}</span><small>${n ? `Tem vantagem em ${n} ${n === 1 ? 'caçada aberta' : 'caçadas abertas'}` : 'Sem vantagem nas caçadas abertas agora'}</small></span><span class="cc-liga">${e.vant === 'eu' ? '✓ Mostrando' : 'Mostrar'}</span></button>`;
    }
    const todas = () => `${doPrincipalBotao()}<div class="cc-filtros"><input type="search" data-busca aria-label="Buscar caçada, pokémon ou tipo" placeholder="Buscar caçada, pokémon ou tipo" value="${esc(e.busca)}"><select data-clima aria-label="Clima"><option value="">Todos os climas</option><option value="normal"${e.clima === 'normal' ? ' selected' : ''}>Sem clima</option>${CLIMAS.map(([t, k]) => `<option value="${k}"${e.clima === k ? ' selected' : ''}>${t[0].toUpperCase()}${t.slice(1)}</option>`).join('')}</select><select data-vant aria-label="Vantagem de tipo"><option value="">Qualquer vantagem</option>${d.principal ? `<option value="eu"${e.vant === 'eu' ? ' selected' : ''}>Boas pro meu ${esc(d.principal.nome)}</option>` : ''}${Object.entries(d.tipos).map(([t, x]) => `<option value="${t}"${e.vant === t ? ' selected' : ''}>Boas pra golpe ${esc(x.nome)}</option>`).join('')}</select>${d.dentro ? `<label class="cc-chave"><input type="checkbox" data-abertas${e.abertas ? ' checked' : ''}><span>Só as abertas</span></label>` : ''}${d.nivel ? `<label class="cc-chave"><input type="checkbox" data-someu${e.soMeu ? ' checked' : ''}><span>Só as boas pro meu nível</span></label>` : ''}</div><div data-lista>${listaTodas()}</div>`;

    // ---------- Skins ----------
    function falta(ate) { const h = Math.max(0, (ate - Date.now()) / 3600000); return h >= 48 ? `${Math.floor(h / 24)} dias` : `${Math.max(1, Math.floor(h))} h`; }
    function skins() {
      const t = d.temporada, tenho = t.lista.filter((x) => x.tem).length, ondeDa = (sp) => d.cacadas.filter((h) => h.skins.includes(sp) && segura(h)).length || d.cacadas.filter((h) => h.skins.includes(sp)).length;
      const melhores = d.cacadas.filter((h) => h.skinDia > 0 && segura(h)).sort((a, b) => b.skinDia - a.skinDia).slice(0, 5);
      const x = e.skin && t.lista.find((y) => y.sp === e.skin);
      if (x) {
        const l = d.cacadas.filter((h) => h.skins.includes(x.sp)).map((h) => ({ h, p: h.sps.find(([sp]) => sp === x.sp)[1], ok: segura(h) })).sort((a, b) => b.ok - a.ok || b.p - a.p || a.h.nivel - b.h.nivel);
        return `${voltar}<div class="cc-vitrine"><img src="${figuraSkin(x.skin)}" alt=""><div><b>${esc(x.nome)}</b><small>de ${esc(t.nome)}</small><span>${x.tipos.map(tipo).join('')}</span><em>${x.tem ? '✓ Você já tem' : '+3% de força pra quem vestir'}</em></div></div><h3>Onde caçar</h3>${l.length ? `<div class="cc-grade">${l.slice(0, 30).map(({ h, p }) => cartao(h).replace('<span class="cc-selos">', `<span class="cc-selos"><em class="pct">${p}% são ${esc(x.nome)}</em>`)).join('')}</div>` : aviso(`${esc(x.nome)} não aparece em nenhuma caçada. Caçando, não dá pra conseguir essa.`)}`;
      }
      return `<div class="cc-festa"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><img src="${figuraSkin(t.lista[Math.min(3, t.lista.length - 1)].skin)}" alt=""><div><small>Skins de ${esc(t.nome)}</small><b>Acaba em ${falta(t.ate)}</b><span>${d.dentro ? `Você tem ${tenho} de ${t.lista.length}` : `${t.lista.length} skins`}. Depois não voltam.</span></div></div>
        ${melhores.length ? `<h3>Melhores lugares <small>${d.dentro ? 'pras que faltam' : ''}</small></h3><ol class="cc-rank">${melhores.map((h, i) => `<li><button data-caca="${esc(h.id)}" style="${fundo(h.nome)}"><i>${i + 1}</i><span class="cc-quem"><b>${esc(h.nome)}</b><small>Lv ${h.nivel} · ${h.skinFalta.map(nomeDe).join(', ')}</small><span class="cc-eles">${h.skinFalta.map((sp) => `<img class="cc-skin" src="${figuraSkin(`${sp}-${t.id}`)}" alt="">`).join('')}</span></span><span class="cc-num"><b>${n0(h.skinCada)}</b><small>vencidos por skin</small></span></button></li>`).join('')}</ol>` : d.dentro && tenho === t.lista.length ? aviso('Você já tem todas. 🎉') : ''}
        <h3>Todas <small>toque pra ver onde caçar</small></h3><div class="cc-album">${t.lista.map((x) => `<button data-skin="${esc(x.sp)}" class="${x.tem ? 'tem' : ''}"><img src="${figuraSkin(x.skin)}" alt="" loading="lazy"><b>${esc(x.nome)}</b><small>${x.tem ? '✓ sua' : ondeDa(x.sp) ? `${ondeDa(x.sp)} ${ondeDa(x.sp) === 1 ? 'lugar' : 'lugares'}` : 'não é selvagem'}</small></button>`).join('')}</div>
        <p class="cc-nota">Em média, 1 em ${n0(t.veste)} aparece vestido e 1 em ${n0(t.cai)} deixa a skin cair. O PokeDeck avisa quando acontecer com uma conta sua.</p>`;
    }

    // ---------- Uma caçada por dentro ----------
    function porDentro() {
      const h = d.cacadas.find((x) => x.id === e.dentro.id), r = e.dentro.r;
      if (!h) return `${voltar}${aviso('Essa caçada não está mais na lista.')}`;
      const tem = (sp) => h.novas && !h.novas.includes(sp), contra = new Map(((r && r.contra) || []).map((x) => [x.sp, x]));
      return `${voltar}<div class="cc-capa ${classe(h.nome)}" style="${fundo(h.nome)}">${h.sps.slice(0, 4).map(([sp]) => anda(sp)).join('')}<span><b>${esc(h.nome)}</b><i>Lv ${h.nivel}</i></span></div><p class="cc-selos">${selos(h)}</p>
        <div class="cc-resumo">${tiposDela(h, 5)}${doPrincipal(h)}</div>${podeIr(h) ? `<button class="cc-ir" data-ir="${esc(h.id)}">Ir pra ${esc(h.nome)}</button>` : ''}${d.dentro && d.nivel ? `<button class="cc-mais" data-timepra="${esc(h.id)}">Montar o melhor time pra cá</button><button class="cc-mais" data-rotapra="${esc(h.id)}">Montar a rotação pra cá</button>` : ''}
        ${d.dentro && d.nivel ? `<div class="cc-fatos"><p style="--c:#ffcb3d"><b>${h.xp === null ? '–' : curto(h.xp)}</b><small>${h.fator === 0 ? 'de XP no seu nível' : 'XP/h estimado'}</small></p><p style="--c:#c78bff"><b>${h.a ? n1(h.dia.a) : 'não'}</b><small>${h.a ? 'Tier A por dia' : `nasce Tier A (só Lv ${d.aDe}+)`}</small></p>${h.recorde ? `<p style="--c:#45e39b"><b>${curto(h.recorde.xph)}</b><small>seu recorde${h.recorde.antigo ? ' de antes da 0.56' : ''}</small></p>` : h.bando ? `<p style="--c:#5fb4ff"><b>${esc(h.bando.replace('-', ' a '))}</b><small>juntos por vez</small></p>` : ''}</div>` : ''}
        <h3>Quem aparece</h3><div class="cc-bichos">${h.sps.map(([sp, p]) => { const x = d.especies[sp], c = contra.get(sp); return `<div style="--c:${esc((d.tipos[x.tipos[0]] || {}).cor || '#888')}">${mini(sp)}<span class="cc-quem"><b>${esc(x.nome)}${h.novas ? (tem(sp) ? ' <i class="ja" title="Já está na sua Pokédex">✓</i>' : ' <i class="novo">nova</i>') : ''}${h.skins.includes(sp) ? ' <i class="skin">skin</i>' : ''}</b><span>${x.tipos.map(tipo).join('')}</span></span><span class="cc-num"><b>${p}%</b>${c ? `<small class="${c.vezes > 1 ? 'bom' : c.vezes < 1 ? 'ruim' : ''}">${esc(c.golpe)} ${c.vezes === 0.5 ? '½' : c.vezes}x</small>` : ''}</span></div>`; }).join('')}</div>
        ${r && r.melhores && r.melhores.length ? `<h3>Quem bate mais aqui <small>dos seus</small></h3><div class="cc-meus">${r.melhores.map((m) => linhaMeu({ ...m, extra: `${n0(m.dps)} de dano/s`, lado: m.encaixe >= 1.25 ? '<em class="bom">pega forte</em>' : m.encaixe < 0.8 ? '<em class="ruim">pega fraco</em>' : '' })).join('')}</div>` : !r ? aviso('Comparando os seus pokémon...') : ''}`;
    }

    // ---------- Meus pokémon: IV pra caçada e fusão ----------
    const corNota = (n) => (n >= 80 ? '#45e39b' : n >= 60 ? '#9be15d' : n >= 40 ? '#ffcb3d' : n >= 20 ? '#ff9f5a' : '#ff6b7a');
    const linhaMeu = (m) => `<button class="cc-meu" data-meu="${m.u}">${mini(m.sp)}<span class="cc-quem"><b>${m.sh ? '<i class="shiny">✦</i> ' : ''}${esc(m.nome)}${m.fu ? ` <i class="fu">+${m.fu}</i>` : ''}</b><small>Lv ${m.lv}${m.tier ? ` · Tier ${esc(m.tier)}` : ''}${m.noTime ? ' · no time' : ''}${m.extra ? ` · ${m.extra}` : ''}</small></span>${m.lado || ''}</button>`;
    const ORDENS = { nota: ['Nota de caçada', (m) => m.nota ?? -1], dps: ['Dano por segundo', (m) => m.dps], soma: ['Soma dos IVs', (m) => m.soma ?? -1], lv: ['Nível', (m) => m.lv] };
    function listaMeus() {
      const q = limpo(e.buscaMeus), l = meus.lista.filter((m) => (!e.pares || m.par) && (!q || limpo(m.nome).includes(q) || limpo(m.especie).includes(q))).sort((a, b) => ORDENS[e.ordem][1](b) - ORDENS[e.ordem][1](a) || b.lv - a.lv);
      return `<div class="cc-meus">${l.slice(0, e.quantosMeus).map((m) => linhaMeu({ ...m, extra: e.ordem === 'dps' ? `${n0(m.dps)} de dano/s` : m.soma === null ? '' : `IV ${m.soma} de 186`, lado: `${m.par ? '<em class="par">dá pra fundir</em>' : ''}${m.nota === null ? '' : `<span class="cc-anel" style="--c:${corNota(m.nota)};--p:${m.nota}%"><b>${m.nota}</b></span>`}` })).join('') || aviso(e.pares ? 'Você não tem dois iguais (mesma espécie, Tier e fusão) agora.' : 'Nenhum pokémon com esse nome.')}</div>${l.length > e.quantosMeus ? '<button class="cc-mais" data-maismeus>Mostrar mais</button>' : ''}`;
    }
    function dosMeus() {
      if (!meus) return aviso('Lendo os seus pokémon no jogo...');
      if (!meus.ok) return aviso(esc(meus.erro));
      return `<p class="cc-nota">A nota de caçada vai de 0 a 100 e conta só o IV que vira dano: Velocidade e o ataque que os golpes dele usam. Defesa quase não muda nada caçando.</p><div class="cc-filtros"><input type="search" data-buscameus aria-label="Buscar pokémon" placeholder="Buscar pokémon" value="${esc(e.buscaMeus)}"><select data-ordem aria-label="Ordenar por">${Object.entries(ORDENS).map(([k, [n]]) => `<option value="${k}"${k === e.ordem ? ' selected' : ''}>${n}</option>`).join('')}</select><label class="cc-chave"><input type="checkbox" data-pares${e.pares ? ' checked' : ''}><span>Só os que dá pra fundir</span></label></div><div data-lista>${listaMeus()}</div>`;
    }
    function umMeu() {
      const m = e.dentro.r;
      if (!m) return `${voltar}${aviso('Fazendo as contas...')}`;
      if (!m.ok) return `${voltar}${aviso(esc(m.erro))}`;
      const f = m.fusao, cor = ((d || meus).tipos[m.tipos[0]] || {}).cor || '#888', temAlgo = f.passos.length > 0;
      return `${voltar}<div class="cc-ficha" style="--c:${esc(cor)}"><span class="cc-pose">${anda(m.sp, m.sh)}</span><div><b>${m.sh ? '✦ ' : ''}${esc(m.nome)}${m.fu ? ` +${m.fu}` : ''}</b><small>Lv ${m.lv}${m.tier ? ` · Tier ${esc(m.tier)}` : ''}</small><span>${m.tipos.map(tipo).join('')}</span></div>${m.nota === null ? '' : `<span class="cc-anel grande" style="--c:${corNota(m.nota)};--p:${m.nota}%"><b>${m.nota}</b><small>caçada</small></span>`}</div>
        <div class="cc-fatos"><p style="--c:#ff9f5a"><b>${n0(m.dps)}</b><small>de dano por segundo</small></p><p style="--c:#45e39b"><b>${n0(m.vida)}</b><small>de vida</small></p><p style="--c:#5fb4ff"><b>${n1(m.intervalo / 1000)} s</b><small>entre ataques</small></p></div>
        <h3>O IV que pesa na caçada</h3><div class="cc-pesos">${m.pesos.sort((a, b) => b.pct - a.pct).map((p) => `<p class="${p.pct < 1 ? 'nada' : ''}"><span>${STATUS[p.i]}</span><i style="--p:${Math.max(3, ((p.iv || 0) / 31) * 100)}%"></i><b>${p.iv === null ? '–' : p.iv}<small> de 31</small></b><em>${p.pct < 1 ? 'quase não muda' : `vale até ${n1(p.pct)}% de dano`}</em></p>`).join('')}</div>
        <h3>De onde vem o dano</h3><div class="cc-golpes">${m.golpes.filter((g) => g.parte > 0).sort((a, b) => b.parte - a.parte).map((g) => `<p style="--c:${esc(((d || meus).tipos[g.tipo] || {}).cor || '#888')};--p:${g.parte}%"><b>${esc(g.nome)}</b><small>${g.fisico ? 'usa Ataque' : 'usa Ataque Esp.'}</small><em>${g.parte}%</em></p>`).join('')}</div>
        <h3>Fusão ${f.tier ? `<small>Tier ${esc(f.tier)} vai até +${f.teto}</small>` : ''}</h3>${temAlgo ? `<p class="cc-tenho">${item('dna_splicers')}<span>${f.copias ? `Você tem o equivalente a <b>${n0(f.copias)}</b> ${f.copias === 1 ? 'cópia livre' : 'cópias livres'} dele no mesmo Tier.` : 'Você não tem nenhuma cópia livre dele no mesmo Tier agora.'}${m.doces !== null && m.ouro !== null ? ` Na conta: ${n0(m.doces)} doces e ${curto(m.ouro)} PokeGold.` : ''}</span></p>
        <div class="cc-fusao">${f.passos.map((p) => { const da = f.copias >= p.iguais && (m.doces === null || m.doces >= p.docesTotal) && (m.ouro === null || m.ouro >= p.ouroTotal); return `<div class="${da ? 'da' : ''}"><span class="cc-nivel">+${p.n}</span><span class="cc-chance" style="--p:${p.chance * 100}%"><b>${n0(p.chance * 100)}%</b><small>de chance por vez</small></span><span class="cc-ganho"><b>+${n1(p.forca)}%</b><small>de força</small></span><p><span>${item('rare_candy')}${n0(p.docesTotal)}</span><span><img class="cc-item" src="${J}/ui/ico-b/ui-moeda.png" alt="">${curto(p.ouroTotal)}</span><span>${item('poke_ball')}${n0(p.iguais)} ${p.iguais === 1 ? 'igual' : 'iguais'}</span></p></div>`; }).join('')}</div>
        <p class="cc-nota">O custo é o total médio pra sair de +${f.tem} e chegar em cada nível, já contando as falhas. Cada tentativa gasta 10 doces e 1.000 PokeGold vezes o nível, mesmo quando falha, e os dois pokémon continuam com você. Pode sair mais barato ou mais caro, conforme a sorte.</p>` : aviso(f.tier ? `Ele já está no máximo do Tier ${esc(f.tier)}: +${f.teto}.` : 'Não consegui ler o Tier dele.')}`;
    }

    // ---------- De quando são os dados do jogo ----------
    const quando = (t) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    const quantos = (n, um, varios) => (n ? `${n0(n)} ${n === 1 ? um : varios}` : '');
    const mudou = () => { const m = d.jogo && d.jogo.mudou; return m ? `<p class="cc-mudou"><b>O jogo mudou, e o PokeDeck já acompanhou.</b> ${[quantos(m.cacadas, 'caçada com pokémon trocados', 'caçadas com pokémon trocados'), quantos(m.especies, 'pokémon com status ou golpes novos', 'pokémon com status ou golpes novos')].filter(Boolean).join(' e ')}, lidos do jogo em ${quando(m.em)}.</p>` : ''; };
    const deQuando = () => (!d.jogo ? '' : d.jogo.aproximado ? '<p class="cc-nota">O jogo mudou uma conta que o PokeDeck ainda não conhece. A lista está certa, mas a ordem e o XP/h podem ficar um pouco fora até a próxima versão do PokeDeck.</p>' : d.jogo.em ? `<p class="cc-nota">Dados do jogo de ${quando(d.jogo.em)}. Quando ele muda, o PokeDeck lê de novo sozinho.</p>` : '');

    // ---------- Andamento ----------
    function desenhar() {
      if (!d) return;
      if (e.dentro) return por(e.dentro.id ? porDentro() : umMeu());
      if (e.aba === 'skins' && !d.temporada) e.aba = 'plano';
      const rota = ['plano', 'time', 'rota', 'todas'].includes(e.aba);
      por(`${abas()}<div class="cc-corpo">${rota ? mudou() : ''}${{ plano, time: melhorTime, rota: rotacao, todas, skins, meus: dosMeus }[e.aba]()}${rota ? deQuando() : ''}</div>`);
    }
    const topo = () => { (op.rola || el).scrollTop = 0; };
    async function pedir(p) { try { return await op.pedir({ ...p, conta: op.conta() }); } catch (er) { return { ok: false, erro: er && er.name === 'TimeoutError' ? 'O PC demorou pra responder. Tente de novo.' : 'Não consegui falar com o PokeDeck. Tente de novo.' }; } }
    // Devolve '' quando leu, o motivo quando não deu e null quando outra leitura tomou o lugar desta.
    async function carregar(novo) {
      const minha = ++vez, conta = op.conta();
      if (dono !== conta) { dono = conta; d = null; meus = null; fo = null; foVez++; ro = null; roVez++; e.praRota = ''; e.pra = ''; e.qualTime = 0; e.dentro = null; por(aviso('Lendo as caçadas...')); }
      const r = await pedir({ op: 'tela', novo: !!novo });
      if (minha !== vez) return null;
      if (!r || !r.ok) { const erro = (r && r.erro) || 'Não consegui ler as caçadas.'; if (!d) por(aviso(esc(erro))); return erro; }
      // Uma leitura que falhou no meio não apaga as contas que já estavam na tela.
      if (!(d && d.dentro && !r.dentro && r.erro)) d = r;
      if (e.aba === 'meus') await lerMeus(minha); else if (e.aba === 'time' && (!fo || novo) && !e.dentro) await lerTime(); else if (e.aba === 'rota' && !e.dentro && !ida.open && (!ro || novo || (ro.ok && !e.praRota && r.dentro && r.agora && r.agora !== ro.id) || (!ro.ok && ro.semCaca && r.agora))) await lerRota(novo); else if (!digitando()) desenhar(); else if (e.aba === 'todas' && !e.dentro) lista(); // com a busca ou um filtro em uso, só a lista muda
      if (minha !== vez) return null;
      const ruim = r.erro || (e.aba === 'time' && fo && !fo.ok && fo.erro) || (e.aba === 'rota' && ro && !ro.ok && ro.erro) || (e.aba === 'meus' && meus && !meus.ok && meus.erro);
      return ruim || (r.dentro ? '' : 'Essa conta está fora do jogo.');
    }
    const digitando = () => el.contains(document.activeElement) && document.activeElement.matches('input[type=search], select');
    async function lerMeus(minha = vez) { const r = await pedir({ op: 'pokemon' }); if (minha !== vez) return; if (!(meus && meus.ok && !r.ok)) meus = r; if (!digitando()) desenhar(); }
    // ---------- Ir pra uma caçada: pergunta antes, porque muda a conta de lugar no jogo ----------
    const ida = document.createElement('dialog'); ida.className = 'cc-ida'; ida.setAttribute('aria-labelledby', 'cc-ida-t'); document.body.append(ida);
    let indo = null;
    const naIda = (h, texto, botoes, jeito = '') => { ida.innerHTML = `<div class="cc-capa ${classe(h.nome)}" style="${fundo(h.nome)}">${h.sps.slice(0, 3).map(([sp]) => anda(sp)).join('')}</div><h2 id="cc-ida-t">${texto[0]}</h2><p class="${jeito}" role="status">${texto[1]}</p><div class="cc-botoes">${botoes}</div>`; };
    function irPara(h) {
      if (!h || (op.antes && !op.antes())) return;
      if (!indo) { ida.caca = h; naIda(h, [`Levar ${esc(op.nome())} pra ${esc(h.nome)}?`, `Lv ${h.nivel}. ${h.risco === 'pesada' ? 'O jogo diz que essa caçada é pesada pro seu time: ele pode desmaiar.' : h.risco === 'cansa' || h.risco === 'acima' ? 'O time pode desmaiar mais do que na de agora.' : 'A conta sai da caçada de agora.'}`], '<button data-nao>Agora não</button><button class="sim" data-sim>Ir agora</button>', h.risco === 'pesada' ? 'ruim' : ''); }
      if (!ida.open) ida.showModal();
    }
    async function mudar(h, antes = '') {
      indo = h; naIda(h, [`Indo pra ${esc(h.nome)}...`, 'O PokeDeck está trocando no jogo. Leva alguns segundos.'], '<i class="cc-bola"></i>');
      let r; try { r = await op.mudar(h.id); } catch (er) { r = { ok: false, erro: er && er.name === 'TimeoutError' ? 'O PC demorou pra responder. Veja se a conta mudou de lugar.' : 'Não consegui falar com o PokeDeck. Tente de novo.' }; }
      indo = null; const ok = !!(r && r.ok);
      naIda(h, [ok ? 'Chegou!' : 'Não deu pra ir', ok ? `${esc(op.nome())} já está em ${esc(h.nome)}.` : `${antes}${esc((r && r.erro) || 'O jogo não respondeu.')}`], '<button class="sim" data-nao>Fechar</button>', ok ? 'bom' : 'ruim');
      carregar(true);
    }
    // ---------- Usar o time: também só depois da confirmação ----------
    function usarTime() {
      const x = fo && fo.ok && fo.lista[e.qualTime];
      if (!x || indo || (op.antes && !op.antes())) return;
      const h = d.cacadas.find((y) => y.id === x.id), sai = fo.antes.filter((u) => !x.time.some((m) => m.u === u)).length, entra = x.time.filter((m) => m.novo);
      ida.time = { x, h, antes: fo.antes };
      naIda({ nome: x.nome, sps: x.time.slice(0, 3).map((m) => [m.sp]) }, [`Usar este time em ${esc(op.nome())}?`, `${esc(x.time[0].nome)} vai pra campo.${entra.length ? ` ${entra.length === 1 ? 'Entra' : 'Entram'} ${esc(entra.map((m) => m.nome).join(', '))}${sai ? ` e ${sai} ${sai === 1 ? 'volta' : 'voltam'} pro PC do jogo` : ''}.` : ''} Os escolhidos ficam fixos: o jogo não troca eles sozinho.`], `<button data-nao>Agora não</button><button class="${h && podeIr(h) ? '' : 'sim'}" data-timesim>Só o time</button>${h && podeIr(h) ? `<button class="sim" data-timesim data-eir>Time e caçada</button>` : ''}`);
      ida.showModal();
    }
    async function montarTime({ x, h, antes }, irJunto) {
      indo = { nome: x.nome, sps: x.time.slice(0, 3).map((m) => [m.sp]) }; const capa = indo;
      naIda(capa, ['Trocando o time...', 'O PokeDeck está pedindo a troca ao jogo. Leva alguns segundos.'], '<i class="cc-bola"></i>');
      const falha = (er) => ({ ok: false, erro: er && er.name === 'TimeoutError' ? 'O PC demorou pra responder. Confira o time no jogo antes de tentar de novo.' : 'Não consegui falar com o PokeDeck. Confira o time no jogo antes de tentar de novo.' });
      let r; try { r = await op.montar({ uids: x.time.map((m) => m.u), u: x.time[0].u, antes }); } catch (er) { r = falha(er); }
      const ok = !!(r && r.ok);
      fo = null; foVez++; ro = null; roVez++; e.qualTime = 0;
      if (ok && irJunto) { indo = null; return mudar(h, `O time já trocou. `); }
      indo = null; naIda(capa, [ok ? 'Time pronto!' : 'Não deu pra trocar', ok ? `${esc(x.time[0].nome)} está em campo.` : esc((r && r.erro) || 'O jogo não respondeu.')], '<button class="sim" data-nao>Fechar</button>', ok ? 'bom' : 'ruim');
      carregar(true);
    }
    // ---------- Usar a rotação: salva os cartões do jogo, também só depois da confirmação ----------
    function usarRota() {
      if (!ro || !ro.ok || indo || (op.antes && !op.antes())) return;
      ida.rota = ro;
      naIda({ nome: ro.nome, sps: ro.lista.slice(0, 3).map((m) => [m.sp]) }, [`Usar esta rotação em ${esc(op.nome())}?`, `${ro.tinha ? 'Os cartões que você tem hoje em Quem entra em campo são trocados por estes.' : 'O PokeDeck preenche os cartões de Quem entra em campo do jogo.'} Quem troca os pokémon na caçada é o próprio jogo.${ro.aqui ? '' : ` A conta não está em ${esc(ro.nome)} agora: os cartões ficam prontos pra quando ela for.`}`], '<button data-nao>Agora não</button><button class="sim" data-rotasim>Usar</button>');
      ida.showModal();
    }
    async function salvarRota(x, volta) {
      indo = { nome: x.nome, sps: x.lista.slice(0, 3).map((m) => [m.sp]) }; const capa = indo;
      naIda(capa, [volta ? 'Voltando como estava...' : 'Salvando a rotação...', 'O PokeDeck está pedindo ao jogo. Leva alguns segundos.'], '<i class="cc-bola"></i>');
      let r; try { r = await op.rodar(volta ? { cartoes: x.antes, antes: x.cartoes } : { cartoes: x.cartoes, antes: x.antes }); } catch (er) { r = { ok: false, erro: er && er.name === 'TimeoutError' ? 'O PC demorou pra responder. Confira Quem entra em campo no jogo antes de tentar de novo.' : 'Não consegui falar com o PokeDeck. Tente de novo.' }; }
      const ok = !!(r && r.ok);
      indo = null; naIda(capa, [ok ? (volta ? 'Voltou como estava' : 'Rotação salva!') : 'Não deu pra salvar', ok ? (volta ? 'Os cartões de antes estão de volta no jogo.' : 'O jogo já troca os pokémon sozinho nessa caçada.') : esc((r && r.erro) || 'O jogo não respondeu.')], `${ok && !volta ? '<button data-rotavolta>Desfazer</button>' : ''}<button class="sim" data-nao>Fechar</button>`, ok ? 'bom' : 'ruim');
      lerRota(true);
    }
    ida.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b && 'rotasim' in b.dataset) salvarRota(ida.rota); else if (b && 'rotavolta' in b.dataset) salvarRota(ida.rota, true); else if (b && 'timesim' in b.dataset) montarTime(ida.time, 'eir' in b.dataset); else if (b && 'sim' in b.dataset) mudar(ida.caca); else if (ev.target === ida || (b && 'nao' in b.dataset)) ida.close(); });
    let ondeEstava = 0;
    async function entrar(novo, pedido) {
      if (!e.dentro) ondeEstava = (op.rola || el).scrollTop;
      const antes = e.dentro; e.dentro = { ...novo, antes, r: null }; const meuDentro = e.dentro;
      desenhar(); topo();
      const r = await pedir(pedido);
      if (e.dentro === meuDentro) { meuDentro.r = r; desenhar(); }
    }
    const lista = () => { const x = el.querySelector('[data-lista]'); if (x) { x.innerHTML = e.aba === 'todas' ? listaTodas() : listaMeus(); el.dataset.html = ''; } };
    el.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b || !el.contains(b)) return;
      const x = b.dataset;
      if (x.aba) { e.aba = x.aba; e.skin = ''; desenhar(); topo(); if (x.aba === 'meus' && !meus) lerMeus(); if (x.aba === 'time' && !fo) lerTime(); if (x.aba === 'rota' && (!ro || !ro.ok)) lerRota(); }
      else if (x.meta) { e.meta = x.meta; desenhar(); }
      else if ('timepra' in x) { e.pra = x.timepra; e.qualTime = 0; e.dentro = null; e.aba = 'time'; topo(); lerTime(); }
      else if (x.opcao) { e.qualTime = Number(x.opcao); desenhar(); topo(); }
      else if ('rotapra' in x) { e.praRota = x.rotapra; e.dentro = null; e.aba = 'rota'; topo(); lerRota(); }
      else if ('refazrota' in x) lerRota(true);
      else if ('rodar' in x) usarRota();
      else if ('refazer' in x) lerTime(true);
      else if ('montar' in x) usarTime();
      else if (x.caca) entrar({ id: x.caca }, { op: 'uma', id: x.caca });
      else if (x.meu) entrar({ u: Number(x.meu) }, { op: 'um', u: Number(x.meu) });
      else if (x.skin) { ondeEstava = (op.rola || el).scrollTop; e.skin = x.skin; desenhar(); topo(); }
      else if ('mais' in x) { e.quantas += PAGINA; lista(); }
      else if ('maismeus' in x) { e.quantosMeus += PAGINA; lista(); }
      else if (x.ir) irPara(d.cacadas.find((h) => h.id === x.ir));
      else if ('vanteu' in x) { e.vant = e.vant === 'eu' ? '' : 'eu'; e.quantas = PAGINA; desenhar(); }
      else if ('voltar' in x) { if (e.dentro) e.dentro = e.dentro.antes; else e.skin = ''; desenhar(); if (!e.dentro) (op.rola || el).scrollTop = ondeEstava; }
    });
    el.addEventListener('input', (ev) => {
      const x = ev.target.dataset;
      if ('busca' in x) { e.busca = ev.target.value; e.quantas = PAGINA; lista(); } else if ('buscameus' in x) { e.buscaMeus = ev.target.value; e.quantosMeus = PAGINA; lista(); }
    });
    el.addEventListener('change', (ev) => {
      const x = ev.target.dataset, v = ev.target;
      if ('clima' in x) { e.clima = v.value; e.quantas = PAGINA; lista(); } else if ('vant' in x) { e.vant = v.value; e.quantas = PAGINA; v.blur(); desenhar(); } else if ('abertas' in x) { e.abertas = v.checked; e.quantas = PAGINA; lista(); } else if ('ordem' in x) { e.ordem = v.value; lista(); }
      else if ('someu' in x) { e.soMeu = v.checked; e.quantas = PAGINA; lista(); } else if ('pares' in x) { e.pares = v.checked; lista(); }
      else if ('pesadas' in x) { e.pesadas = v.checked; desenhar(); }
    });
    return { carregar, abrir: (aba) => { if (ABAS[aba]) { e.aba = aba; e.dentro = null; e.skin = ''; desenhar(); } }, estado: e };
  }
  return { montar };
})();
