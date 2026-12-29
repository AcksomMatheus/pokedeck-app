// PokeDeck — a rotação de uma caçada: quem do time entra contra cada selvagem, na ordem dos cartões de "Quem entra em
// campo", do próprio jogo. Só faz conta; quem lê o time e salva os cartões, depois da confirmação, é o game/regras.js.
//
// No jogo, os cartões são lidos em ordem e vale o primeiro que serve. O cartão com espécies serve enquanto houver uma delas
// NA TELA, e não só como alvo: por isso escolher o melhor pra cada selvagem não basta, a ordem também decide. Quem entrou fica
// pelo menos 3 segundos. Aqui a caçada é simulada, bando a bando, e a procura guarda os cartões que derrubam tudo mais rápido.
const FICA = 3000; // ms que o jogo segura quem acabou de entrar
const TESTE = 120, FINAL = 600, PROVA = 800; // bandos pra procurar, pra escolher entre os finalistas e pra medir o ganho, sorteados à parte
const MINIMO = 1.02; // menos de 2% de ganho não vale um cartão: a simulação não é tão fina

// Sorteio repetível: a mesma caçada e o mesmo time dão sempre a mesma resposta.
function sorteio(semente) { let a = semente >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// "4-6" -> [4, 6]
const tamanho = (bando) => { const n = String(bando || '').split('-').map(Number).filter((x) => x > 0 && x < 30); return n.length ? [n[0], n[n.length - 1]] : [3, 5]; };
function bandos(selvagens, bando, quantos, semente) {
  const r = sorteio(semente), [de, ate] = tamanho(bando), total = selvagens.reduce((t, s) => t + s.peso, 0);
  const um = () => { let x = r() * total; for (let i = 0; i < selvagens.length; i++) { x -= selvagens[i].peso; if (x < 0) return i; } return selvagens.length - 1; };
  return Array.from({ length: quantos }, () => Array.from({ length: de + Math.floor(r() * (ate - de + 1)) }, um));
}

// time: [{ passo, golpes: [{ bate: [dano em cada selvagem], alvos, espera, basico }] }]; selvagens: [{ vida, peso }].
// cartoes: [{ m, contra: Set de selvagens ou null (qualquer um) }]. Devolve o tempo pra vencer todos e quanto cada um lutou.
function simular(time, selvagens, lista, cartoes, inicio) {
  const pronto = time.map((m) => m.golpes.map(() => 0)), lutou = time.map(() => 0);
  let campo = inicio, entrou = -FICA, t = 0;
  for (const bando of lista) {
    const vivos = bando.map((s) => ({ s, vida: selvagens[s].vida }));
    while (vivos.length) {
      if (t - entrou >= FICA) {
        const c = cartoes.find((x) => !x.contra || vivos.some((v) => x.contra.has(v.s)));
        if (c && c.m !== campo) { campo = c.m; entrou = t; }
      }
      const m = time[campo], p = pronto[campo], alvo = vivos[0].s, basico = m.golpes.findIndex((g) => g.basico), piso = basico < 0 ? 0 : m.golpes[basico].bate[alvo];
      // Como o jogo escolhe: entre os prontos que batem mais que o básico, o que está pronto há mais tempo.
      let forte = -1, fraco = -1;
      for (let i = 0; i < m.golpes.length; i++) {
        if (i === basico || p[i] > t) continue;
        if (m.golpes[i].bate[alvo] < piso) { if (fraco < 0 || p[i] < p[fraco]) fraco = i; } else if (forte < 0 || p[i] < p[forte]) forte = i;
      }
      const i = forte >= 0 ? forte : fraco >= 0 ? fraco : basico;
      if (i >= 0) {
        const g = m.golpes[i]; p[i] = t + g.espera;
        for (let k = Math.min(g.alvos, vivos.length) - 1; k >= 0; k--) { vivos[k].vida -= g.bate[vivos[k].s]; if (vivos[k].vida <= 0) vivos.splice(k, 1); }
      }
      t += m.passo; lutou[campo] += m.passo;
      if (t > lista.length * 3e6) return { t: Infinity, lutou }; // ninguém machuca ninguém: não acontece com dados bons
    }
  }
  return { t, lutou };
}

// O plano: { base, dono: [quem cuida de cada selvagem, ou -1], ordem: [quem tem cartão com espécies] }. A base entra no fim, sem condição.
const cartoesDo = (p) => [...p.ordem.map((m) => ({ m, contra: new Set(p.dono.flatMap((d, s) => (d === m ? [s] : []))) })).filter((c) => c.contra.size), { m: p.base, contra: null }];

// pode: quem aguenta a caçada (os outros ficam desligados). maxEspecies: quantas cabem num cartão.
async function montar({ time, selvagens, bando, pode, principal, maxEspecies = 12, folga = async () => {} }) {
  const teste = bandos(selvagens, bando, TESTE, 7), final = bandos(selvagens, bando, FINAL, 77), prova = bandos(selvagens, bando, PROVA, 1234), aptos = time.map((_, i) => i).filter((i) => pode[i]);
  if (!aptos.length) return null;
  const sos = aptos.map((m) => ({ m, t: simular(time, selvagens, teste, [], m).t })).sort((a, b) => a.t - b.t);
  const conta = (p) => simular(time, selvagens, teste, cartoesDo(p), p.base).t * (1 + 0.004 * (cartoesDo(p).length - 1)); // no empate, menos cartões
  const finalistas = new Map();
  // Cada um que aguenta tenta ser a base; daí muda um selvagem de dono ou a ordem de cada vez, enquanto melhorar.
  for (const { m: base } of sos) for (const cheio of [false, true]) {
    let p = { base, dono: selvagens.map(() => -1), ordem: [] };
    if (cheio) {
      const so = selvagens.map((_, s) => aptos.map((m) => ({ m, t: simular(time, selvagens, Array(12).fill([s, s, s]), [], m).t })).sort((a, b) => a.t - b.t)[0].m);
      p = { base, dono: so.map((m) => (m === base ? -1 : m)), ordem: [...new Set(so.filter((m) => m !== base))] };
      if (p.ordem.some((m) => p.dono.filter((d) => d === m).length > maxEspecies)) continue;
    }
    let t = conta(p);
    for (let volta = 0; volta < 40; volta++) {
      let achou = null;
      const tenta = (q) => { const x = conta(q); if (x < (achou ? achou.t : t) * 0.9995) achou = { p: q, t: x }; };
      for (let s = 0; s < selvagens.length; s++) for (const m of [-1, ...aptos]) {
        if (m === p.dono[s] || m === base || (m >= 0 && p.dono.filter((d) => d === m).length >= maxEspecies)) continue;
        const dono = p.dono.map((d, i) => (i === s ? m : d)), ordem = p.ordem.filter((x) => dono.includes(x));
        if (m < 0 || ordem.includes(m)) tenta({ base, dono, ordem }); else for (let k = 0; k <= ordem.length; k++) tenta({ base, dono, ordem: [...ordem.slice(0, k), m, ...ordem.slice(k)] });
      }
      for (let a = 0; a < p.ordem.length; a++) {
        for (let b = a + 1; b < p.ordem.length; b++) { const ordem = [...p.ordem]; [ordem[a], ordem[b]] = [ordem[b], ordem[a]]; tenta({ ...p, ordem }); }
        tenta({ base, dono: p.dono.map((d) => (d === p.ordem[a] ? -1 : d)), ordem: p.ordem.filter((_, i) => i !== a) }); // tirar um cartão inteiro
      }
      await folga();
      if (!achou) break;
      ({ p, t } = achou);
    }
    finalistas.set(JSON.stringify(cartoesDo(p).map((c) => [c.m, c.contra && [...c.contra]])), p);
  }
  let melhor = null;
  for (const p of finalistas.values()) { const t = simular(time, selvagens, final, cartoesDo(p), p.base).t * (1 + 0.004 * (cartoesDo(p).length - 1)); if (!melhor || t < melhor.t) melhor = { p, t }; }
  const medir = (cartoes, m) => simular(time, selvagens, prova, cartoes, m), tempo = (m) => medir([], m).t;
  const so = sos[0].m, tSo = tempo(so);
  let cartoes = cartoesDo(melhor.p), r = medir(cartoes, melhor.p.base), sozinho = false;
  if (cartoes.length < 2 || tSo < r.t * MINIMO) { cartoes = [{ m: so, contra: null }]; r = medir(cartoes, so); sozinho = true; }
  const vencidos = prova.reduce((n, b) => n + b.length, 0), pct = (a) => Math.round((a / r.t - 1) * 100);
  return {
    cartoes: cartoes.map((c) => ({ m: c.m, contra: c.contra ? [...c.contra] : [] })), sozinho, melhorSo: so, segundos: Math.round((r.t / vencidos) / 100) / 10,
    luta: r.lutou.map((x) => Math.round((x / r.t) * 100)), ganhoSo: pct(tSo), ganho: principal >= 0 ? pct(tempo(principal)) : null,
  };
}
module.exports = { montar, simular, bandos, tamanho, FICA };
