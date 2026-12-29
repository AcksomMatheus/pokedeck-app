// PokeDeck — mantém os dados do jogo em dia sem depender de versão nova do app. Quando o jogo muda, a primeira conta que
// carregar a versão nova dele traz os números do próprio código (game/dados.js); aqui eles são conferidos, guardados em
// dados-jogo.json e passados pras contas (caca.js e sorte.js). O que vier estranho é recusado e fica o que já valia.
const caca = require('./caca'), { usarTabela } = require('./sorte');
const TIPOS = new Set(Object.keys(caca.DO_JOGO));
const n = (x, a, b) => Number.isFinite(x) && x >= a && x <= b, id = (x) => typeof x === 'string' && /^[\w-]{1,80}$/.test(x), nome = (x) => typeof x === 'string' && x.length > 0 && x.length <= 80;
const lista = (l, f, min = 0, max = 200) => Array.isArray(l) && l.length >= min && l.length <= max && l.every(f);
const mapa = (o, f, min, max = 2000) => { if (!o || typeof o !== 'object' || Array.isArray(o)) return false; const l = Object.entries(o); return l.length >= min && l.length <= max && l.every(([k, v]) => id(k) && f(v)); };
const status = (l) => l.length === 7 && l.slice(0, 6).every((x) => n(x, 1, 1000)) && lista(l[6], (g) => lista(g, () => true, 2, 2) && n(g[0], 0, 1000) && id(g[1]));
const premio = (p) => p && id(p.k) && lista(p.v, (x) => n(x, 0, 200), 1, 10);

// Cada parte vale sozinha. Uma caçada ou espécie estranha derruba a parte inteira: metade nova com metade velha confunde.
const PARTES = {
  especies: (o) => mapa(o, (e) => Array.isArray(e) && n(e[0], 1, 151) && status(e.slice(1)), 151, 151) && Object.keys(o).every((sp) => caca.ESPECIES.has(sp)),
  extras: (o) => mapa(o, (e) => Array.isArray(e) && n(e[0], 1, 5000) && nome(e[1]) && lista(e[2], (t) => TIPOS.has(t), 1, 2) && status(e.slice(3)), 1),
  golpes: (o) => mapa(o, (g) => lista(g, () => true, 6, 6) && nome(g[0]) && TIPOS.has(g[1]) && n(g[2], 0, 1000) && [1, 3, 8].includes(g[3]) && [0, 1].includes(g[4]) && [0, 1].includes(g[5]), 100) && !!o.tackle,
  cacadas: (o) => mapa(o, (h) => lista(h, () => true, 7, 7) && nome(h[0]) && n(h[1], 1, 1000) && lista(h[2], id, 1, 30) && (h[3] === 0 || (lista(h[3], (x) => n(x, 0, 1e6), h[2].length, h[2].length) && h[3].some((x) => x > 0))) && typeof h[4] === 'string' && /^[\d-]{0,9}$/.test(h[4])
    && (h[5] === 0 || (lista(h[5], nome, 2, 2) && id(h[5][0]))) && lista(h[6], (x) => n(x, 0, 1e9), 0, 6), 50),
  temporadas: (l) => lista(l, (t) => t && id(t.id) && n(t.de, 1, 1e14) && n(t.ate, t.de, 1e14) && lista(t.skins, id, 0, 500), 1, 50),
  umaSkinEm: (l) => lista(l, (x) => n(x, 10, 1e7), 2, 2),
  ritmo: (l) => lista(l, (x) => n(x, 1, 60000), 4, 4) && l[2] <= l[3],
  porHora: (o) => mapa(o, (x) => lista(x, () => true, 2, 2) && n(x[0], 1, 1000) && n(x[1], 1, 1e6), 50),
  time: (t) => !!t && lista(t.degraus, (d) => d && n(d.n, 1, 6) && n(d.pct, 0, 200), 1, 6) && n(t.banco, 0, 5) && n(t.tetoBanco, 0, 5) && mapa(t.premios, premio, 1, 18) && Object.keys(t.premios).every((x) => TIPOS.has(x))
    && lista(t.combos, (c) => c && id(c.id) && nome(c.nome) && n(c.pct, 0, 200) && typeof c.distinct === 'boolean' && lista(c.need, (x) => lista(x, () => true, 2, 2) && TIPOS.has(x[0]) && n(x[1], 1, 6), 1, 6), 1, 100) && mapa(t.passivas, (p) => lista(p, () => true, 3, 3) && id(p[0]) && n(p[1], 0, 200) && id(p[2]), 1),
};
function conferir(d) {
  const bom = {}, ruim = [];
  for (const k in PARTES) { if (!d || d[k] === undefined || d[k] === null) { ruim.push(k); continue; } let ok = false; try { ok = PARTES[k](d[k]); } catch {} if (ok) bom[k] = d[k]; else ruim.push(k); }
  // Todo pokémon que aparece numa caçada precisa ser conhecido, e todo golpe também: senão as contas quebram.
  const E = bom.especies || caca.D.especies, X = bom.extras || {}, G = bom.golpes || caca.D.golpes, tira = (k) => { if (bom[k]) { delete bom[k]; ruim.push(k); } };
  const semGolpe = (o, i) => o && Object.values(o).some((e) => e[i].some(([, g]) => !Object.hasOwn(G, g)));
  if (semGolpe(bom.especies, 7) || semGolpe(bom.extras, 9)) { tira('especies'); tira('extras'); }
  if (bom.cacadas && Object.values(bom.cacadas).some((h) => h[2].some((sp) => !E[sp] && !X[sp] && !caca.ESPECIES.has(sp)))) tira('cacadas');
  return { bom, ruim };
}
// Refaz a conta de dano dos pokémon da prova: a parte deles em que o número daqui não bate com o do jogo.
function erroDaProva(prova) {
  const l = Array.isArray(prova) ? prova.filter((m) => m && caca.D.especies[m.sp] && n(m.lv, 1, 1000) && n(m.dps, 0.01, 1e9) && Array.isArray(m.golpes) && Array.isArray(m.alvo)) : [];
  if (l.length < 10) return null;
  let fora = 0;
  for (const m of l) { let v = 0; try { v = caca.dps({ ...m, ms: false }, m.alvo.map((t) => caca.DO_JOGO[t]).filter(Boolean)); } catch {} if (!(Math.abs(v - m.dps) / m.dps <= 0.02)) fora++; }
  return fora / l.length;
}

const ARQUIVO = 'dados-jogo.json', essencial = (k) => !['temporadas', 'umaSkinEm'].includes(k); // as skins ficam num arquivo que o jogo pode não ter carregado
// pagina(id, pedido, prazo): pergunta à página do jogo. usar(partes): entrega as que valem pras telas.
function criarDados({ pagina, readJson, writeJson, anotarErro = () => {}, usar }) {
  const s = { versao: caca.D.versao || '', em: caca.D.feito || 0, prova: 0, faltou: [], mudou: null };
  const aplicar = (bom) => { usar(bom); if (bom.porHora) usarTabela(bom.porHora); };
  const g = readJson(ARQUIVO, {});
  // O guardado só vale se for mais novo que o que veio no app.
  if (g.dados && Number(g.em) > s.em) { const { bom } = conferir(g.dados); aplicar(bom); Object.assign(s, { versao: String(g.versao || ''), em: Number(g.em), prova: Number(g.prova) || 0, faltou: Array.isArray(g.faltou) ? g.faltou.map(String) : [], mudou: g.mudou && n(g.mudou.em, 1, 1e14) ? { em: g.mudou.em, cacadas: Number(g.mudou.cacadas) || 0, especies: Number(g.mudou.especies) || 0 } : null }); }

  let lendo = null, tentouEm = 0, erros = 0, incompletas = 0;
  // Uma leitura incompleta é refeita algumas vezes: o jogo pode ainda estar carregando os arquivos.
  const completa = () => !s.faltou.some(essencial) || incompletas >= 3;
  const difere = (a, b) => Object.keys(b).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).length;
  async function ler(conta) {
    const d = await pagina(conta, { tem: completa() ? s.versao : '' }, 30000);
    if (!d || !d.ok) { if (d && !/fora do jogo|não está aberta/.test(d.erro || '') && ++erros === 3) anotarErro('dados do jogo', Error(d.erro || 'sem resposta')); return false; }
    erros = 0;
    if (d.igual || (d.versao === s.versao && completa())) return false;
    const { bom, ruim } = conferir(d), antes = { cacadas: caca.D.cacadas, especies: caca.D.especies };
    if (!bom.especies && !bom.cacadas) { anotarErro('dados do jogo', Error(`não reconheci ${ruim.join(', ')} em ${String(d.versao).slice(0, 40)}`)); return false; }
    const mudou = { em: Date.now(), cacadas: bom.cacadas ? Object.keys(bom.cacadas).filter((k) => !antes.cacadas[k] || [...antes.cacadas[k][2]].sort().join() !== [...bom.cacadas[k][2]].sort().join()).length : 0, especies: bom.especies ? difere(antes.especies, bom.especies) : 0 };
    aplicar(bom);
    const erro = erroDaProva(d.prova);
    Object.assign(s, { versao: String(d.versao).slice(0, 80), em: Date.now(), prova: erro === null ? 0 : erro, faltou: ruim, mudou: mudou.cacadas || mudou.especies ? mudou : s.mudou });
    const falta = ruim.filter(essencial);
    if (!falta.length) incompletas = 0; else if (++incompletas === 3) anotarErro('dados do jogo', Error(`fiquei com os antigos de ${falta.join(', ')}`));
    writeJson(ARQUIVO, { versao: s.versao, em: s.em, prova: s.prova, faltou: s.faltou, mudou: s.mudou, dados: bom }, 0);
    return true;
  }
  // Um pedido por vez. Sem novidade, a página responde na hora; "ja" é quando a pessoa pediu pra ler de novo.
  function olhar(conta, ja) {
    if (lendo) return lendo;
    if (!ja && Date.now() - tentouEm < 60000) return Promise.resolve(false);
    tentouEm = Date.now();
    return (lendo = ler(conta).catch((e) => { anotarErro('dados do jogo', e); return false; }).finally(() => { lendo = null; }));
  }
  // O que as telas mostram: de quando são os dados, o que mudou nos últimos três dias e se alguma conta ficou pra trás.
  const resumo = () => ({ em: s.em, mudou: s.mudou && Date.now() - s.mudou.em < 3 * 86400000 ? s.mudou : null, aproximado: s.prova > 0.1 || s.faltou.some((x) => ['especies', 'golpes', 'cacadas', 'ritmo'].includes(x)) });
  return { olhar, resumo };
}
module.exports = { criarDados, conferir, erroDaProva };
