// Roda dentro da página do jogo, quando o painel do celular pede: "Quem entra em campo" e "Prioridade dos golpes", as
// duas janelas de regras da caçada. Como no extras.js, acha o serviço que guarda o estado e as funções pelo formato, porque
// os nomes mudam a cada versão. As condições, os valores máximos e as quantidades também são lidos do jogo: se algum não for
// achado, a tela só mostra. Ler não manda nada. Salvar é o mesmo pedido da janela do jogo: "eq" (quem entra) ou
// "golpe-regras" (os golpes de um pokémon), e só quando você confirma no celular.
module.exports = async function regras(pedido) {
  const MARCA = Symbol.for('pokedeck.regras');
  if (!window[MARCA]) window[MARCA] = montar();
  try { return await window[MARCA](pedido); } catch { return { ok: false, erro: 'O jogo mudou essa parte. O PokeDeck precisa de uma atualização.' }; }

  function montar() {
    let jogo = null, cls = null, ocupado = false, achando = null;
    const f = {}, lim = {}, lidos = new Set();
    const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
    async function ate(cond, ms) { const fim = Date.now() + ms; for (;;) { const r = cond(); if (r) return r; if (Date.now() > fim) return null; await dorme(120); } }
    const erro = (e) => ({ ok: false, erro: e });
    const tenta = (g) => { try { const v = g(); return v ?? null; } catch { return null; } };
    const lista = (v) => Array.isArray(v) && v.length > 0;
    const numero = (v) => (Number.isFinite(v) ? v : null);
    // Cada função do jogo é reconhecida pelo texto dela. Só vale se uma única servir.
    const FORMAS = {
      golpes: (s) => /gk:[\w$]+\.gk\}\)\.filter\(/.test(s) && /\.og\)\.slice\(0,/.test(s), // os golpes que o pokémon tem agora
      ritmo: (s) => s.length < 160 && /return Math\.round\([\w$]+\([^)]*\)\.intervalMs\*/.test(s),
      recarga: (s) => s.length < 160 && /return [\w$]+\.id===[\w$]+\?0:Math\.round\([\w$]+\([\w$]+\.power,/.test(s), // o golpe básico é o que dá zero
      alvos: (s) => /\{forma:[\w$]+,r:0,n:0,/.test(s) && /,n:[\w$]+-1,/.test(s),
      nome: (s) => s.length < 90 && /`move::\$\{[\w$]+\.en\}`/.test(s),
      nivel: (s) => /^function [\w$]+\(([\w$]+),([\w$]+)\)\{return \2==null\|\|!Number\.isFinite\(\2\)\?\1\.lv:Math\.max\(1,Math\.min\(\1\.lv,Math\.floor\(\2\)\)\)\}$/.test(s),
    };
    // O jogo repete algumas listas iguais (a dos tipos, por exemplo): lista igual não é dúvida.
    const igual = (a, b) => a === b || (Array.isArray(a) && Array.isArray(b) && a.join() === b.join());
    const guarda = (k, v) => { if (f[k] === undefined) f[k] = v; else if (!igual(f[k], v)) f[k] = null; };
    function olhar(mod) {
      for (const v of new Set(Object.values(mod))) {
        if (v && v.prototype && typeof v.prototype.pokeAction === 'function' && typeof v.prototype.dispatch === 'function') cls = v;
        else if (v instanceof Map && v.get('bulbasaur') && Array.isArray(v.get('bulbasaur').types)) f.especies = v;
        else if (lista(v) && v.every((x) => typeof x === 'string')) {
          if (v.includes('vida') && v.includes('alvo')) { if (v.includes('alvos')) guarda('condGolpe', v); else if (v.includes('tela')) guarda('condEntra', v); }
          else if (v.includes('>=') && v.includes('<')) guarda('ops', v);
          else if (v.length < 25 && ['normal', 'water', 'fairy', 'dark'].every((t) => v.includes(t)))
            guarda('tipos', v); // há outra lista igual sem "dark", que é de outra coisa
        } else if (v && typeof v === 'object' && ['alvos', 'vida', 'alvo', 'tela'].every((k) => v[k] > 0)) guarda('maximos', v);
        if (typeof v !== 'function') continue;
        const s = String(v);
        if (s.length > 1600) continue;
        for (const k in FORMAS) if (FORMAS[k](s)) guarda(k, v);
      }
    }
    // As quantidades saem do texto de quem confere o pedido: o número está numa constante, então pega o nome e depois o valor.
    const LIMITES = {
      condicoes: /for\(let ([\w$]+) of [\w$]+\)\{let ([\w$]+)=[\w$]+\(\1,[\w$]+\);if\(\2!==null&&[\w$]+\.push\(\2\),[\w$]+\.length>=([\w$]+)\)break\}/,
      especies: /[\w$]+\.perto\.filter\([^;]{0,90}\)\]\.slice\(0,([\w$]+)\)/,
      cartoes: /[\w$]+\.tipos\.filter\([^;]{0,60};[^;]{0,60}\.length>=([\w$]+)\)break/,
    };
    function limites(txt) {
      for (const k in LIMITES) {
        const m = !lim[k] && txt.match(LIMITES[k]), nome = m && m[m.length - 1];
        const v = nome && (/^\d+$/.test(nome) ? nome : (txt.match(new RegExp(`[,; ]${nome.replace(/\$/g, '\\$')}=(\\d+)[,;]`)) || [])[1]);
        if (Number(v) > 0) lim[k] = Number(v);
      }
    }
    const achar = () => achando || (achando = (async () => {
      const urls = [...new Set(performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin) && /\.js(\?|$)/.test(u)))];
      for (const u of urls) {
        if (lidos.has(u)) continue;
        let txt = ''; try { txt = await (await fetch(u, { cache: 'force-cache' })).text(); } catch { continue; }
        lidos.add(u);
        if (!/pokeAction\(|name:"Bulbasaur"|leaderOutfit:|`move::\$\{/.test(txt)) continue;
        limites(txt);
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
    const nivel = () => numero(tenta(() => jogo.playerStats().level));
    const nomeDe = (m) => m.nk || ((f.especies && f.especies.get(m.sp)) || {}).name || m.sp;
    const todos = (s) => [...s.party, ...s.box];
    const daCacada = () => tenta(() => {
      if (!f.especies || !jogo.inHunt()) return null;
      const id = jogo.instance().scenarioId, h = jogo.huntCatalog().find((x) => x.id === id), nomes = new Map([...f.especies].map(([sp, e]) => [e.name, sp]));
      return { nome: String(h.name || ''), eles: [...new Set(h.monsters.map((m) => nomes.get(m.name)).filter(Boolean))] };
    });

    // ---------- As regras, sempre escritas do mesmo jeito ----------
    const cond = (c) => (c && typeof c === 'object' ? { se: c.se, op: c.op, v: c.v } : c);
    const conds = (l) => (lista(l) ? { se: l.map(cond) } : {});
    const golpe = (r) => ({ id: r.id, ...(r.off ? { off: true } : {}), ...conds(r.se) });
    const cartao = (c) => ({ uid: c.uid, ...(c.off ? { off: true } : {}), ...conds(c.se), ...(lista(c.perto) ? { perto: [...c.perto] } : {}), ...(lista(c.tipos) ? { tipos: [...c.tipos] } : {}) });
    const vazio = (c) => !!c.off && !lista(c.se) && !lista(c.perto) && !lista(c.tipos);
    const texto = (x) => JSON.stringify(x);
    const cheios = (l) => texto((l || []).map(cartao).filter((c) => !vazio(c)));
    // Uma condição que o PokeDeck não conhece só passa se já estava na regra, do jeito que estava.
    function condsOk(l, tipos, antes) {
      if (l === undefined) return true;
      const eram = (antes || []).map((c) => texto(cond(c)));
      return lista(l) && l.length <= lim.condicoes && l.every((c) => c && (eram.includes(texto(cond(c))) || (tipos.includes(c.se) && f.ops.includes(c.op) && Number.isInteger(c.v) && c.v >= 0 && c.v <= f.maximos[c.se])));
    }
    const comuns = () => (f.ops && f.maximos && lim.condicoes ? { ops: [...f.ops], maximos: { ...f.maximos }, condicoes: lim.condicoes } : null);

    // ---------- Quem entra em campo ----------
    // Como na janela do jogo: os cartões de quem está no time, na ordem, e quem não tem cartão entra no fim, desligado.
    const cartoes = (s) => {
      const no = new Set(s.party.map((m) => m.uid)), l = (s.eq || []).filter((c) => no.has(c.uid)).map(cartao);
      for (const m of s.party) if (!l.some((c) => c.uid === m.uid)) l.push({ uid: m.uid, off: true });
      return l;
    };
    const podeEntra = () => !!(comuns() && lista(f.condEntra) && f.tipos && f.especies && lim.especies && lim.cartoes);
    function campo() {
      const s = estado(), c = comuns(), nv = nivel(), l = cartoes(s);
      return {
        ok: true, cartoes: l, mexe: podeEntra(), campo: s.party[s.active] ? s.party[s.active].uid : null, cacada: daCacada(),
        time: s.party.map((m) => ({ u: m.uid, sp: m.sp, nome: nomeDe(m), lv: f.nivel ? f.nivel(m, nv) : m.lv, sh: m.sh === true, caido: !(m.hp > 0) })),
        guardados: (s.eq || []).map(cartao).filter((x) => !vazio(x) && !l.some((y) => y.uid === x.uid)).length,
        regras: c && { ...c, tipos: lista(f.condEntra) ? [...f.condEntra] : [], tiposPokemon: f.tipos ? [...f.tipos] : [], especies: lim.especies || 0 },
      };
    }
    const NAO = 'Essas regras têm alguma coisa que o jogo não aceita. Abra de novo e refaça.';
    const NOVA = 'O jogo mudou essa parte. O PokeDeck precisa de uma atualização pra mexer aqui.';
    async function salvarCampo({ cartoes: novos, antes }) {
      const s = estado(), era = cartoes(s);
      if (!podeEntra()) return erro(NOVA);
      if (texto(era) !== texto(antes.map(cartao))) return erro('O time ou os cartões mudaram no jogo enquanto você escolhia. Abra de novo e confira.');
      const por1 = new Map(era.map((c) => [c.uid, c])), junto = (l) => l === undefined || (lista(l) && new Set(l).size === l.length);
      if (novos.length !== era.length || new Set(novos.map((c) => c.uid)).size !== era.length || !novos.every((c) => por1.has(c.uid) && condsOk(c.se, f.condEntra, por1.get(c.uid).se)
        && junto(c.tipos) && (c.tipos || []).every((t) => f.tipos.includes(t)) && junto(c.perto) && (c.perto || []).length <= lim.especies && (c.perto || []).every((sp) => f.especies.has(sp)))) return erro(NAO);
      if (texto(novos.map(cartao)) === texto(era)) return { ok: true };
      // Os cartões de quem saiu do time vão junto, no fim. Se passar do limite, saem primeiro os que não dizem nada.
      const no = new Set(s.party.map((m) => m.uid)), vai = [...novos.map(cartao), ...(s.eq || []).map(cartao).filter((c) => !no.has(c.uid) && !vazio(c))].slice(0, Math.max(novos.length, lim.cartoes));
      for (let i = vai.length - 1; vai.length > lim.cartoes && i >= 0; i--) if (vazio(vai[i])) vai.splice(i, 1);
      vai.length = Math.min(vai.length, lim.cartoes);
      jogo.pokeAction({ op: 'eq', eq: vai });
      if (!await ate(() => cheios(estado().eq) === cheios(vai), 10000)) return erro('O jogo não confirmou a mudança. Veja a janela "Quem entra em campo" no PC antes de tentar de novo.');
      return { ok: true };
    }

    // ---------- Prioridade dos golpes ----------
    function doPokemon(m) {
      const nv = nivel(), com = { ...m, lv: f.nivel ? f.nivel(m, nv) : m.lv }, gs = f.golpes && f.recarga ? tenta(() => f.golpes(com)) : null;
      const base = { u: m.uid, sp: m.sp, nome: nomeDe(m), lv: com.lv, sh: m.sh === true, proprias: lista(m.gr) };
      if (!lista(gs)) return base;
      const ritmo = f.ritmo ? numero(tenta(() => f.ritmo(com.sp, com.lv, com.rf, com))) : null, fixo = gs.find((g) => f.recarga(g, com) === 0) || null;
      const linha = (g) => ({
        id: g.id, nome: String((f.nome && tenta(() => f.nome(g))) || g.en), tipo: g.type, poder: numero(g.power),
        recarga: ritmo === null ? null : Math.round(Math.max(ritmo, f.recarga(g, com)) / 100) / 10, alvos: f.alvos ? numero(tenta(() => f.alvos(g.id).n + 1)) : null,
      });
      const ids = gs.filter((g) => g !== fixo).map((g) => g.id), minhas = (m.gr || []).filter((r) => ids.includes(r.id)).map(golpe);
      return { ...base, fixo: fixo && linha(fixo), golpes: gs.filter((g) => g !== fixo).map(linha), regras: [...minhas, ...ids.filter((id) => !minhas.some((r) => r.id === id)).map((id) => ({ id }))], ordem: lista(m.og) };
    }
    const podeGolpe = () => !!(comuns() && lista(f.condGolpe) && f.golpes && f.recarga);
    function golpes({ uid }) {
      const s = estado(), c = comuns(), fora = uid && !s.party.some((m) => m.uid === uid) ? s.box.find((m) => m.uid === uid) : null;
      if (uid && !fora && !s.party.some((m) => m.uid === uid)) return erro('Esse pokémon não está mais com você.');
      return {
        ok: true, mexe: podeGolpe(), time: s.party.map(doPokemon), fora: fora && doPokemon(fora), campo: s.party[s.active] ? s.party[s.active].uid : null,
        caixa: s.box.map((m) => ({ u: m.uid, sp: m.sp, n: m.nk || '', lv: m.lv, sh: m.sh === true, r: lista(m.gr) })), regras: c && { ...c, tipos: lista(f.condGolpe) ? [...f.condGolpe] : [] },
      };
    }
    const doEstado = (uid) => todos(estado()).find((x) => x.uid === uid);
    async function salvarGolpes({ uid, regras: novas, antes }) {
      const m = doEstado(uid);
      if (!m) return erro('Esse pokémon não está mais com você.');
      if (!podeGolpe()) return erro(NOVA);
      const era = doPokemon(m);
      if (!era.regras) return erro(NOVA);
      if (era.proprias !== antes.proprias || texto(era.regras) !== texto(antes.regras.map(golpe))) return erro('Os golpes mudaram no jogo enquanto você escolhia. Abra de novo e confira.');
      const NEGOU = 'O jogo não confirmou a mudança. Veja a janela "Prioridade dos golpes" no PC antes de tentar de novo.';
      if (!novas.length) { // Auto: o jogo escolhe sozinho, na ordem de fábrica
        if (lista(m.gr)) jogo.pokeAction({ op: 'golpe-regras', uid, regras: [] });
        if (lista(m.og)) jogo.pokeAction({ op: 'move-order', uid, ids: [] });
        const auto = () => { const x = doEstado(uid); return x && !lista(x.gr) && !lista(x.og); };
        return await ate(auto, 10000) ? { ok: true } : erro(NEGOU);
      }
      const por1 = new Map(era.regras.map((r) => [r.id, r]));
      if (novas.length !== era.regras.length || new Set(novas.map((r) => r.id)).size !== era.regras.length || !novas.every((r) => por1.has(r.id) && condsOk(r.se, f.condGolpe, por1.get(r.id).se))) return erro(NAO);
      const vai = novas.map(golpe);
      if (era.proprias && texto(vai) === texto(era.regras)) return { ok: true };
      jogo.pokeAction({ op: 'golpe-regras', uid, regras: vai });
      if (!await ate(() => texto(((doEstado(uid) || {}).gr || []).map(golpe)) === texto(vai), 10000)) return erro(NEGOU);
      return { ok: true };
    }

    const LER = { campo, golpes }, FAZER = { 'salvar-campo': salvarCampo, 'salvar-golpes': salvarGolpes };
    return async function atender(p) {
      if (!estado()) await achar();
      const s = estado();
      if (!s || !Array.isArray(s.party) || !Array.isArray(s.box)) return erro(jogo ? 'O jogo ainda não carregou essa conta. Tente de novo em alguns segundos.' : 'Não consegui ler essa parte do jogo. Tente de novo; se continuar, o PokeDeck precisa de uma atualização.');
      if (LER[p.op]) return LER[p.op](p);
      if (!FAZER[p.op]) return erro('Pedido inválido.');
      if (ocupado) return erro('Essa conta ainda está fazendo o pedido anterior.');
      if (jogo.socket && jogo.socket.connected === false) return erro('A conexão dessa conta com o jogo caiu. Tente de novo.');
      ocupado = true;
      try { return await FAZER[p.op](p); } finally { ocupado = false; }
    };
  }
};
