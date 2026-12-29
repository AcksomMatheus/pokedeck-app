// PokeDeck — 🍀 Medidor de Sorte: quantos shinys, Tier A e Tier S apareceram pra cada conta e quantos eram esperados pro
// tanto de selvagens que ela venceu. Conta o que APARECE, não o que é capturado: a captura depende da bola que você usa.
// De onde vêm as chances:
//   - shiny: a wiki do jogo diz "1 em N selvagens". O N é lido do jogo; se não der, vale o de baixo.
//   - Tier: pokehunt.com.br/api/porta/captura diz 1 em N por Tier, a partir de qual nível de caçada A e S nascem e quantos
//     Tier S saem por semana de caça. O jogo segura a conta nas caçadas em que se vence mais selvagens por hora, pra esse
//     total por semana valer em todas; a parte que conta (fatorTier) é a mesma fórmula do código dele.
//   - bônus: Premium, Fundador e Bestiário (a média das espécies da caçada). Ovos, mato que brilha e eventos ficam de fora.
// sorte.json (ao lado) é a tabela do jogo com o nível e os selvagens por hora de cada caçada. O que é contado fica em
// sorte-contas.json, na pasta de dados: dias -> conta -> { v: vencidos, va e vs: vencidos onde A e S nascem,
// e: esperados, x: apareceram, p: capturados }.
let REFERENCIA = require('./sorte.json');
const TIPOS = ['sh', 'a', 's'], SEMANA_H = 168, PARTE = 0.75, PREMIUM = 0.1;
const PADRAO = { umShiny: 2556, umEm: { A: 256, S: 4096 }, sSemana: 1, aDe: 26, sDe: 41 };
const DIAS_GUARDADOS = 400;
const zero = () => ({ sh: 0, a: 0, s: 0 });
const diaDe = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// A tabela mais nova, lida do jogo e já conferida (dados.js).
function usarTabela(t) { REFERENCIA = t; }
// Selvagens por hora numa caçada. Fora da tabela: a mediana das de nível parecido, como o jogo faz.
function porHora(id, nivel) {
  if (Object.hasOwn(REFERENCIA, id)) return REFERENCIA[id][1];
  const todas = Object.values(REFERENCIA), perto = Math.min(...todas.map(([n]) => Math.abs(n - nivel)));
  const l = todas.filter(([n]) => Math.abs(n - nivel) <= Math.max(5, perto)).map(([, v]) => v).sort((a, b) => a - b), m = l.length >> 1;
  return l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2;
}
const fatorTier = (c, id, nivel) => Math.min(1, (c.sSemana * c.umEm.S) / SEMANA_H / (porHora(id, nivel) * PARTE));

// De cada 100 pessoas que vencessem o mesmo tanto, quantas teriam visto menos que x? (Poisson; o empate conta metade.)
function posicao(x, e) {
  if (!(e > 0)) return null;
  let soma = 0, logP = -e;
  for (let k = 0; k <= x; k++) {
    if (k) logP += Math.log(e / k);
    soma += Math.exp(logP) * (k === x ? 0.5 : 1);
  }
  return Math.min(1, Math.max(0, soma));
}
// Com pouca caça, não ver nenhum é o normal: só dá pra falar em azar quando pelo menos uns 2 ou 3 já eram esperados.
function veredito(x, e, pos) {
  if (pos === null || (x < e && e < 2.5)) return 'cedo';
  return pos >= 0.93 ? 'muita' : pos >= 0.7 ? 'boa' : pos > 0.3 ? 'media' : pos > 0.07 ? 'pouca' : 'azar';
}
// Confere o que veio do site antes de usar.
function lerChances(d) {
  const n = (x, min, max) => Number.isFinite(x) && x >= min && x <= max;
  if (!d || typeof d !== 'object' || !d.umEm || !n(d.umEm.A, 2, 1e6) || !n(d.umEm.S, 2, 1e8) || !n(d.sSemana, 0.001, 1000) || !n(d.aDe, 0, 1000) || !n(d.sDe, 0, 1000)) return null;
  return { umEm: { A: d.umEm.A, S: d.umEm.S }, sSemana: d.sSemana, aDe: d.aDe, sDe: d.sDe };
}

function criarSorte({ readJson, writeJson, account }) {
  const lido = readJson('sorte-contas.json', {}), obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  const dados = { desde: Number(lido.desde) || 0, dias: obj(lido.dias), seca: obj(lido.seca), locais: obj(lido.locais), nomes: obj(lido.nomes), chances: { ...PADRAO, ...(lerChances(lido.chances) || {}) } };
  if (lido.chances && Number.isInteger(lido.chances.umShiny)) dados.chances.umShiny = lido.chances.umShiny;
  const bonus = new Map();   // conta -> { premium, fundador, bestiario } da última leitura do jogo
  const espera = new Map();  // conta -> Map(local -> vencidos), até saber qual caçada é
  const contados = new Map(); // conta -> ids dos selvagens raros já contados
  let sujo = false;

  function linha(id) {
    const dia = (dados.dias[diaDe(Date.now())] ||= {});
    dados.desde ||= Date.now(); sujo = true;
    return (dia[id] ||= { v: 0, va: 0, vs: 0, e: zero(), x: zero(), p: zero() });
  }
  function esperar(id, k, e, v) {
    linha(id).e[k] += e;
    const s = ((dados.seca[id] ||= {})[k] ||= { v: 0, e: 0 });
    s.v += v; s.e += e;
  }
  const doBestiario = (id) => 1 + ((bonus.get(id) || {}).bestiario || 0);
  function contarTiers(id, n, caca) {
    const c = dados.chances, f = fatorTier(c, caca.id, caca.nivel) * doBestiario(id), l = linha(id);
    if (caca.nivel >= c.aDe) { l.va += n; esperar(id, 'a', (n * f) / c.umEm.A, n); }
    if (caca.nivel >= c.sDe) { l.vs += n; esperar(id, 's', (n * f) / c.umEm.S, n); }
  }
  // n selvagens vencidos num local.
  function vencidos(id, m) {
    const n = Number(m && m.n), local = String((m && m.local) || '').slice(0, 80);
    if (!account(id) || !Number.isInteger(n) || n < 1 || n > 5000) return;
    const b = bonus.get(id) || {};
    linha(id).v += n;
    esperar(id, 'sh', (n / dados.chances.umShiny) * (1 + (b.premium ? PREMIUM : 0) + (b.fundador || 0)) * doBestiario(id), n);
    if (!local) return;
    if (Object.hasOwn(dados.locais, local)) return contarTiers(id, n, dados.locais[local]);
    if (!espera.has(id)) espera.set(id, new Map());
    espera.get(id).set(local, (espera.get(id).get(local) || 0) + n);
  }
  // O que a leitura de cada minuto trouxe do jogo: a caçada de agora e os bônus da conta.
  function leitura(id, s) {
    if (!s || !account(id)) return;
    const parte = (x) => (Number.isFinite(x) && x > 0 && x < 10 ? x : 0);
    bonus.set(id, { premium: s.premium === true, fundador: parte(s.fundador), bestiario: parte(s.bestiario) });
    if (Number.isInteger(s.umShiny) && s.umShiny >= 100 && s.umShiny <= 1e6 && s.umShiny !== dados.chances.umShiny) { dados.chances.umShiny = s.umShiny; sujo = true; }
    const c = s.cacada, local = String(s.local || '').slice(0, 80);
    if (!c || !local || !c.id || !Number.isFinite(c.nivel)) return;
    const tinha = dados.locais[local];
    if (!tinha || tinha.id !== c.id || tinha.nivel !== c.nivel) { dados.locais[local] = { id: String(c.id).slice(0, 80), nivel: c.nivel }; sujo = true; }
    for (const [conta, m] of espera) if (m.has(local)) { contarTiers(conta, m.get(local), dados.locais[local]); m.delete(local); }
  }
  const idDoLocal = (local) => (dados.locais[local] || {}).id || null;
  const chancesDeTier = () => ({ umEm: dados.chances.umEm, sSemana: dados.chances.sSemana, aDe: dados.chances.aDe, sDe: dados.chances.sDe });
  const quais = (s) => [s.shiny === true && 'sh', s.tier === 'A' && 'a', s.tier === 'S' && 's'].filter(Boolean);
  function visto(id, s) {
    const l = account(id) && s ? quais(s) : [];
    if (!l.length) return;
    if (!contados.has(id)) contados.set(id, new Set());
    const ja = contados.get(id);
    if (s.bicho != null) { // a página recarregou com ele ainda no mapa: é o mesmo
      if (ja.has(s.bicho)) return;
      ja.add(s.bicho);
      if (ja.size > 500) ja.delete(ja.values().next().value);
    }
    for (const k of l) { linha(id).x[k]++; (dados.seca[id] ||= {})[k] = { v: 0, e: 0 }; }
  }
  function captura(id, s) { if (account(id) && s) for (const k of quais(s)) linha(id).p[k]++; }

  function resumo(q = {}) {
    const dias = Number(q.dias) > 0 ? Number(q.dias) : 0, conta = String(q.conta || '');
    const h = new Date(); h.setHours(0, 0, 0, 0); h.setDate(h.getDate() - (dias - 1));
    const de = dias ? diaDe(h) : '', t = { v: 0, va: 0, vs: 0, e: zero(), x: zero(), p: zero() }, comDados = new Set();
    for (const [dia, contas] of Object.entries(dados.dias)) if (dia >= de) for (const [id, l] of Object.entries(contas)) {
      if (conta && id !== conta) continue;
      if (l.v) comDados.add(id);
      for (const k of ['v', 'va', 'vs']) t[k] += l[k] || 0;
      for (const g of ['e', 'x', 'p']) for (const k of TIPOS) t[g][k] += (l[g] || {})[k] || 0;
    }
    const uma = conta || (comDados.size === 1 ? [...comDados][0] : ''), c = dados.chances, base = { sh: t.v, a: t.va, s: t.vs };
    const raros = TIPOS.map((k) => {
      const e = t.e[k], x = t.x[k], pos = base[k] ? posicao(x, e) : null, seca = uma && dados.seca[uma] && dados.seca[uma][k];
      return { k, visto: x, esperado: e, pego: t.p[k], posicao: pos, nota: veredito(x, e, pos), umEm: e > 0 ? Math.round(base[k] / e) : null, nasce: base[k] > 0, seca: seca && seca.v ? { v: seca.v, chance: Math.exp(-seca.e) } : null };
    });
    return { desde: dados.desde || null, vencidos: t.v, raros, aDe: c.aDe, sDe: c.sDe, umShiny: c.umShiny };
  }
  // Chances novas do site. Só valem pro que for vencido daqui pra frente.
  function chances(d) {
    const c = lerChances(d);
    if (!c || JSON.stringify({ ...dados.chances, ...c }) === JSON.stringify(dados.chances)) return !!c;
    dados.chances = { ...dados.chances, ...c }; sujo = true;
    return true;
  }
  function salvar() {
    if (!sujo) return;
    const limite = diaDe(Date.now() - DIAS_GUARDADOS * 86400000);
    for (const d of Object.keys(dados.dias)) if (d < limite) delete dados.dias[d];
    sujo = false;
    writeJson('sorte-contas.json', dados, 0);
  }
  // A conta saiu do app: o que ela contou continua no total, com um id que nenhuma conta nova usa.
  function contaSaiu(id, nome) {
    const novo = `x${Date.now()}`;
    for (const dia of Object.values(dados.dias)) if (dia[id]) { dia[novo] = dia[id]; delete dia[id]; dados.nomes[novo] = nome; }
    delete dados.seca[id]; bonus.delete(id); espera.delete(id); contados.delete(id);
    sujo = true; salvar();
  }
  function apagarDe(nome) {
    for (const [id, n] of Object.entries(dados.nomes)) if (n === nome) {
      for (const dia of Object.values(dados.dias)) delete dia[id];
      delete dados.nomes[id]; sujo = true;
    }
    salvar();
  }
  return { vencidos, leitura, visto, captura, resumo, chances, chancesDeTier, idDoLocal, salvar, contaSaiu, apagarDe };
}
module.exports = { criarSorte, usarTabela, posicao, veredito, fatorTier, porHora, PADRAO };
