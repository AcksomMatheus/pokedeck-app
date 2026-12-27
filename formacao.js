// PokeDeck — a melhor formação: com os pokémon do time e do PC do jogo, qual principal e quais cinco companheiros fazem
// mais dano numa caçada. Só faz conta; quem lê o jogo e manda a troca, depois da confirmação, são o caca.js e o main.js.
//
// Só o pokémon em campo luta, então o time serve pra três coisas: a sinergia (2, 4 ou 6 do mesmo tipo aumentam os golpes
// desse tipo e dão um bônus próprio), os combos de tipo e as passivas de quem está no banco (metade do valor, até um teto).
// formacao.json sai do código público do jogo; se a página trouxer regras mais novas, valem as dela.
const PADRAO = require('./formacao.json');

const CRITICO = 0.125; // a chance normal de crítico, que dobra o dano
const TETO_TIPO = 0.15; // o máximo que os bônus próprios dos tipos somam, por bônus
const RESERVA = 0.05; // o quanto pesa a força dos companheiros, que só lutam se o principal cair
const NOMES = { 'Starter Trio': 'Trio inicial', Haunting: 'Assombração', 'Rock and Ground': 'Pedra e Terra', Sky: 'Céu', Mind: 'Mente', Electric: 'Elétrico' };

// As regras com os tipos do PokeDeck. "doJogo" leva o nome do tipo no jogo pro nome daqui.
function regrasDe(vivas, doJogo) {
  const r = { ...PADRAO, ...Object.fromEntries(Object.entries(vivas || {}).filter(([, v]) => v)) };
  return { ...r, combos: r.combos.map((c) => ({ ...c, nome: NOMES[c.nome] || c.nome, need: c.need.map(([t, n]) => [doJogo[t], n]) })), premios: Object.fromEntries(Object.entries(r.premios).map(([t, p]) => [doJogo[t], p])) };
}

function criarFormacao({ regras, tiposDe, dexDe }) {
  const passiva = (sp) => regras.passivas[sp] || null;
  // Nos combos que pedem pokémon diferentes, cada um só vale por um dos tipos.
  function atende(c, lista) {
    for (const [t, n] of c.need) { let q = 0; for (const x of lista) if (x.includes(t)) q++; if (q < n) return false; }
    if (!c.distinct) return true;
    const vagas = c.need.flatMap(([t, n]) => Array(n).fill(t)), usados = new Set();
    const cabe = (k) => k === vagas.length || lista.some((x, i) => { if (usados.has(i) || !x.includes(vagas[k])) return false; usados.add(i); const r = cabe(k + 1); usados.delete(i); return r; });
    return cabe(0);
  }
  const grau = (n) => { let g = 0; for (const d of regras.degraus) if (n >= d.n) g++; return g; };
  const contar = (sps) => { const n = new Map(); for (const sp of sps) for (const t of tiposDe(sp)) n.set(t, (n.get(t) || 0) + 1); return n; };
  const ligados = (sps) => { const l = sps.filter((sp) => dexDe(sp) >= 1 && dexDe(sp) <= regras.dexMax).map(tiposDe); return regras.combos.filter((c) => atende(c, l)); };
  // Um bônus (dano, crítico...) de quem está em campo: a passiva dele, a do banco e a do tipo. sps[0] é o principal.
  function bonus(sps, k, n = contar(sps)) {
    const minha = passiva(sps[0]), familias = new Map();
    for (const sp of sps.slice(1)) { const p = passiva(sp); if (p && p[0] === k) familias.set(p[2], Math.max(familias.get(p[2]) || 0, p[1])); } // da mesma família só vale a maior
    let banco = 0, tipo = 0; for (const v of familias.values()) banco += v;
    for (const [t, q] of n) { const p = regras.premios[t], g = grau(q); if (p && p.k === k && g) tipo += p.v[g - 1]; }
    return (minha && minha[0] === k ? minha[1] / 100 : 0) + Math.min(regras.tetoBanco, (banco * regras.banco) / 100) + Math.min(k === 'regen' ? TETO_TIPO * 2 : TETO_TIPO, tipo / 100);
  }
  // Quantas vezes o dano do principal cresce com esse time. "partes" diz quanto do dano dele é de cada tipo de golpe (soma 1).
  function vezes(sps, partes) {
    const n = contar(sps), pct = Math.min(regras.teto, ligados(sps).reduce((s, c) => s + c.pct, 0));
    let golpes = 0; for (const [t, p] of partes) { const g = grau(n.get(t) || 0); golpes += p * (1 + (g ? regras.degraus[g - 1].pct / 100 : 0)); }
    return golpes * (1 + pct / 100) * (1 + bonus(sps, 'forca', n)) * ((1 + CRITICO + bonus(sps, 'critico', n)) / (1 + CRITICO));
  }

  // Os cinco companheiros. "reservas": [{ sp, forca de 0 a 1 }], uma por espécie. Vai pondo um de cada vez, guardando os
  // melhores começos (um combo pela metade também conta, senão ele nunca seria completado), e no fim tenta trocar cada um.
  const LARGURA = 24, VAGAS = 5;
  function companheiros(principal, partes, reservas) {
    const uteis = new Set([...partes.keys(), ...regras.combos.flatMap((c) => c.need.map(([t]) => t)), ...Object.entries(regras.premios).filter(([, p]) => p.k === 'forca' || p.k === 'critico').map(([t]) => t)]);
    const l = reservas.filter((x) => x.sp !== principal).sort((a, b) => b.forca - a.forca);
    // Entre os que ajudam do mesmo jeito, bastam os cinco mais fortes.
    const iguais = new Map(), cand = l.filter((x) => { const p = passiva(x.sp), k = `${tiposDe(x.sp).filter((t) => uteis.has(t)).sort()}|${p && (p[0] === 'forca' || p[0] === 'critico') ? p.join() : ''}|${dexDe(x.sp) <= regras.dexMax}`, n = iguais.get(k) || 0; iguais.set(k, n + 1); return n < VAGAS; });
    const nota = (time) => vezes([principal, ...time.map((x) => x.sp)], partes) * (1 + (RESERVA * time.reduce((s, x) => s + x.forca, 0)) / VAGAS);
    const metade = (time) => { const n = contar([principal, ...time.map((x) => x.sp)]); let r = 0; for (const c of regras.combos) { let tem = 0, pede = 0; for (const [t, q] of c.need) { tem += Math.min(q, n.get(t) || 0); pede += q; } if (tem < pede) r += (c.pct / 100) * (tem / pede) * 0.6; } for (const [t, p] of partes) { const q = n.get(t) || 0; if (q % 2) r += 0.02 * p; } return r; };
    let feixe = [{ time: [], n: 0 }], melhor = { time: [], n: nota([]) };
    for (let k = 0; k < VAGAS && k < cand.length; k++) {
      const vistos = new Set(), novos = [];
      for (const { time } of feixe) for (const x of cand) {
        if (time.includes(x)) continue;
        const t = [...time, x], id = t.map((y) => y.sp).sort().join();
        if (vistos.has(id)) continue;
        vistos.add(id); const n = nota(t); novos.push({ time: t, n, guia: n + metade(t) });
      }
      feixe = novos.sort((a, b) => b.guia - a.guia).slice(0, LARGURA);
      for (const x of feixe) if (x.n > melhor.n) melhor = x;
    }
    for (let mudou = true; mudou;) {
      mudou = false;
      for (let i = 0; i < melhor.time.length; i++) for (const x of cand) {
        if (melhor.time.includes(x)) continue;
        const t = melhor.time.map((y, j) => (j === i ? x : y)), n = nota(t);
        if (n > melhor.n + 1e-9) { melhor = { time: t, n }; mudou = true; }
      }
    }
    return melhor.time;
  }

  // O que o time liga, pra mostrar na tela, e o que cada companheiro traz: o que se perde sem ele.
  function explicar(sps, partes) {
    const n = contar(sps), on = ligados(sps), sinergia = [...n].filter(([, q]) => grau(q)).map(([t, q]) => { const g = grau(q), p = regras.premios[t]; return { t, n: q, pct: regras.degraus[g - 1].pct, golpe: partes.has(t), k: p ? p.k : '', v: p ? p.v[g - 1] : 0 }; }).sort((a, b) => b.golpe - a.golpe || b.n - a.n);
    const traz = sps.map((sp, i) => {
      if (!i) return [];
      const sem = sps.filter((_, j) => j !== i), onSem = new Set(ligados(sem).map((c) => c.id)), nSem = contar(sem), p = passiva(sp);
      return [...on.filter((c) => !onSem.has(c.id)).map((c) => ({ tipo: 'combo', nome: c.nome })), ...sinergia.filter((s) => grau(nSem.get(s.t) || 0) < grau(s.n)).map((s) => ({ tipo: 'sinergia', t: s.t })), ...(p && (p[0] === 'forca' || p[0] === 'critico') ? [{ tipo: 'passiva', k: p[0], v: p[1] * regras.banco }] : [])];
    });
    return { sinergia, combos: on.map((c) => ({ nome: c.nome, pct: c.pct })), combosPct: Math.min(regras.teto, on.reduce((s, c) => s + c.pct, 0)), mais: Math.round((vezes(sps, partes) / vezes(sps.slice(0, 1), partes) - 1) * 100), traz };
  }
  return { vezes, companheiros, explicar, ligados, bonus };
}
module.exports = { criarFormacao, regrasDe, PADRAO };
