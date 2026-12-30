// PokeDeck — o Pokehunt num app só.
// Cada conta do jogo é uma página do Pokehunt com sessão própria ("persist:ph-<id>") num WebContentsView.
// Só a conta aberta na tela é desenhada; as outras continuam ligadas e caçando sem aparecer.
// Dentro de cada conta roda game/game-preload.js: o tempo pro próximo nível e os recordes de XP/h
// (a extensão que fizemos, agora embutida) e a leitura que alimenta o Início do app.
// Com a tela dividida, todas as contas aparecem juntas, cada uma na sua célula.
// Aqui também ficam o diário (diario.json), o vigia (sem XP, página travada) e a economia (fundo sem som/animação, limite de MB).
const { app, BrowserWindow, BaseWindow, WebContentsView, ipcMain, session, screen, shell, Tray, Menu, Notification, nativeImage, dialog, clipboard, ClipboardItem, powerMonitor, net } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const tipos = require('./tipos');
const { criarExtensoes } = require('./extensoes');
const { criarAlbum } = require('./album');
const foto = require('./foto');
const { criarCapturas } = require('./capturas');
const { notaDe, raridadeDe } = require('./nota');
const { criarMetas } = require('./metas');
const { criarBestiario } = require('./bestiario');
const { criarSorte } = require('./sorte');
const { criarCaca } = require('./caca');
const { criarDados } = require('./dados');
const { criarLimpeza } = require('./limpeza');
const { criarMini, arrumar: arrumarMini } = require('./mini');
const { criarFeedback } = require('./feedback');
const { criarCelular, arrumar: arrumarCelular, conselho, regraOk } = require('./celular');

// Jogo rodando mesmo com a janela minimizada ou escondida na bandeja.
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,IntensiveWakeUpThrottling');

if (process.env.POKEDECK_DATA) app.setPath('userData', process.env.POKEDECK_DATA);
// Segunda cópia do app: sai na hora, antes de ler ou gravar qualquer arquivo (a primeira só vem para a frente).
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const GAME = process.env.POKEDECK_GAME || 'https://pokehunt.com.br/game';
const GAME_HOST = new URL(GAME).hostname.replace(/^www\./, '');
const MAX_ACCOUNTS = 4;
const ICON = path.join(__dirname, 'build', 'icon.png');
const OVERLAY_CSS = fs.readFileSync(path.join(__dirname, 'game', 'overlay.css'), 'utf8');
const hostOf = (url) => { try { return new URL(url).hostname; } catch { return ''; } };
const isGame = (url) => { const h = hostOf(url); return h === GAME_HOST || h.endsWith(`.${GAME_HOST}`); };

// O jogo e as páginas de login que ele pode usar abrem dentro da conta; o resto vai pro navegador.
const TRUSTED = ['challenges.cloudflare.com', 'accounts.google.com', 'accounts.youtube.com', 'discord.com', 'twitch.tv', 'id.twitch.tv', 'facebook.com', 'appleid.apple.com'];
const GOOGLE = /(^|\.)google\.(com?\.)?[a-z]{2,3}$|(^|\.)(gstatic\.com|googleusercontent\.com)$/;
function trusted(url) {
  if (url === 'about:blank') return true;
  try {
    const { protocol, hostname } = new URL(url);
    if (isGame(url)) return protocol === 'https:' || protocol === 'http:';
    return protocol === 'https:' && (GOOGLE.test(hostname) || TRUSTED.some((d) => hostname === d || hostname.endsWith(`.${d}`)));
  } catch { return false; }
}
// O app se apresenta com o nome verdadeiro (PokeDeck/Electron). Não troque por um "Chrome comum": até a 0.6.2 era assim, e
// a verificação do Cloudflare (Turnstile) dava "Falha na verificação" (erro 600010). Sem a troca, ela passa.
const ORIGINAL_UA = app.userAgentFallback;

// ---------- Dados ----------
const dataFile = (n) => path.join(app.getPath('userData'), n);
// O BOM do começo (de arquivo salvo pelo Bloco de Notas ou pelo PowerShell) não pode zerar os ajustes.
function readJson(n, def) { try { return { ...def, ...JSON.parse(fs.readFileSync(dataFile(n), 'utf8').replace(/^﻿/, '')) }; } catch { return { ...def }; } }
// Grava num .tmp e troca pelo arquivo (não corrompe se o PC desligar no meio). Se falhar, anota em erros.log.
const errosSalvar = new Map();
function anotarErro(n, e) {
  const msg = String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ');
  if (errosSalvar.get(n) === msg) return;
  errosSalvar.set(n, msg);
  try { fs.appendFileSync(dataFile('erros.log'), `${new Date().toISOString()} não consegui salvar ${n}: ${msg}\n`); } catch {}
}
function writeJson(n, obj, espacos = 2) {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    const txt = JSON.stringify(obj, null, espacos);
    const tmp = dataFile(n) + '.tmp';
    fs.writeFileSync(tmp, txt);
    fs.renameSync(tmp, dataFile(n));
    errosSalvar.delete(n);
  } catch (e) { anotarErro(n, e); }
}

const DEFAULT_CONFIG = {
  accounts: [{ id: 'a1', name: 'Conta 1', muted: true, zoom: 1 }],
  selected: 'a1',
  bandeja: true,          // fechar a janela esconde na bandeja (o jogo continua)
  iniciarComPC: false,
  avisos: { nivel: true, shiny: true, tierS: true, tierPego: true, tierMin: 'A', tierMinPego: 'A', skin: true, caiu: true, semXp: true, travou: true, meta: true, bestiario: true }, // tierS: avisar quando aparece (nome antigo, de quando só valia o S); tierPego: quando captura; tierMin e tierMinPego: o tier mínimo de cada um
  principal: null,        // id da conta principal (★): fica em primeiro e abre selecionada
  grade: false,           // tela dividida entre todas as contas
  zoomGrade: 0.67,        // zoom das contas na tela dividida
  gradeModo: 'igual',     // tela dividida: 'igual' (grade) ou 'destaque' (uma grande e as outras no canto)
  vigia: { semXpMin: 10, reabrirTravada: true, reconectar: true }, // semXpMin 0 = desligado
  economia: { fundoSemSom: true, fundoSemAnimacao: true, limiteMb: 0, ecoFundo: false, tamanho: 'medio', fpsFora: 30, otimizarMb: 1200, otimizarHoras: 3 }, // otimizar: 🧹 limpar a memória da conta (limite em MB e a cada X horas; 0 = desligado); limiteMb: antigo, não é mais usado // tamanho: dos painéis da 🔋 (pequeno/medio/grande) // ecoFundo: Economia de energia nas contas que não estão na tela // limiteMb 0 = desligado
  album: 'A',             // 📸 álbum de raros: guarda do tier escolhido pra cima ('' = desligado)
  tiposNoJogo: true,      // ⚔ tipos do pokémon em campo e dos selvagens da caçada, dentro do jogo
  atalhos: true,          // Ctrl+1 a Ctrl+4 trocam de conta
  camera: 1,              // câmera do mapa: 1 = normal, 0.5 = 100% mais longe (todas as contas)
  mini: null,             // 🗔 mini painel flutuante (o padrão fica em mini.js)
  celular: null,          // 📱 painel no celular (o padrão fica em celular.js)
  janela: null,
};
let config;
// Recordes são de cada conta: "<id da conta>|<local>" -> { local, xph, rotulo, minutos, pokemon, nivel, shiny, img, quando, contaId, conta }
let recordes = {};
function saveConfig() { writeJson('pokedeck.json', config); if (mini) mini.atualizar(); }
function saveRecordes() { writeJson('recordes.json', { recordes }); }
const chaveLocal = (nome) => String(nome || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 80);
const localDaChave = (k) => (k.includes('|') ? k.slice(k.indexOf('|') + 1) : k);
// A 0.56 do Pokehunt refez o XP das caçadas. Ela subiu em 26/12/2026, às 12h03 de Brasília. O recorde que começou a ser
// medido antes disso continua guardado e na lista, marcado "antes da 0.56", mas não serve mais de comparação: a primeira
// hora medida depois entra no lugar dele, mesmo sendo menor. O mesmo horário está no game-preload.js.
const XP_NOVO_MS = Date.UTC(2026, 11, 26, 15, 3);
const recordeAntigo = (r) => !(Number(r.quando) - (r.minutos | 0) * 60000 >= XP_NOVO_MS);
// Na lista de quem vai mostrar: os de agora primeiro, do maior pro menor.
const porRitmo = (a, b) => a.antigo - b.antigo || b.xph - a.xph;
const marcados = () => Object.fromEntries(Object.entries(recordes).map(([k, r]) => [k, { ...r, antigo: recordeAntigo(r) }]));
// O recorde novo entra? Os dois antes ou os dois depois da 0.56: vale o maior. Senão, vale o de depois.
const superaRecorde = (novo, atual) => (recordeAntigo(novo) === recordeAntigo(atual) ? novo.xph > atual.xph : recordeAntigo(atual));
// Um recorde de antes da 0.56 que sai da lista fica numa cópia, em recordes-antes-0.56.json.
function guardarAntigo(k) {
  if (!recordes[k] || !recordeAntigo(recordes[k])) return;
  const copia = readJson('recordes-antes-0.56.json', { recordes: {} });
  copia.recordes = { ...copia.recordes, [k]: recordes[k] };
  writeJson('recordes-antes-0.56.json', copia);
}
// Só os recordes de uma conta, pela chave do local (o que a página do jogo usa).
function recordesDa(id) {
  const out = {};
  for (const [k, r] of Object.entries(recordes)) if (r.contaId === id) out[localDaChave(k)] = { ...r, antigo: recordeAntigo(r) };
  return out;
}
function avisarRecordes() {
  for (const [id, v] of views) if (!v.webContents.isDestroyed()) v.webContents.send('deck:recordes', recordesDa(id));
  send('deck:recordes', marcados());
}
// Dono de um recorde vindo de arquivo antigo ou importado: a conta com esse id, senão com esse nome, senão a aberta.
function donoDe(r) {
  const porId = r.contaId && account(r.contaId);
  if (porId) return porId;
  return config.accounts.find((a) => r.conta && a.name === r.conta) || account(config.selected) || config.accounts[0];
}
// Junta um recorde na conta certa; devolve true se entrou (novo, maior que o de lá, ou de depois da 0.56 no lugar de um antigo).
function juntarRecorde(v, chaveDoLocal) {
  if (!v || typeof v !== 'object' || v.metodo !== '1h' || !v.local || !(Number(v.xph) > 0) || recordeDoBeta(v)) return false; // arquivo antigo (pico do painel) e recorde do beta não entram
  const a = donoDe(v);
  if (!a) return false;
  const k = `${a.id}|${chaveLocal(chaveDoLocal || v.local)}`;
  if (recordes[k] && !superaRecorde(v, recordes[k])) return false;
  if (recordes[k] && !recordeAntigo(v)) guardarAntigo(k);
  const { antigo, ...limpo } = v; // a marca é sempre calculada na hora
  recordes[k] = { ...limpo, xph: Math.round(v.xph), contaId: a.id, conta: a.name };
  return true;
}
function renomearRecordes(a) {
  let mudou = false;
  for (const r of Object.values(recordes)) if (r.contaId === a.id && r.conta !== a.name) { r.conta = a.name; mudou = true; }
  if (mudou) { saveRecordes(); avisarRecordes(); }
}
// 0.1.0 guardava um recorde por local para todas as contas: cada um vai para a conta que o fez.
function migrarRecordes() {
  // 0.6.2: o recorde virou a média de 1 hora com o mesmo pokémon em campo (metodo '1h'). Os antigos eram o XP/h do
  // painel da sessão (sobe muito nos primeiros minutos), então saem da lista e ficam guardados em recordes-pico-antigos.json.
  const pico = Object.entries(recordes).filter(([, r]) => !r || r.metodo !== '1h');
  if (pico.length) {
    const guardados = readJson('recordes-pico-antigos.json', { recordes: {} });
    for (const [k, r] of pico) { guardados.recordes[k] = r; delete recordes[k]; }
    writeJson('recordes-pico-antigos.json', guardados);
    saveRecordes();
  }
  const velhos = Object.entries(recordes).filter(([k]) => !k.includes('|'));
  if (!velhos.length) return;
  for (const [k] of velhos) delete recordes[k];
  for (const [k, r] of velhos) juntarRecorde(r && { ...r, contaId: undefined }, localDaChave(k));
  saveRecordes();
}

// O Pokehunt saiu do beta em 21/12/2026, ao meio-dia de Brasília, e todo mundo recomeçou do zero. Os dias e os recordes do beta
// saem do diário e da lista, porque o ritmo de lá não vale mais. O dia 21 sai junto: só há o total dele, com os dois jogos misturados.
// Fica uma cópia em beta-antigo.json. Capturas e álbum não mudam.
const LANCAMENTO_MS = Date.UTC(2026, 11, 21, 15), PRIMEIRO_DIA = '2026-12-22';
const recordeDoBeta = (r) => !(Number(r.quando) >= LANCAMENTO_MS);
function tirarBeta() {
  const dias = Object.keys(diario.dias).filter((d) => d < PRIMEIRO_DIA), rec = Object.keys(recordes).filter((k) => recordes[k] && recordeDoBeta(recordes[k]));
  if (!dias.length && !rec.length) return;
  const copia = readJson('beta-antigo.json', {});
  copia.dias = { ...copia.dias, ...Object.fromEntries(dias.map((d) => [d, diario.dias[d]])) };
  copia.recordes = { ...copia.recordes, ...Object.fromEntries(rec.map((k) => [k, recordes[k]])) };
  writeJson('beta-antigo.json', copia, 0);
  if (!fs.existsSync(dataFile('beta-antigo.json'))) return; // não deu pra guardar a cópia: tenta de novo na próxima abertura
  for (const d of dias) delete diario.dias[d];
  for (const k of rec) delete recordes[k];
  if (dias.length) { diarioSujo = true; saveDiario(); }
  if (rec.length) saveRecordes();
}

// ---------- Diário: horas logadas, XP, níveis e locais por dia, de cada conta ----------
// diario.json: { dias: { "2026-12-15": { "<id>": { conta, ms, xp, niveis, locais: { "<local>": ms }, horas: { "14": [xp, ms] } } } } }
let diario = { dias: {} }, diarioSujo = false;
const DIAS_GUARDADOS = 365, DIAS_COM_HORAS = 90; // o XP de cada hora sai antes, pra o arquivo não crescer
const diaDe = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function saveDiario() {
  if (!diarioSujo) return;
  const dias = Object.keys(diario.dias).sort();
  for (const d of dias.slice(0, Math.max(0, dias.length - DIAS_GUARDADOS))) delete diario.dias[d];
  for (const d of dias.slice(0, Math.max(0, dias.length - DIAS_COM_HORAS))) for (const e of Object.values(diario.dias[d] || {})) delete e.horas;
  writeJson('diario.json', diario, 0);
  diarioSujo = false;
}
// Além dos dias, o diário guarda "totais" que só sobem (desde sempre, por conta). O Bom dia é a diferença
// entre os totais de agora e a "marca" tirada na última vez que você estava olhando o app.
const entradaDoDia = (a, t = Date.now()) => ((diario.dias[diaDe(t)] ||= {})[a.id] ||= { conta: a.name, ms: 0, xp: 0, niveis: 0, locais: {} });
const totalDa = (a) => ((diario.totais ||= {})[a.id] ||= { ms: 0, xp: 0, niveis: 0, shinys: 0, shinysVistos: 0, reconexoes: 0, reaberturas: 0, locais: {} });
// Shinys de uma conta hoje e na semana (segunda a domingo), para os cartões do Início.
// "Vistos" nunca fica menor que "pegos": um shiny pego também foi visto, mesmo que a linha do chat tenha passado.
function shinysDaConta(id) {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const seg = new Date(hoje); seg.setDate(seg.getDate() - ((seg.getDay() + 6) % 7));
  const r = { hojeVistos: 0, hojePegos: 0, semanaVistos: 0, semanaPegos: 0 };
  for (let d = new Date(seg); d <= hoje; d.setDate(d.getDate() + 1)) {
    const e = (diario.dias[diaDe(d)] || {})[id];
    if (!e) continue;
    const pegos = e.shinys || 0, vistos = Math.max(e.shinysVistos || 0, pegos);
    r.semanaVistos += vistos; r.semanaPegos += pegos;
    if (diaDe(d) === diaDe(hoje)) { r.hojeVistos = vistos; r.hojePegos = pegos; }
  }
  return r;
}
function somarDiario(a, campo, n = 1, t = Date.now()) {
  if (!a) return;
  const e = entradaDoDia(a, t), tot = totalDa(a);
  e.conta = a.name;
  e[campo] = (e[campo] || 0) + n;
  tot[campo] = (tot[campo] || 0) + n;
  diarioSujo = true;
}
// XP (0) e tempo logado (1) de cada hora do dia, para o gráfico de evolução.
function somarHora(a, i, n, t) {
  const h = ((entradaDoDia(a, t).horas ||= {})[new Date(t).getHours()] ||= [0, 0]);
  h[i] += n;
}
function registrarDiario(a, antes, l) {
  if (!antes || !antes.logado || !l.logado) return;
  const dt = Math.min(30000, l.em - antes.em);
  if (!(dt > 0)) return;
  if (metas) metas.tempo(a.id, dt);
  somarDiario(a, 'ms', dt, l.em);
  somarHora(a, 1, dt, l.em);
  if (l.local) {
    const e = entradaDoDia(a, l.em), tot = totalDa(a);
    e.locais[l.local] = (e.locais[l.local] || 0) + dt;
    tot.locais[l.local] = (tot.locais[l.local] || 0) + dt;
  }
  if (antes.nivel && l.nivel && Number(l.nivel) > Number(antes.nivel)) somarDiario(a, 'niveis', Number(l.nivel) - Number(antes.nivel), l.em);
  else if (Number.isFinite(antes.xpFaltam) && Number.isFinite(l.xpFaltam) && antes.xpFaltam > l.xpFaltam) {
    somarDiario(a, 'xp', antes.xpFaltam - l.xpFaltam, l.em);
    somarHora(a, 0, antes.xpFaltam - l.xpFaltam, l.em);
    if (metas) metas.xp(a.id, antes.xpFaltam - l.xpFaltam);
  }
}

// ---------- Bom dia: o que cada conta fez enquanto você estava fora ----------
const LONGE_MS = 3 * 60 * 60 * 1000;   // 3 h sem olhar o app = "estava fora"
let bomDiaAberto = false;
const copiaTotais = () => JSON.parse(JSON.stringify(diario.totais || {}));
function marcarVista() { diario.marca = { em: Date.now(), totais: copiaTotais() }; diarioSujo = true; }
function montarBomDia() {
  const m = diario.marca || { em: Date.now(), totais: {} };
  const contas = config.accounts.map((a) => {
    const agora = totalDa(a), antes = m.totais[a.id] || {};
    const d = (k) => Math.max(0, (agora[k] || 0) - (antes[k] || 0));
    const locais = Object.entries(agora.locais || {}).map(([l, ms]) => [l, ms - ((antes.locais || {})[l] || 0)]).filter(([, ms]) => ms > 60000).sort((x, y) => y[1] - x[1]).slice(0, 3);
    const l = leituras.get(a.id) || {};
    return { id: a.id, nome: a.name, ms: d('ms'), xp: d('xp'), niveis: d('niveis'), shinys: d('shinys'), shinysVistos: Math.max(d('shinysVistos'), d('shinys')), reconexoes: d('reconexoes'), reaberturas: d('reaberturas'), locais, nivel: l.nivel || null, logado: !!l.logado };
  });
  return { de: m.em, ate: Date.now(), contas };
}
// Você "está olhando" quando a janela está aberta na tela e o PC teve mouse ou teclado nos últimos 2 min.
// (Só o foco não basta: o app pode ficar a noite toda em primeiro plano com ninguém na frente.)
function estaOlhando() {
  if (!win || win.isDestroyed() || !win.isVisible() || win.isMinimized()) return false;
  try { return powerMonitor.getSystemIdleTime() < 120; } catch { return win.isFocused(); }
}
// Chamado quando a janela aparece, quando o PC volta da suspensão ou do bloqueio, e a cada 30 s.
function verBomDia() {
  if (bomDiaAberto || !estaOlhando()) return;
  if (!diario.marca) { marcarVista(); return; }
  if (Date.now() - diario.marca.em < LONGE_MS) { marcarVista(); return; }
  const r = montarBomDia();
  if (!r.contas.some((c) => c.ms >= 10 * 60000)) { marcarVista(); return; } // nada que valha um resumo
  diario.bomDia = r; diarioSujo = true; bomDiaAberto = true;
  send('deck:bomdia', r);
}

// ---------- Janela ----------
let win = null, tray = null, quitting = false;
let bestiario = null; // bestiario.js
let sorte = null; // 🍀 medidor de sorte (sorte.js)
let dadosDoJogo = null; // o que muda com as versões do jogo: status, caçadas, golpes e regras de time (dados.js)
let caca = null; // 🗺 caçadas, skins, IV e fusão (caca.js)
let capturas = null, metas = null; // histórico de capturas (capturas.js) e metas (metas.js)
let album = null;     // 📸 álbum de raros (album.js)
let limpeza = null;   // 🧹 zerar capturas e apagar dados de contas que saíram (limpeza.js)
let mini = null; // 🗔 mini painel flutuante (mini.js)
let celular = null; // 📱 painel no celular (celular.js)
let extensoes = null; // 🧩 extensões do Chrome de cada conta (extensoes.js)
const views = new Map();     // id -> WebContentsView
const leituras = new Map();  // id -> última leitura da conta
const logadoDesde = new Map(); // id -> desde quando a conta está logada sem parar
const memoria = new Map();   // id -> MB que a página da conta está usando
let gameVisible = false, gameRect = null, gameCells = null;

function send(ch, payload) {
  // Janela escondida ou minimizada: ninguém vê os números. Quando ela volta, recebe tudo de uma vez.
  if (win && !win.isDestroyed() && (naTela(null) || (ch !== 'deck:state' && ch !== 'deck:leitura'))) win.webContents.send(ch, payload);
  if (mini && (ch === 'deck:state' || ch === 'deck:leitura')) mini.atualizar();
}
const account = (id) => config.accounts.find((a) => a.id === id);
function snapshot() {
  return {
    accounts: config.accounts.map((a) => ({ ...a, solta: soltas.has(a.id), leitura: leituras.get(a.id) || null, logadoDesde: logadoDesde.get(a.id) || null, memMb: memoria.get(a.id) || null, shinys: shinysDaConta(a.id), carregando: recarregando.has(a.id), limpando: limpandoAgora === a.id ? 'agora' : filaLimpar.some((f) => f.id === a.id) ? 'fila' : null })),
    selected: config.selected, max: MAX_ACCOUNTS, principal: config.principal,
    bandeja: config.bandeja, iniciarComPC: config.iniciarComPC, avisos: config.avisos,
    grade: config.grade, zoomGrade: config.zoomGrade, gradeModo: config.gradeModo, destaque: destaqueId(), vigia: config.vigia, economia: config.economia, camera: config.camera || 1, album: config.album, tiposNoJogo: config.tiposNoJogo !== false, atalhos: config.atalhos !== false, metas: metas ? metas.snapshot() : [], extensoes: extensoes ? extensoes.snapshot() : null, mini: mini ? mini.snapshot() : arrumarMini(config.mini), celular: celular ? celular.snapshot() : null,
    versao: app.getVersion(),
  };
}
const pushState = () => { if (naTela(null)) send('deck:state', snapshot()); else if (mini) mini.atualizar(); };

function createWindow() {
  const j = config.janela || {};
  win = new BrowserWindow({
    width: j.w || 1440, height: j.h || 900, x: j.x, y: j.y, minWidth: 980, minHeight: 620,
    backgroundColor: '#090a10', title: 'PokeDeck', icon: fs.existsSync(ICON) ? ICON : undefined, autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => { if (j.max) win.maximize(); if (!process.argv.includes('--escondido')) win.show(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('before-input-event', atalhoDeConta);
  win.on('closed', () => { if (soltas.size) { quitting = true; app.quit(); } }); // sem a bandeja, fechar a janela principal sai do app inteiro
  let t = null;
  const guardar = () => { clearTimeout(t); t = setTimeout(() => {
    if (!win || win.isDestroyed() || win.isMinimized()) return;
    const b = win.getNormalBounds(); config.janela = { x: b.x, y: b.y, w: b.width, h: b.height, max: win.isMaximized() }; saveConfig();
  }, 600); };
  win.on('resize', guardar); win.on('move', guardar);
  win.on('close', (e) => {
    if (quitting || !config.bandeja) return;
    e.preventDefault(); win.hide();
    if (!config.avisouBandeja) { config.avisouBandeja = true; saveConfig(); notify('O PokeDeck continua na bandeja', 'Suas contas seguem caçando. Para sair de vez, use o ícone na bandeja.'); }
  });
  for (const a of config.accounts) openAccount(a);
  if (!process.argv.includes('--escondido')) reabrirSoltas();
}

// ⟳ Recarregar: a conta volta pra página do jogo (o login fica salvo). Enquanto carrega, o cabeçalho mostra
// "Recarregando...". A 🔋 e o resto da economia voltam sozinhos quando a página termina de carregar (did-finish-load).
const recarregando = new Map(); // id -> quando começou
function recarregar(id) {
  const v = views.get(id);
  if (!v || v.webContents.isDestroyed()) return;
  const t = Date.now(); recarregando.set(id, t); pushState();
  v.webContents.loadURL(GAME).catch(() => {});
  setTimeout(() => { if (recarregando.get(id) === t && recarregando.delete(id)) pushState(); }, 60000); // se a página nunca terminar
}
function limparTodas() { for (const a of config.accounts) pedirLimpeza(a.id, 'você pediu', true); }
function recarregarTodas() { for (const a of config.accounts) recarregar(a.id); }
function createTray() {
  const img = fs.existsSync(ICON) ? nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }) : nativeImage.createEmpty();
  tray = new Tray(img);
  tray.setToolTip('PokeDeck');
  const menu = () => Menu.buildFromTemplate([
    { label: 'Abrir o PokeDeck', click: showWin },
    { label: '🗔 Mostrar ou esconder o mini painel', click: () => mini.alternar() },
    { label: '⟳ Recarregar todas as contas', click: recarregarTodas },
    { label: '🧹 Limpar a memória de todas', click: () => limparTodas() },
    { type: 'separator' },
    ...config.accounts.map((a) => { const l = leituras.get(a.id); return { label: `${a.name}: ${l && l.eta ? '⏱ ' + l.eta : l && l.logado ? 'caçando' : 'sem leitura'}`, enabled: false }; }),
    { type: 'separator' },
    { label: 'Reiniciar o PokeDeck', click: reiniciar },
    { label: 'Sair', click: () => { quitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(menu());
  tray.on('click', showWin);
  setInterval(() => { try { tray.setContextMenu(menu()); } catch {} }, 30000);
}
// Fecha e abre o app de novo, com a janela aparecendo (mesmo que ele tenha começado escondido na bandeja).
// Os dados são salvos no before-quit, igual ao "Sair".
function reiniciar() {
  // Com uma versão nova já baixada, sair instala: quem abre o app de novo é o instalador, senão os dois brigam pelos arquivos.
  if (instalarAtualizacao()) return;
  quitting = true;
  if (PORTATIL) {
    // O portátil roda de uma pasta temporária que o .exe dele apaga ao sair: espera ele terminar e abre o .exe original.
    // Vai pelo "start" do cmd porque o PowerShell iniciado direto com detached fecha na hora, sem rodar nada.
    const espera = `Wait-Process -Id ${process.ppid} -Timeout 60 -ErrorAction SilentlyContinue; Start-Process -FilePath $env:PORTABLE_EXECUTABLE_FILE`;
    spawn('cmd.exe', ['/d', '/c', `start "" /b powershell.exe -NoProfile -NonInteractive -WindowStyle Hidden -Command "${espera}"`],
      { detached: true, windowsHide: true, windowsVerbatimArguments: true, stdio: 'ignore', cwd: process.env.PORTABLE_EXECUTABLE_DIR }).unref();
  } else app.relaunch({ args: process.argv.slice(1).filter((a) => a !== '--escondido') });
  app.quit();
}
// O que o 🗔 mini painel mostra de cada conta: os mesmos números do Início, já lidos.
// A skin que a conta está usando. O nome sai do arquivo do jogo: "prof_oak-halloween.png" é Prof Oak, de Halloween.
function skinDaConta(id) {
  const l = leituras.get(id), m = /^https:\/\/pokehunt\.com\.br\/assets\/pokemon\/(?:skins\/tr|gba\/trainers)\/([a-z0-9_-]{1,60})\.png$/.exec((l && l.skin) || '');
  if (!m) return null;
  const bonito = (s) => s.replace(/_[mf]$/, '').split(/[_-]/).filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1)).join(' ');
  const exclusiva = m[1].startsWith('fundador-'), nome = m[1].replace(/^(fundador|premio)-/, ''), k = nome.indexOf('-');
  const f = l.fundador, fundador = f && /^\w{1,8}$/.test(f.numero) ? { numero: f.numero, faixa: ['ex', 'legend', 'gold', 'silver'].includes(f.faixa) ? f.faixa : 'bronze' } : null;
  return { img: l.skin, nome: bonito(k > 0 ? nome.slice(0, k) : nome), estacao: k > 0 ? bonito(nome.slice(k + 1)) : '', exclusiva, fundador };
}
// O bonequinho andando da skin em uso, pra caçada de mentirinha do 📱. É montado na página do jogo, com as figuras que o
// jogo já baixou, uma vez por skin. Se o jogo mudar e não der certo, o celular usa a figura parada.
const montarBonequinho = require('./game/bonequinho'), bonequinhos = new Map(), tentouBonequinho = new Map();
let passosPoke = {};
async function verBonequinho(id) {
  const s = skinDaConta(id), l = leituras.get(id), v = views.get(id);
  if (!s || !l.logado || !v || bonequinhos.has(s.img)) return;
  const antes = tentouBonequinho.get(s.img) || { n: 0, em: 0 };
  if (antes.n >= 3 || Date.now() - antes.em < 60000) return;
  tentouBonequinho.set(s.img, { n: antes.n + 1, em: Date.now() });
  try {
    const r = await v.webContents.executeJavaScript(`(${montarBonequinho})(${JSON.stringify(s.img)})`);
    if (!r || typeof r.folha !== 'string' || r.folha.length > 200000 || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(r.folha) || !Number.isInteger(r.quadros) || r.quadros < 1 || r.quadros > 9) return;
    bonequinhos.set(s.img, { folha: r.folha, quadros: r.quadros });
    passosPoke = Object.fromEntries(Object.entries(r.passos || {}).filter(([sp, n]) => /^[a-z0-9_-]{1,40}$/.test(sp) && Number.isInteger(n) && n > 0 && n <= 40).slice(0, 2000));
  } catch {}
}
const bonequinhoDaConta = (id) => { const s = skinDaConta(id); return (s && bonequinhos.get(s.img)) || { folha: null }; };
function contasDoMini() {
  return config.accounts.map((a) => {
    const l = leituras.get(a.id), poke = (l && l.pokemon) || {};
    let cor = 'ok', aviso = null;
    if (desafio.has(a.id)) { cor = 'warn'; aviso = '⚠ pede verificação'; }
    else if (limpandoAgora === a.id || recarregando.has(a.id)) { cor = ''; aviso = '⟳ recarregando'; }
    else if (!l) { cor = ''; aviso = 'abrindo...'; }
    else if (Date.now() - l.em > 60000) { cor = 'bad'; aviso = '⚠ sem resposta'; }
    else if (!l.logado) { const caiu = caidaDesde.has(a.id); cor = caiu ? 'bad' : 'warn'; aviso = caiu ? '⚠ caiu' : 'fora do jogo'; }
    else if (semXpAvisado.has(a.id)) { cor = 'warn'; aviso = '⚠ sem ganhar XP'; }
    return { id: a.id, nome: a.name, cor, aviso, img: poke.img || (l && l.retrato) || '', nivel: (l && l.nivel) || null, local: (l && l.local) || '', xph: (l && (l.xphMedido || l.xphPainel)) || null, eta: (l && l.eta) || null, etaAprox: !!(l && l.etaAprox), shinys: shinysDaConta(a.id).hojePegos, skin: skinDaConta(a.id) };
  });
}
// O que o Início e o 📱 painel do celular mostram: os números do mini painel, o dia de cada conta e se vale trocar de caçada.
let capturasHoje = { em: 0, dia: '', n: {} };
async function contarCapturasHoje() {
  const dia = diaDe(Date.now());
  if (capturasHoje.dia === dia && Date.now() - capturasHoje.em < 20000) return capturasHoje;
  const n = {};
  for (const x of await capturas.listar((c) => account(c.c), new Date().setHours(0, 0, 0, 0))) n[x.c] = (n[x.c] || 0) + 1;
  capturasHoje = { em: Date.now(), dia, n };
  return capturasHoje;
}
// A espécie do pokémon em campo, pra página usar a figura animada do jogo. Com skin não: a figura animada é da normal.
function especieDaImagem(poke) {
  return /\/skins\//.test((poke && poke.img) || '') ? null : especieDoPoke(poke);
}
function especieDoPoke(poke) {
  const img = (poke && poke.img) || '';
  const m = /\/(?:front|battle)\/(?:shiny\/)?([a-z0-9_]+?)(?:-back)?\.(?:png|gif)/.exec(img);
  if (m) return m[1];
  const nome = String((poke && poke.nome) || '').toLowerCase(), e = tipos.dados().especies.find((x) => x[2].toLowerCase() === nome);
  return e ? e[0] : null;
}
// O tipo do dia dá mais XP pros pokémon desse tipo (o do treinador não muda) e vira à meia-noite de Brasília.
// Vale a leitura mais nova entre as contas, desde que seja de depois da virada.
function tipoDoDia() {
  const DIA = 86400000, virada = Math.floor((Date.now() - 3 * 3600000) / DIA) * DIA + 3 * 3600000;
  const l = [...leituras.values()].filter((x) => x.tipoDia && x.em > virada + 60000).sort((a, b) => b.em - a.em)[0];
  const t = l && tipos.TIPOS.find((x) => x.jogo === l.tipoDia.tipo), pct = t ? Math.round(l.tipoDia.pct) : 0;
  return pct > 0 && pct <= 1000 ? { tipo: t.id, nome: t.nome, cor: t.cor, icone: t.jogo, pct, bonus: `+${pct}% de XP`, ate: virada + DIA } : null;
}
async function painelDoCelular() {
  const { n: pegos } = await contarCapturasHoje(), dia = diario.dias[diaDe(Date.now())] || {};
  const porDex = new Map(tipos.dados().especies.map((e) => [e[1], e[0]]));
  const tipoDia = tipoDoDia();
  const contas = contasDoMini().map((a) => {
    const l = leituras.get(a.id) || {}, e = dia[a.id] || {}, poke = l.pokemon || null, sp = especieDoPoke(poke);
    return { ...a, skin: a.skin && { ...a.skin, anda: bonequinhos.has(a.skin.img) }, xpPct: l.xpPct ?? null, hoje: { capturas: pegos[a.id] || 0, xp: e.xp || 0, ms: e.ms || 0, niveis: e.niveis || 0 },
      extras: (l.logado && resumos.get(a.id)) || null,
      bestiario: l.logado ? bestiario.cartao(a.id) : null,
      venda: (l.logado && resumosVenda.get(a.id)) || null,
      poke: poke && { nome: poke.nome, nivel: poke.nivel || '', shiny: !!poke.shiny, sp: especieDaImagem(poke), anda: sp, q: passosPoke[sp] || 0 },
      bonusDia: !!tipoDia && ((tipos.dados().especies.find((x) => x[0] === sp) || [])[3] || []).includes(tipoDia.tipo),
      selvagens: (a.local ? l.selvagens || [] : []).filter((s) => s.agora !== false).slice(0, 6).map((s) => ({ sp: porDex.get(s.dex), tipos: s.tipos, q: passosPoke[porDex.get(s.dex)] || 0 })).filter((s) => s.sp),
      conselho: conselho({ logado: !!l.logado && !a.aviso, local: a.local, xph: a.xph, medido: !!l.xphMedido, chave: chaveLocal(a.local), recordes: recordesDa(a.id) }) };
  });
  // Quem desfila no Início e no 📱: só os selvagens das caçadas em que as contas estão agora.
  const especies = [...new Set([0, 1, 2, 3, 4, 5].flatMap((i) => contas.map((a) => a.selvagens[i] && a.selvagens[i].sp)).filter(Boolean))].slice(0, 8);
  return {
    especies, tipoDia, contas,
    metas: metas.snapshot().map((m) => ({ id: m.id, tipo: m.tipo, sp: m.sp, descricao: m.descricao, pct: m.pct, cumprida: !!m.cumprida, conta: (account(m.conta) || {}).name || '', ...(m.tipo === 'bestiario' ? { feito: m.feito, limite: m.limite, preco: m.preco } : {}) })),
  };
}
// O resumo de um dia ("2026-12-22"), só com as contas que ainda estão no PokeDeck.
async function resumoDoCelular(dia) {
  const dias = Object.keys(diario.dias).sort(), hoje = diaDe(Date.now());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || dia > hoje) dia = hoje;
  const inicio = new Date(`${dia}T00:00:00`).getTime();
  const pegos = Number.isFinite(inicio) ? await capturas.listar((x) => account(x.c) && diaDe(x.t) === dia, inicio) : [];
  const doDia = (d) => config.accounts.map((a) => [a, (diario.dias[d] || {})[a.id]]);
  const contas = doDia(dia).map(([a, e = {}]) => {
    const minhas = pegos.filter((x) => x.c === a.id), local = Object.entries(e.locais || {}).sort((x, y) => y[1] - x[1])[0], l = leituras.get(a.id) || {};
    return { id: a.id, nome: a.name, sp: especieDaImagem(l.pokemon), xp: e.xp || 0, ms: e.ms || 0, niveis: e.niveis || 0, shinys: Math.max(e.shinys || 0, minhas.filter((x) => x.sh).length), quedas: e.quedas || 0, capturas: minhas.length, local: local ? local[0] : '' };
  });
  const soma = (k) => contas.reduce((s, c) => s + c[k], 0), nota = (x) => (x.sh ? 10 : 0) + 'DCBAS'.indexOf(x.tr || 'D') + (x.iv ? x.iv.reduce((s, v) => s + v, 0) / 200 : 0);
  const melhor = pegos.reduce((m, x) => (!m || nota(x) > nota(m) ? x : m), null);
  const antes = [...dias].reverse().find((d) => d < dia), depois = dias.find((d) => d > dia && d <= hoje);
  const xpAntes = antes ? doDia(antes).reduce((s, [, e]) => s + ((e && e.xp) || 0), 0) : 0;
  return {
    dia, hoje: dia === hoje, antes: antes || null, depois: depois || (dia < hoje ? hoje : null), xpAntes, contas,
    total: { xp: soma('xp'), ms: soma('ms'), niveis: soma('niveis'), shinys: soma('shinys'), quedas: soma('quedas'), capturas: soma('capturas') },
    melhor: melhor && { sp: melhor.sp, nome: nomeDaEspecie(melhor.sp), nivel: melhor.lv || null, tier: melhor.tr || null, shiny: !!melhor.sh, conta: (account(melhor.c) || {}).name || '', local: melhor.lo || '' },
  };
}
// Pergunta à página do jogo e espera a resposta (a lista de caçadas ou a troca).
const pedidos = new Map();
let nPedido = 0;
function pedirPagina(id, qual, arg, prazo) {
  const v = views.get(id);
  if (!v || v.webContents.isDestroyed() || !isGame(v.webContents.getURL())) return Promise.resolve({ ok: false, erro: 'Essa conta não está aberta no PokeDeck.' });
  return new Promise((ok) => {
    const n = ++nPedido;
    const t = setTimeout(() => { pedidos.delete(n); ok({ ok: false, erro: 'A página do jogo não respondeu.' }); }, prazo);
    pedidos.set(n, { id, fim: (r) => { clearTimeout(t); pedidos.delete(n); ok(r && typeof r === 'object' ? r : { ok: false, erro: 'A página do jogo não respondeu.' }); } });
    v.webContents.send('deck:pedido', n, qual, arg);
  });
}
async function rotasDoCelular(id, mapa) {
  const r = await pedirPagina(id, 'rotas', mapa, 20000), rec = recordesDa(id);
  if (!r.ok) return r;
  const t = tipos.dados(), porId = new Map(t.especies.map((e) => [e[0], e]));
  for (const x of r.rotas) {
    const m = rec[chaveLocal(x.nome)], vistos = (x.especies || []).map((id) => porId.get(id)).filter(Boolean), n = {};
    for (const e of vistos) for (const tipo of e[3]) n[tipo] = (n[tipo] || 0) + 1;
    x.xph = m ? m.xph : null;
    x.antigo = !!m && m.antigo;
    x.pokemon = vistos.map((e) => ({ sp: e[0], nome: e[2] }));
    x.tipos = t.tipos.filter((y) => n[y.id]).sort((a, b) => n[b.id] - n[a.id]).map(({ id, nome, cor }) => ({ id, nome, cor })); // o mais comum primeiro
    delete x.especies;
  }
  return r;
}
const trocarPeloCelular = (id, mapa, local) => pedirPagina(id, 'trocar', { mapa, local }, 40000);
// O time e a caixa de uma conta, com o que o próprio jogo calcula (HP, DPS, Força) e as regras de sinergia e combos dele.
const COMBOS = { 'Starter Trio': 'Trio inicial', Haunting: 'Assombração', 'Rock and Ground': 'Pedra e Terra', Sky: 'Céu', Mind: 'Mente', Electric: 'Elétrico' };
async function timeDoCelular(id) {
  const r = await pedirPagina(id, 'time', { op: 'ler' }, 40000);
  if (!r.ok) return r;
  const tipoDoJogo = (t) => (tipos.TIPOS.find((x) => x.jogo === t) || {}).id, porId = new Map(tipos.dados().especies.map((e) => [e[0], e]));
  const especies = {};
  for (const m of [...r.time, ...r.caixa]) {
    if (!especies[m.sp]) {
      const e = r.especies[m.sp], d = porId.get(m.sp);
      especies[m.sp] = { dex: e ? e.dex : d ? d[1] : null, nome: nomeDaEspecie(m.sp), raridade: raridadeDe(e ? e.dex : d ? d[1] : null), tipos: e ? e.tipos.map(tipoDoJogo).filter(Boolean) : d ? d[3] : [] };
    }
    const n = notaDe(m.iv, m.tb);
    m.tier = /^[SABCD]$/.test(m.tr) ? m.tr : n ? n.tier : '';
    m.soma = n ? n.soma : null;
    m.bola = m.ball; delete m.ball; delete m.tr;
  }
  const { regras } = r;
  if (regras.combos) regras.combos = regras.combos.map((c) => ({ ...c, nome: COMBOS[c.nome] || c.nome, need: c.need.map(([t, n]) => [tipoDoJogo(t), n]) }));
  if (regras.premios) regras.premios = Object.fromEntries(Object.entries(regras.premios).map(([t, p]) => [tipoDoJogo(t), p]));
  return { ...r, especies, tipos: Object.fromEntries(tipos.TIPOS.map((t) => [t.id, { nome: t.nome, cor: t.cor, jogo: t.jogo }])) };
}
const mudarPrincipal = (id, uid) => pedirPagina(id, 'time', { op: 'campo', uid }, 45000);
const mudarTime = (id, uids, antes) => pedirPagina(id, 'time', { op: 'time', uids, antes }, 45000);
// As regras das pokébolas de uma conta, com os nomes das espécies pra tela.
async function bolasDoCelular(id) {
  const r = await pedirPagina(id, 'time', { op: 'bolas-ler' }, 40000);
  return r.ok ? { ...r, especies: tipos.dados().especies.map((e) => [e[0], e[2]]) } : r;
}
const mudarBolas = (id, bolas, antes) => pedirPagina(id, 'time', { op: 'bolas', bolas, antes }, 45000);
// Prêmios, PC do jogo, Árvore do Treinador e ginásios (game/extras.js). O que aparece no cartão da conta é lido de minuto
// em minuto e guardado aqui; as telas do celular leem na hora.
const extras = require('./game/extras'), resumos = new Map(), avisouPC = new Map();
function pedirExtras(id, pedido, prazo = 25000, codigo = extras) {
  const v = views.get(id), l = leituras.get(id) || {};
  if (!v || v.webContents.isDestroyed() || !isGame(v.webContents.getURL())) return Promise.resolve({ ok: false, erro: 'Essa conta não está aberta no PokeDeck.' });
  if (!l.logado) return Promise.resolve({ ok: false, erro: 'Essa conta está fora do jogo.' });
  let t;
  const demora = new Promise((ok) => { t = setTimeout(() => ok({ ok: false, erro: 'A página do jogo não respondeu.' }), prazo); });
  return Promise.race([v.webContents.executeJavaScript(`(${codigo})(${JSON.stringify(pedido)})`), demora]).catch(() => ({ ok: false, erro: 'A página do jogo não respondeu.' })).finally(() => clearTimeout(t));
}
async function extrasDoCelular(id, pedido) {
  const r = await pedirExtras(id, pedido);
  if (!r.ok) return r;
  if (!['resumo', 'dicas'].includes(pedido.op)) lerResumo(id); // o cartão já mostra o número novo
  const tipoDoJogo = (t) => (tipos.TIPOS.find((x) => x.jogo === t) || {}).id;
  if (pedido.op === 'caixa') { const nomes = {}; for (const m of r.lista) nomes[m.sp] = nomes[m.sp] || nomeDaEspecie(m.sp); r.nomes = nomes; }
  if (pedido.op === 'ginasios') {
    for (const g of r.todos) g.tipo = tipoDoJogo(g.tipo);
    for (const m of [...r.time || [], ...(r.proximo || { time: [] }).time]) m.tipos = m.tipos.map(tipoDoJogo).filter(Boolean);
    r.tipos = Object.fromEntries(tipos.TIPOS.map((t) => [t.id, { nome: t.nome, cor: t.cor, jogo: t.jogo }]));
  }
  return r;
}
// 🗺 Caçadas (caca.js): a lista, o planejador, as skins, a nota de IV e a fusão. O mesmo pedido serve pro PC e pro celular.
// Antes de responder, confere se o jogo mudou: a lista do site com mais de 10 minutos e o código que a conta carregou. Se
// demorar, responde com o que tem, e a leitura termina por trás.
const noMaximo = (ms, ...ps) => Promise.race([Promise.allSettled(ps), new Promise((r) => setTimeout(r, ms))]);
const olharJogo = (conta, ja) => noMaximo(5000, account(conta) && (leituras.get(conta) || {}).logado ? dadosDoJogo.olhar(conta, ja) : null, caca.idadeDaLista() > (ja ? 30000 : 600000) ? caca.atualizar() : null);
async function cacadasDoDeck(p) {
  const { op, conta, id, u, novo } = p && typeof p === 'object' ? p : {}, c = String(conta || '').slice(0, 20);
  if (!['uma', 'um', 'montar', 'rodar', 'ir'].includes(op)) await olharJogo(c, novo === true);
  if (op === 'uma') return caca.uma(c, String(id || '').slice(0, 80));
  if (op === 'pokemon') return caca.pokemon(c, novo === true);
  if (op === 'um' && Number.isSafeInteger(u)) return caca.umPokemon(c, u);
  if (op === 'formacao') return caca.formacao(c, id ? String(id).slice(0, 80) : '', novo === true);
  if (op === 'rotacao') return caca.rotacao(c, id ? String(id).slice(0, 80) : '', novo === true);
  if (op === 'rodar') { // só com a confirmação da pessoa: salva os cartões de "Quem entra em campo", como a janela do jogo
    const pedido = regraOk({ op: 'salvar-campo', cartoes: p.cartoes, antes: p.antes });
    return pedido ? regrasDoCelular(c, pedido) : { ok: false, erro: 'Pedido inválido.' };
  }
  if (op === 'montar') { // só com a confirmação da pessoa: os mesmos dois pedidos da janela Equipe do jogo, um de cada vez
    const lista = (l) => Array.isArray(l) && l.length > 0 && l.length <= 6 && l.every(Number.isSafeInteger);
    if (!lista(p.uids) || !lista(p.antes) || !p.uids.includes(u)) return { ok: false, erro: 'Pedido inválido.' };
    const nao = await caca.podeMontar(c, p.uids, u);
    if (nao) return { ok: false, erro: nao };
    const r = await mudarTime(c, p.uids, p.antes), r2 = r.ok ? await mudarPrincipal(c, u) : r;
    caca.esquecer(c);
    return r.ok && !r2.ok ? { ok: false, erro: `O time mudou, mas o principal não: ${r2.erro}` } : r2;
  }
  if (op === 'ir') { // só com o toque e a confirmação da pessoa: abre a lista do jogo e clica em Mover pra cá
    if (!account(c)) return { ok: false, erro: 'Essa conta não existe mais.' };
    const r = await trocarPeloCelular(c, '*', String(id || '').slice(0, 80));
    caca.esquecer(c);
    return r;
  }
  const r = await caca.tela(c, novo === true);
  if (!r.ok) return r;
  const jogo = dadosDoJogo.resumo(), daLista = caca.mudancas(); // os pokémon trocados que vieram na lista da conta
  return { ...r, jogo: daLista && (!jogo.mudou || daLista.em > jogo.mudou.em) ? { ...jogo, mudou: daLista } : jogo };
}
const golpesEmCampo = (id) => (account(id) ? caca.golpesEmCampo(id, (leituras.get(id) || {}).selvagens) : { ok: false });
// Venda automática e evolução (game/venda.js). O resumo dos botões também é lido de minuto em minuto.
const venda = require('./game/venda'), resumosVenda = new Map();
async function lerVenda(id) {
  const r = await pedirExtras(id, { op: 'resumo' }, 20000, venda);
  if (r.ok && account(id)) resumosVenda.set(id, r); else if (!account(id) || !(leituras.get(id) || {}).logado) resumosVenda.delete(id);
}
async function vendaDoCelular(id, pedido) {
  const r = await pedirExtras(id, pedido, pedido.fazer ? 40000 : 25000, venda);
  if (!r.ok) return r;
  if (pedido.fazer) { lerVenda(id); lerResumo(id); }
  if (pedido.op === 'venda') r.nomes = Object.fromEntries([...new Set([...r.tem, ...r.regra.nao, ...Object.keys(r.regra.sp)])].map((sp) => [sp, nomeDaEspecie(sp)]));
  return r;
}
// Quem entra em campo e a prioridade dos golpes (game/regras.js), com os nomes e as cores dos tipos pra tela.
const regras = require('./game/regras');
async function regrasDoCelular(id, pedido) {
  const r = await pedirExtras(id, pedido, 40000, regras);
  return r.ok && ['campo', 'golpes'].includes(pedido.op) ? { ...r, especies: tipos.dados().especies.map((e) => [e[0], e[2]]), tipos: Object.fromEntries(tipos.TIPOS.map((t) => [t.jogo, { nome: t.nome, cor: t.cor }])) } : r;
}
const PC_QUASE = 20; // vagas
async function lerResumo(id) {
  const r = await pedirExtras(id, { op: 'resumo' }, 20000);
  if (!account(id)) return resumos.delete(id);
  if (!r.ok) return r.erro && !(leituras.get(id) || {}).logado ? resumos.delete(id) : null;
  resumos.set(id, r);
  // Avisa uma vez quando está quase cheio e outra quando lota. Só repete depois que o PC ganha espaço.
  const p = r.pc, vaga = p ? p.max - p.n : Infinity, agora = !p || p.auto || vaga > PC_QUASE ? 0 : vaga > 0 ? 1 : 2, antes = avisouPC.get(id) || 0;
  if (agora > antes) celular.avisar(agora === 2 ? `PC cheio: ${account(id).name}` : `PC quase cheio: ${account(id).name}`, agora === 2 ? 'O time segue caçando, mas parou de capturar.' : `${vaga === 1 ? 'Falta 1 vaga' : `Faltam ${vaga} vagas`} (${p.n} de ${p.max}). Quando lotar, o time para de capturar.`, `pc-${id}`);
  if (agora > antes || vaga > PC_QUASE * 2 || (antes === 2 && vaga > 5) || (p && p.auto)) avisouPC.set(id, agora);
}
async function lerResumos() {
  const { ativo, senha } = config.celular;
  if (!celular || !ativo || !senha) return;
  for (const a of config.accounts) if ((leituras.get(a.id) || {}).logado) { await lerResumo(a.id); await lerVenda(a.id); } else { resumos.delete(a.id); resumosVenda.delete(a.id); }
}
const cacadasDoCelular = () => contasDoMini().map((a) => ({
  id: a.id, nome: a.nome, agora: a.local && !a.aviso ? { local: a.local, xph: a.xph } : null,
  recordes: Object.values(recordesDa(a.id)).sort(porRitmo).map(({ local, xph, pokemon, nivel, shiny, img, quando, antigo }) => ({ local, xph, pokemon, nivel, shiny, img, quando, antigo })),
}));
function showWin() { if (!win || win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); reabrirSoltas(); }

// Os avisos que também vão pro celular: shiny, tier raro e conta fora do jogo.
function notifyCelular(title, body, assunto) { notify(title, body); if (celular) celular.avisar(title, body, assunto); }
function notify(title, body) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, icon: fs.existsSync(ICON) ? ICON : undefined, silent: false });
  n.on('click', showWin);
  n.show();
}

// ---------- Contas (páginas do jogo) ----------
const partitionOf = (id) => `persist:ph-${id}`;
const prepared = new WeakSet();
function prepareSession(ses, id) {
  if (prepared.has(ses)) return;
  prepared.add(ses);
  // Garante o user agent original no login do Google. Só os pedidos do Google passam por aqui; os dos outros sites, não.
  const URLS_GOOGLE = ['google.com', 'google.com.br', 'gstatic.com', 'googleusercontent.com', 'googleapis.com'].flatMap((d) => [`https://${d}/*`, `https://*.${d}/*`]);
  ses.webRequest.onBeforeSendHeaders({ urls: URLS_GOOGLE }, (d, cb) => {
    const h = d.requestHeaders;
    if (GOOGLE.test(hostOf(d.url))) h['User-Agent'] = ORIGINAL_UA;
    cb({ requestHeaders: h });
  });
  // 🍃 Otimização: o jogo abre as músicas inteiras na memória (até uns 40 MB cada) mesmo com a conta muda. Muda, elas nem são baixadas.
  ses.webRequest.onBeforeRequest({ urls: ['ogg', 'mp3'].map((x) => `*://${new URL(GAME).hostname}/assets/pokemon/*.${x}*`) }, (_d, cb) => {
    const a = account(id);
    cb({ cancel: !!a && !!a.otim && a.muted !== false });
  });
  ses.setPermissionRequestHandler((_wc, perm, cb) => cb(['notifications', 'clipboard-sanitized-write', 'fullscreen'].includes(perm)));
  manterLogin(ses);
}

// O login do jogo vem em cookie "de sessão" (sem data para vencer), e o Chromium apaga esse tipo ao fechar o app:
// a conta abria deslogada. Cada cookie de sessão do jogo é regravado com validade de 30 dias, para ficar no disco.
const DIAS_LOGIN = 30;
function manterLogin(ses) {
  const regravar = (c) => {
    if (!c.session || !isGame(`https://${String(c.domain || '').replace(/^\./, '')}/`)) return;
    const host = String(c.domain).replace(/^\./, '');
    ses.cookies.set({
      url: `${c.secure ? 'https' : 'http'}://${host}${c.path || '/'}`,
      name: c.name, value: c.value, path: c.path,
      ...(c.hostOnly ? {} : { domain: c.domain }),
      secure: c.secure, httpOnly: c.httpOnly,
      ...(c.sameSite && c.sameSite !== 'unspecified' ? { sameSite: c.sameSite } : {}),
      expirationDate: Math.floor(Date.now() / 1000) + DIAS_LOGIN * 86400,
    }).catch(() => {});
  };
  ses.cookies.on('changed', (_e, c, _cause, removed) => { if (!removed) regravar(c); });
  ses.cookies.get({}).then((lista) => lista.forEach(regravar)).catch(() => {});
}

function openAccount(a) {
  if (views.has(a.id)) return views.get(a.id);
  const ses = session.fromPartition(partitionOf(a.id));
  prepareSession(ses, a.id);
  const v = new WebContentsView({ webPreferences: { partition: partitionOf(a.id), preload: path.join(__dirname, 'game', 'game-preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false, spellcheck: false } });
  v.setBackgroundColor('#090a10');
  views.set(a.id, v);
  const wc = v.webContents;
  wc.setAudioMuted(a.muted !== false);
  wc.setWindowOpenHandler(({ url }) => {
    // Pop-up de login (Google, Discord...) abre como janela da própria conta; o resto vai pro navegador.
    if (trusted(url)) return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 720, autoHideMenuBar: true, parent: soltas.get(a.id) || win, webPreferences: { partition: partitionOf(a.id), contextIsolation: true, sandbox: true } } };
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => { if (!trusted(url)) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  wc.on('dom-ready', () => {
    if (isGame(wc.getURL())) wc.insertCSS(OVERLAY_CSS).catch(() => {});
    semAnimacao.delete(a.id); otimCss.delete(a.id); ritmos.delete(a.id); // a página nova não tem mais o CSS de antes
    aplicarFundo(a.id);
  });
  wc.on('did-start-loading', () => { carregouEm.set(a.id, Date.now()); ecoCss.delete(a.id); semAnimacao.delete(a.id); otimCss.delete(a.id); ritmos.delete(a.id); }); // página nova: o CSS inserido sumiu
  wc.on('did-finish-load', () => { aplicarFundo(a.id); });
  // o aviso fica pelo menos 4 s, pra dar tempo de ver (a página do jogo carrega rápido e depois entra sozinha)
  wc.on('did-stop-loading', () => { const t = recarregando.get(a.id); if (t) setTimeout(() => { if (recarregando.get(a.id) === t && recarregando.delete(a.id)) pushState(); }, Math.max(0, 4000 - (Date.now() - t))); });
  wc.on('render-process-gone', () => {
    const motivo = motivoQueda.get(a.id) || 'a página da conta fechou sozinha';
    motivoQueda.delete(a.id);
    setTimeout(() => { if (!wc.isDestroyed()) reabrir(a.id, motivo, true); }, 3000);
  });
  wc.on('unresponsive', () => {
    travadaDesde.set(a.id, Date.now());
    setTimeout(() => { if (travadaDesde.has(a.id) && !wc.isDestroyed() && config.vigia.reabrirTravada) reabrir(a.id, 'a página da conta travou', false, true); }, 30000);
  });
  wc.on('responsive', () => travadaDesde.delete(a.id));
  wc.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown' || atalhoDeConta(e, input)) return;
    if (input.key === 'F5' || (input.control && input.key.toLowerCase() === 'r')) { e.preventDefault(); recarregar(a.id); }
  });
  extensoes.abriuPagina(a.id, wc);
  // As extensões da conta carregam antes da página, senão só valeriam depois de recarregar.
  const esperar = extensoes.preparar(a.id);
  if (esperar) esperar.then(() => { if (!wc.isDestroyed()) wc.loadURL(GAME).catch(() => {}); });
  else wc.loadURL(GAME);
  layout();
  return v;
}

function closeAccount(id) {
  const v = views.get(id);
  if (!v) return;
  const s = soltas.get(id);
  if (s) { soltas.delete(id); try { s.contentView.removeChildView(v); s.destroy(); } catch {} }
  try { if (win && win.contentView.children.includes(v)) win.contentView.removeChildView(v); } catch {}
  try { v.webContents.close(); } catch {}
  views.delete(id);
  leituras.delete(id);
}

// Onde cada conta aparece: uma por vez (a selecionada) ou, com a tela dividida, cada uma na sua célula.
function boundsDe(id) {
  const s = soltas.get(id);
  if (s) { const [width, height] = s.getContentSize(); return { x: 0, y: 0, width, height }; }
  if (!gameVisible) return null;
  if (config.grade && gameCells) { const c = gameCells.find((x) => x.id === id); return c ? c.rect : null; }
  return id === config.selected && gameRect ? gameRect : null;
}
// Com a janela minimizada ou escondida na bandeja, a página sai dela: dentro, continuaria desenhando 60 quadros por
// segundo sem ninguém ver. A caçada segue igual, como nas contas do fundo.
function layout() {
  if (!win || win.isDestroyed()) return;
  for (const [id, v] of views) {
    const rect = boundsDe(id), aberta = naTela(id), s = soltas.get(id);
    if (s) {
      const dentro = s.contentView.children.includes(v);
      if (aberta) { if (!dentro) s.contentView.addChildView(v); v.setBounds(rect); } else if (dentro) s.contentView.removeChildView(v);
      aplicarFundo(id); continue;
    }
    const attached = win.contentView.children.includes(v);
    if (rect && aberta) { if (!attached) win.contentView.addChildView(v); v.setBounds(rect); }
    else if (attached) win.contentView.removeChildView(v);
    aplicarFundo(id);
  }
}

// ---------- ⧉ Janela solta: a conta sai da janela principal e fica numa só dela (segundo monitor) ----------
// É a mesma página, só muda de janela: não recarrega e a caçada nem percebe. Fechar a janela solta devolve a conta.
// Fica guardado em a.solta: { aberta, x, y, w, h, max }.
const soltas = new Map(); // id -> BaseWindow
const janelaDa = (id) => soltas.get(id) || win;
function naTela(id) { const j = janelaDa(id); return !!j && !j.isDestroyed() && j.isVisible() && !j.isMinimized(); }
function tituloDaSolta(id) {
  const s = soltas.get(id), a = account(id), l = leituras.get(id) || {};
  if (s && a) s.setTitle([a.name, l.nivel ? `nível ${l.nivel}` : '', l.eta ? `⏱ ${l.etaAprox ? '~' : ''}${l.eta}` : ''].filter(Boolean).join(' · ') + ' · PokeDeck');
}
function soltar(id) {
  const a = account(id), v = views.get(id);
  if (!a || !v || !win || win.isDestroyed()) return;
  const jaTem = soltas.get(id);
  if (jaTem) { if (jaTem.isMinimized()) jaTem.restore(); jaTem.show(); jaTem.focus(); return; }
  const g = a.solta || {};
  // O monitor onde ela estava pode ter sido desligado: só volta pro mesmo lugar se ainda houver tela ali.
  const cabe = Number.isFinite(g.x) && Number.isFinite(g.y) && screen.getAllDisplays().some(({ workArea: t }) => g.x + 80 < t.x + t.width && g.x + (g.w || 1100) > t.x + 80 && g.y >= t.y - 20 && g.y + 60 < t.y + t.height);
  const s = new BaseWindow({
    width: g.w || 1100, height: g.h || 720, ...(cabe ? { x: g.x, y: g.y } : {}), minWidth: 480, minHeight: 360,
    backgroundColor: '#090a10', title: a.name, icon: fs.existsSync(ICON) ? ICON : undefined, autoHideMenuBar: true, show: false,
  });
  s.setMenu(null);
  try { if (win.contentView.children.includes(v)) win.contentView.removeChildView(v); } catch {}
  soltas.set(id, s);
  s.contentView.addChildView(v);
  if (config.selected === id) config.selected = (config.accounts.find((x) => !soltas.has(x.id)) || a).id;
  let t = null;
  const guardar = () => { clearTimeout(t); t = setTimeout(() => {
    if (s.isDestroyed() || s.isMinimized() || !soltas.has(id)) return;
    const b = s.getNormalBounds(); a.solta = { aberta: true, x: b.x, y: b.y, w: b.width, h: b.height, max: s.isMaximized() }; saveConfig();
  }, 600); };
  s.on('resize', () => { layout(); guardar(); });
  s.on('move', guardar);
  for (const ev of ['show', 'hide', 'minimize', 'restore']) s.on(ev, () => { layout(); if (naTela(id) && s.isFocused() && !v.webContents.isDestroyed()) v.webContents.focus(); });
  for (const ev of ['focus', 'blur', 'closed']) s.on(ev, olharFoco);
  s.on('focus', () => { if (!v.webContents.isDestroyed()) v.webContents.focus(); });
  s.on('close', () => { if (!quitting) devolver(id); });
  a.solta = { ...g, aberta: true }; saveConfig();
  tituloDaSolta(id);
  layout();
  if (g.max) s.maximize();
  s.show();
  pushState();
}
// Tira a página da janela solta antes de ela fechar, senão a conta fecharia junto.
function devolver(id) {
  const s = soltas.get(id), v = views.get(id), a = account(id);
  if (!s) return;
  soltas.delete(id);
  try { if (v) s.contentView.removeChildView(v); } catch {}
  if (a) { a.solta = { ...a.solta, aberta: false }; config.selected = id; saveConfig(); }
  layout(); pushState();
}
// Chamado ao abrir o app. Quando ele começa escondido na bandeja, espera você abrir o PokeDeck.
let soltasReabertas = false;
function reabrirSoltas() {
  if (soltasReabertas) return;
  soltasReabertas = true;
  for (const a of config.accounts) if (a.solta && a.solta.aberta) soltar(a.id);
}

// ---------- ⌨ Atalhos: Ctrl+1 a Ctrl+4 ----------
// Valem com o PokeDeck na frente (na janela principal ou numa solta), na ordem das abas. O AltGr chega como Ctrl+Alt, por isso o !alt.
function atalhoDeConta(e, input) {
  if (config.atalhos === false || input.type !== 'keyDown' || !input.control || input.alt || input.shift || input.meta) return false;
  const m = /^(?:Digit|Numpad)([1-4])$/.exec(input.code || '') || /^([1-4])$/.exec(input.key || '');
  const a = m && config.accounts[Number(m[1]) - 1];
  if (!a) return false;
  e.preventDefault();
  if (!input.isAutoRepeat) irParaConta(a.id);
  return true;
}
function irParaConta(id) {
  if (soltas.has(id)) return soltar(id);
  showWin();
  if (config.grade) { if (config.gradeModo === 'destaque') destaqueTemp = id; }
  else if (config.selected !== id) { config.selected = id; saveConfig(); }
  send('deck:irPara', 'jogo');
  layout(); pushState();
  // Vindo de outra aba, a página da conta só entra na janela depois que a tela se arruma.
  setTimeout(() => { const v = views.get(id); if (v && !v.webContents.isDestroyed() && !soltas.has(id) && win && !win.isDestroyed() && win.isFocused() && boundsDe(id)) v.webContents.focus(); }, 200);
}

// ---------- Economia: contas no fundo sem som e sem animações ----------
// 1 ms em vez de "none": o jogo só apaga da página alguns efeitos (números de dano, bolas) quando a animação termina.
// Com "none" ela nunca termina e eles iam se acumulando na memória. Já a transição tem que ser "none": 1 ms em tudo
// cria milhares de transições quando uma lista grande abre, e trava a página.
const NO_ANIM_CSS = '*, *::before, *::after { animation-duration: 1ms !important; animation-delay: 0s !important; animation-iteration-count: 1 !important; transition: none !important; }';
const semAnimacao = new Map(); // id -> chave do CSS inserido

// ---------- Ritmo de cada conta ----------
// Diz à página o quanto ela pode gastar (game-preload.js › leveGancho): fora da tela, na 🔋, muda, e quantos quadros por
// segundo o mapa desenha (0 = os do jogo). Com outro programa na frente há 20 s, vale o limite de Ajustes.
const FORA_MS = 20000;
let foraDeFoco = false, esperaFoco = null;
const temFoco = () => [win, ...soltas.values()].some((j) => j && !j.isDestroyed() && j.isFocused());
function mudarFoco(fora) {
  if (foraDeFoco === fora) return;
  foraDeFoco = fora;
  aplicarFundoTodas();
  send('deck:foco', !fora);
}
function olharFoco() {
  clearTimeout(esperaFoco);
  if (temFoco()) mudarFoco(false); else esperaFoco = setTimeout(() => mudarFoco(!temFoco()), FORA_MS);
}
const ritmos = new Map(); // id -> o último mandado
function mandarRitmo(id, wc, visivel, mudo) {
  const a = account(id), eco = querEco(a, visivel), pequena = config.grade && config.gradeModo === 'destaque' && !soltas.has(id) && id !== destaqueId();
  const limites = [a.otim || pequena ? 30 : 0, foraDeFoco ? config.economia.fpsFora : 0].filter((n) => n > 0);
  const livre = desafio.has(id) || fotografando.has(id); // a verificação do Cloudflare e o print do álbum rodam sem limite
  const r = { visivel: visivel || fotografando.has(id), eco, otim: !!a.otim, mudo, fps: livre || !limites.length ? 0 : Math.min(...limites) }, txt = JSON.stringify(r);
  if (ritmos.get(id) === txt) return;
  ritmos.set(id, txt);
  wc.send('deck:ritmo', r);
}

// ---------- 🍃 Otimização (por conta) ----------
// O jogo inteiro na tela, com o mínimo de efeitos e de memória: as opções de imagem do jogo no mínimo e menos figuras
// guardadas (game-preload.js), a interface sem sombra, vidro e animação (game/otim.css), sem carregar os sons da conta
// que está muda (prepareSession) e uma faxina que solta a memória parada sem recarregar (faxinaOtim).
// O jogo só lê essas opções ao abrir, então ligar ou desligar recarrega a conta.
const OTIM_CSS = fs.readFileSync(path.join(__dirname, 'game', 'otim.css'), 'utf8');
const otimCss = new Map(); // id -> chave do CSS inserido
function mudarOtim(a, on) {
  if (!!a.otim === !!on) return false;
  a.otim = !!on;
  saveConfig();
  return true;
}
// Pede ao Chromium pra recolher o lixo do JavaScript da página e soltar os caches (imagens, vídeo), como ele faz
// quando o PC está ficando sem memória. A página não recarrega e a caçada nem percebe.
// Vale pras contas com a 🍃 ou a 🔋 e pras que estão fora da tela (nestas, de 10 em 10 min): a que você está jogando com
// o jogo completo não é tocada, porque a faxina dá uma engasgadinha.
const FAXINA_MS = 5 * 60 * 1000;
const faxinaEm = new Map(); // id -> última faxina
let faxinando = false;
async function faxinaOtim() {
  if (faxinando) return;
  faxinando = true;
  try {
    const agora = Date.now();
    let ultima = null, jogando = false;
    for (const [id, v] of views) {
      const a = account(id), l = leituras.get(id), wc = v.webContents;
      const visivel = !!boundsDe(id) && naTela(id), leve = !!a && (a.otim || querEco(a, visivel));
      if (visivel && !leve) jogando = true;
      if (!a || (!leve && visivel) || !l || !l.logado || desafio.has(id) || wc.isDestroyed() || wc.isLoading() || wc.debugger.isAttached()) continue;
      if (agora - (carregouEm.get(id) || 0) < 60000 || agora - (faxinaEm.get(id) || 0) < FAXINA_MS * (visivel ? 1 : 2)) continue;
      faxinaEm.set(id, agora);
      await comDepurador(wc, 'HeapProfiler.collectGarbage');
      ultima = wc;
    }
    // O aviso de pouca memória vale pro app inteiro: basta um por rodada.
    if (ultima && !ultima.isDestroyed()) await comDepurador(ultima, 'Memory.simulatePressureNotification', { level: jogando ? 'moderate' : 'critical' });
  } finally { faxinando = false; }
}
async function comDepurador(wc, comando, dados = {}) {
  try { wc.debugger.attach('1.3'); await wc.debugger.sendCommand(comando, dados); } catch {}
  try { if (!wc.isDestroyed() && wc.debugger.isAttached()) wc.debugger.detach(); } catch {}
}

// ---------- Economia de energia (🔋) ----------
// Mostra só Equipe, Esta Sessão e a caçada (game/eco.css) e para o desenho do mapa (game-preload.js › leveGancho).
// A caçada continua no servidor; ao desligar, o CSS sai e o desenho volta ao normal.
const ECO_CSS = fs.readFileSync(path.join(__dirname, 'game', 'eco.css'), 'utf8');
const ecoCss = new Map(); // id -> chave do CSS inserido (null enquanto insere)
// Tamanho máximo dos painéis da 🔋 na tela (1 = o tamanho do jogo com zoom 100%). Nos quadros pequenos eles
// ficam menores que isso (cabem no quadro); o limite só segura o quadro grande e a conta sozinha.
const ECO_MAX = { pequeno: 0.7, medio: 0.9, grande: 1.3 };
const ECO_JS = (on) => `(() => {
  document.documentElement.dataset.phxEcoMax = '${ECO_MAX[config.economia.tamanho] || ECO_MAX.medio}';
  document.documentElement.classList.toggle('phx-eco', ${on ? 'true' : 'false'});
  if (!${on ? 'true' : 'false'}) for (const k of [...document.documentElement.style]) if (k.startsWith('--eco-')) document.documentElement.style.removeProperty(k);
  const nome = document.querySelector('.header-character-name');
  const linha = nome && (nome.closest('.pm-top > *, .header-character, .pm-trainer, header') || nome.parentElement);
  document.querySelectorAll('.phx-eco-treinador').forEach((el) => { if (el !== linha || !${on ? 'true' : 'false'}) el.classList.remove('phx-eco-treinador'); });
  if (${on ? 'true' : 'false'} && linha) linha.classList.add('phx-eco-treinador');
  return true;
})()`;
// Conta com a verificação do Cloudflare na tela: sem 🔋 e sem "sem animações", pra caixinha aparecer e funcionar.
const desafio = new Set();
const querEco = (a, visivel) => !desafio.has(a.id) && !fotografando.has(a.id) && (!!a.eco || (!!config.economia.ecoFundo && !visivel));
function aplicarEco(id, quer) {
  const v = views.get(id);
  if (!v || v.webContents.isDestroyed()) return;
  const wc = v.webContents;
  if (!isGame(wc.getURL())) quer = false;
  const tem = ecoCss.has(id);
  if (quer && !tem) {
    ecoCss.set(id, null);
    wc.insertCSS(ECO_CSS).then((k) => { if (ecoCss.has(id)) ecoCss.set(id, k); else wc.removeInsertedCSS(k).catch(() => {}); }).catch(() => ecoCss.delete(id));
    wc.executeJavaScript(ECO_JS(true)).catch(() => {});
  } else if (!quer && tem) {
    const k = ecoCss.get(id);
    ecoCss.delete(id);
    if (k) wc.removeInsertedCSS(k).catch(() => {});
    wc.executeJavaScript(ECO_JS(false)).catch(() => {});
  } else if (quer) {
    wc.executeJavaScript(ECO_JS(true)).catch(() => {}); // a linha do treinador pode ter aparecido agora
  }
}
// Conta grande do modo destaque: a que você pôs lá agora, senão a principal (★), senão a selecionada.
let destaqueTemp = null;
const destaqueId = () => [destaqueTemp, config.principal, config.selected, ...config.accounts.map((a) => a.id)].find((id) => account(id) && !soltas.has(id)) || config.selected;
function aplicarFundo(id) {
  const a = account(id), v = views.get(id);
  if (!a || !v || v.webContents.isDestroyed()) return;
  const wc = v.webContents, visivel = !!boundsDe(id) && naTela(id);
  const mudo = a.muted !== false || (config.economia.fundoSemSom && !visivel);
  wc.setAudioMuted(mudo);
  // No modo destaque, a conta grande usa o zoom dela; as pequenas, o zoom da tela dividida.
  let zoom = config.grade && gameVisible && gameCells && !soltas.has(id) && !(config.gradeModo === 'destaque' && id === destaqueId()) ? config.zoomGrade : a.zoom || 1;
  // Com a 🔋 num quadro estreito, o jogo trocaria pro layout compacto (abaixo de 900 px a Equipe vira uma tira e a
  // Esta Sessão some). Diminuímos o zoom pra página ter pelo menos 920 px de largura; os painéis são ampliados
  // de volta pelo encaixe da economia, então não ficam menores na tela.
  const b = boundsDe(id);
  if (querEco(a, visivel) && b && b.width > 0 && b.width / zoom < 920) zoom = Math.max(0.25, b.width / 920);
  if (Math.abs(wc.getZoomFactor() - zoom) > 0.001) wc.setZoomFactor(zoom);
  aplicarEco(id, querEco(a, visivel));
  if (isGame(wc.getURL())) mandarRitmo(id, wc, visivel, mudo);
  const quer = config.economia.fundoSemAnimacao && !visivel && isGame(wc.getURL()) && !desafio.has(id);
  ligarCss(semAnimacao, id, wc, NO_ANIM_CSS, quer);
  ligarCss(otimCss, id, wc, OTIM_CSS, !!a.otim && isGame(wc.getURL()) && !desafio.has(id));
}
// Põe ou tira um CSS da página de uma conta; o mapa guarda a chave (null enquanto insere).
function ligarCss(mapa, id, wc, css, quer) {
  if (quer && !mapa.has(id)) {
    mapa.set(id, null);
    wc.insertCSS(css).then((k) => { if (mapa.has(id)) mapa.set(id, k); else wc.removeInsertedCSS(k).catch(() => {}); }).catch(() => mapa.delete(id));
  } else if (!quer && mapa.has(id)) {
    const k = mapa.get(id);
    mapa.delete(id);
    if (k) wc.removeInsertedCSS(k).catch(() => {});
  }
}
const aplicarFundoTodas = () => { for (const id of views.keys()) aplicarFundo(id); };

// ---------- Vigia: página travada ou pesada demais é reaberta ----------
const carregouEm = new Map(), travadaDesde = new Map(), reabertaEm = new Map();
const motivoQueda = new Map();
function reabrir(id, motivo, forcar = false, matar = false) {
  const a = account(id), v = views.get(id);
  if (!a || !v || v.webContents.isDestroyed()) return;
  if (!forcar && Date.now() - (reabertaEm.get(id) || 0) < 5 * 60 * 1000) return; // no máximo uma vez a cada 5 min
  reabertaEm.set(id, Date.now());
  travadaDesde.delete(id);
  if (!matar) somarDiario(a, 'reaberturas'); // com "matar", conta quando a página voltar (render-process-gone)
  // Página travada não obedece a um loadURL: fecha o processo dela e o render-process-gone reabre.
  if (matar) { motivoQueda.set(id, motivo); try { v.webContents.forcefullyCrashRenderer(); return; } catch { motivoQueda.delete(id); } }
  v.webContents.loadURL(GAME);
  if (config.avisos.travou) notify(`${a.name} foi reaberta`, `O PokeDeck reabriu a conta porque ${motivo}.`);
}
function vigiarPaginas() {
  const agora = Date.now();
  for (const [id, v] of views) {
    if (v.webContents.isDestroyed() || v.webContents.isLoading()) continue;
    // A página do jogo manda uma leitura a cada 5 s; 2 min sem nada é página parada.
    const ultimo = Math.max((leituras.get(id) || {}).em || 0, carregouEm.get(id) || 0);
    if (config.vigia.reabrirTravada && ultimo && agora - ultimo > 2 * 60 * 1000) reabrir(id, 'a página parou de responder', false, true);
  }
}
function medirMemoria() {
  const porPid = new Map();
  for (const m of app.getAppMetrics()) porPid.set(m.pid, m.memory ? m.memory.workingSetSize : 0); // KB
  for (const [id, v] of views) {
    if (v.webContents.isDestroyed()) continue;
    const kb = porPid.get(v.webContents.getOSProcessId());
    if (!kb) continue;
    const mb = Math.round(kb / 1024);
    memoria.set(id, mb);
  }
  verOtimizar();
  faxinaOtim().catch(() => {});
  pushState();
}

// ---------- 🧹 Limpar memória ----------
// A página do jogo vai acumulando memória com as horas (chega a 1 GB ou mais). O que devolve tudo é recarregar.
// Antes, limpamos o cache HTTP e o cache de código da sessão da conta. Cookies, localStorage e IndexedDB
// ficam: o login continua. A conta volta pro jogo sozinha (a reconexão clica em "Jogar grátis" e "Continuar")
// e a 🔋 volta quando a página termina de carregar. É uma conta por vez: a próxima só começa quando a anterior
// voltou logada (ou depois de 2 min). As automáticas ainda esperam 3 min entre uma e outra, e não mexem na
// conta que você está olhando agora (esperam até 30 min você parar).
const filaLimpar = []; // { id, motivo, manual, desde }
let limpandoAgora = null, ultimaLimpeza = 0;
const limpaEm = new Map(); // id -> quando foi limpa
function pedirLimpeza(id, motivo, manual = false) {
  if (!views.has(id) || limpandoAgora === id || filaLimpar.some((f) => f.id === id)) return;
  filaLimpar.push({ id, motivo, manual, desde: Date.now() });
  pushState();
  andarFila();
}
function contaEmFoco(id) {
  const s = soltas.get(id);
  if (s) return s.isFocused() && powerMonitor.getSystemIdleTime() < 120;
  if (!win || !win.isVisible() || !win.isFocused() || !estaOlhando()) return false;
  return id === (config.grade ? destaqueId() : config.selected);
}
async function andarFila() {
  if (limpandoAgora || !filaLimpar.length) return;
  const agora = Date.now();
  const i = filaLimpar.findIndex((f) => f.manual || (agora - ultimaLimpeza > 3 * 60 * 1000 && (!contaEmFoco(f.id) || agora - f.desde > 30 * 60 * 1000)));
  if (i < 0) return; // tenta de novo no próximo minuto (verOtimizar)
  const f = filaLimpar.splice(i, 1)[0];
  const v = views.get(f.id);
  if (!v || v.webContents.isDestroyed()) return andarFila();
  limpandoAgora = f.id; ultimaLimpeza = agora; pushState();
  const ses = v.webContents.session;
  try { await ses.clearCache(); } catch {}
  try { await ses.clearCodeCaches({}); } catch {}
  recarregar(f.id);
  const ini = Date.now();
  const t = setInterval(() => {
    const l = leituras.get(f.id);
    if ((l && l.logado && l.em > ini + 5000) || Date.now() - ini > 120000 || !views.has(f.id)) {
      clearInterval(t);
      limpandoAgora = null; limpaEm.set(f.id, Date.now());
      pushState();
      setTimeout(andarFila, 2000);
    }
  }, 2000);
}
function verOtimizar() {
  const { otimizarMb: mb, otimizarHoras: h } = config.economia, agora = Date.now();
  for (const [id] of views) {
    const desde = Math.max(carregouEm.get(id) || 0, limpaEm.get(id) || 0);
    if (!desde || agora - desde < 15 * 60 * 1000) continue; // acabou de carregar: dá um tempo
    const usa = memoria.get(id) || 0;
    if (mb > 0 && usa > mb) pedirLimpeza(id, `estava usando ${usa} MB`);
    else if (h > 0 && agora - desde > h * 3600 * 1000) pedirLimpeza(id, `fazia ${h} h que não limpava`);
  }
  andarFila();
}

// ---------- Leituras e avisos ----------
const caidaDesde = new Map(), semXpDesde = new Map(), semXpAvisado = new Set();
function onLeitura(id, l) {
  const a = account(id);
  if (!a || !l) return;
  const antes = leituras.get(id);
  l.em = Date.now();
  if (!l.skin && antes && antes.nick === (l.nick || antes.nick)) { l.skin = antes.skin; l.fundador = antes.fundador; } // recarregando: fica a última
  leituras.set(id, l);
  travadaDesde.delete(id);
  registrarDiario(a, antes, l);
  metas.leitura(id, l);
  tituloDaSolta(id);
  if (l.logado) { if (!logadoDesde.has(id)) logadoDesde.set(id, l.em); } else logadoDesde.delete(id);
  // Vigia: caçando e sem XP entrar há X min (o "faltam" e o nível não mudam).
  const xpMudou = !antes || antes.xpFaltam !== l.xpFaltam || antes.nivel !== l.nivel || !antes.logado;
  if (xpMudou || !l.logado || !l.local) { semXpDesde.set(id, l.em); semXpAvisado.delete(id); }
  const lim = (config.vigia.semXpMin | 0) * 60000;
  if (lim > 0 && config.avisos.semXp && !semXpAvisado.has(id) && l.em - (semXpDesde.get(id) || l.em) >= lim) {
    semXpAvisado.add(id);
    notify(`${a.name} está sem ganhar XP`, `Logada em ${l.local}, mas sem XP há ${config.vigia.semXpMin} min. Confira a caçada.`);
  }
  if (l.nick && a.name !== l.nick && a.autoNome !== false && /^Conta \d+$/.test(a.name)) { a.name = l.nick.slice(0, 24); saveConfig(); renomearRecordes(a); }
  if (antes && l.nivel && antes.nivel && Number(l.nivel) > Number(antes.nivel) && config.avisos.nivel)
    notify(`${a.name} subiu de nível!`, `Agora no nível ${l.nivel}.`);
  // Caiu: a conta estava logada e parou de mostrar o jogo por 2 min seguidos.
  if (l.logado) caidaDesde.delete(id);
  else if (antes && antes.logado && !caidaDesde.has(id)) caidaDesde.set(id, Date.now());
  if (caidaDesde.has(id) && Date.now() - caidaDesde.get(id) > 2 * 60 * 1000) {
    caidaDesde.set(id, Infinity);
    somarDiario(a, 'quedas');
    if (config.avisos.caiu) notifyCelular(`${a.name} saiu do jogo`, 'A página da conta não mostra mais o jogo. Abra o PokeDeck para conferir.', `conta-${id}`);
  }
  send('deck:leitura', { id, leitura: l });
}

function onRecorde(id, r) {
  const a = account(id);
  if (!a || !r || !r.local || !(r.xph > 0)) return false;
  const k = `${id}|${chaveLocal(r.chave || r.local)}`;
  const atual = recordes[k];
  if (r.metodo !== '1h') return false; // só a média de 1 hora conta
  const novo = { xph: Math.round(r.xph), minutos: r.minutos | 0, quando: Date.now() };
  if (atual && atual.metodo === '1h' && !superaRecorde(novo, atual)) return false;
  if (atual && !recordeAntigo(novo)) guardarAntigo(k);
  recordes[k] = { metodo: '1h',
    local: String(r.local).slice(0, 80), xph: Math.round(r.xph), rotulo: String(r.rotulo || 'XP/h').slice(0, 30), minutos: r.minutos | 0,
    pokemon: String(r.pokemon || '?').slice(0, 40), nivel: String(r.nivel || '').slice(0, 20), shiny: !!r.shiny,
    img: /^(https?:|data:image\/)/.test(r.img || '') ? String(r.img).slice(0, 2000) : '', quando: Date.now(),
    contaId: id, conta: a.name,
  };
  saveRecordes();
  avisarRecordes();
  return true;
}

// Shiny capturado pela própria conta: o contador ✦ do painel da sessão subiu.
// (O cartão dourado que o servidor mostra quando OUTRA pessoa pega um shiny não conta.)
function onShiny(id, s) {
  const a = account(id);
  if (!a || !s) return;
  const nome = String(s.nome || '').trim().slice(0, 40);
  const qtd = Math.max(1, Math.min(99, s.qtd | 0));
  somarDiario(a, 'shinys', qtd);
  pushState();
  if (!config.avisos.shiny || Date.now() - (shinyJaAvisado.get(id) || 0) < 20000) return; // o aviso da captura por tier já disse que era shiny
  const oque = nome ? `um ${nome} shiny` : qtd > 1 ? `${qtd} shinys` : 'um shiny';
  notifyCelular(`✦ ${a.name} capturou ${oque}!`, s.local ? `Em ${String(s.local).slice(0, 80)}.` : 'Confira na conta.');
}

// Pokémon de tier alto: apareceu na caçada de uma conta ou foi capturado por ela. Só avisa do tier escolhido em
// Ajustes pra cima. A página já não repete o mesmo selvagem; aqui ainda segura o mesmo pokémon (conta, espécie,
// nível e tier) por 1 min, porque a reconexão manda a lista de novo com ids novos.
const TIERS_AVISO = ['C', 'B', 'A', 'S']; // do pior pro melhor
const tierVale = (t, min) => TIERS_AVISO.includes(t) && TIERS_AVISO.indexOf(t) >= TIERS_AVISO.indexOf(min);
const ultimosTier = new Map(), shinyJaAvisado = new Map();
let nomesEspecies = null;
function nomeDaEspecie(sp) {
  if (!nomesEspecies) { try { nomesEspecies = new Map(require('./especies.json').map((e) => [e[0], e[2]])); } catch { nomesEspecies = new Map(); } }
  return nomesEspecies.get(sp) || sp;
}
const detalheTier = (s) => `${s.shiny ? '✦ ' : ''}${String(s.nome || '').trim().slice(0, 40) || nomeDaEspecie(String(s.sp || '').slice(0, 40)) || 'pokémon'}${Number.isFinite(s.nivel) ? ` Lv ${s.nivel}` : ''}`;
const emLocal = (s) => (s.local ? ` em ${String(s.local).slice(0, 80)}` : '');
function onTierVisto(id, s) {
  sorte.visto(id, s);
  if (album) album.visto(id, s);
  const a = account(id);
  if (!a || !s || !config.avisos.tierS || !tierVale(s.tier, config.avisos.tierMin)) return;
  const qual = detalheTier(s), k = `${id}|${s.tier}|${qual}`, agora = Date.now();
  if (agora - (ultimosTier.get(k) || 0) < 60000) return;
  for (const [x, em] of ultimosTier) if (agora - em >= 60000) ultimosTier.delete(x);
  ultimosTier.set(k, agora);
  notifyCelular(`★ Tier ${s.tier} apareceu pra ${a.name}!`, `${qual} selvagem${emLocal(s)}.`);
}
function onTierPego(id, s) {
  const a = account(id);
  if (!a || !s || !config.avisos.tierPego || !tierVale(s.tier, config.avisos.tierMinPego)) return;
  if (s.shiny) shinyJaAvisado.set(id, Date.now());
  // O jogo manda o resultado antes da animação da bola: espera um pouco pra não estragar a surpresa.
  setTimeout(() => notifyCelular(`★ ${a.name} capturou um Tier ${s.tier}!`, `${detalheTier(s)}${emLocal(s)}.`), 4000);
}

// Skin de temporada: um selvagem apareceu vestido ou a skin caiu de um vencido. O mesmo selvagem só avisa uma vez.
const skinsAvisadas = new Set();
function onSkin(id, s) {
  const a = account(id), skin = String((s && s.skin) || '');
  if (!a || !/^[\w-]{3,64}$/.test(skin) || config.avisos.skin === false) return;
  if (!s.caiu) {
    const k = `${id}|${s.bicho}`;
    if (skinsAvisadas.has(k)) return;
    skinsAvisadas.add(k);
    if (skinsAvisadas.size > 500) skinsAvisadas.delete(skinsAvisadas.values().next().value);
  }
  const nome = caca.nomeDaSkin(skin);
  if (s.caiu) notifyCelular(`🎁 ${a.name} ganhou uma skin!`, `Caiu a skin ${nome}${emLocal(s)}. Ela fica guardada na conta até você vestir.`);
  else notifyCelular(`🎁 Skin rara apareceu pra ${a.name}!`, `${nome}${Number.isFinite(s.nivel) ? ` Lv ${s.nivel}` : ''} selvagem${emLocal(s)}. Capturando, a skin vem junto.`);
}

// Toda captura entra no histórico (aba Capturas) e conta pras metas.
function onCaptura(id, s) {
  if (album) album.pego(id, s);
  const x = capturas.guardar(id, s);
  if (!x) return;
  sorte.captura(id, s);
  metas.captura(x);
  send('deck:captura', { id });
}
// Os detalhes de uma captura, pra ficha que abre na aba Capturas e no celular. O que não foi guardado vem null.
async function fichaDaCaptura(q) {
  const f = await capturas.ficha({ t: Number(q && q.t), c: String((q && q.c) || ''), sp: String((q && q.sp) || '') });
  if (!f) return null;
  const { x, ...resto } = f, e = tipos.dados().especies.find((y) => y[0] === x.sp), nota = notaDe(x.iv, x.tb);
  return {
    ...resto, nota, sp: x.sp, nome: nomeDaEspecie(x.sp), nivel: x.lv ?? null, iv: x.iv || null, tier: x.tr || (nota ? nota.tier : ''), shiny: !!x.sh,
    local: x.lo || '', t: x.t, conta: (account(x.c) || {}).name || x.n || 'Conta removida', bola: x.bo || null, chance: x.ch ?? null,
    dex: e ? e[1] : null, raridade: e ? raridadeDe(e[1]) : null, tipos: e ? e[3].map((t) => tipos.TIPOS.find((y) => y.id === t)).filter(Boolean) : [],
  };
}
// Zerar a lista de capturas, pelo PC ou pelo celular. Metas, recordes, álbum e diário (Wrapped) não mudam.
const pedidoDeCapturas = (q) => ({ conta: String((q && q.conta) || '').slice(0, 20), manterRaras: !!(q && q.manterRaras) });
async function zerarCapturas(q) {
  const n = await capturas.apagar(pedidoDeCapturas(q));
  capturasHoje.em = 0; // o painel do celular conta de novo
  send('deck:captura', {});
  return n === null ? { ok: false, erro: 'O Windows não deixou apagar uma parte da lista. Tente de novo.' } : { ok: true, n };
}
// Quanto uma meta "por dia" ou "por semana" já tem quando é criada: o que o diário e o histórico contaram no período.
async function inicialDaMeta(m, serve) {
  const r = { feito: 0, ms: 0 }, ids = m.conta ? [m.conta] : config.accounts.map((a) => a.id);
  for (const d = new Date(m.inicio); d.getTime() <= Date.now(); d.setDate(d.getDate() + 1)) for (const id of ids) {
    const e = (diario.dias[diaDe(d)] || {})[id];
    if (e) { r.ms += e.ms || 0; if (m.tipo === 'xp') r.feito += e.xp || 0; }
  }
  if (m.tipo === 'captura') r.feito = await capturas.contar(serve, m.inicio);
  return r;
}

// 🔭 Câmera do mapa (todas as contas): pelo controle em Ajustes ou pela rodinha do mouse em cima do mapa.
// 📸 Print da conta pro álbum de raros. O Electron só fotografa página que está numa janela aberta: a conta que está no
// fundo entra por um instante numa janela invisível, fora da tela, e sai em seguida (funciona com o app na bandeja). Com a 🔋 ligada não há mapa pra fotografar, então
// ela é desligada durante o print; na conta que está na tela isso pisca, e por isso lá só vale pra shiny e Tier A ou S.
// O print é recortado em volta do pokémon (apareceu) ou do cartão de captura do jogo (foto.js).
// Volta null quando não dá (o pokémon já sumiu, mapa carregando, página caída, verificação do Cloudflare, janela que não desenha): o álbum usa a figura.
const fotografando = new Set();
let filaFotos = Promise.resolve();
function fotografar(id, raro, momento, alvo) {
  const vez = filaFotos.then(() => fotografarAgora(id, raro, momento, alvo));
  filaFotos = vez.catch(() => {});
  return vez;
}
// A captura sai no cartão "X capturado!" do jogo, que demora alguns segundos (as bolas entram em fila) e some logo.
let cartoes = 0;
async function esperarCartao(id, d) {
  const v = views.get(id), chave = `c${++cartoes}`;
  if (!v || v.webContents.isDestroyed() || !isGame(v.webContents.getURL())) return null;
  return (await foto.esperarCartao(v.webContents, chave, d.sp, d.nome, 25000)) ? chave : null;
}
// Numa janela invisível o Chromium quase não desenha quadros, e o mapa ficaria parado. Pedir um print de 1 pixel faz ele
// desenhar um quadro de verdade; repetindo, a página anda normal enquanto o print é preparado.
async function bombear(wc, segue) {
  while (segue() && !wc.isDestroyed()) {
    await Promise.race([wc.capturePage({ x: 0, y: 0, width: 1, height: 1 }).catch(() => {}), new Promise((r) => setTimeout(r, 500))]);
    await new Promise((r) => setTimeout(r, 15));
  }
}
async function fotografarAgora(id, raro, momento, alvo) {
  const a = account(id), v = views.get(id);
  if (!a || !v || !win || win.isDestroyed() || v.webContents.isDestroyed() || !isGame(v.webContents.getURL()) || desafio.has(id)) return null;
  const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
  const temLugar = !!boundsDe(id) && naTela(id), comEco = ecoCss.has(id);
  if (comEco && temLugar && naTela(id) && !raro.shiny && !tierVale(raro.tier, 'A')) return null;
  const preparar = !temLugar || comEco;
  let estudio = null;
  try {
    if (preparar) {
      fotografando.add(id);
      if (!temLugar) {
        const { width, height } = gameRect || { width: 1280, height: 720 };
        await Promise.race([foto.segurar(v.webContents), dorme(1000)]);
        if (v.webContents.isDestroyed()) return null;
        estudio = new BaseWindow({ show: false, x: -20000, y: -20000, width, height, frame: false, focusable: false, skipTaskbar: true, opacity: 0, title: 'PokeDeck' });
        estudio.setIgnoreMouseEvents(true);
        estudio.contentView.addChildView(v);
        v.setBounds({ x: 0, y: 0, width, height });
        estudio.showInactive();
        bombear(v.webContents, () => !!estudio && !estudio.isDestroyed() && estudio.contentView.children.includes(v));
      }
      aplicarFundo(id);
      await dorme(comEco ? 800 : 300); // o mapa volta a ser desenhado
      if (v.webContents.isDestroyed()) return null;
    }
    const wc = v.webContents, limite = (p, ms) => Promise.race([p, dorme(ms).then(() => null)]);
    const r = await limite(foto.preparar(wc, { momento, bicho: momento === 'visto' ? alvo : null, chave: momento === 'pego' ? alvo : null, limpar: !!estudio, prazo: 4000 }), 9000);
    if (!r || wc.isDestroyed()) return null;
    await dorme(250); // o quadro novo chega na janela
    const z = wc.getZoomFactor();
    return await limite(wc.capturePage({ x: Math.round(r.x * z), y: Math.round(r.y * z), width: Math.round(r.width * z), height: Math.round(r.height * z) }), 5000);
  } finally {
    if (!v.webContents.isDestroyed()) foto.desfazer(v.webContents).catch(() => {});
    fotografando.delete(id);
    // Se você abriu a conta no meio do print, ela já foi pra janela certa e não está mais aqui.
    if (estudio) { if (estudio.contentView.children.includes(v)) estudio.contentView.removeChildView(v); estudio.destroy(); }
    if (preparar && views.get(id) === v) layout();
  }
}

let cameraSalvar = null;
function mudarCamera(f, deQuem = null) {
  config.camera = Math.max(0.5, Math.min(1, Number(f) || 1));
  for (const v of views.values()) if (!v.webContents.isDestroyed() && v.webContents !== deQuem) v.webContents.send('deck:camera', config.camera);
}

const idOfSender = (wc) => { for (const [id, v] of views) if (v.webContents === wc) return id; return null; };

// ---------- IPC ----------
// Electron novo: clipboard.write([ClipboardItem]) com o PNG; o antigo tinha writeImage.
async function copiarImagem(img) {
  if (clipboard.writeImage) clipboard.writeImage(img);
  else await clipboard.write([new ClipboardItem({ 'image/png': new Blob([img.toPNG()], { type: 'image/png' }) })]);
}
function setupIpc() {
  // Vindos das páginas do jogo
  ipcMain.on('game:otim', (e) => { const a = account(idOfSender(e.sender)); e.returnValue = !!a && !!a.otim; }); // síncrono: tem que chegar antes de o jogo abrir
  ipcMain.on('game:leitura', (e, l) => { const id = idOfSender(e.sender); if (id) { onLeitura(id, l); verBonequinho(id); } });
  ipcMain.on('game:resposta', (e, n, r) => { const p = pedidos.get(n); if (p && p.id === idOfSender(e.sender)) p.fim(r); });
  ipcMain.on('game:recorde', (e, r) => { const id = idOfSender(e.sender); if (id) onRecorde(id, r); });
  ipcMain.handle('game:recordes', (e) => { const id = idOfSender(e.sender); return id ? recordesDa(id) : {}; });
  ipcMain.on('game:shiny', (e, sh) => { const id = idOfSender(e.sender); if (id) onShiny(id, sh); });
  ipcMain.on('game:camera', (e, f) => {
    if (!idOfSender(e.sender)) return;
    mudarCamera(f, e.sender); // a conta que girou a rodinha já aplicou sozinha
    clearTimeout(cameraSalvar); cameraSalvar = setTimeout(() => { saveConfig(); pushState(); }, 400);
  });
  ipcMain.on('game:vencidos', (e, m) => { const id = idOfSender(e.sender); if (id) sorte.vencidos(id, m); });
  ipcMain.handle('deck:sorte', (_e, q) => sorte.resumo(q && typeof q === 'object' ? q : {}));
  ipcMain.on('game:skin', (e, x) => { const id = idOfSender(e.sender); if (id) onSkin(id, x); });
  ipcMain.on('game:tierVisto', (e, t) => { const id = idOfSender(e.sender); if (id) onTierVisto(id, t); });
  ipcMain.on('game:tierPego', (e, t) => { const id = idOfSender(e.sender); if (id) onTierPego(id, t); });
  ipcMain.on('game:captura', (e, c) => { const id = idOfSender(e.sender); if (id) onCaptura(id, c); });
  ipcMain.handle('deck:capturas', (_e, q) => capturas.buscar(q && typeof q === 'object' ? q : {}));
  ipcMain.handle('deck:ficha', (_e, q) => fichaDaCaptura(q));
  ipcMain.handle('deck:capturas:quantas', (_e, q) => capturas.quantas(pedidoDeCapturas(q)));
  ipcMain.handle('deck:capturas:zerar', (_e, q) => zerarCapturas(q));
  ipcMain.handle('deck:saiu', () => limpeza.lista());
  ipcMain.handle('deck:saiu:apagar', (_e, chaves, comAlbum) => limpeza.apagar(Array.isArray(chaves) ? chaves : [], !!comAlbum));
  ipcMain.handle('deck:metas', () => metas.snapshot());
  ipcMain.handle('deck:bestiario', (_e, id) => bestiario.tudo(String(id || '')));
  ipcMain.handle('deck:inicio', async () => ({ ...(await painelDoCelular()), metas: metas.snapshot() }));
  ipcMain.handle('deck:meta:criar', async (_e, d) => ({ ...(await metas.criar(d && typeof d === 'object' ? d : {})), metas: metas.snapshot() }));
  ipcMain.handle('deck:meta:editar', async (_e, id, d) => ({ ...(await metas.editar(id, d && typeof d === 'object' ? d : {})), metas: metas.snapshot() }));
  ipcMain.handle('deck:meta:ajustar', async (_e, id, alvo) => ({ ...(await metas.ajustar(id, alvo)), metas: metas.snapshot() }));
  ipcMain.handle('deck:meta:apagar', (_e, id) => { metas.apagar(id); return metas.snapshot(); });
  ipcMain.handle('deck:especies', () => require('./especies.json'));
  ipcMain.handle('deck:soltar', (_e, id) => { soltar(id); return snapshot(); });
  ipcMain.handle('deck:devolver', (_e, id) => { const s = soltas.get(id); if (s) s.close(); return snapshot(); });
  ipcMain.on('game:shinyVisto', (e) => { const a = account(idOfSender(e.sender)); if (!a) return; somarDiario(a, 'shinysVistos'); pushState(); });
  ipcMain.handle('game:opcoes', () => ({ reconectar: !!config.vigia.reconectar, camera: config.camera || 1, tipos: config.tiposNoJogo !== false }));
  ipcMain.handle('game:tipos', () => tipos.dados());
  ipcMain.handle('deck:tipos', () => tipos.dados());
  ipcMain.handle('deck:cacadas', (_e, p) => cacadasDoDeck(p));
  // A aba Tipos e o bloco dentro do jogo: os golpes de quem está em campo contra os selvagens que apareceram.
  ipcMain.handle('deck:golpes', (_e, id) => golpesEmCampo(String(id || '')));
  ipcMain.handle('game:golpes', (e) => golpesEmCampo(idOfSender(e.sender)));
  ipcMain.on('game:reconectou', (e) => {
    const id = idOfSender(e.sender), a = account(id);
    // Logo depois de abrir o app o jogo sempre mostra o "Continuar": entrar aí não é queda, não avisa.
    if (Date.now() - (carregouEm.get(id) || 0) < 90000) return;
    somarDiario(a, 'reconexoes');
    if (a && config.avisos.travou) notify(`${a.name} voltou pro jogo`, 'A conexão tinha caído; o PokeDeck clicou em "Jogar grátis" e "Continuar".');
  });
  ipcMain.on('game:desafio', (e, on) => {
    const id = idOfSender(e.sender), a = account(id);
    if (!a) return;
    if (on) desafio.add(id); else desafio.delete(id);
    aplicarFundo(id);
    if (on) notifyCelular(`${a.name} pede a verificação do Cloudflare`, 'Abra essa conta no PokeDeck e clique na caixinha "confirme que você é humano".', `conta-${id}`);
    pushState();
  });
  ipcMain.on('game:precisaLogin', (e) => {
    const a = account(idOfSender(e.sender));
    if (a) notifyCelular(`${a.name} precisa entrar de novo`, 'O login dessa conta venceu. Abra o PokeDeck e entre na conta.', `conta-${a.id}`);
  });

  // Vindos da tela do app
  ipcMain.handle('deck:state', () => snapshot());
  ipcMain.handle('deck:celular:qr', (_e, ip) => celular.qr(String(ip || '')));
  ipcMain.handle('deck:celular:liberar', () => celular.liberarNoWindows());
  ipcMain.handle('deck:recordes', () => marcados());
  const retangulo = (r) => (r && r.width > 0 && r.height > 0 ? { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) } : null);
  ipcMain.handle('deck:view', (_e, visible, rect, cells) => {
    gameVisible = !!visible;
    gameRect = retangulo(rect) || gameRect;
    gameCells = Array.isArray(cells) ? cells.map((c) => ({ id: String(c.id), rect: retangulo(c.rect) })).filter((c) => c.rect && account(c.id)) : null;
    layout();
    return true;
  });
  ipcMain.handle('deck:diario', () => ({ dias: diario.dias }));
  ipcMain.handle('deck:bomdia', () => diario.bomDia || null);
  ipcMain.handle('deck:bomdia:visto', () => { bomDiaAberto = false; marcarVista(); saveDiario(); return true; });
  // Imagem do cartão (Wrapped): um recorte da própria tela do app, salvo em PNG ou copiado.
  ipcMain.handle('deck:imagem', async (_e, rect, modo, nome) => {
    const r = retangulo(rect);
    if (!r || !win) return false;
    const img = await win.webContents.capturePage(r);
    if (modo === 'copiar') {
      await copiarImagem(img);
      return true;
    }
    const s = await dialog.showSaveDialog(win, { title: 'Salvar imagem', defaultPath: path.join(app.getPath('pictures'), String(nome || 'pokedeck-wrapped').replace(/[^\w.-]+/g, '-') + '.png'), filters: [{ name: 'Imagem PNG', extensions: ['png'] }] });
    if (s.canceled || !s.filePath) return false;
    fs.writeFileSync(s.filePath, img.toPNG());
    return true;
  });
  ipcMain.handle('deck:principal', (_e, id) => {
    config.principal = config.principal === id || !account(id) ? null : id;
    fixarPrincipal(); saveConfig();
    return snapshot();
  });
  ipcMain.handle('deck:order', (_e, ids) => {
    if (Array.isArray(ids)) {
      const pos = new Map(ids.map((id, i) => [String(id), i]));
      config.accounts.sort((x, y) => (pos.has(x.id) ? pos.get(x.id) : 99) - (pos.has(y.id) ? pos.get(y.id) : 99));
      fixarPrincipal(); saveConfig();
    }
    return snapshot();
  });
  // Pôr uma conta no lugar grande do modo destaque, só enquanto durar (não muda a ★).
  ipcMain.handle('deck:destaque', (_e, id) => { if (account(id)) { destaqueTemp = id; layout(); aplicarFundoTodas(); } return snapshot(); });
  ipcMain.handle('deck:select', (_e, id) => { if (account(id)) { config.selected = id; saveConfig(); layout(); } return snapshot(); });
  ipcMain.handle('deck:add', () => {
    if (config.accounts.length >= MAX_ACCOUNTS) return snapshot();
    const a = { id: limpeza.idNovo(), name: `Conta ${config.accounts.length + 1}`, muted: true, zoom: 1 };
    config.accounts.push(a); config.selected = a.id; saveConfig(); openAccount(a);
    return snapshot();
  });
  ipcMain.handle('deck:remove', async (_e, id) => {
    const a = account(id);
    if (!a) return snapshot();
    const r = await dialog.showMessageBox(win, { type: 'warning', buttons: ['Remover', 'Cancelar'], defaultId: 1, cancelId: 1, title: 'Remover conta', message: `Remover "${a.name}" do PokeDeck?`, detail: 'O login dessa conta é apagado deste PC. A conta no jogo não muda nada.\n\nO histórico dela fica guardado, a não ser que você marque a caixinha. Também dá pra apagar depois, em Ajustes.', checkboxLabel: 'Apagar também o histórico dela no PokeDeck: diário, Wrapped, recordes, capturas e álbum', checkboxChecked: false });
    if (r.response !== 0) return snapshot();
    closeAccount(id);
    config.accounts = config.accounts.filter((x) => x.id !== id);
    capturas.contaSaiu(id, a.name); metas.contaSaiu(id); bestiario.contaSaiu(id); sorte.contaSaiu(id, a.name);
    memoria.delete(id); logadoDesde.delete(id); semAnimacao.delete(id); ecoCss.delete(id);
    fixarPrincipal();
    if (config.selected === id) config.selected = config.accounts[0] ? config.accounts[0].id : null;
    saveConfig();
    extensoes.contaSaiu(id); album.contaSaiu(id);
    limpeza.contaSaiu(id, a.name);
    if (r.checkboxChecked) await limpeza.apagar([JSON.stringify([a.name, ''])], true);
    try { await session.fromPartition(partitionOf(id)).clearStorageData(); } catch {}
    layout();
    return snapshot();
  });
  ipcMain.handle('deck:rename', (_e, id, name) => { const a = account(id); if (a && String(name || '').trim()) { a.name = String(name).trim().slice(0, 24); a.autoNome = false; saveConfig(); renomearRecordes(a); } return snapshot(); });
  ipcMain.handle('deck:eco', (_e, id, on) => { const a = account(id); if (a) { a.eco = !!on; saveConfig(); aplicarFundo(id); } return snapshot(); });
  ipcMain.handle('deck:otim', (_e, id, on) => { const a = account(id); if (a && mudarOtim(a, on)) recarregar(id); return snapshot(); });
  // Em todas: uma conta por vez, pela fila do 🧹, pra não tirar todas da caçada juntas.
  ipcMain.handle('deck:otim:todas', (_e, on) => { for (const a of config.accounts) if (mudarOtim(a, on)) pedirLimpeza(a.id, 'você mudou a Otimização', true); return snapshot(); });
  ipcMain.handle('deck:mute', (_e, id, muted) => { const a = account(id); if (a) { a.muted = !!muted; saveConfig(); aplicarFundo(id); } return snapshot(); });
  ipcMain.handle('deck:zoom', (_e, id, z) => { const a = account(id); if (a) { a.zoom = Math.max(0.5, Math.min(1.5, Number(z) || 1)); saveConfig(); aplicarFundo(id); } return snapshot(); });
  ipcMain.handle('deck:reload', (_e, id) => { recarregar(id); return snapshot(); });
  ipcMain.handle('deck:reload:todas', () => { recarregarTodas(); return snapshot(); });
  ipcMain.handle('deck:limpar', (_e, id) => { pedirLimpeza(id, 'você pediu', true); return snapshot(); });
  ipcMain.handle('deck:limpar:todas', () => { limparTodas(); return snapshot(); });
  ipcMain.handle('deck:move', (_e, id, dir) => {
    const i = config.accounts.findIndex((a) => a.id === id), j = i + (dir < 0 ? -1 : 1);
    if (i >= 0 && j >= 0 && j < config.accounts.length) { [config.accounts[i], config.accounts[j]] = [config.accounts[j], config.accounts[i]]; fixarPrincipal(); saveConfig(); }
    return snapshot();
  });
  ipcMain.handle('deck:settings', async (_e, s) => {
    if (s && typeof s === 'object') {
      if ('bandeja' in s) config.bandeja = !!s.bandeja;
      if ('iniciarComPC' in s) { config.iniciarComPC = !!s.iniciarComPC; try { app.setLoginItemSettings({ openAtLogin: config.iniciarComPC, args: ['--escondido'] }); } catch {} }
      if (s.avisos && typeof s.avisos === 'object') {
        for (const k of ['nivel', 'shiny', 'tierS', 'tierPego', 'skin', 'caiu', 'semXp', 'travou', 'meta', 'bestiario']) if (k in s.avisos) config.avisos[k] = !!s.avisos[k];
        for (const k of ['tierMin', 'tierMinPego']) if (TIERS_AVISO.includes(s.avisos[k])) config.avisos[k] = s.avisos[k];
      }
      if ('album' in s && (s.album === '' || TIERS_AVISO.includes(s.album))) config.album = s.album;
      if (s.mini && typeof s.mini === 'object') mini.mudar(s.mini);
      if (s.celular && typeof s.celular === 'object') await celular.mudar(s.celular);
      if ('camera' in s) mudarCamera(s.camera);
      if ('atalhos' in s) config.atalhos = !!s.atalhos;
      if ('tiposNoJogo' in s) { config.tiposNoJogo = !!s.tiposNoJogo; for (const v of views.values()) if (!v.webContents.isDestroyed()) v.webContents.send('deck:tiposNoJogo', config.tiposNoJogo); }
      if ('grade' in s) { config.grade = !!s.grade; destaqueTemp = null; }
      if ('gradeModo' in s) { config.gradeModo = s.gradeModo === 'destaque' ? 'destaque' : 'igual'; destaqueTemp = null; }
      if ('zoomGrade' in s) config.zoomGrade = Math.max(0.4, Math.min(1.25, Number(s.zoomGrade) || 0.67));
      if (s.vigia && typeof s.vigia === 'object') {
        if ('semXpMin' in s.vigia) config.vigia.semXpMin = Math.max(0, Math.min(240, s.vigia.semXpMin | 0));
        if ('reabrirTravada' in s.vigia) config.vigia.reabrirTravada = !!s.vigia.reabrirTravada;
        if ('reconectar' in s.vigia) config.vigia.reconectar = !!s.vigia.reconectar;
      }
      if (s.economia && typeof s.economia === 'object') {
        for (const k of ['fundoSemSom', 'fundoSemAnimacao', 'ecoFundo']) if (k in s.economia) config.economia[k] = !!s.economia[k];
        if (ECO_MAX[s.economia.tamanho]) { config.economia.tamanho = s.economia.tamanho; for (const id of ecoCss.keys()) { const v = views.get(id); if (v && !v.webContents.isDestroyed()) v.webContents.executeJavaScript(ECO_JS(true)).catch(() => {}); } }
        if ([0, 15, 30].includes(Number(s.economia.fpsFora))) config.economia.fpsFora = Number(s.economia.fpsFora);
        if ('otimizarMb' in s.economia) config.economia.otimizarMb = Math.max(0, Math.min(16000, s.economia.otimizarMb | 0));
        if ('otimizarHoras' in s.economia) config.economia.otimizarHoras = Math.max(0, Math.min(48, Number(s.economia.otimizarHoras) || 0));
      }
      saveConfig();
      layout();
    }
    return snapshot();
  });
  ipcMain.handle('deck:recorde:apagar', (_e, k) => {
    if (k === '*') recordes = {}; else delete recordes[k];
    saveRecordes();
    avisarRecordes();
    return marcados();
  });
  ipcMain.handle('deck:recorde:exportar', async () => {
    const r = await dialog.showSaveDialog(win, { title: 'Salvar recordes', defaultPath: 'pokedeck-recordes.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return false;
    fs.writeFileSync(r.filePath, JSON.stringify({ recordes }, null, 2));
    return true;
  });
  ipcMain.handle('deck:recorde:importar', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Importar recordes', properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (r.canceled || !r.filePaths[0]) return { recordes: marcados(), novos: 0 };
    let dados = {};
    try { const j = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')); dados = j.recordes || j.phxRecordes || j; } catch { return { recordes: marcados(), novos: 0, erro: 'Arquivo inválido.' }; }
    let novos = 0;
    for (const [k, v] of Object.entries(dados || {})) if (juntarRecorde(v, localDaChave(k))) novos++;
    saveRecordes();
    avisarRecordes();
    return { recordes: marcados(), novos };
  });
  ipcMain.handle('deck:abrirJogoNoNavegador', () => shell.openExternal(GAME));
}

// ---------- Início ----------
app.on('second-instance', showWin);
app.on('before-quit', () => {
  quitting = true; diarioSujo = true; saveDiario();
  if (capturas) capturas.salvar();
  if (sorte) sorte.salvar();
  if (metas) metas.salvar(true);
  for (const a of config.accounts) try { session.fromPartition(partitionOf(a.id)).cookies.flushStore(); } catch {}
});
// A conta principal fica sempre em primeiro.
function fixarPrincipal() {
  const i = config.accounts.findIndex((a) => a.id === config.principal);
  if (i > 0) config.accounts.unshift(...config.accounts.splice(i, 1));
  if (i < 0) config.principal = null;
}
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.whenReady().then(() => {
  config = readJson('pokedeck.json', DEFAULT_CONFIG);
  // Até a 0.7.7 o tier era um só pros dois avisos: quem já escolheu fica com ele nos dois.
  if (config.avisos && config.avisos.tierMin && !config.avisos.tierMinPego) config.avisos.tierMinPego = config.avisos.tierMin;
  config.avisos = { ...DEFAULT_CONFIG.avisos, ...(config.avisos || {}) };
  for (const k of ['tierMin', 'tierMinPego']) if (!TIERS_AVISO.includes(config.avisos[k])) config.avisos[k] = DEFAULT_CONFIG.avisos[k];
  if (config.album !== '' && !TIERS_AVISO.includes(config.album)) config.album = DEFAULT_CONFIG.album;
  delete config.avisos.recorde; // o aviso de recorde novo saiu na 0.1.1
  config.vigia = { ...DEFAULT_CONFIG.vigia, ...(config.vigia || {}) };
  config.economia = { ...DEFAULT_CONFIG.economia, ...(config.economia || {}) };
  if (!Array.isArray(config.accounts) || !config.accounts.length) config.accounts = DEFAULT_CONFIG.accounts.map((a) => ({ ...a }));
  config.accounts = config.accounts.slice(0, MAX_ACCOUNTS);
  config.mini = arrumarMini(config.mini);
  config.celular = arrumarCelular(config.celular);
  fixarPrincipal();
  if (config.principal) config.selected = config.principal; // abre na conta principal
  if (!account(config.selected)) config.selected = config.accounts[0].id;
  recordes = readJson('recordes.json', { recordes: {} }).recordes || {};
  migrarRecordes();
  diario = readJson('diario.json', { dias: {} });
  if (!diario.dias || typeof diario.dias !== 'object') diario = { dias: {} };
  tirarBeta();
  capturas = criarCapturas({ pasta: dataFile('capturas'), nomeDaEspecie, account, anotarErro });
  metas = criarMetas({ readJson, writeJson, notify, account, contas: () => config.accounts, leituras, nomeDaEspecie, avisar: () => config.avisos.meta !== false, inicial: inicialDaMeta, mudou: pushState, bestiario: (conta, sp, nivel) => bestiario.daMeta(conta, sp, nivel), avisarBest: notifyCelular });
  sorte = criarSorte({ readJson, writeJson, account });
  caca = criarCaca({
    readJson, writeJson,
    pagina: (id, pedido, prazo) => pedirExtras(id, pedido, prazo, require('./game/cacadas')), campoDe: (id) => pedirExtras(id, { op: 'campo' }, 40000, regras), account, logado: (id) => !!(leituras.get(id) || {}).logado, recordesDa, chaveLocal, idDoLocal: sorte.idDoLocal, chances: sorte.chancesDeTier,
    buscar: (rota) => net.fetch(new URL(rota, GAME).href, { credentials: 'omit' }).then((r) => (r.ok ? r.json() : null)),
  });
  dadosDoJogo = criarDados({ pagina: (id, pedido, prazo) => pedirExtras(id, pedido, prazo, require('./game/dados')), readJson, writeJson, anotarErro, usar: caca.mudouJogo });
  bestiario = criarBestiario({
    sorte: sorte.leitura,
    pagina: (id, pedido, prazo) => pedirExtras(id, pedido, prazo, require('./game/bestiario')), contas: () => config.accounts, account, logado: (id) => !!(leituras.get(id) || {}).logado, metas, readJson, writeJson, nomeDaEspecie,
    tiposDa: (sp) => { const e = tipos.dados().especies.find((x) => x[0] === sp), t = e && tipos.TIPOS.find((x) => x.id === e[3][0]); return t ? { cor: t.cor, tipo: t.id } : { cor: '#5fb4ff', tipo: '' }; },
    ligado: () => config.avisos.bestiario !== false, avisar: notifyCelular, mudou: pushState,
  });
  setupIpc();
  setupIpcAtualizacao();
  criarFeedback({ ipcMain, net, versao: () => app.getVersion(), janela: () => win, vistas: () => (gameVisible ? [...views.values()].filter((v) => !v.webContents.isDestroyed() && win.contentView.children.includes(v)) : []) });
  album = criarAlbum({
    ipcMain, readJson, writeJson, pasta: dataFile('album'), tierVale, minimo: () => config.album, conta: account, nomeDaEspecie, fotografar, esperarCartao,
    especieDoNome: (n) => { nomeDaEspecie(''); const e = [...nomesEspecies].find(([, nome]) => nome.toLowerCase() === n.toLowerCase()); return e && e[0]; },
    copiar: (arq) => copiarImagem(nativeImage.createFromPath(arq)),
    mostrar: (arq, pasta) => { if (arq) shell.showItemInFolder(arq); else shell.openPath(pasta); },
    avisar: () => send('deck:album'),
  });
  limpeza = criarLimpeza({
    contas: () => config.accounts, diario: () => diario, recordes: () => recordes, capturas, album, sorte,
    salvar: () => { diarioSujo = true; saveDiario(); saveRecordes(); fs.rmSync(dataFile('beta-antigo.json'), { force: true }); avisarRecordes(); send('deck:captura', {}); },
  });
  extensoes = criarExtensoes({ app, ipcMain, dialog, shell, session, Menu, BrowserWindow, WebContentsView, readJson, writeJson, pushState, account, contas: () => config.accounts, views, partitionOf, hostJogo: GAME_HOST, icone: fs.existsSync(ICON) ? ICON : undefined, janela: () => (win && !win.isDestroyed() ? win : null) });
  mini = criarMini({ BrowserWindow, screen, ipcMain, config: () => config, saveConfig, contas: contasDoMini, abrirConta: irParaConta, abrirApp: showWin, mudou: pushState, icone: fs.existsSync(ICON) ? ICON : undefined });
  celular = criarCelular({
    config: () => config, saveConfig, mudou: pushState, anotarErro, painel: painelDoCelular, bonequinho: bonequinhoDaConta, resumo: resumoDoCelular, cacadas: cacadasDoCelular,
    capturas: capturas.buscar, sorte: sorte.resumo, ficha: fichaDaCaptura, quantas: (conta) => capturas.quantas({ conta }), zerar: zerarCapturas, readJson, writeJson, notify, rotas: rotasDoCelular, trocar: trocarPeloCelular, time: timeDoCelular, nota: notaDe, principal: mudarPrincipal, mudarTime, bolas: bolasDoCelular, mudarBolas, extras: extrasDoCelular, caca: cacadasDoDeck, bestiario: bestiario.tudo, bestiarioPegar: bestiario.pegar, bestiarioMeta: async (d) => { const r = await metas.criar({ ...d, tipo: 'bestiario' }); if (r.ok) pushState(); return r; }, venda: vendaDoCelular, regras: regrasDoCelular, soEmCasa: true,
  });
  createWindow();
  celular.aplicar();
  setInterval(() => { lerResumos().catch((e) => anotarErro('resumo das contas', e)); }, 60000); setTimeout(() => lerResumos().catch(() => {}), 25000);
  const lerBestiario = () => bestiario.lerTodas().catch((e) => anotarErro('bestiário', e));
  setInterval(lerBestiario, 60000); setTimeout(lerBestiario, 30000);
  win.on('closed', () => mini.fechar()); // sem a bandeja, fechar o PokeDeck fecha tudo
  mini.aplicar();
  try { createTray(); } catch {}
  win.on('resize', layout);
  for (const ev of ['show', 'hide', 'minimize', 'restore']) win.on(ev, () => {
    if (!naTela(null)) devolverTeclado = true;
    layout(); send('deck:janela', naTela(null)); pushState();
    tecladoDaConta();
  });
  // A página da conta saiu da janela enquanto ela estava fechada: na volta, o teclado é dela de novo.
  let devolverTeclado = false;
  const tecladoDaConta = () => {
    if (!devolverTeclado || !naTela(null) || !win.isFocused()) return;
    devolverTeclado = false;
    const v = gameVisible && !config.grade && !soltas.has(config.selected) && views.get(config.selected);
    if (v && !v.webContents.isDestroyed()) v.webContents.focus();
  };
  win.on('focus', tecladoDaConta);
  for (const ev of ['focus', 'blur']) win.on(ev, olharFoco);
  olharFoco();
  const bomDiaJa = () => setTimeout(() => { try { verBomDia(); } catch {} }, 1500);
  for (const ev of ['focus', 'show', 'restore']) win.on(ev, bomDiaJa);
  for (const ev of ['resume', 'unlock-screen']) powerMonitor.on(ev, bomDiaJa);
  setInterval(() => { try { verBomDia(); } catch {} }, 30000);
  setInterval(saveDiario, 60000);
  setInterval(() => metas.salvar(), 60000);
  setInterval(() => sorte.salvar(), 60000);
  // As chances de Tier A e S que o jogo publica (sem login). Se não vier, valem as últimas guardadas.
  const lerChances = () => net.fetch(new URL('/api/porta/captura', GAME).href, { credentials: 'omit' }).then((r) => (r.ok ? r.json() : null)).then((d) => sorte.chances(d)).catch(() => {});
  setInterval(lerChances, 6 * 3600000); setTimeout(lerChances, 8000);
  // As caçadas do jogo: a lista do site e, com uma conta no jogo, os números do código dele. Sem novidade, custa quase nada.
  setInterval(() => caca.atualizar(), 30 * 60000); setTimeout(() => caca.atualizar(), 12000);
  setInterval(() => { const a = config.accounts.find((x) => (leituras.get(x.id) || {}).logado); if (a) dadosDoJogo.olhar(a.id); }, 5 * 60000);
  setTimeout(() => capturas.podar(), 90000);
  setInterval(() => { try { vigiarPaginas(); } catch {} }, 30000);
  setInterval(() => { try { medirMemoria(); } catch {} }, 60000);
  setTimeout(() => { try { medirMemoria(); } catch {} }, 15000);
  iniciarAtualizacao();
});

// ---------- Atualização automática ----------
// Ninguém precisa procurar nem clicar: procura ao abrir e a cada 15 min. Assim que sai uma versão, avisa pelo
// Windows e mostra no topo a faixa "Baixar e instalar agora / Depois", enquanto já baixa em segundo plano. O clique
// instala na hora se já baixou, ou assim que terminar de baixar; sem clique, lembra uma vez por dia.
// Nunca fecha sozinho no meio da caçada: instala ao sair ou reiniciar pelo PokeDeck. Se ele fechou sem instalar
// (o PC foi desligado, por exemplo), instala logo na próxima abertura, antes de você começar.
// O portátil não consegue se substituir: nele a faixa só avisa e abre a página de download.
// Onde procurar fica em package.json › build.publish e em REPO, aqui embaixo (troque nos dois). Para testar sem publicar nada,
// POKEDECK_UPDATE_URL aponta para uma pasta servida por http com o latest.yml e o instalador.
const PORTATIL = !!process.env.PORTABLE_EXECUTABLE_FILE;
let atualizacao = { fase: 'parado', versao: null, pct: 0, portatil: PORTATIL, instalarAoBaixar: false, erro: null, checadoEm: null, pagina: null };
let updater = null, procurarAtualizacao = null;
// O instalador sai sem o bloco "build" do package.json, então o endereço fica aqui também (igual ao build.publish).
const REPO = { owner: 'AcksomMatheus', repo: 'pokedeck-app' };
const paginaDeDownload = () => `https://github.com/${REPO.owner}/${REPO.repo}/releases/latest`;
function mudarAtualizacao(m) { atualizacao = { ...atualizacao, ...m }; send('deck:update', { ...atualizacao, versaoAtual: app.getVersion(), ativo: true }); }
function iniciarAtualizacao() {
  const urlTeste = process.env.POKEDECK_UPDATE_URL;
  if (!app.isPackaged && !urlTeste) return; // rodando do código (npm start): sem atualização
  try { ({ autoUpdater: updater } = require('electron-updater')); } catch { return; }
  atualizacao.pagina = paginaDeDownload();
  if (urlTeste) {
    // Fora do app instalado, o electron-updater precisa de um app-update.yml: escrevemos um apontando pro teste.
    const yml = path.join(app.getPath('userData'), 'update-teste.yml');
    fs.writeFileSync(yml, urlTeste === 'github' ? `provider: github\nowner: ${REPO.owner}\nrepo: ${REPO.repo}\nupdaterCacheDirName: pokedeck-updater-teste\n` : `provider: generic\nurl: ${urlTeste}\nupdaterCacheDirName: pokedeck-updater-teste\n`);
    updater.forceDevUpdateConfig = true;
    updater.updateConfigPath = yml;
  }
  updater.autoDownload = !PORTATIL;
  updater.autoInstallOnAppQuit = !PORTATIL; // se você só sair pela bandeja, instala na saída
  updater.logger = null;
  const pendente = config.atualPendente || null; // versão que já estava baixada quando o PokeDeck fechou da última vez
  updater.on('checking-for-update', () => { if (atualizacao.fase !== 'disponivel') mudarAtualizacao({ fase: 'procurando', erro: null }); });
  updater.on('update-not-available', () => mudarAtualizacao({ fase: 'atual', checadoEm: Date.now() }));
  let avisada = null;
  updater.on('update-available', (i) => {
    mudarAtualizacao({ fase: PORTATIL ? 'disponivel' : 'baixando', versao: i.version, pct: 0, checadoEm: Date.now() });
    if (avisada === i.version || pendente === i.version) return;
    avisada = i.version;
    if (win && !win.isFocused()) notify(`Saiu o PokeDeck ${i.version}`, PORTATIL ? 'Clique aqui para abrir o PokeDeck e baixar a versão nova.' : 'Clique aqui para abrir o PokeDeck e escolher "Baixar e instalar agora".');
  });
  updater.on('download-progress', (p) => mudarAtualizacao({ fase: 'baixando', pct: Math.round(p.percent || 0) }));
  const abriuEm = Date.now();
  updater.on('update-downloaded', (i) => {
    mudarAtualizacao({ fase: 'pronta', versao: i.version, pct: 100 });
    config.atualPendente = i.version;
    // Uma tentativa por versão: se a instalação falhar, não fica fechando e abrindo sem parar.
    const jaNaAbertura = pendente === i.version && config.atualTentada !== i.version && Date.now() - abriuEm < 2 * 60 * 1000;
    if (jaNaAbertura) config.atualTentada = i.version;
    saveConfig();
    if (jaNaAbertura) { notify(`Atualizando para o PokeDeck ${i.version}`, 'Ele fecha e abre de novo sozinho em alguns segundos.'); instalarAtualizacao(); return; }
    if (atualizacao.instalarAoBaixar) { instalarAtualizacao(); return; }
    setInterval(() => notify(`PokeDeck ${i.version} pronto`, 'Clique em "Baixar e instalar agora" quando quiser. Ele também instala sozinho quando você sair ou abrir de novo.'), 24 * 60 * 60 * 1000);
  });
  updater.on('error', (e) => mudarAtualizacao({ fase: 'erro', instalarAoBaixar: false, erro: String((e && e.message) || e).split('\n')[0].slice(0, 160), checadoEm: Date.now() }));
  procurarAtualizacao = () => { if (atualizacao.fase !== 'baixando' && atualizacao.fase !== 'pronta') updater.checkForUpdates().catch(() => {}); };
  setTimeout(procurarAtualizacao, pendente ? 3000 : 20000);
  setInterval(procurarAtualizacao, 15 * 60 * 1000);
}
function instalarAtualizacao() {
  if (PORTATIL || !updater || atualizacao.fase !== 'pronta') return false;
  quitting = true; diarioSujo = true; saveDiario();
  for (const a of config.accounts) try { session.fromPartition(partitionOf(a.id)).cookies.flushStore(); } catch {}
  setTimeout(() => updater.quitAndInstall(true, true), 400); // instala sem perguntar e abre de novo
  return true;
}
function setupIpcAtualizacao() {
  ipcMain.handle('deck:update', () => ({ ...atualizacao, versaoAtual: app.getVersion(), ativo: !!procurarAtualizacao }));
  ipcMain.handle('deck:update:procurar', () => { if (procurarAtualizacao) procurarAtualizacao(); return !!procurarAtualizacao; });
  ipcMain.handle('deck:update:instalar', () => {
    if (atualizacao.fase === 'disponivel' || PORTATIL) { if (atualizacao.pagina) shell.openExternal(atualizacao.pagina); return false; }
    if (atualizacao.fase === 'baixando') { mudarAtualizacao({ instalarAoBaixar: true }); return true; } // instala assim que terminar de baixar
    return instalarAtualizacao();
  });
}
