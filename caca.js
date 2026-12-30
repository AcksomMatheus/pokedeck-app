// PokeDeck — 🗺 Caçadas: a lista de todas as caçadas do jogo com os pokémon de cada uma, o planejador (qual rende mais pro
// time e pro objetivo), as skins da temporada, a nota de IV pra caçada, a calculadora de fusão e a regra de tipos da caçada.
// Tudo é conta e consulta: nada aqui muda o jogo.
//
// cacadas.json (ao lado) sai do código público do jogo: status e golpes das espécies, golpes, caçadas (nome, nível, espécies,
// peso de cada uma, tamanho do bando, insígnia que abre e a tabela de referência do jogo), temporadas de skin e chance.
// A tabela de referência de cada caçada é [desmaios com o treinador 0, 6 e 15 níveis acima, XP por hora nos mesmos casos].
//
// O arquivo é só o ponto de partida: com uma conta no jogo, o app lê os mesmos dados do código que ela carregou (game/dados.js,
// dados.js) e troca os daqui por usarDados().
//
// As fórmulas de dano, vida, XP por nível e fusão são as do jogo (0.57), conferidas contra as funções dele nos testes.
const D = require('./cacadas.json');
const tipos = require('./tipos');
const { notaDe, raridadeDe } = require('./nota');
const { porHora, fatorTier, PADRAO } = require('./sorte');
const { criarFormacao, regrasDe, PADRAO: FORMACAO } = require('./formacao');
const { montar: montarRotacao } = require('./rotacao');

const DO_JOGO = Object.fromEntries(tipos.TIPOS.map((t) => [t.jogo, t.id]));
const TABELA = tipos.dados().tabela, ESPECIES = new Map(tipos.dados().especies.map((e) => [e[0], { sp: e[0], dex: e[1], nome: e[2], tipos: e[3] }]));
// As evoluções de fora dos 151 (Crobat, Steelix...) podem estar no time e no PC do jogo.
function juntarExtras() {
  for (const [sp, [dex, nome, ts, ...resto]] of Object.entries(FORMACAO.especies)) { D.especies[sp] = [dex, ...resto]; ESPECIES.set(sp, { sp, dex, nome, tipos: ts.map((t) => DO_JOGO[t]) }); }
  for (const [id, g] of Object.entries(FORMACAO.golpes)) D.golpes[id] = D.golpes[id] || g;
}
juntarExtras();
// Troca os dados pelos que vieram do jogo, já conferidos (dados.js). O que não veio fica como estava.
function usarDados(d) {
  for (const k of ['especies', 'golpes', 'cacadas', 'temporadas', 'umaSkinEm', 'ritmo']) if (d[k]) D[k] = d[k];
  if (d.extras) FORMACAO.especies = d.extras;
  if (d.time) Object.assign(FORMACAO, d.time);
  juntarExtras(); pontas.clear(); fracoA.clear();
}
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const mediana = (l) => { const o = [...l].sort((a, b) => a - b), m = o.length >> 1; return !o.length ? null : o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2; };

// ---------- A força de um pokémon ----------
const DO_TIER = { D: 1 / 1.1 - 1, C: 0, B: 0.1, A: 0.32, S: 0.584 }; // em cima do Tier C
const FORCA_SKIN = 0.03, FORCA_SHINY = 0.05, FORCA_FUSAO = 0.05, MAX_FUSAO = 10;
const tierDe = (m) => (/^[SABCD]$/.test(m.tr || '') ? m.tr : (notaDe(m.iv, m.tb) || { tier: '' }).tier);
const forca = (m) => (1 + (DO_TIER[tierDe(m)] || 0) + (m.ms ? FORCA_SKIN : 0)) * (m.sh ? 1 + FORCA_SHINY : 1) * (1 + FORCA_FUSAO * limitar(m.fu || 0, 0, MAX_FUSAO));
// Status na ordem do jogo: 0 HP, 1 Ataque, 2 Defesa, 3 Ataque Esp., 4 Defesa Esp., 5 Velocidade. O IV 15 é o neutro.
const doIv = (m, i) => ((m.iv ? m.iv[i] ?? 15 : 15) - 15) / 2;
const nivelDe = (m) => m.ef || m.lv;
const base = (sp) => { const e = D.especies[sp]; return e ? { hp: e[1], atk: e[2], def: e[3], spa: e[4], spd: e[5], spe: e[6] } : null; };
const vida = (m) => { const b = base(m.sp); return Math.floor((Math.floor((2 * (b.hp + (m.rf || 0) * 3 + doIv(m, 0)) * nivelDe(m)) / 100) + nivelDe(m) + 10) * 6 * forca(m)); };
const intervalo = (m) => Math.round(limitar(D.ritmo[0] - (base(m.sp).spe + doIv(m, 5)) * D.ritmo[1], D.ritmo[2], D.ritmo[3]));

// ---------- Golpes ----------
const RECARGA = { 1: 2, 3: 3, 8: 12 };
const alcance = (n) => (n === 3 ? 1 : n === 8 ? 0.6 : Math.round(3 ** (Math.log(1 / 0.6) / Math.log(8 / 3)) * 20) / 20);
// Os golpes que o pokémon tem agora. Vêm do jogo; sem essa leitura, os últimos que ele aprende até o nível.
function golpesDe(m) {
  if (m.golpes) return m.golpes.map(([id, nome, tipo, poder]) => { const g = D.golpes[id]; return { id, nome, tipo, poder, alvos: g ? g[3] : id.startsWith('sig_') ? 8 : 3, fisico: g ? !!g[4] : base(m.sp).atk >= base(m.sp).spa, critico: !!(g && g[5]) }; });
  const aprende = [];
  for (const [lv, id] of (D.especies[m.sp] || [])[7] || []) if (lv <= nivelDe(m)) aprende.push(id);
  return ['tackle', ...aprende.filter((id) => id !== 'tackle').slice(-4)].map((id) => { const g = D.golpes[id]; return { id, nome: g[0], tipo: g[1], poder: g[2], alvos: g[3], fisico: !!g[4], critico: !!g[5] }; });
}
const poderReal = (g) => (g.id === 'tackle' ? g.poder : (76 + 0.3 * g.poder) * 0.511 * alcance(g.alvos) * (g.critico ? 1.125 / 1.25 : 1));
// Quanto um tipo de golpe pega num pokémon. Na caçada o jogo limita: no máximo 2x e no mínimo ½x, sem 4x e sem imunidade.
const cheio = (golpe, alvo) => alvo.reduce((n, t) => n * (TABELA[golpe]?.[t] ?? 1), 1);
const naCacada = (golpe, alvo) => { const n = cheio(golpe, alvo); return n > 1 ? 2 : n < 1 ? 0.5 : 1; };
function dano(m, g, alvo) {
  const b = base(m.sp), st = (g.fisico ? b.atk : b.spa) + (m.rf || 0) * 3 + doIv(m, g.fisico ? 1 : 3), alto = Math.max(4, Math.round(((st * nivelDe(m)) / 50 + 4) * 3.2 * forca(m)));
  const proprio = ESPECIES.get(m.sp).tipos.includes(DO_JOGO[g.tipo]) ? 1.5 : 1;
  return Math.round(((Math.round(alto * 0.7) + alto) / 2) * (poderReal(g) / 40) * proprio * (alvo.length ? naCacada(DO_JOGO[g.tipo], alvo) : 1) * 1.4);
}
// Um minuto de luta, golpe a golpe, como o jogo escolhe: entre os prontos que batem mais que o básico, o que está pronto há
// mais tempo. Devolve o dano por segundo e quanto dele veio de cada golpe.
const MINUTO = 60000;
function luta(m, alvo = [], golpes = golpesDe(m), passo = intervalo(m)) {
  const bate = golpes.map((g) => dano(m, g, alvo)), espera = golpes.map((g) => Math.max(passo, g.id === 'tackle' ? 0 : Math.round(RECARGA[g.alvos] + g.poder / 40) * 1000)), pronto = golpes.map(() => 0), veio = golpes.map(() => 0);
  const basico = golpes.findIndex((g) => g.id === 'tackle');
  let total = 0;
  for (let t = 0; t < MINUTO; t += passo) {
    let forte = -1, fraco = -1;
    golpes.forEach((_g, i) => {
      if (i === basico || pronto[i] > t) return;
      if (basico >= 0 && bate[i] < bate[basico]) { if (fraco < 0 || pronto[i] < pronto[fraco]) fraco = i; } else if (forte < 0 || pronto[i] < pronto[forte]) forte = i;
    });
    const i = forte >= 0 ? forte : fraco >= 0 ? fraco : basico >= 0 && pronto[basico] <= t ? basico : -1;
    if (i < 0) continue;
    total += bate[i]; veio[i] += bate[i]; pronto[i] = t + espera[i];
  }
  return { dps: total / 60, veio: veio.map((v) => (total ? v / total : 0)) };
}
const dps = (m, alvo, golpes) => luta(m, alvo, golpes).dps;


// ---------- Nota de IV pra caçada ----------
// Quanto do dano possível os IVs dele dão: 0 é tudo zerado e 100 é tudo no máximo, com os mesmos golpes, nível e Tier.
// O ritmo dos golpes anda aos pulos (cada ataque sai num múltiplo do intervalo), então a Velocidade entra pela média de
// intervalos bem próximos: sem isso, 1 ponto a mais de IV podia baixar a nota.
const VIZINHOS = [-80, -40, 0, 40, 80];
const ritmo = (m, golpes) => VIZINHOS.reduce((t, d) => t + luta(m, [], golpes, limitar(intervalo(m) + d, D.ritmo[2], D.ritmo[3])).dps, 0) / VIZINHOS.length;
const comIv = (m, iv) => ({ ...m, iv, tr: tierDe(m) }); // o Tier fica o dele: aqui só interessa o status
const pontas = new Map(); // o pior e o melhor caso não mudam de um exemplar pro outro com os mesmos golpes
function notaCaca(m) {
  if (!m.iv || !base(m.sp)) return null;
  const golpes = golpesDe(m), k = `${m.sp}|${nivelDe(m)}|${m.rf || 0}|${golpes.map((g) => g.id).join()}`;
  const neutro = { ...m, tr: 'C', fu: 0, sh: false, ms: false };
  if (!pontas.has(k)) { if (pontas.size > 5000) pontas.clear(); pontas.set(k, [ritmo(comIv(neutro, Array(6).fill(0)), golpes), ritmo(comIv(neutro, Array(6).fill(31)), golpes)]); }
  const [pior, melhor] = pontas.get(k);
  return melhor > pior ? Math.round(limitar(((ritmo(neutro, golpes) - pior) / (melhor - pior)) * 100, 0, 100)) : null;
}
// Quanto o dano sobe com cada status indo de IV 0 a 31, com o resto como está.
function pesos(m) {
  const golpes = golpesDe(m), troca = (i, v) => comIv(m, (m.iv || Array(6).fill(15)).map((x, j) => (j === i ? v : x)));
  const r = [1, 3, 5].map((i) => ({ i, pct: Math.max(0, ritmo(troca(i, 31), golpes) / ritmo(troca(i, 0), golpes) - 1) }));
  return r.map((x) => ({ i: x.i, pct: Math.round(x.pct * 1000) / 10, iv: m.iv ? m.iv[x.i] : null }));
}

// ---------- Fusão ----------
// Junta dois iguais em espécie, Tier e nível de fusão. Se falhar, os dois ficam e o custo é gasto. Por isso o preço de
// verdade é o custo dividido pela chance, e o +N precisa de 2^N pokémon.
const CHANCE_FUSAO = [0.5, 0.4, 0.3, 0.2, 0.15, 0.1], TETO_FUSAO = { D: 1, C: 2, B: 3, A: 4, S: 10 };
const chanceFusao = (n) => CHANCE_FUSAO[Math.min(CHANCE_FUSAO.length, n) - 1];
const tetoFusao = (m) => Math.min(MAX_FUSAO, (TETO_FUSAO[tierDe(m)] || 0) + (m.sh ? 1 : 0));
const doZero = [0]; for (let n = 1; n <= MAX_FUSAO; n++) doZero[n] = 2 * doZero[n - 1] + n / chanceFusao(n); // em custos do +1 (10 doces e 1.000 PokeGold)
function fusao(m, todos) {
  const tem = m.fu || 0, teto = tetoFusao(m), tier = tierDe(m), passos = [];
  // Exemplares guardados de propósito (favorito, shiny, com skin, refinado ou com apelido) e os do time não contam como cópia.
  const iguais = todos.filter((x) => x.u !== m.u && x.sp === m.sp && !x.noTime && !x.fv && !x.sh && !x.sk && !x.ms && !x.rf && !x.n && tierDe(x) === tier);
  const sobra = Array(MAX_FUSAO + 1).fill(0); for (const x of iguais) sobra[x.fu || 0]++;
  let custo = 0, pecas = 0;
  for (let n = tem + 1; n <= teto; n++) {
    custo += doZero[n - 1] + n / chanceFusao(n); pecas += 2 ** (n - 1);
    passos.push({ n, chance: chanceFusao(n), doces: n * 10, ouro: n * 1000, tentativas: Math.round((1 / chanceFusao(n)) * 10) / 10, docesTotal: Math.round(custo * 10), ouroTotal: Math.round(custo * 1000), iguais: pecas, forca: Math.round(((1 + FORCA_FUSAO * n) / (1 + FORCA_FUSAO * tem) - 1) * 1000) / 10 });
  }
  // Cópias que já estão fundidas valem pelas que entraram nelas.
  const copias = sobra.reduce((t, q, f) => t + q * 2 ** f, 0);
  return { tem, teto, tier, copias, passos };
}

// ---------- Caçadas ----------
const SUFIXOS = [[' at night', ' à noite'], [' at dawn', ' ao amanhecer'], [' in the rain', ' na chuva'], [' in the snow', ' na neve'], [' in the fog', ' na névoa'], [' in the sandstorm', ' na tempestade de areia'], [' in autumn', ' no outono']];
const emPortugues = (nome) => { const s = SUFIXOS.find(([en]) => nome.endsWith(en)); return s ? nome.slice(0, -s[0].length) + s[1] : nome; };
const TEMPORADAS = { inverno: 'Inverno', 'ano-novo': 'Ano Novo', praia: 'Praia', carnaval: 'Carnaval', doces: 'Doces', festival: 'Festival', halloween: 'Halloween' };
const temporadaAgora = (agora = Date.now()) => D.temporadas.find((t) => agora >= t.de && agora < t.ate) || null;
const spDaSkin = (skin) => String(skin || '').split('-')[0];
// Que tipos de golpe batem dobrado num pokémon, pela regra da caçada, e se os golpes do tipo dele batem dobrado em outro.
const fracoA = new Map();
const fracos = (sp) => { if (!fracoA.has(sp)) fracoA.set(sp, tipos.TIPOS.map((t) => t.id).filter((t) => naCacada(t, ESPECIES.get(sp).tipos) === 2)); return fracoA.get(sp); };
const bateForte = (sp, alvo) => ESPECIES.get(sp).tipos.some((t) => naCacada(t, alvo) === 2);
// XP do treinador pelo nível: +4% por nível que a caçada está acima (até 5), cheio até 10 abaixo e zero com 20 abaixo.
const fatorXp = (caca, meu) => { const d = meu - caca; return d < 0 ? 1 + 0.04 * Math.min(5, -d) : d <= 10 ? 1 : d >= 20 ? 0 : (20 - d) / 10; };
// Da tabela do jogo: o XP por hora e o risco (acima de 20 o jogo considera a caçada pesada pro time).
const xpDaTabela = (t, nivel, meu) => (t.length < 6 ? null : meu - nivel >= 15 ? t[5] : meu - nivel >= 6 ? t[4] : t[3]);
function riscoDe(t, nivel, meu) {
  const d = meu - nivel;
  if (d < 0) return 'acima';
  if (t.length < 6) return d >= 6 ? 'ok' : 'pesada';
  return (d >= 15 ? t[2] : d >= 6 ? Math.max(t[1], t[2]) : Math.max(t[0], t[1], t[2])) <= 20 ? 'ok' : 'pesada';
}
const VIDA_SELVAGEM = 7; // na caçada o selvagem tem a vida de um pokémon do nível dele, mais ou menos isto de vezes (de 6,5 a 11 na tabela do jogo)
const PARTE_LUTANDO = 0.75; // a mesma folga que o jogo usa pros vencidos por hora (ver sorte.js)

// O nome que o jogo mostra ("Mr. Mime", "Nidoran♀") vira o id da espécie; o que já é id fica igual.
const especieDe = (nome) => nome.toLowerCase().replace(/♀/g, '_f').replace(/♂/g, '_m').replace(/['’.]/g, '').replace(/[^a-z0-9_]+/g, '_');
const mesmas = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

function criarCaca({ readJson = (_n, d) => d, writeJson = () => {}, pagina, campoDe, account, logado, recordesDa, chaveLocal, idDoLocal, chances, buscar, anotarErro = () => {} }) {
  const lidas = new Map(); // conta -> { em, r }
  let cacadas = [], doSite = null, vistaEm = 0;
  // A lista que o servidor manda pra conta é a que vale na caçada; a do site e a do código do jogo podem ficar pra trás.
  // Guardada, ela também serve pra abrir o app fora do jogo, até o site mudar. { em, site, hunts: { id: [nome, nivel, sps] } }
  const ARQUIVO = 'cacadas-da-conta.json', retrato = () => (doSite ? JSON.stringify(doSite.map((h) => [h.id, h.lv, [...h.sp].sort()]).sort((a, b) => (a[0] < b[0] ? -1 : 1))) : '');
  const guardada = readJson(ARQUIVO, {}), boa = (x) => Array.isArray(x) && typeof x[0] === 'string' && Number.isFinite(x[1]) && Array.isArray(x[2]) && x[2].length > 0 && x[2].every((sp) => ESPECIES.has(sp));
  let daConta = guardada.hunts && typeof guardada.hunts === 'object' && Object.values(guardada.hunts).every(boa) ? { em: Number(guardada.em) || 0, site: String(guardada.site || ''), hunts: guardada.hunts } : null, mudou = null;
  function montar() {
    daLista();
    if (!daConta) return;
    const vistas = new Set();
    cacadas = cacadas.map((h) => { const v = daConta.hunts[h.id]; vistas.add(h.id); return !v ? h : mesmas(v[2], h.sps) ? { ...h, nivel: v[1] } : { ...h, nivel: v[1], sps: v[2], peso: pesoDe(v) }; });
    for (const [id, [nome, nivel, sps]] of Object.entries(daConta.hunts)) if (!vistas.has(id)) cacadas.push({ id, nome, nivel, sps, peso: pesoDe(daConta.hunts[id]), bando: '', abre: 0, tabela: [] });
  }
  // O servidor não diz quanto aparece de cada um, só qual é o raro: ele fica com 5%, como nas caçadas conhecidas, e os outros dividem o resto.
  const pesoDe = ([, , sps, raro]) => (raro && sps.length > 1 ? sps.map((sp) => (sp === raro ? 5 : 95 / (sps.length - 1))) : 0);
  function usarDaConta(catalogo) {
    const hunts = {};
    for (const h of catalogo || []) { const raro = especieDe(h.raro || ''), sps = [...new Set([...(h.sps || []).map(especieDe), ...(raro ? [raro] : [])])], x = [String(h.nome || '').slice(0, 80), h.nivel, sps, raro]; if (/^[\w-]{1,80}$/.test(h.id) && x[0] && boa(x)) hunts[h.id] = x; }
    if (Object.keys(hunts).length < 50) return; // ainda carregando, ou o jogo mudou o formato
    const site = retrato();
    if (daConta && daConta.site === site && JSON.stringify(daConta.hunts) === JSON.stringify(hunts)) return;
    const antes = new Map(cacadas.map((h) => [h.id, h.sps]));
    daConta = { em: Date.now(), site, hunts }; montar();
    const n = cacadas.filter((h) => !antes.has(h.id) || !mesmas(antes.get(h.id), h.sps)).length;
    if (n) mudou = { em: Date.now(), cacadas: n, especies: 0 };
    writeJson(ARQUIVO, daConta, 0);
  }
  // Junta a lista do site, quando já veio, com a tabela de cada caçada.
  function daLista() {
    cacadas = !doSite ? Object.entries(D.cacadas).map(([id, [nome, nivel, sps, peso, bando, abre, tabela]]) => ({ id, nome, nivel, sps, peso, bando, abre, tabela })) : doSite.map((h) => {
      const c = D.cacadas[h.id], iguais = c && c[2].length === h.sp.length && c[2].every((sp) => h.sp.includes(sp));
      return { id: h.id, nome: h.nome.slice(0, 80), nivel: h.lv, sps: iguais ? c[2] : h.sp, peso: iguais ? c[3] : 0, bando: c ? c[4] : '', abre: c ? c[5] : 0, tabela: c ? c[6] : [] };
    });
  }
  montar();

  // A lista do site do jogo, sem login. Traz caçadas novas, nível e espécies que mudaram; se não vier, vale a que veio no app.
  async function atualizar() {
    const d = await buscar('/api/wiki/cacadas').catch(() => null), l = d && Array.isArray(d.cacadas) ? d.cacadas : null;
    const ok = (h) => h && typeof h.id === 'string' && /^[\w-]{1,80}$/.test(h.id) && typeof h.nome === 'string' && Number.isFinite(h.lv) && Array.isArray(h.sp) && h.sp.length && h.sp.every((sp) => ESPECIES.has(sp));
    if (!l || l.length < 50 || l.filter(ok).length < l.length * 0.9) return false;
    doSite = l.filter(ok); vistaEm = Date.now();
    // O site mudou depois da última leitura da conta: até a próxima leitura, o dele é o mais novo.
    if (daConta && daConta.site && daConta.site !== retrato()) daConta = null;
    montar();
    return true;
  }
  // Dados novos lidos do jogo: a lista e as contas passam a sair deles na próxima vez que uma tela pedir.
  function mudouJogo(d) { usarDados(d); camposLidos.clear(); montar(); }
  const idadeDaLista = () => Date.now() - vistaEm;
  const partes = (h) => { const t = h.peso ? h.peso.reduce((a, b) => a + b, 0) : h.sps.length; return h.sps.map((sp, i) => [sp, (h.peso ? h.peso[i] : 1) / t]); };

  // Uma leitura serve pra todas as telas por uns segundos.
  async function ler(id, novo) {
    const antes = lidas.get(id);
    if (!novo && antes && Date.now() - antes.em < 20000) return antes.r;
    const r = await pagina(id, { op: 'ler' }, 30000);
    if (r.ok) {
      const serve = (m) => D.especies[m.sp] && ESPECIES.has(m.sp) && m.lv > 0;
      usarDaConta(r.catalogo);
      r.noJogo = r.time.map((m) => m.u); // o time inteiro, até quem não entra nas contas
      r.time = r.time.filter(serve).map((m) => ({ ...m, noTime: true })); r.caixa = r.caixa.filter(serve); r.todos = [...r.time, ...r.caixa];
      lidas.set(id, { em: Date.now(), r });
    }
    return r;
  }

  // Quanto um pokémon bate nessa caçada, na média do que aparece nela, e quanto isso é perto do dano neutro dele.
  function contra(m, h, memo) {
    const golpes = memo.golpes || (memo.golpes = golpesDe(m)), por = memo.por || (memo.por = new Map());
    const bate = (alvo) => { const k = alvo.join(); if (!por.has(k)) por.set(k, dps(m, alvo, golpes)); return por.get(k); };
    const media = partes(h).reduce((t, [sp, p]) => t + p * bate(ESPECIES.get(sp).tipos), 0);
    return { dps: media, encaixe: media / (bate([]) || 1) };
  }
  const memos = () => { const m = new Map(); return (x) => { if (!m.has(x.u)) m.set(x.u, {}); return m.get(x.u); }; };

  // O ritmo desta conta perto da tabela do jogo, pelos recordes medidos: é o que transforma a tabela em XP/h da pessoa.
  function doRecorde(id, nivel) {
    const rec = recordesDa(id), porNome = new Map(), achados = new Map();
    for (const h of cacadas) { porNome.set(chaveLocal(h.nome), h); porNome.set(chaveLocal(emPortugues(h.nome)), h); }
    const razoes = [];
    for (const [local, x] of Object.entries(rec)) {
      const h = cacadas.find((y) => y.id === idDoLocal(x.local)) || porNome.get(local);
      if (!h) continue;
      achados.set(h.id, { xph: x.xph, antigo: !!x.antigo });
      const xp = nivel && (xpDaTabela(h.tabela, h.nivel, nivel) || 0) * fatorXp(h.nivel, nivel);
      if (!x.antigo && xp > 0 && fatorXp(h.nivel, nivel) >= 0.5) razoes.push(x.xph / xp);
    }
    return { achados, ajuste: razoes.length ? limitar(mediana(razoes), 0.05, 20) : null };
  }

  function skinsDe(conta) {
    const t = temporadaAgora();
    if (!t) return null;
    const minhas = new Set(conta ? conta.skins : []), vestidas = new Set(conta ? conta.todos.map((m) => m.sk).filter(Boolean) : []);
    const [veste, cai] = D.umaSkinEm, bonus = conta && conta.premium ? 1.1 : 1;
    return { id: t.id, nome: TEMPORADAS[t.id] || t.id, de: t.de, ate: t.ate, veste, cai, porVencido: (1 / veste + 1 / cai) * bonus, lista: t.skins.map((skin) => ({ skin, sp: spDaSkin(skin), tem: minhas.has(skin) || vestidas.has(skin) })).filter((x) => ESPECIES.has(x.sp) && !FORMACAO.especies[x.sp]) };
  }

  // A lista inteira e, com a conta no jogo, as contas de cada caçada pra ela. Sem conta (ou fora do jogo) a lista abre igual.
  async function tela(id, novo) {
    const a = account(id), lido = a && logado(id) ? await ler(id, novo) : null, eu = lido && lido.ok ? lido : null, c = { ...PADRAO, ...chances() }, nivel = eu ? eu.nivel : null;
    const temporada = skinsDe(eu), faltam = new Set(temporada ? temporada.lista.filter((x) => !x.tem).map((x) => x.sp) : []), daTemporada = new Set(temporada ? temporada.lista.map((x) => x.sp) : []);
    const pegos = new Set(eu ? eu.pegos : []), insignias = new Set(eu ? eu.insignias : []), vivo = new Map(eu ? eu.catalogo.map((h) => [h.id, h]) : []), rec = eu && nivel ? doRecorde(id, nivel) : null, memo = memos();
    const principal = eu ? eu.time.find((m) => m.u === eu.campo) || null : null, forteDele = new Map();
    // O quanto o principal pega em cada espécie, com os golpes de agora, contra o que ele bate num alvo neutro.
    const pega = (sp) => { if (!forteDele.has(sp)) { const x = memo(principal), g = x.golpes || (x.golpes = golpesDe(principal)); x.neutro = x.neutro || dps(principal, [], g) || 1; forteDele.set(sp, dps(principal, ESPECIES.get(sp).tipos, g) / x.neutro); } return forteDele.get(sp); };
    const soma = (ps, serve) => Math.round(ps.reduce((t, [sp, p]) => t + (serve(sp) ? p : 0), 0) * 100);
    const nomes = {}, linhas = cacadas.map((c0) => {
      // Com a conta no jogo valem o nível, a insígnia e o risco que o próprio jogo dá agora pra essa caçada.
      const v = vivo.get(c0.id), h = v && v.nivel ? { ...c0, nivel: v.nivel } : c0;
      const ps = partes(h), porH = porHora(h.id, h.nivel) * PARTE_LUTANDO, f = fatorTier(c, h.id, h.nivel);
      for (const sp of h.sps) if (!nomes[sp]) { const e = ESPECIES.get(sp); nomes[sp] = { nome: e.nome, dex: e.dex, tipos: e.tipos, raridade: raridadeDe(e.dex) }; }
      const l = { id: h.id, nome: emPortugues(h.nome), nivel: h.nivel, sps: ps.map(([sp, p]) => [sp, Math.round(p * 100)]), bando: h.bando, lider: h.abre ? h.abre[1] : '', a: h.nivel >= c.aDe, s: h.nivel >= c.sDe, skins: h.sps.filter((sp) => daTemporada.has(sp)) };
      l.tipos = {}; l.forte = {};
      for (const [sp, p] of ps) { for (const t of ESPECIES.get(sp).tipos) l.tipos[t] = (l.tipos[t] || 0) + p; for (const t of fracos(sp)) l.forte[t] = (l.forte[t] || 0) + p; }
      for (const o of [l.tipos, l.forte]) for (const t in o) o[t] = Math.round(o[t] * 100);
      l.dia = { a: l.a ? (porH * 24 * f) / c.umEm.A : 0, s: l.s ? (porH * 24 * f) / c.umEm.S : 0 };
      const parteSkin = ps.reduce((t, [sp, p]) => t + (faltam.has(sp) ? p : 0), 0);
      l.skinDia = temporada ? porH * 24 * parteSkin * temporada.porVencido : 0; // só pra ordenar: o ritmo de cada um muda
      l.skinCada = parteSkin ? Math.round(1 / (parteSkin * temporada.porVencido)) : null; // uma skin que falta a cada tantos vencidos
      l.skinFalta = l.skins.filter((sp) => faltam.has(sp));
      if (!eu) return l;
      if (v && v.pede !== null) l.lider = v.pede;
      l.trava = (v ? v.fechada : vivo.size > 50) ? 'jogo' : (v && v.pede !== null ? v.pede : h.abre && !insignias.has(h.abre[0])) ? 'insignia' : '';
      if (principal) l.eu = { bate: soma(ps, (sp) => pega(sp) >= 1.25), fraco: soma(ps, (sp) => pega(sp) <= 0.8), leva: soma(ps, (sp) => bateForte(sp, ESPECIES.get(principal.sp).tipos)), media: Math.round(ps.reduce((t, [sp, p]) => t + p * pega(sp), 0) * 100) / 100 };
      l.novas = h.sps.filter((sp) => !pegos.has(sp));
      l.novasPct = Math.round(ps.reduce((t, [sp, p]) => t + (pegos.has(sp) ? 0 : p), 0) * 100);
      if (!nivel) return l;
      const tabela = riscoDe(h.tabela, h.nivel, nivel);
      l.risco = !v || v.mortal === null ? tabela : v.mortal ? 'pesada' : tabela === 'ok' ? 'ok' : 'cansa'; // "cansa": o jogo diz que o time aguenta, mas vai desmaiar mais
      l.fator = fatorXp(h.nivel, nivel);
      const quem = eu.time.map((m) => ({ m, ...contra(m, h, memo(m)) })).sort((x, y) => y.dps - x.dps)[0];
      if (quem) { l.quem = quem.m.u; l.encaixe = Math.round(quem.encaixe * 100) / 100; }
      // Bater o dobro não dobra o ritmo, porque também tem o tempo de achar o próximo: o tipo entra pela raiz.
      const jeito = quem ? Math.sqrt(quem.encaixe) : 1, xp = xpDaTabela(h.tabela, h.nivel, nivel);
      l.xp = xp === null ? null : Math.round(xp * l.fator * Math.min(1, nivel / h.nivel) ** 2 * jeito * ((rec && rec.ajuste) || 1));
      l.skinDia *= jeito;
      if (rec && rec.achados.has(h.id)) l.recorde = rec.achados.get(h.id);
      return l;
    });
    return {
      ok: true, conta: a ? a.name : '', dentro: !!eu, erro: lido && !lido.ok ? lido.erro : '', nivel, agora: eu ? eu.agora : null, medido: !!(rec && rec.ajuste), aDe: c.aDe, sDe: c.sDe,
      insignias: eu ? insignias.size : 0, principal: principal && { ...resumo(principal), tipos: ESPECIES.get(principal.sp).tipos, golpes: [...new Set(golpesDe(principal).filter((g) => g.poder > 0).map((g) => DO_JOGO[g.tipo]))] },
      temporada: temporada && { ...temporada, lista: temporada.lista.map((x) => ({ ...x, nome: ESPECIES.get(x.sp).nome, tipos: ESPECIES.get(x.sp).tipos })) },
      tipos: Object.fromEntries(tipos.TIPOS.map((t) => [t.id, { nome: t.nome, cor: t.cor, jogo: t.jogo }])), especies: nomes, cacadas: linhas, time: eu ? eu.time.map(resumo) : [],
    };
  }
  const resumo = (m) => ({ u: m.u, sp: m.sp, nome: m.n || ESPECIES.get(m.sp).nome, especie: ESPECIES.get(m.sp).nome, lv: m.lv, sh: m.sh, tier: tierDe(m), fu: m.fu || 0, noTime: !!m.noTime, fv: !!m.fv, sk: m.sk || '' });
  const golpeForte = (m, golpes, alvo) => { const r = luta(m, alvo, golpes), i = r.veio.indexOf(Math.max(...r.veio)), g = golpes[i]; return { nome: g.nome, tipo: DO_JOGO[g.tipo], vezes: naCacada(DO_JOGO[g.tipo], alvo), dps: r.dps }; };

  // Uma caçada por dentro: quem da conta bate mais nela (time e PC) e como o melhor do time se sai em cada espécie.
  async function uma(id, qual) {
    const eu = account(id) && logado(id) ? await ler(id) : null, h = cacadas.find((x) => x.id === qual);
    if (!h) return { ok: false, erro: 'Essa caçada não existe mais no jogo.' };
    if (!eu || !eu.ok) return { ok: true, melhores: [], contra: [] };
    const memo = memos(), l = eu.todos.map((m) => ({ m, ...contra(m, h, memo(m)) })).sort((a, b) => b.dps - a.dps), dele = l.find((x) => x.m.noTime);
    const ver = (x) => ({ ...resumo(x.m), dps: Math.round(x.dps), encaixe: Math.round(x.encaixe * 100) / 100 });
    return { ok: true, melhores: [...new Set([...l.slice(0, 4), ...(dele ? [dele] : [])])].map(ver), contra: dele ? h.sps.map((sp) => { const g = golpeForte(dele.m, golpesDe(dele.m), ESPECIES.get(sp).tipos); return { sp, golpe: g.nome, tipo: g.tipo, vezes: g.vezes }; }) : [], quem: dele ? ver(dele) : null };
  }

  // ---------- A melhor formação ----------
  // Compara o time e o PC do jogo: pra cada caçada aberta, quem luta melhor nela e os cinco companheiros que mais aumentam o
  // dano dele. Com "qual", só essa caçada. Quem diz se o time aguenta é o próprio jogo, perguntado com o time já trocado.
  const PRINCIPAIS = 24, MOSTRAR = 8, folga = () => new Promise((r) => setImmediate(r));
  async function formacao(id, qual, novo) {
    if (!account(id) || !logado(id)) return { ok: false, erro: 'Entre no jogo com essa conta pra montar o melhor time dela.' };
    const eu = await ler(id, novo);
    if (!eu.ok) return eu;
    if (!eu.time.length) return { ok: false, erro: 'Não achei o time dessa conta no jogo.' };
    if (!eu.nivel) return { ok: false, erro: 'Não consegui ler o nível dessa conta no jogo. Tente de novo.' };
    const t = await tela(id), F = criarFormacao({ regras: regrasDe(eu.regras, DO_JOGO), tiposDe: (sp) => ESPECIES.get(sp).tipos, dexDe: (sp) => ESPECIES.get(sp).dex });
    const porId = new Map(cacadas.map((h) => [h.id, h])), linhas = t.cacadas.filter((l) => (qual ? l.id === qual : !l.trava && l.risco !== 'acima' && l.xp > 0));
    if (!linhas.length) return { ok: false, erro: qual ? 'Essa caçada não existe mais no jogo.' : 'Nenhuma caçada aberta dá XP no seu nível agora.' };

    // O dano por segundo de um pokémon numa caçada, separado por tipo de golpe.
    const memo = memos();
    function perfil(m, h) {
      const x = memo(m), golpes = x.golpes || (x.golpes = golpesDe(m)), por = x.tipos || (x.tipos = new Map()), partesDele = new Map();
      let total = 0;
      for (const [sp, p] of partes(h)) {
        const alvo = ESPECIES.get(sp).tipos, k = alvo.join();
        if (!por.has(k)) por.set(k, luta(m, alvo, golpes));
        const l = por.get(k); total += p * l.dps;
        golpes.forEach((g, i) => { if (l.veio[i]) partesDele.set(DO_JOGO[g.tipo], (partesDele.get(DO_JOGO[g.tipo]) || 0) + p * l.dps * l.veio[i]); });
      }
      for (const [k, v] of partesDele) partesDele.set(k, v / (total || 1));
      return { dps: total, partes: partesDele };
    }
    const especiesDe = (l) => l.map((m) => m.sp);
    // Os mais fortes de cada espécie: dois pra principal, porque os golpes mudam, e um pra companheiro.
    const neutro = new Map(eu.todos.map((m) => [m, perfil(m, { sps: ['ditto'], peso: 0 }).dps])), daEspecie = new Map();
    for (const m of [...eu.todos].sort((a, b) => neutro.get(b) - neutro.get(a) || !!b.noTime - !!a.noTime)) { const l = daEspecie.get(m.sp) || []; if (l.length < 2) daEspecie.set(m.sp, [...l, m]); }
    const topo = Math.max(...neutro.values()) || 1, reservas = [...daEspecie].map(([sp, [m]]) => ({ sp, m, forca: neutro.get(m) / topo })), principais = [...new Set([...[...daEspecie.values()].flat(), ...eu.time])];

    // O time de hoje em cada caçada. O XP/h segue a raiz do dano, como no planejador, com uma régua só
    // pra todas as caçadas: ela é acertada pra dar o número do planejador na melhor caçada do time de hoje.
    const hoje = new Map(linhas.map((l) => {
      const h = porId.get(l.id), op = eu.time.map((m) => { const p = perfil(m, h); return { m, dano: p.dps * F.vezes([m.sp, ...especiesDe(eu.time.filter((x) => x !== m))], p.partes) }; }).sort((a, b) => b.dano - a.dano);
      return [l.id, op[0]];
    }));
    let regua = 1;
    const xpCom = (l, dano) => ((l.xp || 0) / Math.sqrt(l.encaixe || 1)) * Math.sqrt(dano) * regua, xpHoje = (l) => xpCom(l, hoje.get(l.id).dano);
    const seguras = linhas.filter((l) => l.risco !== 'pesada').sort((a, b) => xpHoje(b) - xpHoje(a)), base = qual ? linhas[0] : seguras.find((l) => l.risco === 'ok') || seguras[0] || linhas[0];
    if (base.xp) regua = base.xp / xpHoje(base);
    const valor = (l, dano) => (qual ? dano : xpCom(l, dano));
    await folga();
    const pares = [];
    for (const [i, m] of principais.entries()) { if (i % 40 === 39) await folga(); let melhor = null; for (const l of linhas) { const p = perfil(m, porId.get(l.id)), v = valor(l, p.dps); if (!melhor || v > melhor.v) melhor = { m, l, p, v }; } pares.push(melhor); }
    pares.sort((a, b) => b.v - a.v);
    const montados = [];
    for (const x of pares.slice(0, PRINCIPAIS)) { montados.push({ m: x.m, com: F.companheiros(x.m.sp, x.p.partes, reservas).map((r) => r.m) }); await folga(); }
    for (const m of eu.time) montados.push({ m, com: eu.time.filter((x) => x !== m) }); // o time de hoje também concorre
    const nota = (l, m, com) => { const p = perfil(m, porId.get(l.id)); return p.dps * F.vezes([m.sp, ...especiesDe(com)], p.partes); };
    const fila = linhas.map((l) => { const op = montados.map((x) => ({ ...x, dano: nota(l, x.m, x.com) })).sort((a, b) => b.dano - a.dano); return { l, op, v: valor(l, op[0].dano) }; }).sort((a, b) => b.v - a.v);

    // Refaz os companheiros pra cada caçada da frente e pergunta ao jogo se o time aguenta, em ordem, até ter o bastante.
    const prontos = [], naoAguenta = [];
    for (let i = 0; i < fila.length && i < 36 && prontos.length < MOSTRAR; i += 12) {
      const lote = [];
      for (const { l, op } of fila.slice(i, i + 12)) {
        const vistos = new Set();
        for (const x of op) {
          if (vistos.has(x.m) || vistos.size === (qual ? 6 : 3)) continue;
          vistos.add(x.m);
          const com = F.companheiros(x.m.sp, perfil(x.m, porId.get(l.id)).partes, reservas).map((r) => r.m), dano = nota(l, x.m, com);
          lote.push({ l, m: x.m, ...(dano >= x.dano ? { com, dano } : { com: x.com, dano: x.dano }) });
        }
        await folga();
      }
      const r = await pagina(id, { op: 'risco', pedidos: lote.map((x) => ({ id: x.l.id, u: x.m.u, uids: [x.m, ...x.com].map((m) => m.u) })) }, 30000).catch(() => null);
      lote.forEach((x, j) => { x.mortal = r && r.ok ? r.mortal[j] : null; x.v = valor(x.l, x.dano); });
      for (const { l } of fila.slice(i, i + 12)) {
        const l0 = lote.filter((x) => x.l === l).sort((a, b) => b.v - a.v), bom = l0.find((x) => !x.mortal);
        if (bom) prontos.push(bom); else naoAguenta.push(l0[0]);
      }
    }
    const riscoCom = (x) => { const r = riscoDe(porId.get(x.l.id).tabela, x.l.nivel, eu.nivel); return x.mortal === null ? r : x.mortal ? 'pesada' : r === 'ok' ? 'ok' : 'cansa'; };
    const l0 = (prontos.length ? prontos : naoAguenta).map((x) => ({ ...x, risco: riscoCom(x) })).sort((a, b) => b.v - a.v);
    if (!l0.length) return { ok: false, erro: 'Não consegui montar um time com os pokémon dessa conta.' };
    const primeiro = l0.find((x) => x.risco === 'ok') || l0[0], ordem = [primeiro, ...l0.filter((x) => x !== primeiro)].slice(0, MOSTRAR); // como no planejador: a primeira é uma segura
    const agora = new Set(eu.time.map((m) => m.u));
    const pronto = (x) => {
      const p = perfil(x.m, porId.get(x.l.id)), h0 = hoje.get(x.l.id), antes = h0.dano, mesmo = x.dano < antes * 1.01; // menos de 1% não vale a troca
      const time = mesmo ? [h0.m, ...eu.time.filter((m) => m !== h0.m)] : [x.m, ...x.com], ex = F.explicar(especiesDe(time), mesmo ? perfil(h0.m, porId.get(x.l.id)).partes : p.partes);
      return {
        id: x.l.id, nome: x.l.nome, nivel: x.l.nivel, trava: x.l.trava || '', lider: x.l.lider, risco: mesmo && h0.m.u === eu.campo ? x.l.risco : x.risco, xp: x.l.xp === null ? null : Math.round(xpCom(x.l, mesmo ? antes : x.dano)), sps: x.l.sps.map(([sp]) => sp),
        dano: Math.round(mesmo ? antes : x.dano), danoHoje: Math.round(antes), mesmo, sinergia: ex.sinergia, combos: ex.combos, combosPct: ex.combosPct, mais: ex.mais,
        time: time.map((m, i) => ({ ...resumo(m), tipos: ESPECIES.get(m.sp).tipos, ef: m.ef, caido: m.hp === 0, novo: !agora.has(m.u), traz: ex.traz[i] })),
      };
    };
    return {
      ok: true, qual: qual || '', nivel: eu.nivel, agora: eu.agora, campo: eu.campo, antes: eu.noJogo, quantos: eu.todos.length, medido: t.medido, hoje: base ? { id: base.id, nome: base.nome, xp: base.xp } : null,
      tipos: t.tipos, especies: t.especies, lista: ordem.map(pronto),
    };
  }
  // Antes de mandar a troca: os escolhidos ainda estão com a conta, e o principal está de pé.
  async function podeMontar(id, uids, u) {
    if (!account(id) || !logado(id)) return 'Essa conta está fora do jogo.';
    const eu = await ler(id, true);
    if (!eu.ok) return eu.erro;
    const m = eu.todos.find((x) => x.u === u);
    if (uids.some((x) => !eu.todos.some((y) => y.u === x))) return 'Um dos pokémon desse time não está mais com você. Abra de novo e confira.';
    return m.hp === 0 ? `${resumo(m).nome} está desmaiado. Cure ele no jogo antes.` : '';
  }

  // ---------- A rotação: os cartões de "Quem entra em campo" pra uma caçada ----------
  // Só com o time de agora, porque a janela do jogo só vale pra quem está nele. Sem "qual", é a caçada onde a conta está.
  const vidaDoSelvagem = (sp, nivel) => (Math.floor((2 * base(sp).hp * nivel) / 100) + nivel + 10) * 6 * VIDA_SELVAGEM;
  async function rotacao(id, qual, novo) {
    if (!account(id) || !logado(id)) return { ok: false, erro: 'Entre no jogo com essa conta pra montar a rotação dela.' };
    const [eu, atual] = [await ler(id, novo), await campoDe(id)];
    if (!eu.ok) return eu;
    if (!atual.ok) return atual;
    const h0 = cacadas.find((x) => x.id === (qual || eu.agora));
    if (!h0) return { ok: false, semCaca: !qual, erro: qual ? 'Essa caçada não existe mais no jogo.' : 'Essa conta não está numa caçada agora. Entre numa no jogo, ou abra uma em Todas as caçadas e toque em Montar a rotação pra cá.' };
    const v = eu.catalogo.find((x) => x.id === h0.id), h = v && v.nivel ? { ...h0, nivel: v.nivel } : h0, time = eu.time;
    if (!time.length) return { ok: false, erro: 'Não achei o time dessa conta no jogo.' };
    const F = criarFormacao({ regras: regrasDe(eu.regras, DO_JOGO), tiposDe: (sp) => ESPECIES.get(sp).tipos, dexDe: (sp) => ESPECIES.get(sp).dex });
    const ps = partes(h).filter(([sp]) => base(sp)), selvagens = ps.map(([sp, peso]) => ({ sp, peso, vida: vidaDoSelvagem(sp, h.nivel) }));
    const lutadores = time.map((m) => {
      const golpes = golpesDe(m), passo = intervalo(m), outros = time.filter((x) => x !== m).map((x) => x.sp);
      return { passo, golpes: golpes.map((g) => { const vezes = F.vezes([m.sp, ...outros], new Map([[DO_JOGO[g.tipo], 1]])), basico = g.id === 'tackle'; return { nome: g.nome, tipo: DO_JOGO[g.tipo], alvos: basico ? 1 : g.alvos, basico, espera: Math.max(passo, basico ? 0 : Math.round(RECARGA[g.alvos] + g.poder / 40) * 1000), bate: ps.map(([sp]) => dano(m, g, ESPECIES.get(sp).tipos) * vezes) }; }) };
    });
    // Quem o próprio jogo diz que cairia logo no primeiro bando fica de fora, a não ser que todos caiam.
    const risco = await pagina(id, { op: 'risco', pedidos: time.map((m) => ({ id: h.id, u: m.u, uids: time.map((x) => x.u) })) }, 30000).catch(() => null);
    const mortal = time.map((_, i) => !!(risco && risco.ok && risco.mortal[i])), aguenta = time.map((m, i) => !mortal[i] && m.hp !== 0);
    const pode = aguenta.some(Boolean) ? aguenta : time.map((m) => m.hp !== 0);
    const principal = time.findIndex((m) => m.u === eu.campo);
    const r = await montarRotacao({ time: lutadores, selvagens, bando: h.bando, pode, principal, maxEspecies: (atual.regras && atual.regras.especies) || 12, folga });
    if (!r) return { ok: false, erro: 'O time inteiro está desmaiado. Cure no jogo antes.' };
    const melhorGolpe = (i, k) => { const g = lutadores[i].golpes.filter((x) => !x.basico).sort((a, b) => b.bate[k] - a.bate[k])[0] || lutadores[i].golpes[0]; return { nome: g.nome, tipo: g.tipo, vezes: naCacada(g.tipo, ESPECIES.get(ps[k][0]).tipos) }; };
    // Os cartões do jogo: os da rotação na frente, na ordem, e o resto do time desligado.
    const ligados = r.cartoes.map((c) => ({ uid: time[c.m].u, ...(c.contra.length ? { perto: c.contra.map((k) => ps[k][0]) } : {}) }));
    const cartoes = [...ligados, ...atual.cartoes.filter((c) => !ligados.some((x) => x.uid === c.uid)).map((c) => ({ uid: c.uid, off: true }))];
    const ativos = (l) => JSON.stringify(l.filter((c) => !c.off).map((c) => [c.uid, [...(c.perto || [])].sort(), c.tipos || [], c.se || []]));
    const nomes = {}; for (const [sp] of ps) { const x = ESPECIES.get(sp); nomes[sp] = { nome: x.nome, tipos: x.tipos }; }
    return {
      ok: true, id: h.id, nome: emPortugues(h.nome), nivel: h.nivel, aqui: h.id === eu.agora, sps: ps.map(([sp, p]) => [sp, Math.round(p * 100)]), especies: nomes, tipos: Object.fromEntries(tipos.TIPOS.map((t) => [t.id, { nome: t.nome, cor: t.cor }])),
      lista: r.cartoes.map((c) => ({ ...resumo(time[c.m]), tipos: ESPECIES.get(time[c.m].sp).tipos, luta: r.luta[c.m], contra: c.contra.map((k) => ({ sp: ps[k][0], golpe: melhorGolpe(c.m, k) })) })),
      fora: time.map((m, i) => ({ m, i })).filter(({ i }) => !r.cartoes.some((c) => c.m === i)).map(({ m, i }) => ({ ...resumo(m), porque: m.hp === 0 ? 'caido' : mortal[i] ? 'fraco' : '' })),
      sozinho: r.sozinho, ganho: r.ganho, ganhoSo: r.ganhoSo, melhorSo: resumo(time[r.melhorSo]).nome, principal: principal >= 0 ? resumo(time[principal]).nome : '', arriscado: !aguenta.some(Boolean),
      cartoes, antes: atual.cartoes, mexe: atual.mexe, tinha: atual.cartoes.some((c) => !c.off), certo: ativos(cartoes) === ativos(atual.cartoes),
    };
  }

  // Os pokémon da conta com a nota de caçada e a fusão possível.
  async function pokemon(id, novo) {
    if (!account(id) || !logado(id)) return { ok: false, erro: 'Essa conta está fora do jogo.' };
    const eu = await ler(id, novo);
    if (!eu.ok) return eu;
    const iguais = new Map(), chave = (m) => `${m.sp}|${tierDe(m)}|${m.fu || 0}`;
    for (const m of eu.todos) iguais.set(chave(m), (iguais.get(chave(m)) || 0) + 1);
    return {
      ok: true, ouro: eu.ouro, doces: eu.doces, tipos: Object.fromEntries(tipos.TIPOS.map((t) => [t.id, { nome: t.nome, cor: t.cor, jogo: t.jogo }])),
      lista: eu.todos.map((m) => { const n = notaDe(m.iv, m.tb); return { ...resumo(m), tipos: ESPECIES.get(m.sp).tipos, nota: notaCaca(m), soma: n ? n.soma : null, dps: Math.round(dps(m, [])), teto: tetoFusao(m), par: (m.fu || 0) < tetoFusao(m) && iguais.get(chave(m)) > 1 }; }),
    };
  }
  async function umPokemon(id, u) {
    if (!account(id) || !logado(id)) return { ok: false, erro: 'Essa conta está fora do jogo.' };
    const eu = await ler(id), m = eu.ok && eu.todos.find((x) => x.u === u);
    if (!eu.ok) return eu;
    if (!m) return { ok: false, erro: 'Esse pokémon não está mais com você.' };
    const golpes = golpesDe(m), l = luta(m, [], golpes), n = notaDe(m.iv, m.tb);
    return {
      ok: true, ...resumo(m), tipos: ESPECIES.get(m.sp).tipos, iv: m.iv, soma: n ? n.soma : null, nota: notaCaca(m), dps: Math.round(l.dps), vida: vida(m), intervalo: intervalo(m), pesos: pesos(m),
      golpes: golpes.map((g, i) => ({ nome: g.nome, tipo: DO_JOGO[g.tipo], fisico: g.fisico, parte: Math.round(l.veio[i] * 100) })), fusao: fusao(m, eu.todos), ouro: eu.ouro, doces: eu.doces,
    };
  }

  // Pra aba Tipos: os golpes de quem está em campo e quanto ele bate em cada selvagem da caçada, pela regra da caçada.
  const camposLidos = new Map();
  async function campo(id) {
    if (!account(id) || !logado(id)) return null;
    const antes = camposLidos.get(id);
    if (antes && Date.now() - antes.em < 15000) return antes.r;
    const r = await pagina(id, { op: 'campo' }, 20000), m = r.ok ? r.campo : null;
    const v = m && D.especies[m.sp] && ESPECIES.has(m.sp) && m.golpes ? m : null;
    camposLidos.set(id, { em: Date.now(), r: v });
    return v;
  }
  async function golpesEmCampo(id, selvagens) {
    const m = await campo(id);
    if (!m) return { ok: false };
    const golpes = golpesDe(m), l = luta(m, [], golpes);
    return {
      ok: true, sp: m.sp, golpes: golpes.map((g, i) => ({ nome: g.nome, tipo: DO_JOGO[g.tipo], parte: Math.round(l.veio[i] * 100) })),
      contra: Object.fromEntries((selvagens || []).filter((s) => Array.isArray(s.tipos) && s.tipos.length).map((s) => { const g = golpeForte(m, golpes, s.tipos); return [s.tipos.join(), { golpe: g.nome, tipo: g.tipo, vezes: g.vezes, ganho: Math.round((g.dps / l.dps) * 100) / 100 }]; })),
    };
  }
  const nomeDaSkin = (skin) => { const e = ESPECIES.get(spDaSkin(skin)), t = Object.keys(TEMPORADAS).find((x) => String(skin).endsWith(`-${x}`)); return `${e ? e.nome : 'pokémon'}${t ? ` de ${TEMPORADAS[t]}` : ' com skin'}`; };
  const esquecer = (id) => lidas.delete(id);
  return { atualizar, mudancas: () => mudou, idadeDaLista, mudouJogo, esquecer, tela, uma, formacao, rotacao, podeMontar, pokemon, umPokemon, golpesEmCampo, campo, nomeDaSkin };
}

module.exports = { criarCaca, usarDados, D, ESPECIES, DO_JOGO, tierDe, forca, vida, intervalo, golpesDe, dano, luta, dps, naCacada, cheio, notaCaca, pesos, fusao, fatorXp, riscoDe, temporadaAgora, emPortugues };
