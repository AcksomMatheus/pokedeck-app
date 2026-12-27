// PokeDeck — aba ⚔ Tipos: contra quem o pokémon é forte, de quem ele apanha, como ele se sai nos selvagens da
// caçada de agora e a tabela de tipos inteira. Os dados (tabela + tipos de cada espécie) vêm do app (tipos.js).
// Usa $, esc, state e page do app.js.
let tpDados = null, tpPorId = new Map(), tpPorNome = new Map();
let tpSel = null;          // { conta: id } (o pokémon em campo dessa conta) ou { esp: id } (escolhido na busca)
let tpVista = 'mapa';      // 'mapa' (por tipo) ou 'grade' (tabela completa)
let tpSig = '';
let tpGolpes = {};         // conta -> { em, r }: os golpes de quem está em campo e quanto eles pegam em cada selvagem

const tpNorm = (n) => chave(n).replace(/[^a-z0-9]/g, '');
const tpInfo = (id) => tpDados.tipos.find((t) => t.id === id);
const tpMult = (atk, defs) => defs.reduce((m, d) => m * (tpDados.tabela[atk][d] ?? 1), 1);
// Na caçada o jogo limita: no máximo 2x e no mínimo ½x, sem 4x e sem imunidade. A tabela cheia só vale em ginásio.
const tpNaCaca = (atk, defs) => { const n = tpMult(atk, defs); return n > 1 ? 2 : n < 1 ? 0.5 : 1; };
const tpFmt = (m) => (m === 0.25 ? '¼' : m === 0.5 ? '½' : String(m)) + 'x';
const tpArte = (dex) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${dex}.png`;
const tpMini = (dex) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${dex}.png`;
const tpPill = (id, extra = '', cls = '') => { const t = tpInfo(id); return t ? `<span class="tp ${cls}" style="--c:${t.cor}" title="${esc(t.nome)}">${t.icone} ${esc(t.nome)}${extra ? `<b>${extra}</b>` : ''}</span>` : ''; };

function tpEspecie(nome) {
  const n = tpNorm(nome);
  if (!n) return null;
  if (tpPorNome.has(n)) return tpPorNome.get(n);
  for (const [k, v] of tpPorNome) if (n.startsWith(k) && k.length >= 4) return v;
  return null;
}
async function tpCarregar() {
  if (tpDados) return true;
  try { tpDados = await window.deck.invoke('deck:tipos'); } catch { tpDados = null; }
  if (!tpDados || !tpDados.especies) { tpDados = null; return false; }
  for (const [id, dex, nome, tipos] of tpDados.especies) {
    const e = { id, dex, nome, tipos };
    tpPorId.set(id, e);
    if (!tpPorNome.has(tpNorm(nome))) tpPorNome.set(tpNorm(nome), e);
  }
  $('#tp-lista').innerHTML = tpDados.especies.map(([, dex, nome]) => `<option value="${esc(nome)}">#${dex}</option>`).join('');
  return true;
}

// O que mostrar: a conta escolhida (ou a principal, ou a primeira com pokémon em campo) ou o pokémon da busca.
const tpContas = () => (state ? state.accounts : []).map((a) => ({ a, poke: a.leitura && a.leitura.pokemon, esp: a.leitura && a.leitura.pokemon && tpEspecie(a.leitura.pokemon.nome) })).filter((x) => x.esp);
function tpAtual() {
  const contas = tpContas();
  if (tpSel && tpSel.esp && tpPorId.has(tpSel.esp)) return { esp: tpPorId.get(tpSel.esp) };
  const c = (tpSel && contas.find((x) => x.a.id === tpSel.conta)) || contas.find((x) => state && x.a.id === state.principal) || contas[0];
  if (c) return { esp: c.esp, conta: c.a, poke: c.poke, selvagens: (c.a.leitura.selvagens || []).filter((s) => s && Array.isArray(s.tipos)), local: c.a.leitura.local };
  return { esp: tpPorId.get('pikachu') || tpPorId.values().next().value };
}

function tpAnalise(meus) {
  const ordem = tpDados.tipos.map((t) => t.id);
  const def = ordem.map((t) => [t, tpNaCaca(t, meus)]);
  return {
    // Por tipo do pokémon: em quem o golpe desse tipo dá 2x e em quem ele quase não pega.
    ataque: meus.map((m) => ({ t: m, forte: ordem.filter((d) => tpDados.tabela[m][d] === 2), fraco: ordem.filter((d) => (tpDados.tabela[m][d] ?? 1) < 1) })),
    apanha: def.filter(([, m]) => m > 1).map(([t]) => t),
    resiste: def.filter(([, m]) => m < 1).map(([t]) => t),
  };
}
// Com a conta aberta no jogo, "você bate" sai dos golpes de verdade do pokémon; na busca, do tipo dele.
function tpConfronto(meus, deles, golpes) {
  const g = golpes && golpes.contra[deles.join()], ataque = g ? g.vezes : Math.max(...meus.map((m) => tpNaCaca(m, deles)));
  const defesa = Math.max(...deles.map((d) => tpNaCaca(d, meus)));
  let s = 'eq', txt = 'Neutro';
  if (ataque >= 2 && defesa < 2) { s = 'up'; txt = 'Vantagem'; }
  else if (defesa >= 2 && ataque < 2) { s = 'down'; txt = 'Desvantagem'; }
  else if (ataque < 1 && defesa <= 1) { s = 'down'; txt = 'Golpe fraco'; }
  else if (ataque >= 2 && defesa >= 2) txt = 'Troca de socos';
  return { s, txt, ataque, defesa, golpe: g ? g.golpe : '' };
}
const tpGolpesDe = (x) => { const g = x.conta && tpGolpes[x.conta.id]; return g && g.r.ok && g.r.sp === x.esp.id ? g.r : null; };
async function tpLerGolpes(x) {
  if (!x.conta) return;
  const id = x.conta.id, antes = tpGolpes[id], marca = `${x.esp.id}|${(x.selvagens || []).map((s) => s.tipos.join()).join(';')}`;
  if (antes && antes.marca === marca && Date.now() - antes.em < 30000) return;
  tpGolpes[id] = { em: Date.now(), marca, r: antes ? antes.r : { ok: false } };
  const r = await window.deck.invoke('deck:golpes', id).catch(() => null);
  if (r && r.ok) { tpGolpes[id].r = r; if (page === 'tipos') renderTipos(); }
}

function tpHero(x) {
  const e = x.esp, a = tpAnalise(e.tipos);
  const cores = e.tipos.map((t) => tpInfo(t).cor);
  const img = x.poke && imgOk(x.poke.img) ? x.poke.img : tpArte(e.dex);
  const box = (titulo, dica, corpo, cls = '') => `<div class="tp-box ${cls}"><h4 title="${esc(dica)}">${titulo}</h4><div class="tp-pills">${corpo || '<span class="dim">ninguém</span>'}</div></div>`;
  return `
    <div class="tp-hero" style="--c1:${cores[0]};--c2:${cores[1] || cores[0]}">
      <div class="tp-quem">
        <div class="tp-arte"><img src="${esc(img)}" alt="" data-reserva="${tpArte(e.dex)}"></div>
        <div>
          ${x.conta ? `<div class="tp-conta">${state.principal === x.conta.id ? '★ ' : ''}${esc(x.conta.name)} · em campo</div>` : '<div class="tp-conta">Escolhido na busca</div>'}
          <div class="tp-nome">${x.poke && x.poke.shiny ? '<span class="tp-shiny">✦</span>' : ''}${esc(e.nome)} <span class="dim">#${e.dex}${x.poke && x.poke.nivel ? ' · ' + esc(x.poke.nivel) : ''}</span></div>
          <div class="tp-pills grande">${e.tipos.map((t) => tpPill(t)).join('')}</div>
        </div>
      </div>
      <div class="tp-boxes">
        ${tpGolpesDe(x) ? box('⚡ Golpes de agora', 'Os golpes que ele tem e quanto do dano sai de cada um', tpGolpesDe(x).golpes.filter((g) => g.parte > 0).sort((p, q) => q.parte - p.parte).map((g) => `<span class="tp-golpe" style="--c:${tpInfo(g.tipo).cor}" title="${esc(tpInfo(g.tipo).nome)}">${tpInfo(g.tipo).icone} ${esc(g.nome)}<b>${g.parte}%</b></span>`).join('')) : ''}
        ${box('💥 Forte contra', 'O golpe do tipo do seu pokémon dá 2x nesses tipos', a.ataque.map((g) => g.forte.length ? `<span class="tp-via">${tpInfo(g.t).icone}</span>${g.forte.map((t) => tpPill(t)).join('')}` : '').join(a.ataque.length > 1 ? '<span class="tp-sep"></span>' : ''), 'bom')}
        ${box('🛡 Cuidado com', 'Na caçada, golpes desses tipos dão 2x no seu pokémon', a.apanha.map((t) => tpPill(t)).join(''), 'ruim')}
        ${box('🧱 Aguenta bem', 'Na caçada, golpes desses tipos dão ½x no seu pokémon. Imunidade não existe nela', a.resiste.map((t) => tpPill(t, '', 'leve')).join(''))}
        ${box('😶 Golpe fraco em', 'Na caçada, o golpe do tipo do seu pokémon dá ½x nesses tipos', a.ataque.map((g) => g.fraco.length ? `<span class="tp-via">${tpInfo(g.t).icone}</span>${g.fraco.map((t) => tpPill(t, '', 'leve')).join('')}` : '').join(a.ataque.length > 1 ? '<span class="tp-sep"></span>' : ''))}
      </div>
    </div>`;
}

function tpCaca(x) {
  if (!x.conta) return '';
  const sel = x.selvagens || [];
  if (!sel.length) return `<h2 class="sec">🎯 Na caçada de agora${x.local ? ' · ' + esc(x.local) : ''}</h2><div class="card dim">Os selvagens aparecem aqui conforme surgem na caçada (o PokeDeck escuta a conexão do jogo). Espere um pouquinho caçando.</div>`;
  const conf = sel.map((s) => ({ ...s, c: tpConfronto(x.esp.tipos, s.tipos, tpGolpesDe(x)) }));
  const ordem = { up: 0, eq: 1, down: 2 };
  conf.sort((a, b) => ordem[a.c.s] - ordem[b.c.s] || b.n - a.n);
  const vant = conf.filter((s) => s.c.s === 'up').length;
  // Que tipo de golpe pegaria 2x em mais selvagens daqui (pesando pelo quanto cada um aparece).
  const total = sel.reduce((t, s) => t + s.n, 0);
  const melhores = tpDados.tipos.map((t) => {
    const n = sel.reduce((acc, s) => acc + (tpNaCaca(t.id, s.tipos) > 1 ? s.n : 0), 0);
    return { t: t.id, pct: total ? n / total : 0 };
  }).filter((m) => m.pct > 0).sort((a, b) => b.pct - a.pct).slice(0, 4);
  const nota = !conf.length ? '' : vant === conf.length ? 'Caçada perfeita pro seu pokémon 🔥' : vant >= conf.length / 2 ? 'Boa caçada pro seu pokémon' : conf.some((s) => s.c.s === 'down') ? 'Tem selvagem aqui que bate forte nele' : 'Caçada neutra';
  return `
    <h2 class="sec">🎯 Na caçada de agora${x.local ? ' · ' + esc(x.local) : ''}</h2>
    <div class="tp-caca-top card">
      <div class="tp-placar"><b>${vant}</b><span>de ${conf.length}</span></div>
      <div class="grow"><div class="tp-nota">${nota}</div><div class="dim">${esc(x.esp.nome)} leva vantagem em ${vant} das ${conf.length} espécies que apareceram desde que a conta chegou aqui.</div></div>
      ${melhores.length ? `<div class="tp-melhores"><small>Melhores tipos de golpe pra esta caçada</small><div class="tp-pills">${melhores.map((m) => tpPill(m.t, Math.round(m.pct * 100) + '%')).join('')}</div></div>` : ''}
    </div>
    <div class="tp-selv">${conf.map((s) => `
      <div class="tp-sv ${s.c.s}" title="Você bate ${tpFmt(s.c.ataque)} nele${s.c.golpe ? ` com ${esc(s.c.golpe)}` : ''} · ele bate até ${tpFmt(s.c.defesa)} em você">
        <img src="${tpMini(s.dex)}" alt="" loading="lazy">
        <div class="grow"><b>${esc(s.nome)}</b><div class="tp-pills mini">${s.tipos.map((t) => tpPill(t)).join('')}</div></div>
        <div class="tp-veredito"><span>${s.c.s === 'up' ? '▲' : s.c.s === 'down' ? '▼' : '●'} ${s.c.txt}</span><small>você ${tpFmt(s.c.ataque)} · ele ${tpFmt(s.c.defesa)}</small></div>
      </div>`).join('')}</div>`;
}

function tpTabela(x) {
  const meus = x.esp.tipos, ordem = tpDados.tipos;
  if (tpVista === 'mapa') {
    // Como a tabela da imagem: pra cada tipo, quem bate forte nele ← tipo → em quem ele bate forte.
    return `<div class="tp-mapa">${ordem.map((t) => {
      const apanha = ordem.filter((a) => tpDados.tabela[a.id][t.id] === 2).map((a) => a.id);
      const forte = ordem.filter((d) => tpDados.tabela[t.id][d.id] === 2).map((d) => d.id);
      return `<div class="tp-linha${meus.includes(t.id) ? ' meu' : ''}">
        <div class="tp-pills lado esq">${apanha.map((a) => tpPill(a)).join('')}</div>
        <span class="tp-seta">›</span>${tpPill(t.id, '', 'centro')}<span class="tp-seta">›</span>
        <div class="tp-pills lado">${forte.map((d) => tpPill(d)).join('') || '<span class="dim">—</span>'}</div>
      </div>`;
    }).join('')}</div>`;
  }
  const cel = (m) => m === 1 ? '<td></td>' : `<td class="m${String(m).replace('.', '')}">${tpFmt(m).replace('x', '')}</td>`;
  return `<div class="tp-grade-wrap"><table class="tp-grade">
    <thead><tr><th class="canto">ataque ↓ · defesa →</th>${ordem.map((t) => `<th class="${meus.includes(t.id) ? 'meu' : ''}" style="--c:${t.cor}" title="${esc(t.nome)}"><span>${t.icone}</span><i>${esc(t.nome.slice(0, 3))}</i></th>`).join('')}<th class="voce" title="O multiplicador em ${esc(x.esp.nome)}, juntando os tipos dele">${esc(x.esp.nome)}</th></tr></thead>
    <tbody>${ordem.map((a) => `<tr class="${meus.includes(a.id) ? 'meu' : ''}"><th style="--c:${a.cor}">${tpPill(a.id)}</th>${ordem.map((d) => cel(tpDados.tabela[a.id][d.id] ?? 1)).join('')}${cel(tpMult(a.id, meus)).replace('<td', '<td data-voce="1"')}</tr>`).join('')}</tbody>
  </table></div>`;
}

function tpChips() {
  const atual = tpAtual();
  return tpContas().map(({ a, poke, esp }) => `<button class="tp-chip${atual.conta && atual.conta.id === a.id ? ' on' : ''}" data-tpconta="${esc(a.id)}" title="Ver o pokémon em campo da ${esc(a.name)}">
      <img src="${esc(imgOk(poke.img) ? poke.img : tpMini(esp.dex))}" alt=""><span><b>${state.principal === a.id ? '★ ' : ''}${esc(a.name)}</b><small>${esc(esp.nome)}</small></span></button>`).join('');
}

async function renderTipos() {
  if (!(await tpCarregar())) { $('#tp-hero').innerHTML = '<div class="card dim">Não consegui carregar a tabela de tipos.</div>'; return; }
  const x = tpAtual();
  tpLerGolpes(x);
  const sig = [x.esp.id, x.conta && x.conta.id, x.poke && x.poke.img, x.local, (x.selvagens || []).map((s) => s.nome + s.n).join(','), tpVista, JSON.stringify(tpGolpesDe(x)), tpContas().map((c) => c.a.id + c.esp.id).join(',')].join('|');
  if (sig === tpSig) return;
  tpSig = sig;
  $('#tp-contas').innerHTML = tpChips();
  $('#tp-hero').innerHTML = tpHero(x);
  $('#tp-caca').innerHTML = tpCaca(x);
  $('#tp-tabela').innerHTML = tpTabela(x);
  document.querySelectorAll('#tp-modo button').forEach((b) => b.classList.toggle('on', b.dataset.vista === tpVista));
}

document.addEventListener('error', (e) => { const i = e.target; if (i.tagName === 'IMG' && i.closest('.tp-arte') && i.dataset.reserva) { i.src = i.dataset.reserva; delete i.dataset.reserva; } }, true);
$('#tp-contas').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tpconta]');
  if (!b) return;
  tpSel = { conta: b.dataset.tpconta };
  $('#tp-busca').value = '';
  renderTipos();
});
$('#tp-busca').addEventListener('input', (e) => {
  const esp = tpEspecie(e.target.value);
  if (esp && tpNorm(esp.nome) === tpNorm(e.target.value)) { tpSel = { esp: esp.id }; renderTipos(); }
});
$('#tp-busca').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const n = tpNorm(e.target.value);
  const esp = tpEspecie(e.target.value) || [...tpPorId.values()].find((x) => tpNorm(x.nome).includes(n));
  if (esp) { tpSel = { esp: esp.id }; e.target.value = esp.nome; renderTipos(); } else toast('Não achei esse pokémon');
});
$('#tp-modo').addEventListener('click', (e) => {
  const b = e.target.closest('[data-vista]');
  if (b) { tpVista = b.dataset.vista; renderTipos(); }
});
// Na tabela completa: passar o mouse marca a linha e a coluna.
$('#tp-tabela').addEventListener('mouseover', (e) => {
  const td = e.target.closest('.tp-grade td, .tp-grade th');
  const tbl = e.target.closest('.tp-grade');
  if (!tbl) return;
  tbl.querySelectorAll('.cruz').forEach((c) => c.classList.remove('cruz'));
  if (!td) return;
  const col = td.cellIndex;
  td.parentElement.classList.add('cruz');
  tbl.querySelectorAll('tr').forEach((tr) => tr.cells[col] && tr.cells[col].classList.add('cruz'));
});
$('#tp-tabela').addEventListener('mouseleave', () => document.querySelectorAll('.tp-grade .cruz').forEach((c) => c.classList.remove('cruz')));
