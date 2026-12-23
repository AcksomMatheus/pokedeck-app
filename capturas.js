// PokeDeck — histórico de capturas.
// Cada captura das suas contas vira uma linha em userData/capturas/<ano-mês>.jsonl (só acrescenta no fim, então gravar
// é barato mesmo com milhares por dia). Os arquivos só são lidos quando a aba Capturas está aberta, e saem da memória
// 3 min depois. Passados 90 dias, ficam só as raras (shiny, Tier S e A).
// Linha: { t: quando, c: conta, n: nome (só de conta já removida), sp: espécie, lv, iv: [hp, atk, def, spa, spd, spe], tr: tier, sh: 1 se shiny, lo: local,
//   bo: bola, ch: chance de captura (0 a 1), tb: desempate da nota } (os três últimos só a partir da 0.9.6)
const fs = require('fs');
const path = require('path');
const { tbOk } = require('./nota');

const DIAS_COMUNS = 90, POR_PAGINA = 100, SOLTAR_MS = 3 * 60 * 1000;
const TIERS = ['D', 'C', 'B', 'A', 'S'], BOLAS = ['free', 'poke', 'great', 'ultra', 'master'];
const ARQUIVO = /^\d{4}-\d{2}\.jsonl$/;
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const mesDe = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const somaIv = (iv) => (Array.isArray(iv) ? iv.reduce((s, x) => s + x, 0) : null);
const rara = (x) => !!x.sh || x.tr === 'S' || x.tr === 'A';

function criarCapturas({ pasta, nomeDaEspecie, account, anotarErro }) {
  let fila = [], timer = null, soltar = null;
  const cache = new Map(); // arquivo -> linhas lidas (só enquanto a aba está em uso)
  const arquivos = () => { try { return fs.readdirSync(pasta).filter((f) => ARQUIVO.test(f)).sort(); } catch { return []; } };

  function salvar() {
    clearTimeout(timer); timer = null;
    if (!fila.length) return;
    const porMes = new Map();
    for (const x of fila) { const f = `${mesDe(x.t)}.jsonl`; if (!porMes.has(f)) porMes.set(f, []); porMes.get(f).push(x); }
    const falhou = [];
    for (const [f, linhas] of porMes) {
      try {
        fs.mkdirSync(pasta, { recursive: true });
        // O \n na frente separa de uma linha que tenha ficado pela metade (PC desligado no meio da gravação).
        fs.appendFileSync(path.join(pasta, f), '\n' + linhas.map((x) => JSON.stringify(x)).join('\n'));
        if (cache.has(f)) cache.get(f).push(...linhas);
      } catch (e) { falhou.push(...linhas); anotarErro(`capturas/${f}`, e); }
    }
    fila = falhou.slice(-5000); // disco cheio ou arquivo preso: tenta de novo junto com a próxima captura
  }

  // Valida o que veio da página e guarda. Devolve a linha, ou null se não serve.
  function guardar(id, s) {
    const sp = String((s && s.sp) || '').slice(0, 40);
    if (!account(id) || !sp) return null;
    const x = { t: Date.now(), c: id, sp };
    if (Number.isInteger(s.nivel) && s.nivel > 0) x.lv = s.nivel;
    if (Array.isArray(s.iv) && s.iv.length === 6 && s.iv.every((v) => Number.isInteger(v) && v >= 0 && v <= 31)) x.iv = [...s.iv];
    if (TIERS.includes(s.tier)) x.tr = s.tier;
    if (s.shiny === true) x.sh = 1;
    if (s.local) x.lo = String(s.local).slice(0, 80);
    if (BOLAS.includes(s.bola)) x.bo = s.bola;
    if (s.chance > 0 && s.chance <= 1) x.ch = Math.round(s.chance * 1e4) / 1e4;
    if (tbOk(s.tb)) x.tb = s.tb;
    fila.push(x);
    if (!timer) timer = setTimeout(salvar, 2000);
    return x;
  }

  function lerLinhas(txt) {
    const out = [];
    for (const l of txt.split('\n')) {
      if (!l) continue;
      try { const x = JSON.parse(l); if (x && x.t > 0 && x.sp) out.push(x); } catch {} // linha cortada: pula
    }
    return out;
  }
  async function todas(desde = 0) {
    salvar();
    clearTimeout(soltar); soltar = setTimeout(() => cache.clear(), SOLTAR_MS);
    const mesMin = desde ? `${mesDe(desde)}.jsonl` : '';
    const listas = [];
    for (const f of arquivos()) {
      if (f < mesMin) continue;
      if (!cache.has(f)) {
        const alvo = path.join(pasta, f);
        let buf, tam;
        try { buf = await fs.promises.readFile(alvo); tam = fs.statSync(alvo).size; } catch (e) { anotarErro(`capturas/${f}`, e); continue; }
        const linhas = lerLinhas(buf.toString('utf8'));
        // Entrou captura nova enquanto lia? Então não guarda: a próxima busca lê o arquivo de novo.
        if (tam !== buf.length) { listas.push(linhas); continue; }
        if (!cache.has(f)) cache.set(f, linhas);
      }
      listas.push(cache.get(f));
    }
    return listas.flat();
  }

  const nomeConta = (x) => { const a = account(x.c); return a ? a.name : x.n || 'Conta removida'; };
  async function buscar(q = {}) {
    const desde = q.dias > 0 ? new Date(new Date().setHours(0, 0, 0, 0) - (q.dias - 1) * 86400000).getTime() : 0;
    const base = (await todas(desde)).filter((x) => x.t >= desde && (!q.conta || x.c === q.conta));
    const locais = [...new Set(base.map((x) => x.lo).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const txt = norm(q.busca).trim(), min = TIERS.indexOf(q.tier);
    const nomes = new Map();
    const acha = (sp) => { if (!nomes.has(sp)) nomes.set(sp, norm(`${nomeDaEspecie(sp)} ${sp}`).includes(txt)); return nomes.get(sp); };
    const r = base.filter((x) => (!txt || acha(x.sp)) && (min < 0 || TIERS.indexOf(x.tr) >= min) && (!q.shiny || x.sh) && (!q.local || x.lo === q.local));
    const valor = { quando: (x) => x.t, nivel: (x) => x.lv ?? -1, iv: (x) => somaIv(x.iv) ?? -1, tier: (x) => TIERS.indexOf(x.tr), pokemon: (x) => nomeDaEspecie(x.sp), local: (x) => x.lo || '', conta: nomeConta }[q.col] || ((x) => x.t);
    const dir = q.dir === 1 ? 1 : -1;
    const chaves = new Map(r.map((x) => [x, valor(x)]));
    r.sort((a, b) => { const x = chaves.get(a), y = chaves.get(b); return (typeof x === 'number' ? x - y : x.localeCompare(y, 'pt-BR')) * dir || b.t - a.t; });
    const tiers = { S: 0, A: 0, B: 0, C: 0, D: 0 };
    const especies = new Map();
    let shinys = 0, melhor = null;
    for (const x of r) {
      if (x.tr in tiers) tiers[x.tr]++;
      if (x.sh) shinys++;
      especies.set(x.sp, (especies.get(x.sp) || 0) + 1);
      const s = somaIv(x.iv);
      if (s !== null && (!melhor || s > melhor.iv)) melhor = { nome: nomeDaEspecie(x.sp), iv: s };
    }
    const top = [...especies.entries()].sort((a, b) => b[1] - a[1])[0];
    const paginas = Math.max(1, Math.ceil(r.length / POR_PAGINA)), pagina = Math.min(paginas - 1, Math.max(0, q.pagina | 0));
    return {
      total: r.length, geral: base.length, paginas, pagina, locais, tiers, shinys, melhor, especies: especies.size,
      maisPego: top ? { nome: nomeDaEspecie(top[0]), n: top[1] } : null,
      linhas: r.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA).map((x) => ({ t: x.t, sp: x.sp, nome: nomeDaEspecie(x.sp), nivel: x.lv ?? null, iv: x.iv || null, soma: somaIv(x.iv), tier: x.tr || '', shiny: !!x.sh, local: x.lo || '', conta: nomeConta(x), c: x.c })),
    };
  }
  // Uma captura, com o lugar dela entre as da mesma espécie que a conta já fez e a melhor delas.
  async function ficha(q = {}) {
    const irmas = (await todas()).filter((x) => x.c === q.c && x.sp === q.sp), x = irmas.find((y) => y.t === q.t);
    if (!x) return null;
    const valor = (y) => (y.iv ? somaIv(y.iv) + (y.tb ?? 32768) / 65536 : -1);
    const com = irmas.filter((y) => y.iv), melhor = com.reduce((m, y) => (!m || valor(y) > valor(m) ? y : m), null);
    return { x, lugar: x.iv ? 1 + com.filter((y) => valor(y) > valor(x)).length : null, de: com.length, melhorIv: melhor && valor(melhor) > valor(x) ? melhor.iv : null };
  }
  async function contar(serve, desde) { return (await listar(serve, desde)).length; }
  async function listar(serve, desde) { return (await todas(desde)).filter((x) => x.t >= desde && serve(x)); }

  // Troca o arquivo por outro com as linhas mudadas (por um .tmp, pra não corromper). Devolve false se não deu.
  function reescrever(f, muda) {
    const alvo = path.join(pasta, f);
    try {
      const antes = lerLinhas(fs.readFileSync(alvo, 'utf8')), depois = antes.map(muda).filter(Boolean);
      if (depois.length === antes.length && depois.every((x, i) => x === antes[i])) return true;
      cache.delete(f);
      if (!depois.length) { fs.unlinkSync(alvo); return true; }
      fs.writeFileSync(alvo + '.tmp', depois.map((x) => JSON.stringify(x)).join('\n'));
      fs.renameSync(alvo + '.tmp', alvo);
      return true;
    } catch (e) { anotarErro(`capturas/${f}`, e); return false; }
  }
  // Só os meses que já passaram inteiros do prazo: o mês do limite espera o próximo.
  function podar() {
    const limite = `${mesDe(Date.now() - DIAS_COMUNS * 86400000)}.jsonl`;
    for (const f of arquivos()) if (f < limite) reescrever(f, (x) => (rara(x) ? x : null));
  }
  // O id da conta (a1, a2...) é usado de novo pela próxima conta: as capturas da que saiu ficam com o nome dela.
  function contaSaiu(id, nome) {
    salvar();
    const novo = `x${Date.now()}`;
    for (const f of arquivos()) reescrever(f, (x) => (x.c === id ? { ...x, c: novo, n: nome } : x));
  }
  // ---------- Zerar a lista ----------
  // q: { conta: id ou '' (todas, até as que já saíram), saiu: nome de uma conta que já saiu, manterRaras }
  const escolhidas = (q) => (x) => (q.saiu ? !account(x.c) && nomeConta(x) === q.saiu : !q.conta || x.c === q.conta) && !(q.manterRaras && rara(x));
  async function quantas(q = {}) {
    const l = (await todas()).filter(escolhidas({ conta: q.conta }));
    return { total: l.length, raras: l.filter(rara).length };
  }
  // Apaga de vez. Devolve quantas saíram, ou null se algum arquivo não deixou.
  async function apagar(q = {}) {
    salvar();
    const sai = escolhidas(q);
    let n = 0, ok = true;
    fila = fila.filter((x) => !sai(x)); // só sobra algo aqui se a gravação falhou
    for (const f of arquivos()) {
      let k = 0;
      if (reescrever(f, (x) => (sai(x) ? (k++, null) : x))) n += k; else ok = false;
    }
    return ok ? n : null;
  }
  // nome -> capturas guardadas de contas que não estão mais no app.
  async function deQuemSaiu() {
    const r = new Map();
    for (const x of await todas()) if (!account(x.c)) r.set(nomeConta(x), (r.get(nomeConta(x)) || 0) + 1);
    return r;
  }
  return { guardar, salvar, buscar, ficha, contar, listar, podar, contaSaiu, quantas, apagar, deQuemSaiu };
}
module.exports = { criarCapturas, TIERS };
