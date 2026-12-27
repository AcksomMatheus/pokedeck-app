// Roda dentro da página do jogo: lê o Bestiário da conta (capturas por espécie e níveis resgatados) e, quando você
// confirma no celular, resgata um nível. Acha o serviço que guarda o estado e as regras do próprio jogo pelo formato,
// porque os nomes mudam a cada versão. O que não for achado vira erro, sem palpite. Ler não manda nada pro jogo.
// O resgate é um pokeAction só ("best-pega"), o mesmo do botão do jogo.
module.exports = async function bestiario(pedido) {
  const MARCA = Symbol.for('pokedeck.bestiario');
  if (!window[MARCA]) window[MARCA] = montar();
  try { return await window[MARCA](pedido); } catch { return { ok: false, erro: 'O jogo mudou essa parte. O PokeDeck precisa de uma atualização.' }; }

  function montar() {
    let jogo = null, cls = null, ocupado = false, achando = null;
    const f = {}, lidos = new Set();
    const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
    async function ate(cond, ms) { const fim = Date.now() + ms; for (;;) { const r = cond(); if (r) return r; if (Date.now() > fim) return null; await dorme(120); } }
    const erro = (e) => ({ ok: false, erro: e });
    const tenta = (g) => { try { const v = g(); return v ?? null; } catch { return null; } };
    const FORMAS = {
      ficha: (s) => /prontos:/.test(s) && /tonto:/.test(s) && /prox:/.test(s) && /\?\.p\[/.test(s),
      soma: (s) => /return\{tier:[\w$]+,tonto:[\w$]+,ranks:[\w$]+\}/.test(s),
      preco: (s) => /^function [\w$]+\(([\w$]+),([\w$]+)\)\{return [\w$]+\(\2,\(\1\?\.c\?\.\[\2\]\?\?0\)\+1\)\}$/.test(s),
    };
    // Pro 🍀 Medidor de Sorte: o "1 em N" do shiny é o único número do jogo feito com Math.round(1/chance).
    function lerShiny(txt, mod) {
      const l = [...new Set([...txt.matchAll(/[,;\s]([\w$]+)=Math\.round\(1\/[\w$]+\)/g)].map((m) => m[1]))];
      if (l.length !== 1) return;
      const fora = [...txt.matchAll(/([\w$]+) as ([\w$]+)/g)].filter((m) => m[1] === l[0]).map((m) => mod[m[2]]).filter((n) => Number.isInteger(n) && n >= 100);
      if (new Set(fora).size === 1) f.umShiny = fora[0];
    }
    const guarda = (k, v) => { if (f[k] === undefined || f[k] === v) f[k] = v; else f[k] = null; };
    function olhar(mod) {
      for (const v of new Set(Object.values(mod))) {
        if (v && v.prototype && typeof v.prototype.pokeAction === 'function' && typeof v.prototype.dispatch === 'function') cls = v;
        else if (v instanceof Map && v.get('bulbasaur') && Array.isArray(v.get('bulbasaur').types)) f.especies = v;
        // As espécies do Bestiário são a menor lista completa de espécies que o jogo usa (hoje, as 151 primeiras).
        else if (Array.isArray(v) && v.length > 100 && v.every((x) => x && typeof x.id === 'string' && x.dex > 0 && Array.isArray(x.types)) && !(f.lista && f.lista.length <= v.length)) f.lista = v;
        else if (Array.isArray(v) && v.length > 3 && v.every((x) => x && typeof x.tier === 'string' && Number.isFinite(x.lo) && Number.isFinite(x.hi) && Number.isFinite(x.premiumDays))) f.fundadores = v;
        if (typeof v !== 'function') continue;
        const s = String(v);
        if (s.length > 700) continue;
        for (const k in FORMAS) if (FORMAS[k](s)) guarda(k, v);
      }
    }
    const achar = () => achando || (achando = (async () => {
      const urls = [...new Set(performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin) && /\.js(\?|$)/.test(u)))];
      for (const u of urls) {
        if (lidos.has(u)) continue;
        let txt = ''; try { txt = await (await fetch(u, { cache: 'force-cache' })).text(); } catch { continue; }
        lidos.add(u);
        if (!/pokeAction\(|name:"Bulbasaur"|prontos:|\.dex<=/.test(txt)) continue;
        try { const mod = await import(u); olhar(mod); if (txt.includes('name:"Bulbasaur"')) lerShiny(txt, mod); } catch {}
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
    const ouro = () => { const n = tenta(() => jogo.myGold()); return Number.isFinite(n) ? n : null; };
    const especies = () => (f.lista ? f.lista.map((x) => x.id) : null);
    const ficha = (be, sp) => { const x = f.ficha(be, sp); if (![x.n, x.rank, x.prontos, x.no, x.tam].every(Number.isFinite)) throw new Error('formato'); return x; };
    // Capturas no total pra chegar num nível, pela conta do próprio jogo: com o nível anterior já resgatado, "tam" é o
    // tamanho do próximo e "no" é o que sobra dos anteriores.
    const MUITAS = 9e15;
    function marco(sp, n) {
      const x = ficha({ p: { [sp]: MUITAS }, c: { [sp]: n - 1 } }, sp);
      return x.rank === n - 1 && x.prontos > 0 ? MUITAS - x.no + x.tam : null; // o jogo tem um nível máximo
    }
    const preco = (sp, n) => { const p = f.preco({ p: {}, c: { [sp]: n - 1 } }, sp); if (!(p >= 0)) throw new Error('preço'); return p; };
    // As caçadas abertas onde cada espécie aparece, da mais fácil pra mais difícil.
    function locais() {
      const l = tenta(() => jogo.huntCatalog()), r = {};
      if (!Array.isArray(l) || !f.especies) return r;
      const nomes = new Map([...f.especies].map(([sp, e]) => [e.name, sp]));
      for (const h of l.filter((x) => x && !x.disabled && Array.isArray(x.monsters)).sort((a, b) => (a.level || 0) - (b.level || 0)))
        for (const sp of new Set(h.monsters.map((m) => nomes.get(m.name)).filter(Boolean))) (r[sp] = r[sp] || []).push([String(h.name || ''), h.level || 0]);
      return r;
    }
    const agoraAqui = () => tenta(() => { if (!jogo.inHunt()) return null; const id = jogo.instance().scenarioId; return String(jogo.huntCatalog().find((x) => x.id === id).name); });
    const linha = (be, sp) => { const x = ficha(be, sp), n = x.rank + x.prontos; return { sp, n: x.n, rank: x.rank, prontos: x.prontos, falta: Math.max(0, (marco(sp, n + 1) || 0) - x.n), no: x.no, tam: x.tam, preco: preco(sp, x.rank + 1), prox: x.prox }; };
    // O que muda a chance de um raro nesta conta agora. O bônus do Bestiário é de cada espécie: vale a média da caçada.
    const DO_FUNDADOR = { ex: 0.05, legend: 0.05, gold: 0.04, silver: 0.03, bronze: 0.02 };
    function sorte(s) {
      const h = tenta(() => (jogo.inHunt() ? jogo.huntCatalog().find((x) => x.id === jogo.instance().scenarioId) : null));
      const onde = document.querySelector('.pm-now .pm-now-line > span'), num = tenta(() => jogo.myPlayer().founder);
      const nomes = h && Array.isArray(h.monsters) && f.especies ? new Map([...f.especies].map(([sp, e]) => [e.name, sp])) : null;
      const sps = nomes ? [...new Set(h.monsters.map((m) => nomes.get(m.name)).filter(Boolean))] : [];
      return {
        cacada: h ? { id: String(h.id), nivel: h.level || 0 } : null, local: onde ? onde.textContent.trim() : '', umShiny: f.umShiny || null, premium: (s.premiumUntil || 0) > Date.now(),
        fundador: num && f.fundadores ? DO_FUNDADOR[(f.fundadores.find((x) => num >= x.lo && num <= x.hi) || {}).tier] || 0 : 0,
        bestiario: sps.length ? sps.reduce((t, sp) => t + (tenta(() => f.ficha(s.be, sp).tier) || 0), 0) / sps.length : 0,
      };
    }
    // Curto, lido de minuto em minuto: só o que já tem captura.
    function resumo(s) {
      const l = especies().map((sp) => linha(s.be, sp)).filter((x) => x.n > 0);
      return { ok: true, nick: String(tenta(() => jogo.myPlayer().name) || ''), ouro: ouro(), lista: l, sorte: tenta(() => sorte(s)) };
    }
    function tudo(s) {
      const ids = especies(), t = f.soma(s.be, ids), onde = locais(), pegos = new Set(s.caught || []);
      return { ok: true, ouro: ouro(), nivel: nivel(), total: { tier: t.tier, tonto: t.tonto, ranks: t.ranks }, agora: agoraAqui(), lista: ids.map((sp) => ({ ...linha(s.be, sp), viu: pegos.has(sp), onde: onde[sp] || [] })) };
    }
    // O que uma meta precisa saber de um nível: quantas capturas no total e quanto custa resgatar.
    function meta(s, p) {
      if (!especies().includes(p.sp)) return erro('Essa espécie não está no Bestiário do jogo.');
      const x = ficha(s.be, p.sp), n = p.nivel || x.rank + x.prontos + 1, m = marco(p.sp, n);
      return m ? { ok: true, n: x.n, nivel: n, limite: m, preco: preco(p.sp, n) } : erro('O Bestiário do jogo não vai até esse nível.');
    }
    async function pegar(s, p) {
      if (!especies().includes(p.sp)) return erro('Essa espécie não está no Bestiário do jogo.');
      const x = ficha(s.be, p.sp), custo = preco(p.sp, x.rank + 1), tenho = ouro();
      if (x.rank !== p.at) return erro('Esse nível já mudou no jogo. Confira de novo.');
      if (!x.prontos) return erro('Esse nível ainda não está pronto.');
      if (custo !== p.preco) return erro('O preço mudou no jogo. Confira de novo.');
      if (tenho === null) return erro('Não consegui ler o seu PokeGold. Resgate no PC.');
      if (tenho < custo) return erro('Falta PokeGold pra esse resgate.');
      jogo.pokeAction({ op: 'best-pega', sp: p.sp, at: x.rank });
      if (!await ate(() => ficha((estado() || {}).be, p.sp).rank > x.rank, 10000)) return erro('O jogo não confirmou o resgate. Veja no PC antes de tentar de novo.');
      return { ...tudo(estado()), pego: { sp: p.sp, nivel: x.rank + 1, ganho: x.prox, preco: custo } };
    }
    return async function atender(p) {
      // A lista curta pode vir num arquivo que o jogo carrega depois: enquanto só houver a completa, olha os novos.
      if (!estado() || !f.ficha || !f.lista || f.lista.length >= (f.especies ? f.especies.size : 0)) await achar();
      const s = estado();
      if (!s) return erro(jogo ? 'O jogo ainda não carregou essa conta. Tente de novo em alguns segundos.' : 'Não consegui ler o Bestiário no jogo. Tente de novo; se continuar, o PokeDeck precisa de uma atualização.');
      if (!s.be || typeof s.be.p !== 'object' || !s.be.p) return erro('O jogo ainda não mandou o Bestiário dessa conta.');
      if (!f.ficha || !f.soma || !f.preco || !f.lista) return erro('O jogo mudou o Bestiário. O PokeDeck precisa de uma atualização.');
      if (p.op === 'resumo') return resumo(s);
      if (p.op === 'tudo') return tudo(s);
      if (p.op === 'meta') return meta(s, p);
      if (p.op !== 'pegar') return erro('Pedido inválido.');
      if (ocupado) return erro('Essa conta ainda está fazendo o resgate anterior.');
      if (jogo.socket && jogo.socket.connected === false) return erro('A conexão dessa conta com o jogo caiu. Tente de novo.');
      ocupado = true;
      try { return await pegar(s, p); } finally { ocupado = false; }
    };
  }
};
