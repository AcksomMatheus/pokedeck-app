// PokeDeck — 🧩 extensões do Chrome, separadas por conta.
// Cada conta tem a sua sessão, então a extensão instalada numa conta não existe nas outras (nem os dados dela).
// Dois jeitos de adicionar:
//  - Chrome Web Store: baixa o .crx oficial do Google, confere a assinatura e guarda em extensoes/<conta>/<id>/<versão>.
//  - Modo desenvolvedor: usa direto uma pasta do computador (não copia; o ⟳ relê os arquivos).
// Antes de instalar, a tela mostra o que a extensão vai poder fazer: ela enxerga a conta logada.
// O Electron só tem parte das funções de extensão do Chrome. electron-chrome-extensions completa abas, janelinhas
// (popup), cookies, menus e avisos; o que ainda falta está em NAO_FUNCIONA e aparece como aviso na instalação.
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const ID_LOJA = /^[a-p]{32}$/;
const LOJA = 'https://chromewebstore.google.com/';
const CRX_URL = process.env.POKEDECK_CRX_URL || 'https://clients2.google.com/service/update2/crx'; // a variável é só para teste
const MAX_CRX = 200 * 1024 * 1024, MAX_ABERTA = 600 * 1024 * 1024;

// O id sai do link da loja (…/detail/nome/<id>) ou do próprio id colado.
function idDoTexto(t) {
  const m = String(t || '').trim().match(/(?:^|\/)([a-p]{32})(?=$|[/?#])/);
  return m ? m[1] : null;
}

// ---------- Pacote .crx ----------
// Formato CRX3: "Cr24", versão, tamanho do cabeçalho, cabeçalho (protobuf) e o zip.
function camposProto(buf) {
  const out = [];
  let i = 0;
  const varint = () => { let v = 0, m = 1; for (;;) { if (i >= buf.length) throw new Error('pacote incompleto'); const b = buf[i++]; v += (b & 127) * m; if (b < 128) return v; m *= 128; } };
  while (i < buf.length) {
    const t = varint(), tipo = t & 7, campo = Math.floor(t / 8);
    if (tipo === 2) { const n = varint(); if (i + n > buf.length) throw new Error('pacote incompleto'); out.push([campo, buf.subarray(i, i + n)]); i += n; }
    else if (tipo === 0) varint();
    else if (tipo === 1) i += 8;
    else if (tipo === 5) i += 4;
    else throw new Error('pacote num formato desconhecido');
  }
  return out;
}
const primeiro = (campos, n) => (campos.find(([c]) => c === n) || [])[1];
const letras = (hash16) => [...hash16.toString('hex')].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
// Confere que o pacote é mesmo da extensão pedida: o id é o resumo da chave pública, e a assinatura cobre o zip inteiro.
function lerCrx(buf, idEsperado) {
  if (buf.length < 16 || buf.toString('latin1', 0, 4) !== 'Cr24' || buf.readUInt32LE(4) !== 3) throw new Error('a loja não devolveu um pacote de extensão');
  const fim = 12 + buf.readUInt32LE(8);
  if (fim > buf.length) throw new Error('pacote incompleto');
  const cab = camposProto(buf.subarray(12, fim)), zip = buf.subarray(fim);
  const assinado = primeiro(cab, 10000);
  const idBin = assinado && primeiro(camposProto(assinado), 1);
  if (!idBin || letras(idBin) !== idEsperado) throw new Error('o pacote não é da extensão pedida');
  const tam = Buffer.alloc(4); tam.writeUInt32LE(assinado.length);
  const dados = Buffer.concat([Buffer.from('CRX3 SignedData\0', 'latin1'), tam, assinado, zip]);
  for (const [campo, prova] of cab) {
    if (campo !== 2 && campo !== 3) continue; // 2 = RSA, 3 = ECDSA
    const p = camposProto(prova), chave = primeiro(p, 1), assinatura = primeiro(p, 2);
    if (!chave || !assinatura || !crypto.createHash('sha256').update(chave).digest().subarray(0, 16).equals(idBin)) continue;
    if (crypto.verify('sha256', dados, { key: chave, format: 'der', type: 'spki' }, assinatura)) return { zip, chave: Buffer.from(chave).toString('base64') };
  }
  throw new Error('a assinatura do pacote não confere');
}
function abrirZip(zip, destino) {
  const AdmZip = require('adm-zip');
  const z = new AdmZip(zip);
  let total = 0;
  for (const e of z.getEntries()) {
    total += e.header.size;
    const alvo = path.resolve(destino, e.entryName);
    if (alvo !== path.resolve(destino) && !alvo.startsWith(path.resolve(destino) + path.sep)) throw new Error('pacote com caminho inválido');
  }
  if (total > MAX_ABERTA) throw new Error('extensão grande demais');
  z.extractAllTo(destino, true);
}

// ---------- Manifesto ----------
function lerManifesto(pasta) {
  let txt;
  try { txt = fs.readFileSync(path.join(pasta, 'manifest.json'), 'utf8').replace(/^\uFEFF/, ''); } catch { throw new Error('essa pasta não tem um manifest.json (escolha a pasta onde ele está)'); }
  let m;
  try { m = JSON.parse(txt); } catch {
    // O Chrome aceita comentários // no manifest; o JSON.parse não.
    try { m = JSON.parse(txt.replace(/^\s*\/\/.*$/gm, '')); } catch { throw new Error('o manifest.json tem um erro de escrita'); }
  }
  if (!m || typeof m !== 'object' || !m.name || !m.version || ![2, 3].includes(m.manifest_version)) throw new Error('o manifest.json não é de uma extensão do Chrome');
  if (m.theme || m.app) throw new Error('isso é um tema ou um app do Chrome, não uma extensão');
  return m;
}
// "__MSG_nome__" vira o texto em português, se a extensão tiver.
function traduzir(pasta, m, texto) {
  const r = /^__MSG_(.+)__$/.exec(String(texto || ''));
  if (!r) return String(texto || '');
  for (const l of ['pt_BR', 'pt', 'pt_PT', m.default_locale, 'en']) {
    if (!l || !/^[\w-]+$/.test(l)) continue;
    try {
      const msgs = JSON.parse(fs.readFileSync(path.join(pasta, '_locales', l, 'messages.json'), 'utf8').replace(/^\uFEFF/, ''));
      const k = Object.keys(msgs).find((x) => x.toLowerCase() === r[1].toLowerCase());
      if (k && msgs[k].message) return msgs[k].message;
    } catch {}
  }
  return r[1];
}
function iconeDe(pasta, m) {
  const icones = { ...((m.action || m.browser_action || {}).default_icon || {}), ...(m.icons || {}) };
  const lista = Object.entries(icones).filter(([k, v]) => Number(k) > 0 && typeof v === 'string').sort((a, b) => a[0] - b[0]);
  const e = lista.find(([k]) => Number(k) >= 48) || lista[lista.length - 1];
  if (!e) return null;
  const f = path.resolve(pasta, e[1].replace(/^\/+/, ''));
  if (!f.startsWith(path.resolve(pasta) + path.sep)) return null;
  const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.gif': 'image/gif' }[path.extname(f).toLowerCase()];
  try { if (!mime || fs.statSync(f).size > 100 * 1024) return null; return `data:${mime};base64,${fs.readFileSync(f).toString('base64')}`; } catch { return null; }
}

// ---------- O que a extensão vai poder fazer ----------
const ehSite = (p) => p === '<all_urls>' || /^(\*|https?|wss?|file|ftp):\/\//.test(p);
function sitesDe(m) {
  const s = new Set();
  for (const c of m.content_scripts || []) for (const p of c.matches || []) s.add(p);
  for (const p of [...(m.host_permissions || []), ...(m.permissions || []), ...(m.optional_host_permissions || []), ...(m.optional_permissions || [])]) if (typeof p === 'string' && ehSite(p)) s.add(p);
  return [...s];
}
function alcanca(padrao, host) {
  if (padrao === '<all_urls>') return true;
  const r = /^(\*|https?):\/\/([^/]+)/.exec(padrao);
  if (!r) return false;
  const h = r[2].replace(/:.*$/, '');
  if (h === '*') return true;
  return h.startsWith('*.') ? host === h.slice(2) || host.endsWith(h.slice(1)) || h.slice(2).endsWith(`.${host}`) : h === host || h.endsWith(`.${host}`);
}
const PERM = {
  cookies: ['Ler e mudar os cookies dos sites que ela enxerga. É onde fica o seu login', true],
  nativeMessaging: ['Conversar com programas instalados no seu computador', true],
  webRequest: ['Ver os endereços que a página acessa', true],
  webRequestBlocking: ['Bloquear ou mudar o que a página acessa', true],
  clipboardRead: ['Ler o que você copiou (Ctrl+C)', true],
  proxy: ['Mudar por onde a conexão desta conta passa', true],
  management: ['Ver as outras extensões desta conta'],
  tabs: ['Ver o endereço e o título da página da conta'],
  webNavigation: ['Saber quando a página da conta muda'],
  notifications: ['Mostrar avisos do Windows'],
  geolocation: ['Pedir a sua localização'],
  contextMenus: ['Pôr opções no botão direito do mouse'],
  clipboardWrite: ['Copiar textos para você'],
};
// Conferido no Electron 45: a função não existe ou não faz efeito, mesmo com o electron-chrome-extensions.
const NAO_FUNCIONA = {
  declarativeNetRequest: 'bloquear pedidos da página (bloqueadores de anúncio)', declarativeNetRequestWithHostAccess: 'bloquear pedidos da página (bloqueadores de anúncio)',
  userScripts: 'rodar scripts de usuário (Tampermonkey e parecidos)', sidePanel: 'painel lateral', identity: 'entrar com a conta Google',
  downloads: 'baixar arquivos', bookmarks: 'favoritos', history: 'histórico', tabGroups: 'grupos de abas', tabCapture: 'gravar a aba', desktopCapture: 'gravar a tela',
  pageCapture: 'salvar a página', debugger: 'depurador', gcm: 'mensagens do Google', tts: 'voz', ttsEngine: 'voz', sessions: 'abas fechadas', browsingData: 'limpar dados do navegador', search: 'busca do navegador', contentSettings: 'ajustes de site',
};
function analisar(pasta, m, hostJogo) {
  const perms = new Set([...(m.permissions || []), ...(m.optional_permissions || [])].filter((p) => typeof p === 'string' && !ehSite(p)));
  const sites = sitesDe(m);
  const permissoes = [];
  const noJogo = sites.some((p) => alcanca(p, hostJogo));
  if (noJogo) permissoes.push({ txt: 'Ler e mudar tudo na página do Pokehunt, com a sua conta logada', forte: true });
  else if (perms.has('activeTab')) permissoes.push({ txt: 'Ler e mudar a página do Pokehunt quando você clicar no botão dela', forte: true });
  const resto = sites.filter((p) => !alcanca(p, hostJogo));
  if (sites.some((p) => p === '<all_urls>' || /^(\*|https?):\/\/\*\//.test(p))) permissoes.push({ txt: 'Ler e mudar qualquer outro site aberto nesta conta', forte: true });
  else if (resto.length) permissoes.push({ txt: `Acessar: ${resto.slice(0, 6).map((p) => p.replace(/^[^/]*:\/\//, '').replace(/\/\*?$/, '')).join(', ')}${resto.length > 6 ? ` e mais ${resto.length - 6}` : ''}` });
  for (const p of perms) if (PERM[p]) permissoes.push({ txt: PERM[p][0], forte: !!PERM[p][1] });
  const faltam = [...new Set([...perms].map((p) => NAO_FUNCIONA[p]).filter(Boolean))];
  if (m.side_panel && !faltam.includes(NAO_FUNCIONA.sidePanel)) faltam.push(NAO_FUNCIONA.sidePanel);
  const opcoes = (m.options_ui && m.options_ui.page) || m.options_page || null;
  return { nome: traduzir(pasta, m, m.name).slice(0, 80), desc: traduzir(pasta, m, m.description).slice(0, 240), versao: String(m.version).slice(0, 30), icone: iconeDe(pasta, m), permissoes, faltam, noJogo, acao: !!(m.action || m.browser_action), opcoes: opcoes ? String(opcoes) : null };
}

function criarExtensoes({ app, ipcMain, dialog, shell, session, Menu, BrowserWindow, WebContentsView, readJson, writeJson, pushState, account, contas, views, partitionOf, hostJogo, icone, janela }) {
  const ARQ = 'extensoes.json';
  const RAIZ = path.join(app.getPath('userData'), 'extensoes');
  const TMP = path.join(RAIZ, '_tmp');
  // { dev, contas: { "<conta>": [ { id, origem: 'loja'|'pasta', pasta, ativa, em } ] } }; pasta da loja é relativa a RAIZ
  let dados = readJson(ARQ, { dev: false, contas: {} });
  if (!dados.contas || typeof dados.contas !== 'object') dados.contas = {};
  const salvar = () => writeJson(ARQ, dados);
  const lista = (conta) => (Array.isArray(dados.contas[conta]) ? dados.contas[conta] : []);
  const achar = (conta, id) => lista(conta).find((x) => x.id === id);
  const pastaDe = (x) => (x.origem === 'loja' ? path.join(RAIZ, x.pasta) : x.pasta);
  const infos = new Map();   // "<conta>|<id>" -> o que a tela mostra (nome, ícone, permissões...)
  const erros = new Map();   // "<conta>|<id>" -> por que não carregou
  const recarregar = new Set(); // contas cuja página ainda está como antes da mudança
  const motores = new Map(); // conta -> ElectronChromeExtensions
  const revisoes = new Map(); // token -> extensão esperando a confirmação
  const apagar = (p) => { try { fs.rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} };
  apagar(TMP); // sobra de uma instalação interrompida

  const sessaoDe = (conta) => session.fromPartition(partitionOf(conta));
  function info(conta, x) {
    const k = `${conta}|${x.id}`;
    if (!infos.has(k)) { try { const p = pastaDe(x); infos.set(k, analisar(p, lerManifesto(p), hostJogo)); } catch (e) { return { nome: x.nome || 'Extensão', versao: '', permissoes: [], faltam: [], erro: e.message }; } }
    return infos.get(k);
  }

  // ---------- Janelas das extensões (opções e janelinhas) ----------
  const deExtensao = (u) => /^chrome-extension:\/\//.test(u || '');
  function cercar(wc) {
    wc.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
    wc.on('will-navigate', (e, url) => { if (!deExtensao(url)) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  }
  function abrirJanela(conta, url, d = {}) {
    if (!deExtensao(url)) { if (/^https?:/.test(url || '')) shell.openExternal(url); throw new Error('o PokeDeck abre sites no navegador'); }
    const w = new BrowserWindow({
      width: Math.max(320, Math.min(1400, d.width | 0 || 900)), height: Math.max(240, Math.min(1000, d.height | 0 || 700)),
      parent: janela() || undefined, icon: icone, autoHideMenuBar: true, backgroundColor: '#ffffff',
      webPreferences: { partition: partitionOf(conta), contextIsolation: true, sandbox: true, spellcheck: false },
    });
    cercar(w.webContents);
    w.loadURL(url).catch(() => {});
    return w;
  }

  // Só existe para a conta que tem alguma extensão: sem extensões, nada muda na página do jogo.
  function motor(conta) {
    if (motores.has(conta)) return motores.get(conta);
    const { ElectronChromeExtensions } = require('electron-chrome-extensions');
    const m = new ElectronChromeExtensions({
      session: sessaoDe(conta),
      createTab: async (d) => { const w = abrirJanela(conta, d.url); return [w.webContents, w]; },
      createWindow: async (d) => abrirJanela(conta, Array.isArray(d.url) ? d.url[0] : d.url, d),
      removeTab: (_wc, w) => { if (w && w !== janela() && !w.isDestroyed()) w.destroy(); },
      requestPermissions: async (ext, p) => {
        const quer = [...(p.permissions || []).map((x) => (PERM[x] ? PERM[x][0] : x)), ...(p.origins || []).map((x) => `Acessar ${x}`)];
        const r = await dialog.showMessageBox(janela(), { type: 'question', buttons: ['Permitir', 'Negar'], defaultId: 1, cancelId: 1, title: 'Extensão', message: `"${ext.name}" pede mais permissões em ${(account(conta) || {}).name || 'uma conta'}`, detail: quer.map((x) => `• ${x}`).join('\n') });
        return r.response === 0;
      },
    });
    m.on('browser-action-popup-created', (p) => {
      if (!p.browserWindow) return;
      cercar(p.browserWindow.webContents);
      // A janelinha espera o Chromium dizer o tamanho do conteúdo; às vezes ele não diz e ela ficaria escondida.
      p.whenReady().then(() => setTimeout(async () => {
        if (p.isDestroyed() || !p.hidden) return;
        // Mede com espaço de sobra. Página com largura própria: vale a dela. Página que só enche a janela: vale o
        // max-content, posto só durante a medida (se ficasse, esticaria a página para além da janela).
        p.setSize({ width: 800, height: 600 });
        await new Promise((ok) => setTimeout(ok, 100));
        if (p.isDestroyed()) return;
        const t = await p.browserWindow.webContents.executeJavaScript(`(() => {
          const b = document.body, c = getComputedStyle(b), mx = parseFloat(c.marginLeft) + parseFloat(c.marginRight), my = parseFloat(c.marginTop) + parseFloat(c.marginBottom);
          const medir = () => { const r = b.getBoundingClientRect(); return { width: Math.ceil(r.width + mx), height: Math.ceil(r.height + my) }; };
          let m = medir();
          if (m.width >= innerWidth) { const antes = b.style.width; b.style.width = 'max-content'; m = medir(); b.style.width = antes; }
          return m;
        })()`).catch(() => null);
        if (p.isDestroyed() || !p.hidden) return;
        p.setSize(t && t.width > 40 && t.height > 10 ? t : { width: 360, height: 480 });
        p.updatePosition();
        p.show();
        await new Promise((ok) => setTimeout(ok, 100));
        if (p.isDestroyed()) return;
        // Com a largura final o texto pode quebrar diferente: se ainda sobrar conteúdo para fora, cresce uma vez.
        const f = await p.browserWindow.webContents.executeJavaScript('(() => { const d = document.documentElement; return { width: Math.max(d.scrollWidth, innerWidth), height: Math.max(d.scrollHeight, innerHeight), sobra: d.scrollWidth > innerWidth || d.scrollHeight > innerHeight }; })()').catch(() => null);
        if (f && f.sobra && !p.isDestroyed()) { p.setSize(f); p.updatePosition(); }
      }, 400));
    });
    motores.set(conta, m);
    ligarPagina(conta);
    return m;
  }
  // A página do jogo é a única "aba" que a extensão vê.
  function ligarPagina(conta) {
    const m = motores.get(conta), v = views.get(conta);
    if (!m || !v || v.webContents.isDestroyed() || !janela()) return;
    m.addTab(v.webContents, janela());
    m.selectTab(v.webContents);
  }
  function abriuPagina(conta, wc) {
    wc.on('did-start-loading', () => { if (recarregar.delete(conta)) pushState(); });
    wc.on('context-menu', (_e, p) => {
      const m = motores.get(conta);
      if (!m) return;
      const itens = m.getContextMenuItems(wc, p);
      if (itens.length) { const menu = new Menu(); itens.forEach((i) => menu.append(i)); menu.popup({ window: janela() }); }
    });
    ligarPagina(conta);
  }

  // ---------- Carregar e descarregar ----------
  async function carregar(conta, x) {
    const k = `${conta}|${x.id}`;
    erros.delete(k); infos.delete(k);
    try {
      const p = pastaDe(x);
      lerManifesto(p);
      motor(conta);
      const ext = await sessaoDe(conta).extensions.loadExtension(p, { allowFileAccess: false });
      if (ext.id !== x.id) { // a pasta ganhou (ou perdeu) uma "key" no manifest: o id muda junto
        if (achar(conta, ext.id)) { sessaoDe(conta).extensions.removeExtension(ext.id); throw new Error('essa extensão já está nesta conta'); }
        x.id = ext.id; salvar();
      }
      return true;
    } catch (e) { erros.set(k, String((e && e.message) || e).split('\n')[0].slice(0, 240)); return false; }
  }
  function descarregar(conta, id) { try { const s = sessaoDe(conta).extensions; if (s.getExtension(id)) s.removeExtension(id); } catch {} }
  // Chamada antes de abrir a página da conta. Nunca segura o jogo por mais de 10 s.
  const prontas = new Map();
  function preparar(conta) {
    if (prontas.has(conta)) return prontas.get(conta);
    const ativas = lista(conta).filter((x) => x.ativa);
    if (!ativas.length) return null;
    const p = Promise.race([(async () => { for (const x of ativas) await carregar(conta, x); })(), new Promise((ok) => setTimeout(ok, 10000))]).then(() => pushState());
    prontas.set(conta, p);
    return p;
  }
  const marcar = (conta, x) => { if (views.has(conta) && (info(conta, x).noJogo)) recarregar.add(conta); };

  // ---------- Adicionar: baixar ou escolher a pasta, mostrar as permissões e só depois instalar ----------
  function revisar(r) {
    const token = crypto.randomUUID();
    revisoes.set(token, r);
    return { token, id: r.id, origem: r.origem, conta: r.conta, atualiza: !!r.atualiza, pasta: r.origem === 'pasta' ? r.pasta : null, ...r.info, jaTem: contas().filter((a) => achar(a.id, r.id)).map((a) => a.id) };
  }
  async function baixar(id) {
    const q = new URLSearchParams({ response: 'redirect', prodversion: process.versions.chrome, acceptformat: 'crx3', x: `id=${id}&uc` });
    const resp = await session.fromPartition('persist:loja').fetch(`${CRX_URL}?${q}`);
    if (resp.status === 204 || resp.status === 404) throw new Error('a loja não tem essa extensão pra esta versão do Chrome');
    if (!resp.ok) throw new Error(`a loja respondeu com erro ${resp.status}`);
    if (Number(resp.headers.get('content-length')) > MAX_CRX) throw new Error('extensão grande demais');
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.length > MAX_CRX) throw new Error('extensão grande demais');
    const { zip, chave } = lerCrx(buf, id);
    const pasta = path.join(TMP, crypto.randomUUID());
    fs.mkdirSync(pasta, { recursive: true });
    try {
      abrirZip(zip, pasta);
      apagar(path.join(pasta, '_metadata')); // assinaturas da loja: só servem ao Chrome
      const m = lerManifesto(pasta);
      m.key = chave; // mantém o id igual ao da loja
      fs.writeFileSync(path.join(pasta, 'manifest.json'), JSON.stringify(m, null, 2));
      return { id, origem: 'loja', pasta, info: analisar(pasta, m, hostJogo) };
    } catch (e) { apagar(pasta); throw e; }
  }
  async function daLoja(conta, texto) {
    const id = idDoTexto(texto);
    if (!id) throw new Error('cole o link da extensão na Chrome Web Store (ou o id dela)');
    if (!account(conta)) throw new Error('escolha uma conta');
    return revisar({ ...(await baixar(id)), conta });
  }
  function idDaPasta(pasta, m) {
    if (m.key) return letras(crypto.createHash('sha256').update(Buffer.from(m.key, 'base64')).digest().subarray(0, 16));
    // Igual ao Chrome: sem "key", o id vem do caminho da pasta (no Windows, em UTF-16 e com a letra do disco maiúscula).
    const p = process.platform === 'win32' ? Buffer.from(pasta.replace(/^[a-z]:/, (d) => d.toUpperCase()), 'utf16le') : Buffer.from(pasta);
    return letras(crypto.createHash('sha256').update(p).digest().subarray(0, 16));
  }
  async function daPasta(conta) {
    if (!dados.dev) throw new Error('ligue o modo desenvolvedor primeiro');
    if (!account(conta)) throw new Error('escolha uma conta');
    const r = await dialog.showOpenDialog(janela(), { title: 'Escolha a pasta da extensão (a que tem o manifest.json)', properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    const pasta = fs.realpathSync(r.filePaths[0]), m = lerManifesto(pasta);
    return revisar({ id: idDaPasta(pasta, m), origem: 'pasta', pasta, info: analisar(pasta, m, hostJogo), conta });
  }
  function cancelar(token) { const r = revisoes.get(token); revisoes.delete(token); if (r && r.origem === 'loja') apagar(r.pasta); }
  async function confirmar(token, ids) {
    const r = revisoes.get(token);
    if (!r) throw new Error('essa instalação já foi concluída ou cancelada');
    const alvo = [...new Set((Array.isArray(ids) ? ids : [r.conta]).map(String))].filter((c) => account(c));
    if (!alvo.length) throw new Error('escolha pelo menos uma conta');
    revisoes.delete(token);
    const falhas = [];
    for (const conta of alvo) {
      try {
        const antes = achar(conta, r.id);
        if (antes) descarregar(conta, r.id);
        let pasta = r.pasta;
        if (r.origem === 'loja') {
          // Pasta nova a cada instalação: a antiga pode estar em uso até a página recarregar.
          pasta = path.join(conta, r.id, `${r.info.versao}_${Date.now().toString(36)}`);
          fs.mkdirSync(path.dirname(path.join(RAIZ, pasta)), { recursive: true });
          fs.cpSync(r.pasta, path.join(RAIZ, pasta), { recursive: true });
          if (antes && antes.origem === 'loja') apagar(path.join(RAIZ, antes.pasta));
        }
        const x = { id: r.id, origem: r.origem, pasta, nome: r.info.nome, ativa: antes ? antes.ativa : true, em: Date.now() };
        dados.contas[conta] = [...lista(conta).filter((e) => e.id !== r.id), x];
        salvar();
        if (x.ativa && !(await carregar(conta, x))) falhas.push(`${account(conta).name}: ${erros.get(`${conta}|${x.id}`)}`);
        infos.delete(`${conta}|${x.id}`);
        marcar(conta, x);
      } catch (e) { falhas.push(`${account(conta).name}: ${e.message}`); }
    }
    if (r.origem === 'loja') apagar(r.pasta);
    if (falhas.length) throw new Error(falhas.join(' · '));
  }
  async function ligar(conta, id, on) {
    const x = achar(conta, id);
    if (!x) return;
    x.ativa = !!on; salvar();
    if (x.ativa) await carregar(conta, x); else { descarregar(conta, id); erros.delete(`${conta}|${id}`); }
    marcar(conta, x);
  }
  // ⟳ da pasta do computador: relê os arquivos que você mudou.
  async function reler(conta, id) {
    const x = achar(conta, id);
    if (!x || !x.ativa) return;
    descarregar(conta, id);
    await carregar(conta, x);
    marcar(conta, x);
  }
  async function atualizar(conta, id) {
    const x = achar(conta, id);
    if (!x || x.origem !== 'loja') return null;
    const atual = info(conta, x), nova = await baixar(id);
    if (nova.info.versao === atual.versao) { apagar(nova.pasta); return { igual: true, versao: atual.versao }; }
    return revisar({ ...nova, conta, atualiza: true });
  }
  async function remover(conta, id) {
    const x = achar(conta, id);
    if (!x) return;
    marcar(conta, x);
    descarregar(conta, id);
    dados.contas[conta] = lista(conta).filter((e) => e !== x);
    salvar();
    infos.delete(`${conta}|${id}`); erros.delete(`${conta}|${id}`);
    try { await sessaoDe(conta).clearStorageData({ origin: `chrome-extension://${id}` }); } catch {}
    if (x.origem === 'loja') apagar(path.join(RAIZ, conta, id)); // a pasta do computador é sua: nunca é apagada
  }
  // A conta saiu do PokeDeck: o próximo "+ Conta" pode reusar o mesmo id, então não pode sobrar nada.
  function contaSaiu(conta) {
    for (const x of lista(conta)) { descarregar(conta, x.id); infos.delete(`${conta}|${x.id}`); erros.delete(`${conta}|${x.id}`); }
    delete dados.contas[conta];
    prontas.delete(conta); recarregar.delete(conta);
    salvar();
    if (/^\w+$/.test(conta)) apagar(path.join(RAIZ, conta));
  }

  // ---------- Botão da extensão ----------
  function clicar(conta, id, r) {
    const v = views.get(conta), x = achar(conta, id);
    if (!v || !x || !x.ativa || !motores.has(conta)) return;
    const n = (k) => Math.max(0, Math.round(Number(r && r[k]) || 0));
    ligarPagina(conta);
    motor(conta).api.browserAction.activateClick({ eventType: 'click', extensionId: id, tabId: v.webContents.id, anchorRect: { x: n('x'), y: n('y'), width: n('width'), height: n('height') } });
  }
  function opcoes(conta, id) {
    const x = achar(conta, id), p = x && x.ativa && info(conta, x).opcoes;
    if (p) abrirJanela(conta, new URL(p, `chrome-extension://${id}/`).href);
  }

  // ---------- Janela da Chrome Web Store ----------
  // A loja abre numa sessão só dela, sem login das contas. A barra de cima tem o "Adicionar" do PokeDeck, porque o
  // botão da própria loja só funciona no Chrome.
  const BARRA = 56;
  let loja = null;
  const daLojaOk = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && (x.hostname === 'chromewebstore.google.com' || x.hostname === 'consent.google.com'); } catch { return false; } };
  function abrirLoja(conta) {
    if (loja && !loja.w.isDestroyed()) { loja.conta = conta; loja.avisar(); loja.w.show(); loja.w.focus(); return; }
    const w = new BrowserWindow({ width: 1180, height: 820, minWidth: 720, minHeight: 480, title: 'Chrome Web Store', icon: icone, autoHideMenuBar: true, backgroundColor: '#12141e', webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true } });
    const ses = session.fromPartition('persist:loja');
    ses.setPermissionRequestHandler((_wc, _p, cb) => cb(false));
    const v = new WebContentsView({ webPreferences: { session: ses, contextIsolation: true, sandbox: true } });
    const wc = v.webContents;
    w.contentView.addChildView(v);
    const medir = () => { const [l, a] = w.getContentSize(); v.setBounds({ x: 0, y: BARRA, width: l, height: Math.max(0, a - BARRA) }); };
    const estado = () => ({ conta: loja.conta, contas: contas().map((a) => ({ id: a.id, nome: a.name })), id: idDoTexto(wc.getURL()), voltar: wc.navigationHistory.canGoBack(), erro: loja.erro });
    loja = { w, conta, erro: null, wc, estado, avisar: () => { if (!w.isDestroyed()) w.webContents.send('deck:loja', estado()); } };
    w.on('resize', medir); medir();
    w.on('closed', () => { if (loja && loja.w === w) loja = null; });
    w.webContents.on('will-navigate', (e) => e.preventDefault());
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.setWindowOpenHandler(({ url }) => { if (daLojaOk(url)) wc.loadURL(url).catch(() => {}); else if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
    wc.on('will-navigate', (e, url) => { if (!daLojaOk(url)) { e.preventDefault(); if (/^https:/.test(url)) shell.openExternal(url); } });
    for (const ev of ['did-navigate', 'did-navigate-in-page']) wc.on(ev, () => { loja.erro = null; loja.avisar(); });
    wc.on('did-fail-load', (_e, cod, desc, _url, principal) => { if (principal && cod !== -3 && loja) { loja.erro = `Não deu para abrir a loja (${desc}).`; loja.avisar(); } });
    w.loadFile(path.join(__dirname, 'renderer', 'loja.html'));
    wc.loadURL(`${LOJA}category/extensions?hl=pt-BR`).catch(() => {});
  }

  // ---------- Para a tela ----------
  function snapshot() {
    const out = {};
    for (const a of contas()) out[a.id] = lista(a.id).map((x) => {
      const i = info(a.id, x);
      return { ...i, id: x.id, origem: x.origem, pasta: x.origem === 'pasta' ? x.pasta : null, ativa: !!x.ativa, erro: x.ativa ? erros.get(`${a.id}|${x.id}`) || i.erro || null : null };
    });
    return { dev: !!dados.dev, contas: out, recarregar: [...recarregar] };
  }
  // Toda resposta é { ok, erro?, ... }: a mensagem de erro chega limpa na tela.
  const canal = (nome, fn) => ipcMain.handle(nome, async (_e, ...args) => {
    try { return { ok: true, r: (await fn(...args)) ?? null }; } catch (e) { return { ok: false, erro: String((e && e.message) || e).split('\n')[0].slice(0, 400) }; } finally { pushState(); }
  });
  canal('deck:ext:loja', (conta, texto) => daLoja(String(conta), texto));
  canal('deck:ext:pasta', (conta) => daPasta(String(conta)));
  canal('deck:ext:confirmar', confirmar);
  canal('deck:ext:cancelar', cancelar);
  canal('deck:ext:ligar', ligar);
  canal('deck:ext:reler', reler);
  canal('deck:ext:atualizar', atualizar);
  canal('deck:ext:remover', remover);
  canal('deck:ext:clicar', clicar);
  canal('deck:ext:opcoes', opcoes);
  canal('deck:ext:dev', (on) => { dados.dev = !!on; salvar(); });
  canal('deck:ext:abrirLoja', (conta) => abrirLoja(account(conta) ? conta : (contas()[0] || {}).id));
  // Da barra da janela da loja
  ipcMain.handle('deck:loja:estado', () => (loja ? loja.estado() : null));
  ipcMain.handle('deck:loja:voltar', () => { if (loja && loja.wc.navigationHistory.canGoBack()) loja.wc.navigationHistory.goBack(); });
  ipcMain.handle('deck:loja:conta', (_e, c) => { if (loja && account(c)) loja.conta = c; });
  ipcMain.handle('deck:loja:adicionar', async () => {
    if (!loja) return { ok: false };
    try {
      const rev = await daLoja(loja.conta, loja.wc.getURL());
      const w = janela();
      w.webContents.send('deck:ext:revisar', rev);
      w.show(); w.focus();
      return { ok: true };
    } catch (e) { return { ok: false, erro: e.message }; }
  });

  return { preparar, abriuPagina, contaSaiu, snapshot };
}

module.exports = { criarExtensoes, idDoTexto, lerCrx, analisar };
