// Roda dentro da página do jogo, quando o painel do celular pede: a venda automática pro Prof. Carvalho e a evolução dos
// pokémon. Segue o jeito do game/extras.js: acha o estado e as funções de regra do próprio jogo pelo formato, nunca pelo
// nome, e o que não for achado fica de fora, sem palpite. Ler não manda nada pro jogo. Cada ação é o mesmo pedido que o
// botão do jogo manda, e só quando você confirma no celular. A venda e a evolução não têm volta, então tudo é conferido
// contra o estado de agora antes de mandar, e o estado é lido de novo depois.
module.exports = async function venda(pedido) {
  const MARCA = Symbol.for('pokedeck.venda');
  if (!window[MARCA]) window[MARCA] = montar();
  try { return await window[MARCA](pedido); } catch { return { ok: false, erro: 'O jogo mudou essa parte. O PokeDeck precisa de uma atualização.' }; }

  function montar() {
    let jogo = null, cls = null, ocupado = false, achando = null;
    const f = {}, lidos = new Set(), relogios = [];
    const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
    async function ate(cond, ms) { const fim = Date.now() + ms; for (;;) { const r = cond(); if (r) return r; if (Date.now() > fim) return null; await dorme(120); } }
    const erro = (e) => ({ ok: false, erro: e });
    const tenta = (g) => { try { const v = g(); return v ?? null; } catch { return null; } };
    const lista = (v) => Array.isArray(v) && v.length > 0;
    const FORMAS = {
      // Venda: quem pode ir, quem a regra pega, quanto paga cada um e o que vem a mais no primeiro envio.
      podem: (s) => /\.venda\?\.fica\?\?\[\]/.test(s) && /\.includes\("team"\)/.test(s) && /\.stay\.get\(/.test(s),
      regra: (s) => /^function [\w$]+\(([\w$]+),([\w$]+),([\w$]+)\)\{return \1===void 0\?\[\]:\2\.filter\(/.test(s) && /==="S"\?!1:/.test(s),
      paga: (s) => /^function [\w$]+\([\w$]+\)/.test(s) && /\.sh===!0\?/.test(s) && /\.sk!==void 0\?/.test(s) && /return Math\.max\(1,Math\.round\(Math\.min\(/.test(s),
      bolsa: (s) => /return [\w$]+\.ranch\.n===0&&[\w$]+\.bolsa!==!0\?/.test(s),
      tier: (s) => /\?\.iv\?\?/.test(s) && /top:1-/.test(s) && /tier:/.test(s),
      // Evolução: pra quem dá, em que nível, que pedra pede, as skins de cada espécie e a vida.
      evolui: (s) => /return![\w$]+\|\|[\w$]+===null\|\|[\w$]+\.lv<[\w$]+\?\[\]:[\w$]+\.evolves\.filter\(/.test(s),
      nivelPra: (s) => /\?\.evolves\.filter\(/.test(s) && /\.original==="level"\)/.test(s) && /Math\.min\(\.\.\./.test(s),
      pede: (s) => /\?\.original;if\([\w$]+==="trade"\)return/.test(s) && /!=="item"\)return null/.test(s),
      skins: (s) => /^function [\w$]+\(([\w$]+)\)\{return [\w$]+\.map\(([\w$]+)=>`\$\{\1\}-\$\{\2\.id\}`\)\.filter\(/.test(s),
      nivel: (s) => /^function [\w$]+\(([\w$]+),([\w$]+)\)\{return \2==null\|\|!Number\.isFinite\(\2\)\?\1\.lv:Math\.max\(1,Math\.min\(\1\.lv,Math\.floor\(\2\)\)\)\}$/.test(s),
      hp: (s) => /\?\.hp\?\?50\)/.test(s) && !/\?\.atk\?\?50/.test(s) && s.length < 400,
    };
    const guarda = (k, v) => { if (f[k] === undefined || f[k] === v) f[k] = v; else f[k] = null; }; // duas que servem: nenhuma vale
    function olhar(mod) {
      const vals = [...new Set(Object.values(mod))];
      for (const v of vals) {
        if (v && v.prototype && typeof v.prototype.pokeAction === 'function' && typeof v.prototype.dispatch === 'function') cls = v;
        else if (v instanceof Map && v.get('bulbasaur') && Array.isArray(v.get('bulbasaur').types)) f.especies = v;
        if (typeof v !== 'function') continue;
        const s = String(v);
        if (/^function [\w$]+\(([\w$]+)\)\{return \1\?[\w$]+:[\w$]+\}$/.test(s) && !relogios.includes(v)) relogios.push(v);
        if (s.length > 1600) continue;
        for (const k in FORMAS) if (FORMAS[k](s)) guarda(k, v);
      }
      // O arquivo dos combos traz também o DPS e até que número da Pokédex o jogo já abriu.
      if (vals.some((v) => lista(v) && v.every((x) => x && x.id && Number.isFinite(x.pct) && lista(x.need)))) {
        const dps = vals.filter((v) => typeof v === 'function' && /^function [\w$]+\(([\w$]+)\)\{return Math\.round\([\w$]+\(\1\)\)\}$/.test(String(v))), dex = vals.filter((v) => Number.isInteger(v) && v > 100);
        if (dps.length === 1) f.dps = dps[0];
        if (dex.length === 1) f.dexMax = dex[0];
      }
    }
    const achar = () => achando || (achando = (async () => {
      const urls = [...new Set(performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin) && /\.js(\?|$)/.test(u)))];
      for (const u of urls) {
        if (lidos.has(u)) continue;
        let txt = ''; try { txt = await (await fetch(u, { cache: 'force-cache' })).text(); } catch { continue; }
        lidos.add(u);
        if (!/pokeAction\(|name:"Bulbasaur"|leaderOutfit:|need:\[\["/.test(txt)) continue;
        try { olhar(await import(u)); } catch {}
      }
      if (cls && !jogo) {
        const original = cls.prototype.dispatch;
        const meu = function () { jogo = this; if (cls.prototype.dispatch === meu) cls.prototype.dispatch = original; return original.apply(this, arguments); };
        cls.prototype.dispatch = meu;
        if (!await ate(() => jogo, 15000) && cls.prototype.dispatch === meu) cls.prototype.dispatch = original;
      }
    })().finally(() => { achando = null; }));
    const estado = () => (jogo ? jogo.pokeState() : null);
    const nivel = () => { const n = tenta(() => jogo.playerStats().level); return Number.isFinite(n) ? n : null; };
    const especie = (sp) => (f.especies && f.especies.get(sp)) || null;
    const tierDe = (m) => (m.iv && f.tier ? tenta(() => f.tier(m).tier) : null); // sem IV o jogo não dá tier, e a venda não pega
    const PERDIDO = 'O jogo não confirmou. Veja no PC antes de tentar de novo.';
    // A hora do jogo é a do servidor: a diferença só é medida quando o estado traz uma hora nova.
    let horaVista = null, dif = 0;
    function agora(s) { if (Number.isFinite(s.agora) && s.agora !== horaVista) { horaVista = s.agora; dif = s.agora - Date.now(); } return Date.now() + dif; }

    // ---------- Venda automática ----------
    const TIERS = ['D', 'C', 'B', 'A'], FICA = ['best', 'team', 'fuse'], MAX = 160;
    // A regra do estado num formato só: { tudo, sp, nao, fica, pc }. Só o que o jogo guarda entra na comparação.
    function regraDe(s) {
      const v = s.venda, sp = {}, tudo = TIERS.includes(v.tudo) ? v.tudo : 'off';
      for (const k of Object.keys(v.sp || {}).sort()) if (TIERS.includes(v.sp[k])) sp[k] = v.sp[k];
      return { tudo, sp, nao: tudo === 'off' ? [] : [...(v.nao || [])].sort(), fica: FICA.filter((x) => (v.fica || []).includes(x)), pc: TIERS.includes(s.ranchAuto) ? s.ranchAuto : 'off' };
    }
    const texto = (r) => JSON.stringify([r.tudo, Object.entries(r.sp).sort(([a], [b]) => (a < b ? -1 : 1)), [...r.nao].sort(), FICA.filter((x) => r.fica.includes(x)), r.pc]);
    const ligada = (r) => r.tudo !== 'off' || Object.keys(r.sp).length > 0;
    const daRegra = (r) => ({ sp: r.sp, tudo: r.tudo, ...(r.nao.length ? { nao: r.nao } : {}), ...(r.fica.length ? { fica: r.fica } : {}), at: 0, tut: 0 });
    // Quem sairia agora com essa regra, pelas contas do jogo.
    function sairiam(s, r) { const v = daRegra(r); return f.regra(v, f.podem({ ...s, venda: v }), tierDe); }
    const ganho = (s, l) => (l.length ? l.reduce((a, m) => a + f.paga(m), 0) + f.bolsa(s) : 0);
    const prontoVenda = () => f.podem && f.regra && f.paga && f.bolsa && f.tier;
    const SEM = 'Não consegui ler no jogo as regras da venda automática.';
    const premium = (s) => (s.premiumUntil || 0) > agora(s);
    function ritmo(p) { // de quanto em quanto tempo vende: a função do jogo que dá 30 minutos com Premium e 1 hora sem
      const l = relogios.filter((g) => { const a = tenta(() => g(true)), b = tenta(() => g(false)); return a >= 60000 && b >= a && b <= 86400000; });
      return l.length === 1 ? l[0](p) : null;
    }
    function relogio(s) {
      const falta = (s.venda.at || 0) - agora(s);
      return { ligada: ligada(regraDe(s)), falta: falta > 0 ? Math.round(falta) : null, parada: tenta(() => jogo.inHunt()) === false, premium: premium(s), ritmo: ritmo(premium(s)) };
    }
    // Quem pode ir, junto por espécie, tier e motivo pra ficar. Com isso a tela mostra o efeito do rascunho na hora.
    function venda() {
      const s = estado();
      if (!s.venda || !prontoVenda()) return erro(s.venda ? SEM : 'O jogo não mostra a venda automática nessa conta.');
      const vazia = { sp: {}, tudo: 'off', nao: [], fica: [] }, com = (fica) => new Set(f.podem({ ...s, venda: daRegra({ ...vazia, fica }) }).map((m) => m.uid)), so = {}, grupos = new Map();
      for (const x of FICA) so[x] = com([x]);
      for (const m of f.podem({ ...s, venda: daRegra(vazia) })) {
        const t = tierDe(m);
        if (!TIERS.includes(t)) continue;
        const fica = FICA.filter((x) => !so[x].has(m.uid)), k = `${m.sp}|${t}|${fica}`, g = grupos.get(k) || { sp: m.sp, t, fica, n: 0, ouro: 0 };
        g.n++; g.ouro += f.paga(m); grupos.set(k, g);
      }
      const r = regraDe(s), l = sairiam(s, r);
      return { ok: true, regra: r, ...relogio(s), grupos: [...grupos.values()], bolsa: f.bolsa(s), tem: [...new Set(s.box.map((m) => m.sp))], agora: { n: l.length, ouro: ganho(s, l) }, max: MAX };
    }
    function regraOk(r) {
      return r && (r.tudo === 'off' || TIERS.includes(r.tudo)) && (r.pc === 'off' || TIERS.includes(r.pc)) && Array.isArray(r.nao) && Array.isArray(r.fica) && r.fica.every((x) => FICA.includes(x)) && r.sp && typeof r.sp === 'object'
        && Object.keys(r.sp).length <= MAX && r.nao.length <= MAX && new Set(r.nao).size === r.nao.length && Object.entries(r.sp).every(([k, t]) => TIERS.includes(t) && !!especie(k)) && r.nao.every((k) => !!especie(k) && !r.sp[k]) && (r.tudo !== 'off' || !r.nao.length);
    }
    // Só conta, não manda nada: quantos sairiam agora com a regra do rascunho.
    function prever(p) {
      const s = estado();
      if (!s.venda || !prontoVenda()) return erro(SEM);
      if (!regraOk(p.regra)) return erro('Essa regra tem alguma coisa que o jogo não aceita. Abra de novo e refaça.');
      const l = sairiam(s, p.regra), por = {};
      for (const m of l) { const t = tierDe(m); por[t] = (por[t] || 0) + 1; }
      const sps = {}; for (const m of l) sps[m.sp] = (sps[m.sp] || 0) + 1;
      return { ok: true, n: l.length, ouro: ganho(s, l), tiers: por, sps, apelido: l.filter((m) => m.nk).length, ...relogio(s), ligada: ligada(p.regra) };
    }
    async function salvar({ regra: r, antes }) {
      const s = estado();
      if (!s.venda || !prontoVenda()) return erro(SEM);
      if (!regraOk(r) || !antes) return erro('Essa regra tem alguma coisa que o jogo não aceita. Abra de novo e refaça.');
      const era = regraDe(s);
      if (texto(era) !== texto(antes)) return erro('A regra mudou no jogo enquanto você escolhia. Abra de novo e confira.');
      // O que protege vai primeiro. Assim nunca vale, nem por um instante, uma regra mais solta que a escolhida.
      const partes = [];
      if (texto({ ...era, fica: r.fica }) !== texto(era)) partes.push([{ op: 'venda-fica', fica: r.fica }, (x) => String(x.fica) === String(FICA.filter((y) => r.fica.includes(y))), era.fica.every((y) => r.fica.includes(y)) ? 2 : 0]);
      if (texto({ ...r, fica: era.fica, pc: era.pc }) !== texto(era)) partes.push([{ op: 'venda', sp: r.sp, tudo: r.tudo, nao: r.nao }, (x) => texto({ ...x, fica: r.fica, pc: r.pc }) === texto(r), 1]);
      if (r.pc !== era.pc) partes.push([{ op: 'ranch-auto', tier: r.pc }, (x) => x.pc === r.pc, r.pc === 'off' ? 2 : 0]);
      partes.sort((a, b) => b[2] - a[2]);
      for (const [acao, foi] of partes) {
        jogo.pokeAction(acao);
        if (!await ate(() => foi(regraDe(estado())), 10000)) return erro(PERDIDO);
      }
      return texto(regraDe(estado())) === texto(r) ? { ok: true } : erro(PERDIDO);
    }
    async function vender(p) {
      const s = estado();
      if (!s.venda || !prontoVenda()) return erro(SEM);
      const r = regraDe(s), l = sairiam(s, r);
      if (texto(r) !== texto(p.antes)) return erro('A regra mudou no jogo enquanto você olhava. Abra de novo e confira.');
      if (!l.length) return erro('Ninguém do PC pode ir agora com essa regra.');
      if (l.length > p.n) return erro('Entraram mais pokémon no PC enquanto você olhava. Confira de novo.'); // nunca vai mais do que você viu
      const uids = l.map((m) => m.uid), era = s.venda.at || 0, valor = ganho(s, l);
      let evento = null;
      const inscricao = tenta(() => jogo.pokeEvents$.subscribe((e) => { if (!evento && e.kind === 'venda-feita' && e.mao !== false) evento = e; }));
      const ficaram = () => { const b = new Set(estado().box.map((m) => m.uid)); return uids.filter((u) => b.has(u)).length; };
      try {
        jogo.pokeAction({ op: 'venda-ja' });
        if (!await ate(() => ficaram() === 0, 15000)) { const n = ficaram(); return erro(n < uids.length ? `Só ${uids.length - n} de ${uids.length} saíram do PC. Abra de novo e confira.` : PERDIDO); }
        await ate(() => evento && (estado().venda.at || 0) !== era, 1500);
      } finally { if (inscricao && typeof inscricao.unsubscribe === 'function') inscricao.unsubscribe(); }
      return { ok: true, foram: evento && evento.n > 0 ? evento.n : uids.length, ouro: evento && evento.gold > 0 ? evento.gold : valor, ...relogio(estado()) };
    }

    // ---------- Evoluir ----------
    const prontoEvoluir = () => f.especies && f.evolui && f.nivelPra && f.pede && f.nivel;
    const SEMEVO = 'Não consegui ler no jogo as regras de evolução.', QUASE = 5; // níveis
    const nomeDa = (sp) => (especie(sp) || {}).name || sp;
    // As formas que o jogo já abriu, com o que cada uma pede.
    function formas(m, s) {
      const e = especie(m.sp), nv = tenta(() => f.nivelPra(m.sp));
      if (!e || nv === null) return [];
      const dentro = tenta(() => f.evolui(m)) || [];
      return e.evolves.filter((x) => f.especies.has(x.to) && f.especies.get(x.to).dex <= (f.dexMax || 151)).map((x) => {
        const item = tenta(() => f.pede(m.sp, x.to)), tem = item ? (s.pedras || {})[item] || 0 : 0;
        const motivo = !item && (x.original === 'item' || x.original === 'trade') ? 'fechada' : !dentro.includes(x.to) ? 'nivel' : item && tem < 1 ? 'item' : '';
        return { sp: x.to, nivel: nv, item: item || '', tem, motivo };
      });
    }
    function evoluir() {
      const s = estado();
      if (!prontoEvoluir()) return erro(SEMEVO);
      const nomes = {}, prontos = [], quase = [], linha = (m, l, time) => {
        nomes[m.sp] = nomeDa(m.sp); for (const x of l) nomes[x.sp] = nomeDa(x.sp);
        return { u: m.uid, sp: m.sp, n: m.nk || '', lv: m.lv, tier: tierDe(m) || '', iv: lista(m.iv) ? m.iv.reduce((a, b) => a + b, 0) : null, sh: m.sh === true, skin: m.sk !== undefined || m.ms !== undefined, time, fus: m.fu || 0, para: l };
      };
      for (const [m, time] of [...s.party.map((x) => [x, true]), ...s.box.map((x) => [x, false])]) {
        const l = formas(m, s).filter((x) => x.motivo !== 'fechada');
        if (!l.length) continue;
        if (l.some((x) => !x.motivo)) prontos.push(linha(m, l, time));
        else if (l.some((x) => x.motivo === 'item' || x.nivel - m.lv <= QUASE)) quase.push(linha(m, l, time));
      }
      return { ok: true, prontos, quase, nomes, pedras: Object.fromEntries(Object.entries(s.pedras || {}).filter(([, n]) => n > 0)) };
    }
    const achado = (s, uid) => s.party.find((m) => m.uid === uid) || s.box.find((m) => m.uid === uid);
    // Antes e depois, com as mesmas contas da janela do jogo: no nível em que ele luta agora.
    function detalhe(p) {
      const s = estado();
      if (!prontoEvoluir()) return erro(SEMEVO);
      const m = achado(s, p.uid), x = m && formas(m, s).find((y) => y.sp === p.para);
      if (!m || !x) return erro('Esse pokémon não está mais com você desse jeito. Abra de novo.');
      const lv = f.nivel(m, nivel()), num = (g) => { const v = tenta(g); return Number.isFinite(v) ? Math.round(v) : null; };
      const lado = (sp) => { const c = { ...m, sp, lv, rf: m.rf || 0 }; return { sp, nome: nomeDa(sp), tipos: (especie(sp) || {}).types || [], dps: f.dps ? num(() => f.dps(c)) : null, vida: f.hp ? num(() => f.hp(sp, lv, m.rf || 0, m)) : null }; };
      // A skin de temporada passa pra forma nova só se ela tiver essa skin. A outra volta pra coleção.
      const nome = m.ms !== undefined ? `${p.para}-${m.ms}` : null, tem = nome && f.skins ? tenta(() => f.skins(p.para).includes(nome)) : null;
      const skin = m.sk === undefined ? '' : m.ms === undefined ? 'volta' : tem === null ? 'talvez' : tem ? 'fica' : 'perde';
      return { ok: true, u: m.uid, sp: m.sp, n: m.nk || '', sh: m.sh === true, lv, real: m.lv, tier: tierDe(m) || '', antes: lado(m.sp), depois: lado(p.para), ...x, sp: p.para, skin, dupla: s.party.some((y) => y.uid === m.uid) && s.party.some((y) => y.sp === p.para), time: s.party.some((y) => y.uid === m.uid) };
    }
    async function fazerEvoluir(p) {
      const s = estado();
      if (!prontoEvoluir()) return erro(SEMEVO);
      const m = achado(s, p.uid), x = m && formas(m, s).find((y) => y.sp === p.para);
      if (!m || !x || m.sp !== p.de) return erro('Esse pokémon mudou no jogo. Abra de novo e confira.');
      if (x.motivo) return erro(x.motivo === 'item' ? 'Falta o item pra essa evolução.' : x.motivo === 'nivel' ? `Ele precisa do nível ${x.nivel}.` : 'O jogo ainda não abriu essa evolução.');
      jogo.pokeAction({ op: 'evolve', uid: m.uid, to: p.para });
      if (!await ate(() => (achado(estado(), m.uid) || {}).sp === p.para, 10000)) return erro(PERDIDO);
      return { ok: true, de: nomeDa(p.de), nome: m.nk || nomeDa(p.para), sobrou: x.item ? (estado().pedras || {})[x.item] || 0 : null };
    }

    // ---------- O que aparece nos botões da conta ----------
    function resumo() {
      const s = estado(), r = { ok: true, venda: null, evoluir: null };
      if (s.venda && prontoVenda()) { const l = sairiam(s, regraDe(s)), t = relogio(s); r.venda = { ligada: t.ligada, ate: t.falta && !t.parada ? Date.now() + t.falta : null, n: l.length }; }
      if (prontoEvoluir()) { const l = [...s.party, ...s.box].filter((m) => formas(m, s).some((x) => !x.motivo)); r.evoluir = { n: l.length, sp: l.length ? l[0].sp : '' }; }
      return r;
    }
    const LER = { resumo, venda, prever, evoluir, detalhe }, FAZER = { salvar, vender, evoluir: fazerEvoluir };
    return async function atender(p) {
      if (!estado() || (p.op === 'detalhe' && !f.dps)) await achar(); // o arquivo do DPS pode chegar depois do resto
      const s = estado();
      if (!s || !Array.isArray(s.party) || !Array.isArray(s.box)) return erro(jogo ? 'O jogo ainda não carregou essa conta. Tente de novo em alguns segundos.' : 'Não consegui ler essa parte do jogo. Tente de novo; se continuar, o PokeDeck precisa de uma atualização.');
      if (!p.fazer) return LER[p.op] ? LER[p.op](p) : erro('Pedido inválido.');
      if (!FAZER[p.op]) return erro('Pedido inválido.');
      if (ocupado) return erro('Essa conta ainda está fazendo o pedido anterior.');
      if (jogo.socket && jogo.socket.connected === false) return erro('A conexão dessa conta com o jogo caiu. Tente de novo.');
      ocupado = true;
      try { return await FAZER[p.op](p); } finally { ocupado = false; }
    };
  }
};
