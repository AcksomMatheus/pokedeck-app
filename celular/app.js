// 📱 Página do celular: mostra o que o PokeDeck do PC manda, troca de rota quando você confirma e liga os avisos.
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const saudacao = () => { const h = new Date().getHours(); return h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
// Com o zoom de página do Safari ligado, a tela fica com mais (ou menos) pixels do que o iPhone tem: o style.css usa essa conta.
function medirZoom() { const w = innerWidth > innerHeight ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height); document.documentElement.style.setProperty('--zoom', navigator.standalone && w ? Math.max(1, innerWidth / w).toFixed(3) : 1); }
medirZoom(); addEventListener('resize', medirZoom);
const TITULOS = { agora: 'Agora', cacadas: 'Caçadas', capturas: 'Capturas' };
const n0 = (n) => Math.round(n).toLocaleString('pt-BR');
const plural = (n, um, varios) => `${n0(n)} ${n === 1 ? um : varios}`;
function curto(n) {
  if (!Number.isFinite(n)) return '–';
  const f = (v, c) => v.toLocaleString('pt-BR', { maximumFractionDigits: c });
  if (n >= 999950) return `${f(n / 1e6, 2)} mi`;
  return n >= 1000 ? `${f(n / 1000, n < 99950 ? 1 : 0)} mil` : f(n, 0);
}
const horas = (ms) => { const m = Math.floor((ms || 0) / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
function quando(t) {
  const d = new Date(t), hm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? hm : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hm}`;
}
const sprite = (sp) => `https://pokehunt.com.br/assets/pokemon/gba/front/${encodeURIComponent(sp)}.png`;
const foto = (u) => (/^(https:|data:image\/)/.test(u || '') ? `<img class="foto" src="${esc(u)}" alt="" loading="lazy">` : '<span class="foto"></span>');
document.addEventListener('error', (e) => {
  const i = e.target;
  if (i.tagName !== 'IMG') return;
  if (i.dataset.reserva) { i.src = i.dataset.reserva; delete i.dataset.reserva; } else i.style.visibility = 'hidden';
}, true);

let pagina = 'agora', ultimoOk = 0, contas = [], lidas = [], capPagina = 0, pedido = 0, podeTrocar = false, comAvisos = false, comTermos = false, skins = new Map();

class Fora extends Error {}
async function pegar(rota, corpo, prazo = 12000) {
  const r = await fetch(rota, { ...(corpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : {}), signal: AbortSignal.timeout(prazo) });
  if (r.status === 401) { mostrarEntrada(); throw new Fora(); }
  if (!r.ok) throw new Error(r.status);
  ultimoOk = Date.now();
  return r.json();
}
function mostrarEntrada() { for (const d of document.querySelectorAll('dialog[open]')) d.close(); $('#abrindo').hidden = true; $('#app').hidden = true; $('#entrar').hidden = false; }
function vivo(ruim) {
  const el = $('#vivo');
  el.classList.toggle('ruim', !!ruim);
  el.textContent = !ruim ? 'ao vivo' : ultimoOk ? `sem conexão desde ${quando(ultimoOk)}` : 'sem conexão com o PC';
}

// ---------- Agora ----------
function conselho(a) {
  const c = a.conselho, alvo = c.alvo;
  if (c.tipo === 'fora') return '';
  if (c.tipo === 'medindo') return '<p class="conselho"><i class="sinal relogio"></i><span class="cresce">Medindo o XP/h pra comparar com os outros locais.</span></p>';
  if (c.tipo === 'sembase') return '<p class="conselho"><i class="sinal">?</i><span class="cresce"><b>Ainda não dá pra comparar</b><small>Cace 1 hora seguida em outro local, com o mesmo pokémon, pra ele entrar na conta.</small></span></p>';
  const com = `${esc(alvo.local)}: ${curto(alvo.xph)} XP/h com ${alvo.shiny ? '✦ ' : ''}${esc(alvo.pokemon)}${alvo.nivel ? ` ${esc(alvo.nivel)}` : ''}`;
  return c.tipo === 'trocar'
    ? `<${podeTrocar ? `button data-melhor="${esc(a.id)}" aria-haspopup="dialog"` : 'p'} class="conselho trocar"><i class="sinal">+${c.pct}%</i><span class="cresce"><b>Vale mudar pra ${esc(alvo.local)}</b><small>${com}</small></span>${podeTrocar ? seta : ''}</${podeTrocar ? 'button' : 'p'}>`
    : `<p class="conselho ficar"><i class="sinal">✓</i><span class="cresce"><b>Continue aqui</b><small>O melhor dos outros locais é ${com}</small></span></p>`;
}
// Os botões de cada conta: a figura, o nome e, embaixo, como está agora. Os do Extras entram na mesma grade.
const figura = (nome) => `<img class="px" src="${JOGO}/pokemon/gba/items/${nome}.png" alt="">`;
const seta = '<svg class="seta" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
function atalhosDaConta(a, local, mais = '') {
  const id = esc(a.id), eu = (contas.find((c) => c.id === a.id) || {}).eu, sp = eu && eu.sp, vem = (a.selvagens || [])[0];
  return `<div class="ex-atalhos">
    <button data-time="${id}" style="--c:#4d8dff" aria-haspopup="dialog"><span class="fig">${sp ? mini(sp) : figura('lucky_egg')}</span><b>Time</b><small>${a.poke ? esc(a.poke.nome) : 'e status'}</small></button>
    <button data-bolas="${id}" class="bolas" style="--c:#ff5a5f" aria-haspopup="dialog"><span class="fig">${figura('ultra_ball')}</span><b>Pokébolas</b><small>Suas regras</small></button>
    ${podeTrocar ? `<button data-trocar="${id}" class="ir" style="--c:#35c98a;${fundoDe(local, vem && vem.tipos[0])}" aria-haspopup="dialog"><span class="fig">${vem ? mini(vem.sp) : ''}</span><b>Trocar rota</b><small>${esc(local || 'Escolher')}</small></button>` : ''}${mais}</div>`;
}

// ---------- Cenas ----------
// Figuras, fundos e ícones são os do próprio jogo, baixados do site dele.
const JOGO = 'https://pokehunt.com.br/assets';
const ICONE_TIPO = { normal: 'normal', fogo: 'fire', agua: 'water', planta: 'grass', eletrico: 'electric', gelo: 'ice', lutador: 'fighting', venenoso: 'poison', terrestre: 'ground', voador: 'flying', psiquico: 'psychic', inseto: 'bug', pedra: 'rock', fantasma: 'ghost', dragao: 'dragon', sombrio: 'dark', aco: 'steel', fada: 'fairy' };
const animado = (sp, shiny) => `${JOGO}/pokemon/battle/${shiny ? 'shiny/' : ''}${encodeURIComponent(sp)}.gif`;
const mini = (sp) => `<i class="mini" style="--i:url(${JOGO}/pokemon/gba/icons/${encodeURIComponent(sp)}.png)"></i>`;
// O fundo sai do nome do local; sem pista no nome, do tipo mais comum dos selvagens.
const FUNDOS = [[/cave|mt\.|moon|tunnel|victory|path|chamber|ruin|caverna|t[uú]nel/i, 'cave'], [/hideout|mansion|tower|plant\b|silph|building|dojo|house|warehouse|b\d+f|\b\d+f\b|mans[aã]o|torre/i, 'building'], [/seafoam|underwater/i, 'underwater'], [/route (19|20|21)\b|\bsea\b|water|\bmar\b/i, 'water'], [/beach|island|sevii|praia|ilha/i, 'sand'], [/safari|forest|woods|grass|floresta/i, 'long_grass']];
const FUNDO_TIPO = { agua: 'pond', pedra: 'mountain', terrestre: 'mountain', fogo: 'mountain', planta: 'long_grass', inseto: 'long_grass', fantasma: 'building', psiquico: 'gym', eletrico: 'building' };
function fundoDe(local, tipo) {
  const f = FUNDOS.find(([re]) => re.test(local || ''));
  return `--fundo:url(${JOGO}/pokemon/gba/battle_bg/${f ? f[1] : FUNDO_TIPO[tipo] || 'plain'}.png)`;
}
const noite = () => { const h = new Date().getHours(); return h >= 19 || h < 6; };
const CHUVA = /chuva|tempestade|rain|storm/i;
// eu: { sp, shiny, img }; eles: as espécies que se revezam do outro lado.
function cena(eu, eles, local, tipo, { parada, mais = '' } = {}) {
  const figura = eu && (eu.sp ? animado(eu.sp, eu.shiny) : /^(https:|data:image\/)/.test(eu.img || '') ? eu.img : '');
  return `<div class="cena${parada ? ' parada' : figura && eles.length ? ' luta' : ''}" style="${fundoDe(local, tipo)}" data-eles="${esc(eles.join(','))}"><i class="${noite() ? 'noite' : 'sol'}"></i>
    ${eles.length && !parada ? `<span class="quem ele"><img src="${esc(animado(eles[0]))}" alt="" data-alto="80"></span>` : ''}
    ${figura ? `<span class="quem eu"><img src="${esc(figura)}" alt="" data-alto="124"${eu.sp ? ` data-reserva="${esc(eu.img || sprite(eu.sp))}"` : ''}></span>` : ''}
    <i class="golpe"></i>${CHUVA.test(local || '') ? '<i class="chuva"></i>' : ''}${eu && eu.shiny && !parada ? '<span class="brilho"><i></i><i></i><i></i></span>' : ''}${parada ? '<span class="zzz"><i>z</i><i>z</i><i>z</i></span>' : ''}${mais}</div>`;
}
// Cada figura tem um tamanho: aumenta as pequenas sem deixar as grandes saírem da cena.
document.addEventListener('load', (e) => { const i = e.target; if (i.dataset && i.dataset.alto) i.style.setProperty('--z', Math.min(1.8, i.dataset.alto / i.naturalHeight).toFixed(2)); }, true);
// Quando o selvagem sai de cena, entra o próximo.
document.addEventListener('animationiteration', (e) => {
  if (e.animationName !== 'selvagem') return;
  const eles = e.target.closest('.cena').dataset.eles.split(','), img = e.target.firstElementChild;
  if (eles.length < 2) return;
  const n = (Number(img.dataset.n || 0) + 1) % eles.length;
  img.dataset.n = n; img.style.visibility = ''; img.src = animado(eles[n]);
});
// Só mexe no que mudou: refazer tudo a cada 10 s reiniciaria as animações.
function por(el, html) { if (el._html !== html) { el._html = html; el.innerHTML = html; } }
const PARADO = matchMedia('(prefers-reduced-motion: reduce)');
function contarAte(el, alvo) {
  const de = el._n || 0;
  if (el._n === alvo) return;
  el._n = alvo;
  if (!alvo || PARADO.matches || document.hidden) { el.textContent = alvo ? curto(alvo) : '–'; return; }
  const t0 = performance.now(), passo = (t) => {
    if (el._n !== alvo) return;
    const k = Math.min(1, Math.max(0, (t - t0) / 900));
    el.textContent = curto(k < 1 ? de + (alvo - de) * (1 - (1 - k) ** 3) : alvo);
    if (k < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

function cenaDaConta(a) {
  const p = a.poke, tipo = a.selvagens[0] && a.selvagens[0].tipos[0];
  const linha = [a.nivel ? `Nível ${esc(a.nivel)}` : '', a.local ? esc(a.local) : 'Sem caçada'].filter(Boolean).join(' · ');
  return cena(p ? { sp: p.sp, shiny: p.shiny, img: a.img } : a.img ? { img: a.img } : null, a.selvagens.map((s) => s.sp), a.local, tipo, {
    parada: a.cor === 'bad' || !a.local,
    mais: `<div class="nome"><b>${esc(a.nome)}</b><small>${linha}</small></div><span class="estado ${esc(a.cor)}">${esc((a.aviso || (a.local ? 'caçando' : 'no jogo')).replace(/^[⚠⟳] /, ''))}</span>${a.bonusDia ? '<span class="com-bonus">▲ Tipo do dia</span>' : ''}`,
  });
}

// ---------- Tipo do dia ----------
const faltam = (ms) => { const m = Math.max(1, Math.ceil(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
function desenharTipoDia(t, com) {
  const el = $('#tipo-dia');
  el.hidden = !t;
  if (!t) return;
  const nomes = com.length > 1 ? `${com.slice(0, -1).join(', ')} e ${com[com.length - 1]} estão` : `${com[0]} está`, icone = `<img src="${JOGO}/ui/tipo/${esc(t.icone)}.png" alt="">`;
  el.style.setProperty('--c', t.cor);
  por(el, `<div class="td-fundo" aria-hidden="true">${icone.repeat(7)}</div><span class="td-selo">${icone}</span>
    <div class="td-texto"><small>Tipo do dia</small><b>${esc(t.nome)}</b><p><strong>${esc(t.bonus)}</strong> pros seus pokémon desse tipo</p></div>
    <p class="td-quem">${com.length ? `✓ ${esc(nomes)} com um pokémon desse tipo` : 'Nenhuma conta está com um pokémon desse tipo agora'}</p><small class="td-pe">Só conta pro pokémon. O XP do treinador não muda. <span id="td-falta"></span></small>`);
  $('#td-falta').textContent = `Muda em ${faltam(t.ate - Date.now())}.`;
}

// ---------- Skin em uso ----------
const SKIN = /^https:\/\/pokehunt\.com\.br\/assets\/pokemon\/[\w/-]+\.png$/;
const FAIXAS = { ex: 'Fundador Lendário EX', legend: 'Fundador Lendário', gold: 'Fundador Ouro', silver: 'Fundador Prata', bronze: 'Fundador Bronze' };
const brilhos = (n) => `<span class="v-brilhos" aria-hidden="true">${'<i></i>'.repeat(n)}</span>`;
const figuraDaSkin = (s) => `<span class="v-skin" style="--s:url(${s.img})"><img src="${s.img}" alt=""><i></i></span>`;
const classeDaSkin = (s) => (s.fundador ? `f-${esc(s.fundador.faixa)}` : 'f-comum');
function vitrine(a) {
  const s = a.skin;
  if (!s || !SKIN.test(s.img)) return '';
  return `<button class="vitrine ${classeDaSkin(s)}" data-skin="${esc(a.id)}" aria-haspopup="dialog"><canvas class="v-cacada" aria-hidden="true"></canvas><i class="v-raios"></i>${figuraDaSkin(s)}${brilhos(s.fundador ? 6 : 3)}
    <span class="v-texto"><small>${s.exclusiva ? 'Skin única, em uso' : 'Skin em uso'}</small><b>${esc(s.nome)}</b>${s.fundador ? `<em>Fundador #${esc(s.fundador.numero)}</em>` : s.estacao ? `<em>${esc(s.estacao)}</em>` : ''}</span></button>`;
}
// A caçada de mentirinha: a skin em uso anda com o pokémon em campo e encontra os selvagens do local.
const CHAO = { cave: 'caverna', building: 'predio', water: 'areia', underwater: 'areia', sand: 'areia' };
const chaoDe = (local, tipo) => { const f = FUNDOS.find(([re]) => re.test(local || '')); return f ? CHAO[f[1]] || 'grama' : tipo === 'pedra' || tipo === 'terrestre' || tipo === 'fogo' ? 'montanha' : 'grama'; };
const folhas = new Map();
function animarCacada(tela, a) {
  const s = a.skin, tipo = a.selvagens[0] && a.selvagens[0].tipos[0];
  if (s.anda && !folhas.has(s.img)) {
    folhas.set(s.img, null);
    pegar(`/api/bonequinho?conta=${encodeURIComponent(a.id)}`).then((r) => { if (r.folha) folhas.set(s.img, r); else folhas.delete(s.img); }).catch(() => folhas.delete(s.img)).then(() => { const x = skins.get(a.id); if (x && x.skin && tela.isConnected) animarCacada(tela, x); });
  }
  Cacada.mostrar(tela, {
    local: a.local || '', chao: chaoDe(a.local, tipo), noite: noite(), parada: a.cor === 'bad' || !a.local,
    ...(folhas.get(s.img) || { folha: '', quadros: 0 }), img: s.img, fundador: !!s.fundador, luz: s.fundador && s.fundador.faixa === 'silver' ? '#eef3ff' : s.fundador && s.fundador.faixa === 'bronze' ? '#ffbd85' : '#ffe27a',
    meu: a.poke && a.poke.anda ? { sp: a.poke.anda, q: a.poke.q } : null, eles: a.selvagens.map((x) => ({ sp: x.sp, q: x.q })),
  });
}
function abrirSkin(a) {
  const s = a.skin, d = $('#skin');
  d.className = classeDaSkin(s);
  d.innerHTML = `<button class="fechar" aria-label="Fechar">✕</button><i class="v-raios"></i><button class="v-palco" aria-label="Animar a skin"><i class="v-anel"></i><i class="v-chao"></i>${figuraDaSkin(s)}${brilhos(s.fundador ? 6 : 3)}</button>
    <div class="v-nome">${s.fundador ? `<em>#${esc(s.fundador.numero)}</em>` : ''}<h2>${esc(a.nome)}</h2><p>${s.fundador ? FAIXAS[s.fundador.faixa] : 'Treinador'}</p><small>${s.exclusiva ? 'Skin única' : 'Skin'}: ${esc(s.nome)}${s.estacao ? `, ${esc(s.estacao)}` : ''}</small></div>`;
  d.showModal(); d.focus();
}
$('#skin').addEventListener('click', (e) => {
  const d = $('#skin'), palco = e.target.closest('.v-palco');
  if (e.target === d || e.target.closest('.fechar')) return d.close();
  if (!palco) return;
  palco.classList.remove('festa'); void palco.offsetWidth; palco.classList.add('festa');
  if (PARADO.matches) return;
  for (let i = 0; i < 22; i++) {
    const p = document.createElement('i'), g = (Math.PI * 2 * i) / 22;
    p.className = 'v-confete';
    p.style.cssText = `--dx:${Math.round(Math.cos(g) * (90 + (i % 4) * 26))}px;--dy:${Math.round(Math.sin(g) * (90 + (i % 3) * 30))}px;background:hsl(${i * 47} 95% 65%)`;
    p.addEventListener('animationend', () => p.remove());
    palco.append(p);
  }
});
function desenharAgora(d) {
  contas = d.contas.map((a) => ({ id: a.id, nome: a.nome, eu: a.poke ? { sp: a.poke.sp, shiny: a.poke.shiny, img: a.img } : null }));
  skins = new Map(d.contas.map((a) => [a.id, a]));
  desenharTipoDia(d.tipoDia, d.contas.filter((a) => a.bonusDia).map((a) => a.nome));
  podeTrocar = d.trocar; comAvisos = d.avisos; comTermos = d.termos;
  por($('#premios'), Extras.faixa(d.contas));
  const soma = (f) => d.contas.reduce((s, a) => s + f(a), 0), shinys = soma((a) => a.shinys);
  contarAte($('#dia-xp'), soma((a) => a.hoje.xp));
  por($('#dia-n'), `${plural(soma((a) => a.hoje.capturas), 'captura', 'capturas')}${shinys ? ` · ✦ ${n0(shinys)}` : ''}`);
  por($('#desfile'), d.especies.map(mini).join(''));
  const box = $('#contas');
  for (const el of [...box.children]) if (!d.contas.some((a) => a.id === el.dataset.conta)) el.remove();
  d.contas.forEach((a, i) => {
    let el = [...box.children].find((x) => x.dataset.conta === a.id);
    if (!el) {
      el = document.createElement('article'); el.className = 'conta'; el.dataset.conta = a.id;
      el.innerHTML = '<div class="palco"></div><div class="exp"></div><div class="dados"><div class="xph"><span class="num"><span class="n">–</span><small>XP/h</small></span><small class="eta"></small></div><div class="resto"></div><div class="v-lugar"></div><div class="acao"></div></div>';
    }
    if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null);
    por(el.querySelector('.palco'), cenaDaConta(a));
    por(el.querySelector('.v-lugar'), vitrine(a));
    const tela = el.querySelector('.v-cacada');
    if (tela) animarCacada(tela, a);
    const exp = el.querySelector('.exp'), pct = Math.max(0, Math.min(100, a.xpPct));
    exp.hidden = !Number.isFinite(a.xpPct);
    if (!exp.firstChild) exp.innerHTML = '<b>EXP</b><div class="barra"><i></i></div><small></small>';
    if (!exp.hidden) { exp.querySelector('i').style.width = `${pct}%`; exp.querySelector('small').textContent = `${pct}%`; }
    el.querySelector('.xph').hidden = !a.xph && !a.eta;
    contarAte(el.querySelector('.n'), a.xph || 0);
    el.querySelector('.eta').textContent = a.eta ? `próximo nível em ${a.etaAprox ? '~' : ''}${a.eta}` : '';
    por(el.querySelector('.resto'), `${conselho(a)}
    <div class="numeros"><div>${figura('poke_ball')}<b>${n0(a.hoje.capturas)}</b><small>capturas</small></div><div class="${a.shinys ? 'tem' : ''}">${figura('shiny_charm')}<b>${n0(a.shinys)}</b><small>shinys</small></div><div>${figura('lucky_egg')}<b>${curto(a.hoje.xp)}</b><small>XP hoje</small></div><div><i class="relogio"></i><b>${horas(a.hoje.ms)}</b><small>jogadas</small></div></div>`);
    por(el.querySelector('.acao'), atalhosDaConta(a, a.local, Bestiario.atalho(a) + Extras.atalhos(a) + Venda.atalhos(a) + Regras.atalhos(a)) + Extras.alerta(a));
  });
  por($('#metas'), d.metas.length ? `<h2>Metas</h2>${d.metas.map((m) => `<div class="meta${m.cumprida ? ' feita' : ''}"><p><b>${esc(m.descricao)}</b><em>${m.cumprida ? '✓ cumprida' : `${Math.floor(m.pct * 100)}%`}</em></p>${m.conta ? `<small>${esc(m.conta)}</small>` : ''}<div class="barra"><i style="width:${Math.round(m.pct * 100)}%"></i><img src="${JOGO}/pokemon/gba/items/poke_ball.png" alt="" style="left:min(${Math.round(m.pct * 100)}%, 100% - 10px)"></div>${Bestiario.daLista(m)}</div>`).join('')}` : '');
}

// ---------- Caçadas ----------
function desenharCacadas(d) {
  podeTrocar = d.trocar;
  $('#locais').innerHTML = d.contas.map((c) => {
    const eu = (contas.find((x) => x.id === c.id) || {}).eu, local = c.agora && c.agora.local;
    return `<article class="conta lugares"><div class="onde" style="${fundoDe(local)}">${eu && eu.sp ? mini(eu.sp) : ''}<div class="cresce"><b>${esc(c.nome)}</b><small>${local ? `${esc(local)}, agora` : 'Sem caçada'}</small></div>${c.agora ? `<div class="dir"><b>${c.agora.xph ? curto(c.agora.xph) : 'medindo'}</b><small>XP/h</small></div>` : ''}</div>
    <div class="dados">${c.recordes.length ? `<h3>Seus melhores locais</h3>${c.recordes.some((r) => r.antigo) ? '<p class="nota-antigo">A 0.56 do jogo mudou o XP das caçadas. Cace 1 hora nos locais marcados pra medir de novo.</p>' : ''}${c.recordes.map((r, i) => `<div class="linha${r.antigo ? ' antigo' : ''}">${foto(r.img)}<div class="cresce"><b>${i < 3 && !r.antigo ? `<i class="posto p${i + 1}">${i + 1}</i>` : ''}${esc(r.local)}</b><small>${r.shiny ? '✦ ' : ''}${esc(r.pokemon)}${r.nivel ? ` ${esc(r.nivel)}` : ''}${r.antigo ? ' · antes da 0.56' : ''}</small><span class="barra"><i style="width:${Math.max(4, Math.round((r.xph / Math.max(...c.recordes.map((y) => y.xph))) * 100))}%"></i></span></div><div class="dir"><b>${curto(r.xph)}</b><small>${quando(r.quando)}</small></div></div>`).join('')}` : '<p class="vazio">Nenhum recorde ainda. Um local entra aqui depois de 1 hora seguida de caçada com o mesmo pokémon.</p>'}${atalhosDaConta(c, local)}</div></article>`;
  }).join('');
}

// ---------- Capturas ----------
const linhaCaptura = (x, i) => `<button class="linha" data-ficha="${i}" aria-haspopup="dialog">${foto(sprite(x.sp))}<div class="cresce"><b>${x.shiny ? '<span class="shiny">✦</span> ' : ''}${esc(x.nome)}${x.nivel ? ` Lv ${x.nivel}` : ''}</b><small>${[x.local, x.conta].filter(Boolean).map(esc).join(' · ')}</small></div><div class="dir">${x.tier ? `<span class="tier ${esc(x.tier)}">${esc(x.tier)}</span>` : ''}<small>${x.soma != null ? `IV ${x.soma}/186 · ` : ''}${quando(x.t)}</small></div></button>`;
$('#c-lista').addEventListener('click', (e) => {
  const b = e.target.closest('[data-ficha]');
  if (b) Ficha.abrir(lidas, Number(b.dataset.ficha), (x) => pegar(`/api/ficha?${new URLSearchParams({ t: x.t, conta: x.c, sp: x.sp })}`).catch((er) => { if (er.message === '404') return null; throw er; }));
});
function filtroContas(sel) {
  const el = $(sel), v = el.value;
  el.innerHTML = '<option value="">Todas as contas</option>' + contas.map((a) => `<option value="${esc(a.id)}">${esc(a.nome)}</option>`).join('');
  el.value = contas.some((a) => a.id === v) ? v : '';
}
async function carregarCapturas(mais) {
  const vez = ++pedido, pag = mais ? capPagina + 1 : 0;
  const q = new URLSearchParams({ conta: $('#c-conta').value, dias: $('#c-dias').value, tier: $('#c-tier').value, shiny: $('#c-shiny').checked ? '1' : '', pagina: pag });
  const [d, sorte] = await Promise.all([pegar(`/api/capturas?${q}`), mais ? null : pegar(`/api/sorte?${q}`)]);
  if (vez !== pedido) return;
  if (sorte) Sorte.desenhar($('#c-sorte'), sorte);
  capPagina = d.pagina; lidas = mais ? lidas.concat(d.linhas) : d.linhas;
  const niveis = ['S', 'A', 'B', 'C', 'D'].filter((t) => d.tiers[t]);
  $('#c-resumo').innerHTML = d.total ? `<div class="c-total">${figura('poke_ball')}<div class="cresce"><b>${plural(d.total, 'captura', 'capturas')}</b><small>de ${plural(d.especies, 'espécie', 'espécies')}</small></div><span class="shiny">✦ ${n0(d.shinys)}</span></div><div class="c-tiers">${niveis.map((t) => `<span class="${t}" style="flex-grow:${d.tiers[t]}"></span>`).join('')}</div><p>${niveis.map((t) => `<span><span class="tier ${t}">${t}</span> ${n0(d.tiers[t])}</span>`).join('')}</p>` : '';
  $('#c-lista').innerHTML = lidas.map(linhaCaptura).join('') || '<p class="vazio">Nenhuma captura com esses filtros.</p>';
  $('#c-mais').hidden = d.pagina + 1 >= d.paginas;
}

// Zerar a lista: apaga no PC, que é onde ela fica.
let zVez = 0, zTem = null;
const zConta = () => $('#z-conta').value, zComuns = () => $('[name=z-oque]:checked').value === 'comuns';
function zTexto() {
  const n = zTem ? (zComuns() ? zTem.total - zTem.raras : zTem.total) : 0;
  $('#z-sim').disabled = !n;
  $('#z-sim').textContent = n ? `Apagar ${plural(n, 'captura', 'capturas')}` : zTem ? 'Nada pra apagar' : 'Contando...';
}
async function zContar() {
  const vez = ++zVez;
  zTem = null; $('#z-msg').textContent = ''; $('#z-tudo').textContent = $('#z-comuns').textContent = ''; zTexto();
  try {
    const r = await pegar(`/api/capturas/quantas?${new URLSearchParams({ conta: zConta() })}`);
    if (vez !== zVez) return;
    zTem = r;
    $('#z-tudo').textContent = `${plural(r.total, 'captura', 'capturas')}${r.raras ? `, com ${plural(r.raras, 'rara', 'raras')} (shiny, S ou A)` : ''}`;
    $('#z-comuns').textContent = `${plural(r.total - r.raras, 'captura', 'capturas')}. Shiny, S e A ficam`;
    zTexto();
  } catch (e) { if (vez === zVez && !(e instanceof Fora)) $('#z-msg').textContent = 'Não consegui falar com o PC.'; }
}
$('#c-zerar').addEventListener('click', () => {
  $('#z-conta').innerHTML = '<option value="">Todas as contas, até as excluídas</option>' + contas.map((a) => `<option value="${esc(a.id)}">Só ${esc(a.nome)}</option>`).join('');
  $('#z-conta').value = $('#c-conta').value;
  $('[name=z-oque][value=tudo]').checked = true;
  $('#zerar').showModal();
  zContar();
});
$('#z-conta').addEventListener('change', zContar);
for (const r of document.querySelectorAll('[name=z-oque]')) r.addEventListener('change', zTexto);
$('#z-nao').addEventListener('click', () => $('#zerar').close());
$('#z-sim').addEventListener('click', async () => {
  $('#z-sim').disabled = true; $('#z-msg').textContent = '';
  try {
    const r = await pegar('/api/capturas/zerar', { conta: zConta(), manterRaras: zComuns() }, 30000);
    if (!r.ok) { $('#z-msg').textContent = r.erro; zTexto(); return; }
    $('#zerar').close();
    tentar(() => carregarCapturas());
  } catch (e) { if (!(e instanceof Fora)) { $('#z-msg').textContent = 'Não consegui confirmar com o PC. Feche e veja se a lista zerou.'; zTexto(); } }
});

// ---------- Trocar de rota ----------
let trocaDe = null, rotas = [], escolhida = null, mapaAtual = '', filtro = '';
const contaDe = (id) => contas.find((a) => a.id === id) || { nome: '' };
function dizer(t, erro) { $('#r-msg').textContent = t; $('#r-msg').classList.toggle('erro', !!erro); }
const falha = (e) => (e.name === 'TimeoutError' ? 'O PC demorou pra responder. Veja na tela Agora se a rota mudou.' : 'Não consegui falar com o PC.');
function verLista(sim) { for (const s of ['#r-busca', '#r-lista', '#r-tipos']) $(s).hidden = !sim; $('#r-mapa').hidden = !sim || $('#r-mapa').options.length < 2; $('#r-confirmar').hidden = true; }
const leuTermos = () => { try { return !!localStorage.getItem('leu-termos'); } catch { return false; } };
async function abrirRotas(id, mapa = '') {
  $('#r-termos').hidden = true;
  if (comTermos && !leuTermos()) {
    trocaDe = { id };
    $('#r-titulo').textContent = 'Trocar de rota';
    dizer(''); $('#r-lista').innerHTML = ''; $('#r-mapa').innerHTML = ''; verLista(false); $('#r-andando').hidden = true; $('#r-termos').hidden = false;
    $('#rotas').showModal();
    return;
  }
  const vez = trocaDe = { id };
  escolhida = null; rotas = []; filtro = ''; $('#r-andando').hidden = true;
  $('#r-titulo').textContent = `Trocar a rota de ${contaDe(id).nome}`;
  $('#r-lista').innerHTML = '';
  if (!mapa) { $('#r-mapa').innerHTML = ''; $('#r-busca').value = ''; verLista(false); }
  dizer('Lendo as rotas no jogo...'); esperar('');
  if (!$('#rotas').open) $('#rotas').showModal();
  try {
    const d = await pegar('/api/rotas', { conta: id, mapa }, 25000);
    if (vez !== trocaDe) return;
    $('#r-andando').hidden = true;
    if (!d.ok) return dizer(d.erro, true);
    rotas = d.rotas; mapaAtual = d.mapa;
    $('#r-mapa').innerHTML = d.regioes.map((m) => `<option value="${esc(m.id)}">${esc(m.nome)}</option>`).join('');
    $('#r-mapa').value = d.mapa;
    dizer(!rotas.length ? 'O jogo não mostrou nenhuma rota nessa região.' : rotas.some((x) => x.bom || x.mau) ? 'Vantagem e desvantagem são do pokémon principal dessa conta.' : '');
    verLista(true); desenharTipos(); listarRotas();
  } catch (e) { if (vez === trocaDe && !(e instanceof Fora)) { $('#r-andando').hidden = true; dizer(falha(e), true); } }
}
function esperar(txt) { $('#r-andando').innerHTML = `<i class="bola"></i>${esc(txt)}`; $('#r-andando').hidden = false; }
const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const RISCO = { low: ['ok', 'risco baixo'], high: ['warn', 'risco alto'], deadly: ['bad', 'risco muito alto'] };
// Os tipos dos selvagens da rota. Os que você ainda não viu lá o jogo esconde, então o tipo deles não aparece.
const iconeTipo = (t) => `<img src="${JOGO}/ui/tipo/${ICONE_TIPO[t.id]}.png" alt="">`;
const tiposDa = (x) => (x.tipos.length ? `<span class="tipos">${x.tipos.map((t) => `<span class="tipo">${iconeTipo(t)}${esc(t.nome)}</span>`).join('')}</span>` : '<small>tipos ainda não vistos</small>');
function sinaisDa(x) {
  const r = RISCO[x.risco], l = [r && `<span class="${r[0]}">${r[1]}</span>`, x.bom && '<span class="ok">▲ vantagem</span>', x.mau && '<span class="bad">▼ desvantagem</span>'].filter(Boolean);
  return l.length ? `<span class="sinais">${l.join('')}</span>` : '';
}
function desenharTipos() {
  const n = new Map();
  for (const x of rotas) for (const t of x.tipos) n.set(t.id, { t, n: (n.get(t.id) || { n: 0 }).n + 1 });
  $('#r-tipos').innerHTML = `<button data-tipo="" aria-pressed="true">Todos</button>${[...n.values()].sort((a, b) => b.n - a.n).map(({ t }) => `<button data-tipo="${esc(t.id)}" aria-pressed="false">${iconeTipo(t)}${esc(t.nome)}</button>`).join('')}`;
}
$('#r-tipos').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  filtro = b.dataset.tipo === filtro ? '' : b.dataset.tipo;
  for (const x of $('#r-tipos').children) x.setAttribute('aria-pressed', String(x.dataset.tipo === filtro));
  listarRotas();
});
function cartaoDaRota(x, melhor) {
  const face = x.pokemon[0], livre = x.pode && !x.aqui, fechada = !x.pode && !x.aqui;
  return `<button class="rota${x.aqui ? ' aqui' : fechada ? ' fechada' : ''}" data-rota="${esc(x.id)}"${livre ? '' : ' disabled'}>
    <span class="vista" style="${fundoDe(x.nome, x.tipos[0] && x.tipos[0].id)}">${face ? `<img src="${esc(sprite(face.sp))}" alt="" loading="lazy">` : '<span class="oculto">?</span>'}${x.nivel ? `<em>${esc(x.nivel)}</em>` : ''}</span>
    <span class="info"><b>${esc(x.nome)}</b>${x.aqui || fechada ? `<small>${esc(x.aqui ? 'você está aqui' : x.falta || x.texto || 'bloqueada')}</small>` : ''}${tiposDa(x)}${sinaisDa(x)}${x.xph ? `<span class="rec${x.antigo ? ' antigo' : ''}">${x === melhor ? '★ Seu melhor aqui na região' : x.antigo ? 'Antes da 0.56' : 'Seu recorde'}: ${curto(x.xph)} XP/h</span>` : ''}${x.pokemon.length > 1 ? `<span class="fila" aria-hidden="true">${x.pokemon.slice(0, 7).map((p) => mini(p.sp)).join('')}</span>` : ''}</span></button>`;
}
function listarRotas() {
  const q = semAcento($('#r-busca').value.trim()), melhor = rotas.reduce((m, x) => (x.xph && !x.antigo && (!m || x.xph > m.xph) ? x : m), null);
  const serve = (x) => (!filtro || x.tipos.some((t) => t.id === filtro)) && (!q || [x.nome, ...x.tipos.map((t) => t.nome), ...x.pokemon.map((p) => p.nome)].some((n) => semAcento(n).includes(q)));
  const l = rotas.filter(serve), grupo = (titulo, r) => (r.length ? `${titulo ? `<h3>${titulo}</h3>` : ''}${r.map((x) => cartaoDaRota(x, melhor)).join('')}` : '');
  $('#r-lista').innerHTML = grupo('', l.filter((x) => x.aqui)) + grupo('Pode ir agora', l.filter((x) => x.pode && !x.aqui)) + grupo('Bloqueadas', l.filter((x) => !x.pode && !x.aqui)) || '<p class="vazio">Nenhuma rota com essa busca.</p>';
}
$('#r-busca').addEventListener('input', listarRotas);
$('#r-entendi').addEventListener('click', () => { try { localStorage.setItem('leu-termos', '1'); } catch {} comTermos = false; abrirRotas(trocaDe.id); });
$('#r-agoranao').addEventListener('click', () => $('#rotas').close());
$('#r-mapa').addEventListener('change', (e) => abrirRotas(trocaDe.id, e.target.value));
$('#r-lista').addEventListener('click', (e) => {
  const b = e.target.closest('[data-rota]');
  if (!b) return;
  escolhida = rotas.find((x) => x.id === b.dataset.rota);
  const c = contaDe(trocaDe.id), { pokemon, ocultos, tipos } = escolhida;
  $('#r-cena').innerHTML = cena(c.eu, pokemon.slice(0, 8).map((p) => p.sp), escolhida.nome, tipos[0] && tipos[0].id);
  $('#r-pergunta').textContent = `Mudar ${c.nome} para ${escolhida.nome}?`;
  $('#r-detalhe').innerHTML = `${sinaisDa(escolhida)}${tiposDa(escolhida)}<div class="selvagens">${pokemon.map((p) => `<span>${mini(p.sp)}${esc(p.nome)}</span>`).join('')}</div>${ocultos ? `<p><small>${ocultos === 1 ? 'Mais 1 pokémon que você ainda não viu aqui.' : `Mais ${ocultos} pokémon que você ainda não viu aqui.`}</small></p>` : ''}`;
  $('#rotas').scrollTop = 0;
  verLista(false); $('#r-confirmar').hidden = $('#r-sim').hidden = $('#r-nao').hidden = false;
});
$('#r-nao').addEventListener('click', () => verLista(true));
$('#r-sim').addEventListener('click', async () => {
  const vez = trocaDe, alvo = escolhida;
  $('#r-confirmar').hidden = true;
  dizer(''); esperar(`Mudando para ${alvo.nome}...`);
  try {
    const d = await pegar('/api/trocar', { conta: vez.id, mapa: mapaAtual, local: alvo.id }, 45000);
    if (vez === trocaDe) { $('#r-andando').hidden = true; dizer(d.ok ? `Pronto, a conta já está em ${d.nome}.` : d.erro, !d.ok); if (d.ok) { $('#r-confirmar').hidden = false; $('#r-sim').hidden = $('#r-nao').hidden = true; $('#r-pergunta').textContent = `Chegou em ${d.nome}!`; } }
  } catch (e) { if (vez === trocaDe && !(e instanceof Fora)) { $('#r-andando').hidden = true; dizer(falha(e), true); } }
  setTimeout(() => atualizar(true), 1500);
});
$('#r-fechar').addEventListener('click', () => $('#rotas').close());
$('#rotas').addEventListener('close', () => { trocaDe = null; });
document.querySelector('main').addEventListener('click', (e) => { const b = e.target.closest('[data-trocar], [data-melhor]'); if (b) abrirRotas(b.dataset.trocar || b.dataset.melhor); const t = e.target.closest('[data-time]'); if (t) Time.abrir(t.dataset.time); const p = e.target.closest('[data-bolas]'); if (p) Bolas.abrir(p.dataset.bolas); const rg = e.target.closest('[data-regras]'); if (rg) Regras.abrir(rg.dataset.regras, rg.dataset.conta); const x = e.target.closest('[data-extra], [data-premios]'); if (x) Extras.abrir(x.dataset.extra || 'premios', x.dataset.conta); const v = e.target.closest('[data-skin]'); if (v) abrirSkin(skins.get(v.dataset.skin)); });

// ---------- Resumo do dia ----------
$('#d-hora').innerHTML += Array.from({ length: 24 }, (_, h) => `<option value="${h}">às ${h}h</option>`).join('');
let diaVisto = null, pedidoDia = 0;
async function abrirResumo(dia = '') {
  const vez = ++pedidoDia;
  if (!$('#resumo').open) { $('#d-corpo').innerHTML = ''; $('#d-dia').textContent = ''; $('#resumo').showModal(); }
  let d;
  try { d = await pegar(`/api/resumo?dia=${dia}`); } catch (e) { if (vez === pedidoDia && !(e instanceof Fora)) $('#d-corpo').innerHTML = '<p class="vazio">Não consegui falar com o PC.</p>'; return; }
  if (vez !== pedidoDia) return;
  diaVisto = d;
  $('#d-dia').textContent = d.hoje ? 'Hoje' : new Date(`${d.dia}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#d-antes').disabled = !d.antes; $('#d-depois').disabled = !d.depois; $('#d-aviso').hidden = d.aviso == null; $('#d-hora').value = d.aviso;
  const t = d.total, m = d.melhor, maior = Math.max(1, ...d.contas.map((c) => c.xp)), pct = d.xpAntes && !d.hoje ? Math.round((t.xp / d.xpAntes - 1) * 100) : null;
  if (!t.ms && !t.capturas) { $('#d-corpo').innerHTML = '<p class="vazio">Nenhuma conta jogou nesse dia.</p>'; return; }
  const num = (v, n, c = '') => `<div><b class="${c}">${v}</b><small>${n}</small></div>`;
  $('#d-corpo').innerHTML = `<div class="d-total"><small>XP ganho</small><b>${curto(t.xp)}</b>${pct == null ? '' : `<small>${pct >= 0 ? `${pct}% a mais` : `${-pct}% a menos`} que no dia anterior</small>`}
      <div class="numeros">${num(n0(t.capturas), 'capturas')}${num(`✦ ${n0(t.shinys)}`, 'shinys', t.shinys ? 'shiny' : '')}${num(`+${n0(t.niveis)}`, 'níveis')}${num(horas(t.ms), 'jogadas')}</div></div>
    ${m ? `<h2>Captura do dia</h2>${cena({ sp: m.sp, shiny: m.shiny }, [], m.local, '', { mais: `<div class="nome"><b>${m.shiny ? '✦ ' : ''}${esc(m.nome)}${m.nivel ? ` Lv ${m.nivel}` : ''}</b><small>${[m.conta, m.local].filter(Boolean).map(esc).join(' · ')}</small></div>${m.tier ? `<span class="estado">Tier ${esc(m.tier)}</span>` : ''}` })}` : ''}
    <h2>Por conta</h2>${[...d.contas].sort((a, b) => b.xp - a.xp).map((c) => `<div class="d-conta">${c.sp ? mini(c.sp) : '<i class="mini"></i>'}<div class="cresce"><b>${esc(c.nome)}</b><small>${[plural(c.capturas, 'captura', 'capturas'), c.shinys ? `✦ ${n0(c.shinys)}` : '', horas(c.ms), c.quedas ? plural(c.quedas, 'queda', 'quedas') : '', c.local ? `mais tempo em ${esc(c.local)}` : ''].filter(Boolean).join(' · ')}</small><div class="barra"><i style="width:${Math.round(c.xp / maior * 100)}%"></i></div></div><b>${curto(c.xp)}</b></div>`).join('')}`;
}
$('#dia').addEventListener('click', () => abrirResumo());
$('#d-fechar').addEventListener('click', () => $('#resumo').close());
$('#d-antes').addEventListener('click', () => abrirResumo(diaVisto.antes));
$('#d-depois').addEventListener('click', () => abrirResumo(diaVisto.depois));
$('#d-hora').addEventListener('change', async (e) => {
  try { await pegar('/api/ajustes', { resumo: Number(e.target.value) }); } catch { if (diaVisto) e.target.value = diaVisto.aviso; }
});
// O aviso do resumo abre direto nele.
let abrirNoResumo = location.hash === '#resumo';
if (abrirNoResumo) history.replaceState(null, '', '/');
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'resumo') abrirResumo(); });

// ---------- Avisos ----------
// Só funcionam pelo endereço https. No iPhone, também só com o PokeDeck na Tela de Início.
const bytes = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function verAvisos() {
  if (!comAvisos || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
  const reg = await navigator.serviceWorker.register('/sw.js'), sub = await reg.pushManager.getSubscription();
  // O PC pode ter esquecido este aparelho (senha trocada): entrar de novo já liga outra vez.
  if (sub && !avisosLigados) await pegar('/api/avisos', { ...sub.toJSON(), quieto: true });
  avisosLigados = !!sub;
  const negado = Notification.permission === 'denied';
  $('#avisos-txt').textContent = negado ? 'Os avisos estão bloqueados. Libere em Ajustes › Notificações › PokeDeck, no celular.' : sub ? 'Ligados: shiny, tier raro, conta que caiu e o resumo do dia.' : 'Receba quando aparecer shiny ou raro, ou quando uma conta cair.';
  $('#avisos-btn').textContent = sub ? 'Desligar avisos' : 'Ligar avisos';
  $('#avisos-btn').hidden = negado; $('#avisos').classList.toggle('ligados', !!sub && !negado); $('#avisos').hidden = false;
}
let avisosLigados = false;
$('#avisos-btn').addEventListener('click', async () => {
  const b = $('#avisos-btn'); b.disabled = true;
  try {
    const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
    if (sub) { await pegar('/api/avisos/desligar', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
    else if (await Notification.requestPermission() === 'granted') {
      const { chave } = await pegar('/api/avisos');
      const nova = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(chave) });
      const r = await pegar('/api/avisos', nova.toJSON(), 20000);
      avisosLigados = true;
      if (!r.enviado) { await verAvisos(); $('#avisos-txt').textContent = 'Ligados, mas o aviso de teste não saiu do PC. Veja se ele está com internet.'; b.disabled = false; return; }
    }
    await verAvisos();
  } catch (e) { if (!(e instanceof Fora)) $('#avisos-txt').textContent = 'Não consegui mudar os avisos. Tente de novo.'; }
  b.disabled = false;
});

// ---------- Andamento ----------
let carregando = false, viuAvisos = false;
async function atualizar(troca) {
  if (document.hidden || (carregando && !troca)) return;
  carregando = true;
  const p = pagina;
  try {
    if (p === 'agora' || !contas.length) { const d = await pegar('/api/painel'); $('#entrar').hidden = true; $('#app').hidden = false; $('#abrindo').hidden = true; desenharAgora(d); if (abrirNoResumo) { abrirNoResumo = false; abrirResumo(); } filtroContas('#c-conta'); if (!viuAvisos) { viuAvisos = true; verAvisos().catch(() => {}); } }
    if (p === 'cacadas') { desenharCacadas(await pegar('/api/cacadas')); Cacadas.entrada(); }
    // Com mais de uma página aberta, atualizar sozinho faria a lista pular.
    if (p === 'capturas' && (troca || capPagina === 0)) await carregarCapturas();
    vivo(false);
  } catch (e) { if (!(e instanceof Fora)) { $('#abrindo').hidden = true; if ($('#entrar').hidden) $('#app').hidden = false; vivo(true); } }
  carregando = false;
}
function ir(p) {
  pagina = p;
  for (const k of Object.keys(TITULOS)) $(`#p-${k}`).hidden = k !== p;
  for (const b of document.querySelectorAll('nav button')) if (b.dataset.p === p) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  $('#titulo').textContent = p === 'agora' ? saudacao() : TITULOS[p];
  scrollTo(0, 0);
  atualizar(true);
}
const tentar = (f) => f().then(() => vivo(false)).catch((e) => { if (!(e instanceof Fora)) vivo(true); });
document.querySelector('nav').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) ir(b.dataset.p); });
for (const s of ['#c-conta', '#c-dias', '#c-tier', '#c-shiny']) $(s).addEventListener('change', () => tentar(() => carregarCapturas()));
$('#c-mais').addEventListener('click', () => tentar(() => carregarCapturas(true)));
$('#entrar').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#entrar-erro').textContent = '';
  try {
    const r = await fetch('/api/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ senha: $('#senha').value }), signal: AbortSignal.timeout(12000) });
    const d = await r.json();
    if (!r.ok) { $('#entrar-erro').textContent = d.erro; return; }
    $('#senha').value = ''; $('#senha').blur(); viuAvisos = false; avisosLigados = false;
    ir('agora');
  } catch { $('#entrar-erro').textContent = 'Não consegui falar com o PC. Confira se o PokeDeck está aberto.'; }
});
if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) $('#instalar').hidden = true;
document.addEventListener('visibilitychange', () => { if (!document.hidden) atualizar(); });
setInterval(atualizar, 10000);
ir('agora');
