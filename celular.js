// 📱 Painel no celular: um servidor web pequeno dentro do PokeDeck, com uma página que vira app no iPhone ou no Android.
// Mostra as contas, as caçadas e as capturas, manda avisos e troca de caçada quando você confirma no celular. Começa desligado.
// Só responde a quem está na rede de casa. Com `soEmCasa`, recusa também o que chega repassado por outro servidor. Sem isso,
// um servidor da casa com https pode repassar pra esta porta com X-Forwarded-For: a senha nunca passa aberta pela internet.
// Sem `webpush` não há avisos: o iPhone só aceita aviso de página https.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const rede = require('./rede');

const PORTA = 8420, PASTA = path.join(__dirname, 'celular');
const MINUTO = 60000, UM_ANO = 365 * 86400;
const ERROS_POR_APARELHO = 5, ESPERA_APARELHO = 15 * MINUTO;
// Somando todos os endereços: 20 erros seguidos fecham a entrada por 1 hora, e cada 5 erros depois disso dobram a espera
// (até 24 h). É o que protege uma senha curta. Quem já entrou continua usando.
const ERROS_GERAL = 20, ESPERA_GERAL = 60 * MINUTO, ESPERA_MAXIMA = 24 * 60 * MINUTO;
const MAX_APARELHOS = 10;
const EMPURRA = /^(web\.push\.apple\.com|[\w-]+\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.notify\.windows\.com)$/;
const ESTATICOS = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/ficha.js': ['ficha.js', 'text/javascript; charset=utf-8'],
  '/ficha.css': ['ficha.css', 'text/css; charset=utf-8'],
  '/time.js': ['time.js', 'text/javascript; charset=utf-8'],
  '/time.css': ['time.css', 'text/css; charset=utf-8'],
  '/bolas.js': ['bolas.js', 'text/javascript; charset=utf-8'],
  '/bolas.css': ['bolas.css', 'text/css; charset=utf-8'],
  '/extras.js': ['extras.js', 'text/javascript; charset=utf-8'],
  '/extras.css': ['extras.css', 'text/css; charset=utf-8'],
  '/bestiario.js': ['bestiario.js', 'text/javascript; charset=utf-8'],
  '/bestiario.css': ['bestiario.css', 'text/css; charset=utf-8'],
  '/sorte.js': ['sorte.js', 'text/javascript; charset=utf-8'],
  '/sorte.css': ['sorte.css', 'text/css; charset=utf-8'],
  '/caca.js': ['caca.js', 'text/javascript; charset=utf-8'],
  '/cacadas.js': ['cacadas.js', 'text/javascript; charset=utf-8'],
  '/caca.css': ['caca.css', 'text/css; charset=utf-8'],
  '/venda.js': ['venda.js', 'text/javascript; charset=utf-8'],
  '/venda.css': ['venda.css', 'text/css; charset=utf-8'],
  '/regras.js': ['regras.js', 'text/javascript; charset=utf-8'],
  '/regras.css': ['regras.css', 'text/css; charset=utf-8'],
  '/cacada.js': ['cacada.js', 'text/javascript; charset=utf-8'],
  '/app.webmanifest': ['app.webmanifest', 'application/manifest+json'],
  '/icone.png': [path.join('..', 'build', 'icon.png'), 'image/png'],
  '/sw.js': ['sw.js', 'text/javascript; charset=utf-8'],
};
const CABECALHOS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; img-src 'self' https: data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store',
};

// O que o celular pode pedir sobre prêmios, PC do jogo, Árvore e ginásios, e o que cada ação precisa trazer.
const EXTRAS_LER = ['resumo', 'caixa', 'arvore', 'ginasios', 'dicas'], MAX_ENVIO = 3000;
function extraOk(c) {
  if (c.op === 'pegar') return ['presente', 'nivel', 'baus', 'carta'].includes(c.qual) && (c.id === undefined || Number.isSafeInteger(c.id)) ? { op: c.op, qual: c.qual, id: c.id } : null;
  if (c.op === 'enviar') return Array.isArray(c.uids) && c.uids.length > 0 && c.uids.length <= MAX_ENVIO && c.uids.every(Number.isSafeInteger) ? { op: c.op, uids: c.uids } : null;
  if (c.op === 'ponto') return /^\w{1,20}$/.test(c.no) && Number.isSafeInteger(c.tem) && c.tem >= 0 ? { op: c.op, no: c.no, tem: c.tem } : null;
  return null;
}

// Venda automática e evolução: o que pode ser lido, o que muda a conta e o que cada pedido precisa trazer.
const especieOk = (x) => typeof x === 'string' && /^[a-z0-9_]{1,40}$/.test(x), TIER_VENDA = ['off', 'D', 'C', 'B', 'A'];
function regraVendaOk(r) {
  const nomes = (l) => Array.isArray(l) && l.length <= 200 && l.every(especieOk);
  if (!r || typeof r !== 'object' || !TIER_VENDA.includes(r.tudo) || !TIER_VENDA.includes(r.pc) || !nomes(r.nao) || !Array.isArray(r.fica) || r.fica.length > 3 || !r.fica.every((x) => ['best', 'team', 'fuse'].includes(x)) || !r.sp || typeof r.sp !== 'object' || Array.isArray(r.sp)) return null;
  const sp = Object.entries(r.sp);
  return nomes(sp.map(([k]) => k)) && sp.every(([, t]) => t !== 'off' && TIER_VENDA.includes(t)) ? { tudo: r.tudo, pc: r.pc, nao: r.nao, fica: r.fica, sp: Object.fromEntries(sp) } : null;
}
function vendaLer(c) {
  if (c.op === 'venda' || c.op === 'evoluir') return { op: c.op };
  if (c.op === 'prever') { const regra = regraVendaOk(c.regra); return regra && { op: c.op, regra }; }
  if (c.op === 'detalhe') return Number.isSafeInteger(c.uid) && especieOk(c.para) ? { op: c.op, uid: c.uid, para: c.para } : null;
  return null;
}
function vendaFazer(c) {
  const antes = c.op === 'evoluir' ? null : regraVendaOk(c.antes), regra = c.op === 'salvar' && regraVendaOk(c.regra);
  if (c.op === 'salvar') return antes && regra ? { op: c.op, fazer: true, regra, antes } : null;
  if (c.op === 'vender') return antes && Number.isSafeInteger(c.n) && c.n > 0 ? { op: c.op, fazer: true, antes, n: c.n } : null;
  if (c.op === 'evoluir') return Number.isSafeInteger(c.uid) && especieOk(c.de) && especieOk(c.para) ? { op: c.op, fazer: true, uid: c.uid, de: c.de, para: c.para } : null;
  return null;
}
// As regras de quem entra em campo e dos golpes. Aqui só o formato; o que vale em cada condição, quem confere é o game/regras.js.
const listaDe = (l, max, ok) => Array.isArray(l) && l.length <= max && l.every((x) => x && typeof x === 'object' && !Array.isArray(x) && (x.off === undefined || typeof x.off === 'boolean') && (x.se === undefined || Array.isArray(x.se)) && ok(x));
const textos = (l) => l === undefined || (Array.isArray(l) && l.every((x) => typeof x === 'string'));
const cartoesOk = (l) => listaDe(l, 12, (x) => Number.isSafeInteger(x.uid) && textos(x.tipos) && textos(x.perto)), golpesOk = (l) => listaDe(l, 16, (x) => typeof x.id === 'string');
function regraOk(c) {
  if (c.op === 'salvar-campo') return cartoesOk(c.cartoes) && c.cartoes.length > 0 && cartoesOk(c.antes) ? { op: c.op, cartoes: c.cartoes, antes: c.antes } : null;
  if (c.op === 'salvar-golpes') return Number.isSafeInteger(c.uid) && golpesOk(c.regras) && c.antes && typeof c.antes.proprias === 'boolean' && golpesOk(c.antes.regras) ? { op: c.op, uid: c.uid, regras: c.regras, antes: { proprias: c.antes.proprias, regras: c.antes.regras } } : null;
  return null;
}

const novoToken = () => crypto.randomBytes(32).toString('hex');
const portaOk = (p) => Number.isInteger(p) && p >= 1024 && p <= 65535;
// A senha fica só como scrypt (não dá pra ler no arquivo de ajustes).
const misturar = (senha, sal) => new Promise((ok, nao) => crypto.scrypt(String(senha).normalize('NFKC'), Buffer.from(sal, 'hex'), 32, (e, k) => (e ? nao(e) : ok(k.toString('hex')))));
function arrumar(c) {
  const x = c && typeof c === 'object' ? c : {}, hex = (v, n) => typeof v === 'string' && v.length === n && /^[0-9a-f]+$/.test(v);
  const temSenha = hex(x.sal, 32) && hex(x.senha, 64);
  return {
    ativo: !!x.ativo, porta: portaOk(x.porta) ? x.porta : PORTA, trocar: x.trocar !== false,
    resumo: Number.isInteger(x.resumo) && x.resumo >= -1 && x.resumo <= 23 ? x.resumo : 22, resumoDia: String(x.resumoDia || '').slice(0, 10), // a hora do aviso com o resumo do dia (-1: sem aviso) e o último dia avisado
    liberada: portaOk(x.liberada) ? x.liberada : 0, // a porta que o botão "Liberar no Windows" já liberou
    sal: temSenha ? x.sal : null, senha: temSenha ? x.senha : null, token: temSenha && hex(x.token, 64) ? x.token : novoToken(),
  };
}
// As regras das pokébolas chegam como { bola, on, ou: [[condição]] }. O que vale em cada condição, quem confere é o gancho no jogo.
const bolasOk = (l) => Array.isArray(l) && l.length > 0 && l.length <= 12 && l.every((b) => b && typeof b.bola === 'string' && typeof b.on === 'boolean' && Array.isArray(b.ou) && b.ou.every(Array.isArray));
// Rede de casa: a própria máquina, a rede local e VPN caseira (Tailscale).
const semV6 = (ip) => String(ip || '').replace(/^::ffff:/, '');
const daCasa = (ip) => /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip) || ip === '::1';
const resumo = (s) => crypto.createHash('sha256').update(String(s)).digest();
const igual = (a, b) => crypto.timingSafeEqual(resumo(a), resumo(b));

// Vale trocar de caçada? Compara o XP/h de agora com os recordes da mesma conta nos outros locais (média de 1 hora).
// Recorde de antes da 0.56 não entra: o XP das caçadas mudou nela.
// Até 10% de diferença é empate: o XP/h balança isso sozinho.
function conselho({ logado, local, xph, medido, chave, recordes }) {
  if (!logado || !local) return { tipo: 'fora' };
  const outros = Object.entries(recordes).filter(([k, r]) => k !== chave && !r.antigo).map(([, r]) => r).sort((a, b) => b.xph - a.xph);
  const melhor = outros[0];
  if (!melhor) return { tipo: 'sembase' };
  if (!medido || !(xph > 0)) return { tipo: 'medindo' };
  const alvo = { local: melhor.local, xph: melhor.xph, pokemon: melhor.pokemon, nivel: melhor.nivel, shiny: !!melhor.shiny };
  const pct = Math.round((melhor.xph / xph - 1) * 100);
  return { tipo: pct > 10 ? 'trocar' : 'ficar', pct, alvo };
}

// d: { config(), saveConfig(), mudou(), soEmCasa, anotarErro(n, e), readJson, writeJson, notify(t, b), painel(), bonequinho(conta), resumo(dia), cacadas(), capturas(q), quantas(conta), zerar(q), rotas(conta, mapa), trocar(conta, mapa, local), time(conta), principal(conta, uid), mudarTime(conta, uids, antes), bolas(conta), mudarBolas(conta, bolas, antes), extras(conta, pedido), nota(iv, tb), webpush() (opcional) }
function criarCelular(d) {
  let servidor = null, estado = 'desligado', erro = null;
  const cfg = () => d.config().celular;
  const comAvisos = !!d.webpush;
  let abriu = 0, entrou = 0; // quando um aparelho de fora deste PC abriu a página e quando entrou com a senha
  // Quem pode falar com o painel.
  function permitido(req) {
    const ip = semV6(req.socket.remoteAddress);
    if (!daCasa(ip)) return false;
    return !d.soEmCasa || (!ip.startsWith('100.') && !['x-forwarded-for', 'x-real-ip', 'forwarded', 'via'].some((h) => req.headers[h]));
  }
  const outroAparelho = (req) => { const ip = semV6(req.socket.remoteAddress); return ip !== '::1' && !ip.startsWith('127.') && !rede.enderecos().includes(ip); };

  // ---------- Entrada ----------
  const falhas = new Map(); // endereço -> { n, ate }
  let geral = { n: 0, ate: 0, espera: ESPERA_GERAL }; // erros seguidos de todo mundo junto
  // Quem está pedindo. Atrás do servidor https da casa, o endereço de verdade é o último do X-Forwarded-For.
  function quem(req) {
    const direto = semV6(req.socket.remoteAddress), via = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
    return daCasa(direto) && via ? semV6(via) : direto;
  }
  function espera(ip) {
    const f = falhas.get(ip), agora = Date.now();
    if (f && agora > f.ate) falhas.delete(ip);
    const a = f && agora <= f.ate && f.n >= ERROS_POR_APARELHO ? f.ate - agora : 0;
    return Math.max(a, geral.ate - agora, 0);
  }
  function falhou(ip) {
    const agora = Date.now();
    if (falhas.size > 2000) for (const [k, f] of falhas) if (agora > f.ate) falhas.delete(k);
    if (falhas.size > 5000) falhas.clear();
    const f = falhas.get(ip) || { n: 0 };
    f.n++; f.ate = agora + ESPERA_APARELHO; falhas.set(ip, f);
    if (++geral.n < ERROS_GERAL) return;
    geral = { n: ERROS_GERAL - 5, ate: agora + geral.espera, espera: Math.min(ESPERA_MAXIMA, geral.espera * 2) };
    d.notify('📱 Muitas senhas erradas no painel do celular', 'A entrada ficou bloqueada por um tempo. Seus aparelhos que já entraram continuam funcionando.');
  }
  const liberar = () => { falhas.clear(); geral = { n: 0, ate: 0, espera: ESPERA_GERAL }; };
  let entrando = 0;
  async function entrar(req, res) {
    const ip = quem(req);
    let senha = '';
    try { senha = String((await lerCorpo(req)).senha || ''); } catch { return res.destroyed ? null : responder(res, 400, { erro: 'Pedido inválido.' }); }
    const ms = espera(ip);
    if (ms) return responder(res, 429, { erro: `Muitas tentativas. Espere ${ms > 90 * MINUTO ? `${Math.ceil(ms / 60 / MINUTO)} horas` : `${Math.ceil(ms / MINUTO)} min`}.` });
    // Uma tentativa por vez: várias juntas passariam pela conta de erros antes de ela subir.
    if (entrando || !cfg().senha) return responder(res, 429, { erro: 'Tente de novo em alguns segundos.' });
    entrando = 1;
    try {
      if (!igual(await misturar(senha.trim(), cfg().sal), cfg().senha)) { falhou(ip); return responder(res, 401, { erro: 'Senha errada.' }); }
    } finally { entrando = 0; }
    liberar();
    if (!entrou && outroAparelho(req)) { entrou = Date.now(); d.mudou(); }
    return responder(res, 200, { ok: true }, undefined, guardarCookie(req, cfg().token, UM_ANO));
  }

  // ---------- Avisos (Web Push) ----------
  // celular-avisos.json: { chaves: { publicKey, privateKey }, aparelhos: [inscrição do navegador] }. A mensagem vai cifrada:
  // a Apple ou o Google só entregam, sem conseguir ler.
  let avisos = null;
  function lerAvisos() {
    if (avisos) return avisos;
    avisos = d.readJson('celular-avisos.json', { chaves: null, aparelhos: [] });
    if (!Array.isArray(avisos.aparelhos)) avisos.aparelhos = [];
    if (!avisos.chaves || !avisos.chaves.privateKey) { avisos = { chaves: d.webpush().generateVAPIDKeys(), aparelhos: [] }; salvarAvisos(); }
    return avisos;
  }
  const salvarAvisos = () => d.writeJson('celular-avisos.json', avisos);
  function inscricaoOk(i) {
    try {
      const u = new URL(i.endpoint), k = i.keys;
      return u.protocol === 'https:' && !u.port && EMPURRA.test(u.hostname) && i.endpoint.length < 1000 && [k.p256dh, k.auth].every((x) => typeof x === 'string' && /^[\w-]{16,120}=*$/.test(x));
    } catch { return false; }
  }
  function inscrever(i) {
    if (!inscricaoOk(i)) return false;
    const a = lerAvisos();
    a.aparelhos = a.aparelhos.filter((x) => x.endpoint !== i.endpoint).concat({ endpoint: i.endpoint, keys: { p256dh: i.keys.p256dh, auth: i.keys.auth } }).slice(-MAX_APARELHOS);
    salvarAvisos(); d.mudou();
    return true;
  }
  function desinscrever(endpoint) {
    const a = lerAvisos(), n = a.aparelhos.length;
    a.aparelhos = endpoint ? a.aparelhos.filter((x) => x.endpoint !== endpoint) : [];
    if (a.aparelhos.length !== n) { salvarAvisos(); d.mudou(); }
  }
  // assunto: um aviso novo do mesmo assunto ocupa o lugar do anterior na tela do celular.
  async function avisar(titulo, corpo, assunto = '', so = null) {
    if (!comAvisos || !cfg().ativo || !cfg().senha) return 0;
    const a = lerAvisos(), alvos = so ? a.aparelhos.filter((x) => x.endpoint === so) : [...a.aparelhos];
    const texto = JSON.stringify({ titulo: String(titulo).slice(0, 120), corpo: String(corpo || '').slice(0, 300), assunto });
    const r = await Promise.all(alvos.map(async (i) => {
      try {
        await d.webpush().sendNotification(i, texto, { TTL: 3600, urgency: 'high', timeout: 15000, vapidDetails: { subject: 'https://example.com/pokedeck', publicKey: a.chaves.publicKey, privateKey: a.chaves.privateKey } });
        return 1;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) desinscrever(i.endpoint); // tirou o app ou desligou os avisos no celular
        else d.anotarErro('aviso no celular', new Error(`${e.statusCode || e.code || ''} ${e.body || e.message}`.slice(0, 200)));
        return 0;
      }
    }));
    return r.reduce((s, x) => s + x, 0);
  }

  // Uma vez por dia, na hora escolhida no celular: o que as contas fizeram hoje.
  const curto = (n) => { const f = (v, c) => v.toLocaleString('pt-BR', { maximumFractionDigits: c }); return n >= 999950 ? `${f(n / 1e6, 1)} mi` : n >= 1000 ? `${f(n / 1000, 0)} mil` : f(n, 0); };
  async function verResumo(agora = new Date()) {
    const c = cfg();
    if (!comAvisos || !c.ativo || !c.senha || c.resumo < 0 || agora.getHours() < c.resumo || !lerAvisos().aparelhos.length) return 0;
    const r = await d.resumo('');
    if (c.resumoDia === r.dia) return 0;
    c.resumoDia = r.dia; d.saveConfig();
    const t = r.total, varios = (n, um, mais) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : mais}`;
    if (!t.ms && !t.capturas) return 0; // dia sem jogo não tem o que contar
    const partes = [varios(t.capturas, 'captura', 'capturas'), t.shinys ? `✦ ${varios(t.shinys, 'shiny', 'shinys')}` : '', t.niveis ? varios(t.niveis, 'nível', 'níveis') : '', t.quedas ? varios(t.quedas, 'queda', 'quedas') : ''].filter(Boolean);
    const contas = r.contas.filter((x) => x.xp || x.capturas).sort((a, b) => b.xp - a.xp).map((x) => `${x.nome}: ${curto(x.xp)}`);
    return avisar(`Hoje: ${curto(t.xp)} de XP`, `${partes.join(' · ')}${contas.length > 1 ? `\n${contas.join(' · ')}` : ''}`, 'resumo');
  }

  const cookie = (req) => { const m = /(?:^|;\s*)pokedeck=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie || ''); return m ? m[1] : ''; };
  const dentro = (req) => { const c = cookie(req); return !!c && igual(c, cfg().token); };

  function responder(res, status, corpo, tipo = 'application/json; charset=utf-8', mais = {}) {
    res.writeHead(status, { ...CABECALHOS, 'Content-Type': tipo, ...mais });
    res.end(Buffer.isBuffer(corpo) ? corpo : typeof corpo === 'string' ? corpo : JSON.stringify(corpo));
  }
  function lerCorpo(req, limite = 3000) {
    return new Promise((ok, nao) => {
      let t = '';
      req.on('data', (p) => { t += p; if (t.length > limite) { nao(new Error('grande')); req.destroy(); } });
      req.on('end', () => { try { ok(JSON.parse(t)); } catch (e) { nao(e); } });
      req.on('error', nao);
    });
  }
  const guardarCookie = (req, valor, idade) => ({ 'Set-Cookie': `pokedeck=${valor}; Path=/; Max-Age=${idade}; HttpOnly; SameSite=Strict${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}` });

  async function atender(req, res) {
    const url = new URL(req.url, 'http://x'), rota = url.pathname;
    if (!permitido(req)) return responder(res, 403, { erro: d.soEmCasa ? 'O painel só abre no Wi-Fi de casa.' : 'De fora de casa, use o endereço https.' });
    if (!comAvisos && rota.startsWith('/api/avisos')) return responder(res, 404, { erro: 'Não existe.' });
    if (req.method === 'POST') {
      // Outro site não consegue mandar este cabeçalho em seu nome.
      if (req.headers['content-type'] !== 'application/json') return responder(res, 415, { erro: 'Pedido inválido.' });
      if (rota === '/api/entrar') return entrar(req, res);
      if (!dentro(req)) return responder(res, 401, { erro: 'Entre com a senha.' });
      let c;
      try { c = await lerCorpo(req, rota === '/api/bolas/mudar' || rota === '/api/extras/fazer' || rota.startsWith('/api/venda') || rota === '/api/regras/fazer' ? 40000 : undefined); } catch { return res.destroyed ? null : responder(res, 400, { erro: 'Pedido inválido.' }); }
      if (!c || typeof c !== 'object') return responder(res, 400, { erro: 'Pedido inválido.' });
      if (rota === '/api/trocar') {
        if (!cfg().trocar) return responder(res, 403, { erro: 'A troca pelo celular está desligada em Ajustes, no PC.' });
        return responder(res, 200, await d.trocar(String(c.conta || '').slice(0, 20), String(c.mapa || '').slice(0, 80), String(c.local || '').slice(0, 80)));
      }
      if (rota === '/api/rotas') return cfg().trocar ? responder(res, 200, await d.rotas(String(c.conta || '').slice(0, 20), String(c.mapa || '').slice(0, 80))) : responder(res, 403, { erro: 'A troca pelo celular está desligada em Ajustes, no PC.' });
      if (rota === '/api/time') return responder(res, 200, { ...(await d.time(String(c.conta || '').slice(0, 20))), pode: cfg().trocar });
      if (rota === '/api/time/principal' || rota === '/api/time/mudar') {
        if (!cfg().trocar) return responder(res, 403, { erro: 'A troca pelo celular está desligada em Ajustes, no PC.' });
        const id = String(c.conta || '').slice(0, 20), uids = (l) => Array.isArray(l) && l.length <= 6 && l.every(Number.isSafeInteger);
        if (rota === '/api/time/principal') return Number.isSafeInteger(c.uid) ? responder(res, 200, await d.principal(id, c.uid)) : responder(res, 400, { erro: 'Pedido inválido.' });
        return uids(c.uids) && uids(c.antes) ? responder(res, 200, await d.mudarTime(id, c.uids, c.antes)) : responder(res, 400, { erro: 'Pedido inválido.' });
      }
      if (rota === '/api/bolas') return responder(res, 200, { ...(await d.bolas(String(c.conta || '').slice(0, 20))), pode: cfg().trocar });
      if (rota === '/api/bolas/mudar') {
        if (!cfg().trocar) return responder(res, 403, { erro: 'A troca pelo celular está desligada em Ajustes, no PC.' });
        return bolasOk(c.bolas) && bolasOk(c.antes) ? responder(res, 200, await d.mudarBolas(String(c.conta || '').slice(0, 20), c.bolas, c.antes)) : responder(res, 400, { erro: 'Pedido inválido.' });
      }
      if (rota === '/api/extras') return EXTRAS_LER.includes(c.op) ? responder(res, 200, { ...(await d.extras(String(c.conta || '').slice(0, 20), { op: c.op })), pode: cfg().trocar }) : responder(res, 400, { erro: 'Pedido inválido.' });
      if (rota === '/api/extras/fazer') {
        if (!cfg().trocar) return responder(res, 403, { erro: 'Mudar coisas pelo celular está desligado em Ajustes, no PC.' });
        const pedido = extraOk(c);
        return pedido ? responder(res, 200, await d.extras(String(c.conta || '').slice(0, 20), pedido)) : responder(res, 400, { erro: 'Pedido inválido.' });
      }
      // A tela Caçadas (planejador, lista, skins, IV e fusão): só leitura.
      if (rota === '/api/caca') return ['tela', 'uma', 'pokemon', 'um', 'formacao', 'rotacao'].includes(c.op) ? responder(res, 200, await d.caca({ op: c.op, conta: c.conta, id: c.id, u: c.u, novo: c.novo === true })) : responder(res, 400, { erro: 'Pedido inválido.' });
      if (rota === '/api/caca/montar') return cfg().trocar ? responder(res, 200, await d.caca({ op: 'montar', conta: c.conta, u: c.u, uids: c.uids, antes: c.antes })) : responder(res, 403, { erro: 'A troca pelo celular está desligada em Ajustes, no PC.' });
      // Bestiário: ler, criar meta (só no PokeDeck) e resgatar um nível, que gasta PokeGold e por isso obedece ao Ajuste.
      if (rota.startsWith('/api/bestiario')) {
        const id = String(c.conta || '').slice(0, 20), sp = /^[a-z0-9_]{1,40}$/.test(c.sp) ? c.sp : '', num = (n) => Number.isSafeInteger(n) && n >= 0;
        if (rota === '/api/bestiario') return responder(res, 200, { ...(await d.bestiario(id)), pode: cfg().trocar });
        if (rota === '/api/bestiario/meta') return c.depois || sp ? responder(res, 200, await d.bestiarioMeta(c.depois ? { depois: String(c.depois).slice(0, 30) } : { conta: id, sp })) : responder(res, 400, { erro: 'Pedido inválido.' });
        if (rota === '/api/bestiario/pegar') {
          if (!cfg().trocar) return responder(res, 403, { erro: 'Mudar coisas pelo celular está desligado em Ajustes, no PC.' });
          return sp && num(c.at) && num(c.preco) ? responder(res, 200, { ...(await d.bestiarioPegar(id, { sp, at: c.at, preco: c.preco })), pode: true }) : responder(res, 400, { erro: 'Pedido inválido.' });
        }
      }
      if (rota === '/api/venda' || rota === '/api/venda/fazer') {
        const fazer = rota === '/api/venda/fazer', pedido = fazer ? vendaFazer(c) : vendaLer(c);
        if (fazer && !cfg().trocar) return responder(res, 403, { erro: 'Mudar coisas pelo celular está desligado em Ajustes, no PC.' });
        return pedido ? responder(res, 200, { ...(await d.venda(String(c.conta || '').slice(0, 20), pedido)), ...(fazer ? {} : { pode: cfg().trocar }) }) : responder(res, 400, { erro: 'Pedido inválido.' });
      }
      if (rota === '/api/regras') return ['campo', 'golpes'].includes(c.op) && (c.uid === undefined || Number.isSafeInteger(c.uid)) ? responder(res, 200, { ...(await d.regras(String(c.conta || '').slice(0, 20), { op: c.op, uid: c.uid })), pode: cfg().trocar }) : responder(res, 400, { erro: 'Pedido inválido.' });
      if (rota === '/api/regras/fazer') {
        if (!cfg().trocar) return responder(res, 403, { erro: 'Mudar coisas pelo celular está desligado em Ajustes, no PC.' });
        const pedido = regraOk(c);
        return pedido ? responder(res, 200, await d.regras(String(c.conta || '').slice(0, 20), pedido)) : responder(res, 400, { erro: 'Pedido inválido.' });
      }
      if (rota === '/api/nota') return responder(res, 200, { nota: d.nota(c.iv, c.tb) });
      if (rota === '/api/capturas/zerar') return responder(res, 200, await d.zerar({ conta: String(c.conta || '').slice(0, 20), manterRaras: !!c.manterRaras }));
      if (rota === '/api/avisos') {
        if (!inscrever(c)) return responder(res, 400, { erro: 'Este navegador não serve pra receber avisos.' });
        return responder(res, 200, { ok: true, enviado: c.quieto ? 1 : await avisar('📱 Avisos ligados', 'Shiny, raro e conta que caiu chegam aqui.', 'teste', c.endpoint) });
      }
      if (rota === '/api/ajustes') {
        if (!Number.isInteger(c.resumo) || c.resumo < -1 || c.resumo > 23) return responder(res, 400, { erro: 'Hora inválida.' });
        cfg().resumo = c.resumo; d.saveConfig();
        return responder(res, 200, { ok: true });
      }
      if (rota === '/api/avisos/desligar') { desinscrever(String(c.endpoint || '-')); return responder(res, 200, { ok: true }); }
      return responder(res, 404, { erro: 'Não existe.' });
    }
    if (req.method !== 'GET') return responder(res, 405, { erro: 'Não existe.' });
    if (Object.hasOwn(ESTATICOS, rota)) {
      const [arq, tipo] = ESTATICOS[rota];
      if (rota === '/' && !abriu && outroAparelho(req)) { abriu = Date.now(); d.mudou(); }
      return responder(res, 200, await fs.promises.readFile(path.join(PASTA, arq)), tipo);
    }
    if (!rota.startsWith('/api/')) return responder(res, 404, { erro: 'Não existe.' });
    if (!dentro(req)) return responder(res, 401, { erro: 'Entre com a senha.' });
    const p = url.searchParams, conta = String(p.get('conta') || '').slice(0, 20);
    if (rota === '/api/painel') return responder(res, 200, { ...(await d.painel()), trocar: cfg().trocar, avisos: comAvisos, termos: !!d.soEmCasa });
    if (rota === '/api/resumo') return responder(res, 200, { ...(await d.resumo(String(p.get('dia') || '').slice(0, 10))), aviso: comAvisos ? cfg().resumo : null });
    if (rota === '/api/bonequinho') return responder(res, 200, d.bonequinho(conta));
    if (rota === '/api/cacadas') return responder(res, 200, { trocar: cfg().trocar, contas: await d.cacadas() });
    if (rota === '/api/capturas') {
      return responder(res, 200, await d.capturas({ conta, dias: Math.max(0, Math.min(365, Number(p.get('dias')) | 0)), tier: String(p.get('tier') || '').slice(0, 1), shiny: p.get('shiny') === '1', busca: String(p.get('busca') || '').slice(0, 40), pagina: Number(p.get('pagina')) | 0 }));
    }
    if (rota === '/api/sorte') return responder(res, 200, d.sorte({ conta, dias: Math.max(0, Math.min(365, Number(p.get('dias')) | 0)) }));
    if (rota === '/api/ficha') { const f = await d.ficha({ t: p.get('t'), c: conta, sp: p.get('sp') }); return responder(res, f ? 200 : 404, f || { erro: 'Essa captura não está mais na lista.' }); }
    if (rota === '/api/capturas/quantas') return responder(res, 200, await d.quantas(conta));
    if (rota === '/api/avisos') return responder(res, 200, { chave: lerAvisos().chaves.publicKey });
    return responder(res, 404, { erro: 'Não existe.' });
  }

  function parar() {
    const s = servidor;
    servidor = null; estado = 'desligado'; erro = null;
    if (s) { s.close(); s.closeAllConnections(); }
  }
  function ligar() {
    const s = servidor = http.createServer((req, res) => {
      atender(req, res).catch((e) => { d.anotarErro('painel do celular', e); if (!res.headersSent && !res.destroyed) responder(res, 500, { erro: 'Deu erro no PC.' }); else res.destroy(); });
    });
    s.headersTimeout = 10000; s.requestTimeout = 15000; s.maxConnections = 100;
    estado = 'abrindo';
    s.on('error', (e) => {
      if (servidor !== s) return;
      servidor = null; estado = 'erro';
      erro = e.code === 'EADDRINUSE' ? `A porta ${cfg().porta} já está em uso por outro programa. Escolha outra.` : e.code === 'EACCES' ? `O Windows não deixou usar a porta ${cfg().porta}. Escolha outra.` : `Não consegui abrir a porta ${cfg().porta} (${e.code || e.message}).`;
      d.mudou();
    });
    s.listen(cfg().porta, '0.0.0.0', () => { if (servidor === s) { estado = 'ligado'; erro = null; d.mudou(); } });
  }
  function aplicar() { rede.acharSaida().then(d.mudou); parar(); if (cfg().ativo && cfg().senha) ligar(); }
  async function mudar(m) {
    const c = cfg(), antes = `${c.ativo}|${c.porta}|${!!c.senha}`;
    if ('ativo' in m) c.ativo = !!m.ativo;
    if ('porta' in m && portaOk(Number(m.porta))) c.porta = Number(m.porta);
    if ('trocar' in m) c.trocar = !!m.trocar;
    const nova = typeof m.senha === 'string' ? m.senha.trim() : '';
    if (nova.length >= 6 && nova.length <= 64) {
      const sal = crypto.randomBytes(16).toString('hex');
      Object.assign(c, { sal, senha: await misturar(nova, sal), token: novoToken() });
      liberar(); if (comAvisos) desinscrever();
    }
    d.saveConfig();
    if (`${c.ativo}|${c.porta}|${!!c.senha}` !== antes || (c.ativo && c.senha && !servidor)) aplicar();
    d.mudou();
  }
  async function liberarNoWindows() {
    const r = await rede.liberarNoWindows(cfg().porta);
    if (r === 'ok') { cfg().liberada = cfg().porta; d.saveConfig(); d.mudou(); }
    return r;
  }
  const qr = (ip) => (rede.enderecos().includes(ip) ? rede.qr(`http://${ip}:${cfg().porta}`) : null);
  const snapshot = () => {
    const { ativo, porta, trocar, senha, liberada } = cfg();
    return { ativo, porta, trocar, temSenha: !!senha, estado, erro, aparelhos: comAvisos && senha ? lerAvisos().aparelhos.length : 0, enderecos: ativo ? rede.enderecos() : [], comAvisos, soEmCasa: !!d.soEmCasa, liberada: liberada === porta, abriu, entrou, windows: process.platform === 'win32' };
  };
  return { aplicar, parar, mudar, avisar, verResumo, liberarNoWindows, qr, snapshot };
}
module.exports = { regraOk, criarCelular, arrumar, conselho };
