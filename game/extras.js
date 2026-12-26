// Roda dentro da página do jogo, quando o painel do celular pede: prêmios esperando, PC do jogo, Árvore do Treinador e
// ginásios. Acha, nos arquivos que o jogo já carregou, o serviço que guarda o estado (a classe com pokeAction e
// dispatch) e as funções de regra do próprio jogo. Os nomes mudam a cada versão, então procura pelo formato; o que não
// for achado fica de fora, sem palpite. Ler não manda nada pro jogo. Cada ação é um pokeAction só, o mesmo que o botão
// do jogo manda, e só quando você confirma no celular.
module.exports = async function extras(pedido) {
  const MARCA = Symbol.for('pokedeck.extras');
  if (!window[MARCA]) window[MARCA] = montar();
  try { return await window[MARCA](pedido); } catch { return { ok: false, erro: 'O jogo mudou essa parte. O PokeDeck precisa de uma atualização.' }; }

  function montar() {
    let jogo = null, cls = null, ocupado = false, achando = null, chances = new Map();
    const f = {}, lidos = new Set();
    const LUTAS = 60; // quantas lutas o próprio jogo simula pra dar a chance
    const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
    async function ate(cond, ms) { const fim = Date.now() + ms; for (;;) { const r = cond(); if (r) return r; if (Date.now() > fim) return null; await dorme(120); } }
    const erro = (e) => ({ ok: false, erro: e });
    const tenta = (g) => { try { const v = g(); return v ?? null; } catch { return null; } };
    const lista = (v) => Array.isArray(v) && v.length > 0;
    // Cada função do jogo é reconhecida pelo texto dela. Só vale se uma única servir.
    const FORMAS = {
      capacidade: (s) => /premiumUntil/.test(s) && /\.pcGold\*/.test(s) && /\.pcCash\*/.test(s),
      separar: (s) => /"legend"/.test(s) && /"above"/.test(s) && /"locked"/.test(s) && /\.lockTier/.test(s) && /return\{go:/.test(s),
      paga: (s) => /^function [\w$]+\([\w$]+\)/.test(s) && /\.sh===!0\?/.test(s) && /\.sk!==void 0\?/.test(s) && /return Math\.max\(1,Math\.round\(Math\.min\(/.test(s),
      bolsa: (s) => /return [\w$]+\.ranch\.n===0&&[\w$]+\.bolsa!==!0\?/.test(s),
      tier: (s) => /\?\.iv\?\?/.test(s) && /top:1-/.test(s) && /tier:/.test(s),
      podeNo: (s) => /"stale"/.test(s) && /"fechado"/.test(s) && /"pontos"/.test(s),
      premioProximo: (s) => /=[\w$]+\.lvPrize\+/.test(s) && /\?null:/.test(s),
      premioDe: (s) => /return\{level:[\w$]+,balls:\{/.test(s) && /candy:/.test(s),
      ajustaGinasio: (s) => /\.porInicial===void 0\)return/.test(s),
      preparaGinasio: (s) => /foeStatus:/.test(s) && /\.nivelRef=/.test(s),
      corta: (s) => /^function [\w$]+\(([\w$]+),([\w$]+)\)\{return \1\.slice\(0,Math\.max\(1,\2\.length\)\)\}$/.test(s),
      lutador: (s) => /\.gb;return/.test(s) && /lv:Math\.min\(/.test(s) && /sh:!0/.test(s),
      nivel: (s) => /^function [\w$]+\(([\w$]+),([\w$]+)\)\{return \2==null\|\|!Number\.isFinite\(\2\)\?\1\.lv:Math\.max\(1,Math\.min\(\1\.lv,Math\.floor\(\2\)\)\)\}$/.test(s),
      luta: (s) => /\.done\(\)/.test(s) && /turns:/.test(s) && /won:/.test(s) && /\.round\(\)/.test(s),
      efeito: (s) => /\.zero\.includes\(/.test(s) && /\.x2\.includes\(/.test(s) && /\.half\.includes\(/.test(s) && s.length < 260,
    };
    const guarda = (k, v) => { if (f[k] === undefined || f[k] === v) f[k] = v; else f[k] = null; };
    function olhar(mod) {
      for (const v of new Set(Object.values(mod))) {
        if (v && v.prototype && typeof v.prototype.pokeAction === 'function' && typeof v.prototype.dispatch === 'function') cls = v;
        else if (v instanceof Map && v.get('bulbasaur') && Array.isArray(v.get('bulbasaur').types)) f.especies = v;
        else if (lista(v) && v.every((x) => x && x.id && x.ramo && Array.isArray(x.pede) && x.niveis > 0 && x.custo > 0 && x.passo > 0)) guarda('nos', v);
        else if (lista(v) && v.every((x) => x && x.id && x.city && x.leader && x.badge && x.recLevel > 0 && lista(x.team))) guarda('ginasios', v);
        if (typeof v !== 'function') continue;
        const s = String(v);
        if (s.length > 1600) continue;
        for (const k in FORMAS) if (FORMAS[k](s)) guarda(k, v);
      }
    }
    const achar = () => achando || (achando = (async () => {
      const urls = [...new Set(performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin) && /\.js(\?|$)/.test(u)))];
      for (const u of urls) {
        if (lidos.has(u)) continue;
        let txt = ''; try { txt = await (await fetch(u, { cache: 'force-cache' })).text(); } catch { continue; }
        lidos.add(u);
        if (!/pokeAction\(|name:"Bulbasaur"|leaderOutfit:|\.pcGold\*/.test(txt)) continue;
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
    const nomeDe = (m) => m.nk || (especie(m.sp) || {}).name || m.sp;
    const tierDe = (m) => (f.tier ? tenta(() => f.tier(m).tier) : null) || (typeof m.tr === 'string' ? m.tr : '');

    // ---------- Prêmios ----------
    const CAIXAS = { candy: 'candy', gold: 'gold', xp: 'xp', xpDias: 'xpDias', shinyDias: 'shinyDias', premiumDays: 'premiumDays' };
    function kitDe(k) {
      const r = { bolas: {}, outros: 0 };
      for (const [x, v] of Object.entries(k || {})) {
        if (x === 'personagem') continue;
        if (CAIXAS[x]) { if (v > 0) r[x] = v; } else if (x === 'balls') { for (const [b, n] of Object.entries(v || {})) if (n > 0) r.bolas[b] = n; } else r.outros += Array.isArray(v) ? v.length : 1;
      }
      return r;
    }
    const temKit = (k) => Object.keys(k || {}).some((x) => x !== 'personagem'); // a mesma conta do jogo
    const cartas = () => (Array.isArray(jogo.pokeCorreioUltimo) ? jogo.pokeCorreioUltimo : []).filter((c) => c && Number.isFinite(c.id) && c.id > 0);
    // O botão do presente do dia só existe na tela quando o jogo está com ele ligado e ainda não foi pego.
    const temPresente = () => !!document.querySelector('button[data-decide="gift"]');
    function premioDeNivel(s) {
      const n = nivel();
      if (!f.premioProximo || !f.premioDe || n == null || !s.party.length) return null;
      const alvo = tenta(() => f.premioProximo(s)), p = alvo && tenta(() => f.premioDe(alvo));
      if (!p || !(p.candy > 0 || Object.values(p.balls || {}).some((x) => x > 0))) return null; // sem nada dentro, o jogo também não mostra
      let esperando = 0;
      for (let x = alvo; x && x <= n && esperando < 50; esperando++) x = tenta(() => f.premioProximo({ ...s, lvPrize: x }));
      return { nivel: alvo, pronto: n >= alvo, esperando, kit: kitDe({ candy: p.candy, balls: p.balls }) };
    }
    function premios(s) {
      return {
        presente: temPresente(), nivel: premioDeNivel(s), baus: s.baus && s.baus.n > 0 ? s.baus.n : 0,
        cartas: cartas().filter((c) => temKit(c.kit)).map((c) => { const t = (c.textos && (c.textos.pt || c.textos['pt-BR'] || c.textos.en)) || {}; return { id: c.id, de: c.de === 'oak' ? 'Prof. Carvalho' : 'Equipe do PokeHunt', titulo: String(t.t || 'Carta').slice(0, 120), kit: kitDe(c.kit) }; }),
      };
    }
    // Ouve a resposta do servidor (o que saiu dos baús, por exemplo) enquanto a ação corre.
    async function ouvindo(manda, serve, pronto, ms = 10000) {
      let evento = null, inscricao = null;
      inscricao = tenta(() => jogo.pokeEvents$.subscribe((e) => { if (!evento && serve(e)) evento = e; }));
      try {
        manda();
        const ok = await ate(() => evento || pronto(), ms);
        if (ok && !evento) await ate(() => evento, 1200); // o estado pode chegar antes do evento
        return ok ? { evento } : null;
      } finally { if (inscricao && typeof inscricao.unsubscribe === 'function') inscricao.unsubscribe(); }
    }
    const PERDIDO = 'O jogo não confirmou. Veja no PC antes de tentar de novo.';
    async function pegar(p) {
      const s = estado(), tem = premios(s);
      if (p.qual === 'presente') {
        if (!tem.presente) return erro('O presente do dia não está esperando agora.');
        const antes = s.giftDay, doces = s.candy;
        const r = await ouvindo(() => jogo.pokeAction({ op: 'daily-gift' }), () => false, () => estado().giftDay !== antes);
        return r ? { ok: true, kit: kitDe({ candy: Math.max(0, (estado().candy || 0) - (doces || 0)) }) } : erro(PERDIDO);
      }
      if (p.qual === 'nivel') {
        if (!tem.nivel || !tem.nivel.pronto || tem.nivel.nivel !== p.id) return erro('Esse prêmio não está mais esperando.');
        const r = await ouvindo(() => jogo.pokeAction({ op: 'level-prize' }), () => false, () => estado().lvPrize >= p.id);
        return r ? { ok: true, kit: tem.nivel.kit } : erro(PERDIDO);
      }
      if (p.qual === 'baus') {
        if (!tem.baus) return erro('Não tem baú esperando.');
        const r = await ouvindo(() => jogo.pokeAction({ op: 'bau-abrir' }), (e) => e.kind === 'bau-aberto', () => !((estado().baus || {}).n >= tem.baus));
        if (!r) return erro(PERDIDO);
        const e = r.evento;
        return { ok: true, kit: e ? { ...kitDe({ candy: e.doce, balls: e.bolas }), pedras: Object.fromEntries(Object.entries(e.pedras || {}).filter(([, n]) => n > 0)) } : null };
      }
      const c = tem.cartas.find((x) => x.id === p.id);
      if (!c) return erro('Essa carta não está mais no Correio.');
      const r = await ouvindo(() => jogo.pokeAction({ op: 'correio-pega', id: c.id }), (e) => e.kind === 'correio' && !!e.pego && e.pego.id === c.id, () => !cartas().some((x) => x.id === c.id && temKit(x.kit)));
      return r ? { ok: true, kit: c.kit } : erro(PERDIDO);
    }

    // ---------- PC ----------
    const vagas = (s) => { const max = f.capacidade ? tenta(() => f.capacidade(s)) : null; return Number.isFinite(max) ? { n: s.box.length, max, auto: !!s.ranchAuto && s.ranchAuto !== 'off' } : null; };
    // Quem o próprio jogo não deixa ir no envio em grupo, e por quê.
    function travas(s) {
      const r = f.separar && tenta(() => f.separar(s, 'A'));
      if (!r || !(r.stay instanceof Map)) return null;
      const t = new Map(r.stay);
      for (const m of s.box) if (m.ms !== undefined || m.sk !== undefined) t.set(m.uid, 'skin'); else if (m.fv === true && !t.has(m.uid)) t.set(m.uid, 'fav');
      return t;
    }
    const ORDEM = { D: 0, C: 1, B: 2, A: 3, S: 4 };
    function caixa() {
      const s = estado(), v = vagas(s), t = travas(s);
      if (!v || !t || !f.paga || !f.bolsa || !f.tier) return erro('Não consegui ler no jogo as regras de envio ao Prof. Carvalho.');
      const time = new Map(s.party.map((m) => [m.sp, ORDEM[tierDe(m)]]));
      return {
        ok: true, ...v, bolsa: tenta(() => f.bolsa(s)) || 0,
        lista: s.box.map((m) => { const tier = tierDe(m); return { u: m.uid, sp: m.sp, n: m.nk || '', lv: m.lv, tier, sh: m.sh === true, iv: lista(m.iv) ? m.iv.reduce((a, b) => a + b, 0) : null, trava: t.get(m.uid) || '', melhor: time.has(m.sp) && ORDEM[tier] > time.get(m.sp), ouro: tenta(() => f.paga(m)) || 0 }; }),
      };
    }
    async function enviar(uids) {
      const s = estado(), t = travas(s), porUid = new Map(s.box.map((m) => [m.uid, m])), v = vagas(s);
      if (!t || !f.paga || !f.bolsa) return erro('Não consegui ler no jogo as regras de envio ao Prof. Carvalho.');
      if (!uids.length || new Set(uids).size !== uids.length) return erro('Escolha pelo menos um pokémon.');
      if (uids.some((u) => !porUid.has(u))) return erro('Um dos escolhidos não está mais no PC. Abra de novo e confira.');
      if (uids.some((u) => t.has(u))) return erro('Um dos escolhidos está protegido e não pode ir. Abra de novo e confira.');
      const ouro = uids.reduce((a, u) => a + f.paga(porUid.get(u)), 0) + f.bolsa(s);
      jogo.pokeAction({ op: 'ranch-send', tier: 'A', uids });
      const faltam = () => { const b = new Set(estado().box.map((m) => m.uid)); return uids.filter((u) => b.has(u)).length; };
      if (!await ate(() => faltam() === 0, 15000)) { const n = faltam(); return erro(n < uids.length ? `Só ${uids.length - n} de ${uids.length} saíram do PC. Abra de novo e confira.` : PERDIDO); }
      return { ok: true, foram: uids.length, ouro, n: estado().box.length, max: v ? v.max : null };
    }

    // ---------- Árvore ----------
    const gasto = (s) => f.nos.reduce((a, no) => a + (((s.ad || {}).n || {})[no.id] || 0) * no.custo, 0);
    const provar = (s, no) => tenta(() => f.podeNo(s, nivel(), tenta(() => jogo.myGold()) || 0, no.id, ((s.ad || {}).n || {})[no.id] || 0));
    function livres(s) {
      if (!f.nos || !f.podeNo || nivel() == null) return null;
      const l = Math.max(0, Math.floor(nivel())) - gasto(s), r = f.nos.map((no) => provar(s, no));
      if (r.some((x) => !x)) return null;
      // A conta daqui precisa bater com a do jogo. Se não bater, a regra mudou: melhor não mostrar.
      return r.some((x) => (x.ok || x.motivo === 'ouro') && l < 1) || (l >= 1 && r.some((x) => x.motivo === 'pontos' && l >= Math.max(...f.nos.map((n) => n.custo)))) ? null : { n: Math.max(0, l), usa: r.some((x) => x.ok) };
    }
    function arvore() {
      const s = estado(), l = livres(s);
      if (!l) return erro('Não consegui ler a Árvore do Treinador no jogo.');
      return { ok: true, livres: l.n, nivel: Math.floor(nivel()), nos: f.nos.map((no) => { const r = provar(s, no); return { id: no.id, ramo: no.ramo, ef: no.ef, anel: no.anel, lado: no.lado || 0, pede: no.pede, niveis: no.niveis, custo: no.custo, passo: no.passo, tem: ((s.ad || {}).n || {})[no.id] || 0, pode: r.ok === true, motivo: r.motivo || '', ouro: r.ouro || 0 }; }) };
    }
    async function ponto(p) {
      const s = estado(), no = f.nos && f.nos.find((x) => x.id === p.no), tem = no ? ((s.ad || {}).n || {})[no.id] || 0 : 0;
      if (!no || !livres(s)) return erro('Não consegui ler a Árvore do Treinador no jogo.');
      if (tem !== p.tem) return erro('Esse ponto da Árvore já mudou no jogo. Confira de novo.');
      const r = provar(s, no);
      if (!r.ok) return erro(r.motivo === 'pontos' ? 'Não tem ponto livre.' : r.motivo === 'max' ? 'Esse já está completo.' : r.motivo === 'ouro' ? 'Falta PokeGold pra esse.' : 'Esse ainda está fechado.');
      if (r.ouro > 0) return erro('O jogo passou a cobrar PokeGold por esse ponto. Gaste no PC pra ver o preço.');
      jogo.pokeAction({ op: 'arv-buy', no: no.id, at: tem });
      return await ate(() => (((estado().ad || {}).n || {})[no.id] || 0) > tem, 10000) ? { ...arvore(), no: no.id } : erro(PERDIDO);
    }

    // ---------- Ginásios ----------
    const proximo = (s) => { const g = f.ginasios && f.ginasios.find((x) => !s.badges.includes(x.id)); return g ? (f.ajustaGinasio && tenta(() => f.ajustaGinasio(g, s))) || g : null; };
    const podeLutar = () => f.preparaGinasio && f.corta && f.lutador && f.nivel && f.luta;
    const preparar = (g) => f.preparaGinasio(g, null, true);
    // A mesma conta que o jogo mostra: quantas de tantas lutas simuladas o time ganha.
    function simular(time, g, nv, vezes) {
      const { team, opts } = preparar(g), meus = f.corta(time.map((m) => f.lutador(m, f.nivel(m, nv))), team);
      let n = 0;
      for (let i = 0; i < vezes; i++) if (f.luta(meus, team, Math.random, opts).won) n++;
      return n / vezes;
    }
    function chance(s, g, nv) {
      if (!podeLutar() || !s.party.length || nv == null) return null;
      const k = `${g.id}|${Math.floor(nv)}|${s.party.map((m) => `${m.uid}:${m.sp}:${m.lv}:${m.rf || 0}:${m.fu || 0}`).join()}`;
      if (!chances.has(k)) { if (chances.size > 30) chances.clear(); chances.set(k, tenta(() => simular(s.party, g, nv, LUTAS))); }
      return chances.get(k);
    }
    const ficha = (m, nv) => { const e = especie(m.sp); return { u: m.uid || 0, sp: m.sp, nome: nomeDe(m), lv: nv != null && f.nivel ? f.nivel(m, nv) : m.lv, sh: m.sh === true, tipos: e ? e.types : [], tier: tierDe(m) }; };
    function ginasios() {
      const s = estado(), g = proximo(s), nv = nivel();
      if (!f.ginasios) return erro('Não consegui ler os ginásios no jogo.');
      const todos = f.ginasios.map((x) => ({ id: x.id, cidade: x.city, lider: x.leader, tipo: x.type, insignia: x.badge, rec: x.recLevel, tem: s.badges.includes(x.id) }));
      if (!g) return { ok: true, todos, proximo: null, nivel: nv };
      const time = (podeLutar() && tenta(() => preparar(g).team)) || g.team, vale = Math.max(1, time.length);
      const contra = (meu, dele) => { const a = especie(meu.sp), b = especie(dele.sp); return a && b && f.efeito ? tenta(() => Math.max(...a.types.map((t) => f.efeito(t, b.types)))) : null; };
      return {
        ok: true, todos, nivel: nv, chance: chance(s, g, nv), taxa: g.feeGold || 0, ouro: tenta(() => jogo.myGold()),
        proximo: { id: g.id, time: time.map((m) => ficha(m)) }, entram: vale,
        time: s.party.map((m, i) => ({ ...ficha(m, nv), entra: i < vale, bate: time.map((d) => contra(m, d)), leva: time.map((d) => contra(d, m)) })),
      };
    }
    // O que falta: em que nível este time passa de 80%, e quem do PC ou do fim da fila ajuda mais no lugar de alguém.
    async function dicas() {
      const s = estado(), g = proximo(s), nv = nivel(), base = g && chance(s, g, nv);
      if (!g || base == null) return erro('Não consegui simular a luta no jogo.');
      const fim = Date.now() + 6000, passo = 16;
      let vez = Date.now();
      const conta = async (time, lv, n) => { if (Date.now() - vez > passo) { await dorme(0); vez = Date.now(); } return simular(time, g, lv, n); }; // sem travar o jogo
      const r = { ok: true, base, nivel: null, trocas: [] }, n = Math.max(1, Math.min(preparar(g).team.length, s.party.length)), alvo = preparar(g).team;
      if (base < 0.8) {
        const teto = 100, menor = Math.min(...s.party.slice(0, n).map((m) => f.nivel(m, nv)));
        for (let lv = Math.min(teto, menor + 1); lv <= teto && Date.now() < fim - 3500; lv += lv < menor + 12 ? 1 : 3) {
          const time = s.party.map((m) => ({ ...m, lv: Math.max(f.nivel(m, nv), lv) }));
          if (await conta(time, Math.max(nv, lv), 24) >= 0.8 && await conta(time, Math.max(nv, lv), LUTAS) >= 0.8) { r.nivel = lv; break; }
        }
      }
      if (base < 0.95) {
        const tipos = (m) => (especie(m.sp) || {}).types || [], vale = (m) => {
          const a = f.efeito ? alvo.reduce((x, d) => x + Math.max(1e-3, ...tipos(m).map((t) => f.efeito(t, tipos(d)))) / Math.max(0.5, ...tipos(d).map((t) => f.efeito(t, tipos(m)))), 0) / alvo.length : 1;
          return f.nivel(m, nv) * Math.sqrt(a);
        };
        const cand = [...s.party.slice(n).map((m) => ({ m, no: true })), ...s.box.map((m) => ({ m, no: false }))].sort((a, b) => vale(b.m) - vale(a.m)).slice(0, 14), achados = [];
        for (const { m, no } of cand) for (let i = 0; i < n && Date.now() < fim - 800; i++) {
          if (!no && s.party.some((x, k) => k !== i && x.sp === m.sp)) continue; // o jogo só aceita um de cada espécie
          const time = [...s.party]; const outro = no ? time.indexOf(m) : -1; if (no) time[outro] = time[i]; time[i] = m;
          const c = await conta(time, nv, 16);
          if (c > base) achados.push({ m, no, i, time, c });
        }
        const usados = new Set();
        for (const a of achados.sort((x, y) => y.c - x.c).slice(0, 8)) {
          if (usados.has(a.m.uid) || Date.now() > fim) continue;
          usados.add(a.m.uid);
          const c = await conta(a.time, nv, LUTAS);
          if (c >= base + 0.1) r.trocas.push({ entra: ficha(a.m, nv), sai: ficha(s.party[a.i], nv), noTime: a.no, chance: c });
        }
        r.trocas = r.trocas.sort((a, b) => b.chance - a.chance).slice(0, 3);
      }
      return r;
    }

    // ---------- O resumo que aparece no cartão da conta ----------
    function resumo() {
      const s = estado(), p = premios(s), l = livres(s), g = proximo(s), nv = nivel();
      return {
        ok: true, pc: vagas(s), arvore: l && l.usa ? l.n : 0,
        premios: (p.presente ? 1 : 0) + (p.nivel ? p.nivel.esperando : 0) + (p.baus ? 1 : 0) + p.cartas.length, espera: p,
        ginasio: g ? { lider: g.leader, tipo: g.type, rec: g.recLevel, chance: nv >= g.recLevel ? chance(s, g, nv) : null } : null, fim: !!f.ginasios && !g,
      };
    }
    const LER = { resumo, caixa, arvore, ginasios, dicas }, FAZER = { pegar, enviar: (p) => enviar(p.uids), ponto };
    return async function atender(p) {
      if (!estado()) await achar();
      const s = estado();
      if (!s || !Array.isArray(s.party) || !Array.isArray(s.box)) return erro(jogo ? 'O jogo ainda não carregou essa conta. Tente de novo em alguns segundos.' : 'Não consegui ler essa parte do jogo. Tente de novo; se continuar, o PokeDeck precisa de uma atualização.');
      if (LER[p.op]) return LER[p.op]();
      if (!FAZER[p.op]) return erro('Pedido inválido.');
      if (ocupado) return erro('Essa conta ainda está fazendo o pedido anterior.');
      if (jogo.socket && jogo.socket.connected === false) return erro('A conexão dessa conta com o jogo caiu. Tente de novo.');
      ocupado = true;
      try { return await FAZER[p.op](p); } finally { ocupado = false; }
    };
  }
};
