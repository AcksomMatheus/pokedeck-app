// Roda dentro da página do jogo e só lê: o time, o PC, as insígnias, as skins guardadas e as caçadas desta conta, pra tela
// Caçadas (planejador, skins, nota de IV e fusão) e pra aba Tipos. Como no regras.js, acha o serviço do jogo e as funções
// pelo formato, porque os nomes mudam a cada versão. Nada é mandado pro jogo. As contas são feitas no app (caca.js).
module.exports = async function cacadas(pedido) {
  const MARCA = Symbol.for('pokedeck.cacadas');
  if (!window[MARCA]) window[MARCA] = montar();
  try { return await window[MARCA](pedido); } catch { return { ok: false, erro: 'O jogo mudou essa parte. O PokeDeck precisa de uma atualização.' }; }

  function montar() {
    let jogo = null, cls = null, achando = null;
    const f = {}, regras = {}, lidos = new Set();
    const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
    async function ate(cond, ms) { const fim = Date.now() + ms; for (;;) { const r = cond(); if (r) return r; if (Date.now() > fim) return null; await dorme(120); } }
    const erro = (e) => ({ ok: false, erro: e });
    const tenta = (g) => { try { const v = g(); return v ?? null; } catch { return null; } };
    const numero = (v) => (Number.isFinite(v) ? v : null);
    const textos = (l) => (Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []);
    // Só vale se uma única função servir.
    const FORMAS = {
      golpes: (s) => /gk:[\w$]+\.gk\}\)\.filter\(/.test(s) && /\.og\)\.slice\(0,/.test(s), // os golpes que o pokémon tem agora
      nivel: (s) => /^function [\w$]+\(([\w$]+),([\w$]+)\)\{return \2==null\|\|!Number\.isFinite\(\2\)\?\1\.lv:Math\.max\(1,Math\.min\(\1\.lv,Math\.floor\(\2\)\)\)\}$/.test(s),
      // A insígnia que falta pra um nível de caçada, e se o time aguenta: as mesmas contas que a lista do jogo mostra.
      insignia: (s) => /^function [\w$]+\(([\w$]+),([\w$]+)\)\{if\(\2==null\)return null;let ([\w$]+)=[\w$]+\([\w$]+\(\2\)\);return \3!==null&&!\1\.includes\(\3\.id\)\?\3:null\}$/.test(s),
      mortal: (s) => /^function [\w$]+\(([\w$]+),([\w$]+),([\w$]+),([\w$]+),([\w$]+)\)\{let ([\w$]+)=[\w$]+\(\1,\2,\3,\4,\5\);return \6!==null&&\6\.dano>=\6\.vida\}$/.test(s),
      nome: (s) => s.length < 90 && /`move::\$\{[\w$]+\.en\}`/.test(s),
    };
    function olhar(mod) {
      for (const v of new Set(Object.values(mod))) {
        // As regras da sinergia e dos combos, pra montar o melhor time. O que não vier daqui, o app tira do formacao.json.
        if (v && Array.isArray(v.degraus) && v.degraus.length && v.degraus.every((x) => x.n > 0 && x.bonus > 0)) regras.degraus = v.degraus.map((x) => ({ n: x.n, pct: Math.round(x.bonus * 1000) / 10 })).sort((a, b) => a.n - b.n);
        else if (v && v.fire && v.water && typeof v.fire.k === 'string' && Array.isArray(v.fire.v)) regras.premios = v;
        else if (Array.isArray(v) && v.length && v.every((x) => x && x.id && Number.isFinite(x.pct) && Array.isArray(x.need))) regras.combos = v.map((c) => ({ id: String(c.id), nome: String(c.name), pct: c.pct, need: c.need, distinct: c.distinct === true }));
        if (v && v.prototype && typeof v.prototype.pokeAction === 'function' && typeof v.prototype.dispatch === 'function') cls = v;
        if (typeof v !== 'function') continue;
        const s = String(v);
        if (s.length > 1600) continue;
        for (const k in FORMAS) if (FORMAS[k](s)) f[k] = f[k] === undefined || f[k] === v ? v : null;
      }
    }
    const achar = () => achando || (achando = (async () => {
      const urls = [...new Set(performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin) && /\.js(\?|$)/.test(u)))];
      for (const u of urls) {
        if (lidos.has(u)) continue;
        let txt = ''; try { txt = await (await fetch(u, { cache: 'force-cache' })).text(); } catch { continue; }
        lidos.add(u);
        if (!/pokeAction\(|name:"Bulbasaur"|need:\[\["|`move::\$\{|\.dano>=[\w$]+\.vida/.test(txt)) continue;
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

    const golpesDe = (com) => { const l = f.golpes && tenta(() => f.golpes(com)); return Array.isArray(l) && l.length ? l.map((g) => [String(g.id), String((f.nome && tenta(() => f.nome(g))) || g.en || g.id), String(g.type), numero(g.power) || 0]) : null; };
    // Um pokémon com o que a conta de dano precisa. "ef" é o nível que vale na caçada: não passa do nível do treinador.
    function linha(m, nv) {
      const ef = (f.nivel && nv !== null && tenta(() => f.nivel(m, nv))) || m.lv;
      return { u: m.uid, sp: m.sp, n: m.nk || '', lv: m.lv, ef, iv: Array.isArray(m.iv) ? m.iv.slice(0, 6) : null, tb: numero(m.tb), tr: m.tr || '', fu: numero(m.fu) || 0, rf: numero(m.rf) || 0,
        sh: m.sh === true, sk: typeof m.sk === 'string' ? m.sk : '', ms: m.ms != null, hp: numero(m.hp), fv: m.fv === true, golpes: golpesDe({ ...m, lv: ef }), proprias: (Array.isArray(m.gr) && m.gr.length > 0) || (Array.isArray(m.og) && m.og.length > 0) };
    }
    const agora = () => tenta(() => (jogo.inHunt() ? String(jogo.instance().scenarioId) : null));
    return async (p) => {
      if (!estado() || !f.golpes) await achar();
      const s = estado();
      if (!s) return erro(jogo ? 'O jogo ainda não carregou o time dessa conta. Tente de novo em alguns segundos.' : 'Não consegui ler os dados dessa conta no jogo. Tente de novo; se continuar, o PokeDeck precisa de uma atualização.');
      const nv = numero(tenta(() => jogo.playerStats().level)), ativo = s.party[s.active];
      if (p.op === 'campo') return { ok: true, campo: ativo ? linha(ativo, nv) : null };
      // O time aguenta tal caçada? A mesma conta da lista do jogo, com um time que ainda não foi montado.
      if (p.op === 'risco') {
        const todos = new Map([...s.party, ...s.box].map((m) => [m.uid, m])), porId = new Map((tenta(() => jogo.huntCatalog()) || []).map((h) => [String(h.id), h]));
        return { ok: true, mortal: p.pedidos.map(({ id, u, uids }) => {
          const h = porId.get(id), party = uids.map((x) => todos.get(x)).filter(Boolean), active = party.findIndex((m) => m.uid === u);
          return f.mortal && h && active >= 0 && numero(h.level) !== null && Array.isArray(h.monsters) ? tenta(() => !!f.mortal(h.id, h.level, h.monsters.map((m) => m.name), { ...s, party, active }, nv)) : null;
        }) };
      }
      const catalogo = tenta(() => jogo.huntCatalog()), insignias = textos(s.badges);
      const caca = (h) => {
        const lv = numero(h.level), pede = f.insignia ? tenta(() => f.insignia(insignias, h.level)) : null;
        return { id: String(h.id), nome: String(h.name || ''), sps: Array.isArray(h.monsters) ? h.monsters.map((m) => String((m && m.name) || '')) : [], raro: typeof h.rare === 'string' ? h.rare : '', nivel: lv, fechada: !!h.disabled, pede: f.insignia ? (pede ? String(pede.leader) : '') : null, mortal: f.mortal && lv !== null && Array.isArray(h.monsters) && s.party.length ? tenta(() => !!f.mortal(h.id, h.level, h.monsters.map((m) => m.name), s, nv)) : null };
      };
      return {
        ok: true, nivel: nv, regras, agora: agora(), campo: ativo ? ativo.uid : null, premium: (s.premiumUntil || 0) > Date.now(), insignias, pegos: textos(s.caught), skins: textos(s.skins),
        ouro: numero(tenta(() => jogo.myGold())), doces: numero(s.candy), catalogo: Array.isArray(catalogo) ? catalogo.filter((h) => h && h.id).map(caca) : [],
        time: s.party.map((m) => linha(m, nv)), caixa: s.box.map((m) => linha(m, nv)),
      };
    };
  }
};
