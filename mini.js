// 🗔 Mini painel: uma janelinha que fica por cima de tudo com os números de cada conta (XP/h, próximo nível, shinys...).
// Ela só mostra o que o PokeDeck já leu das páginas do jogo: não abre o jogo de novo nem lê nada por conta própria.
// Liga e desliga pelo botão da lateral, por Ajustes, pela bandeja ou no ✕ dela. O lugar fica guardado em config.mini.pos.
const path = require('path');

const PADRAO = {
  ativo: false,
  transparencia: 15,       // % do fundo (os números continuam nítidos)
  tamanho: 'medio',        // pequeno | medio | grande
  contasFora: [],          // ids das contas que não aparecem (conta nova já entra)
  mostrar: { nivel: true, local: false, xph: true, eta: true, shinys: true },
  pos: null,               // { x, y, w, h } de quando você soltou a janelinha
};
const TAMANHOS = ['pequeno', 'medio', 'grande'];
const MARGEM = 16;

// Junta o que estava salvo com o padrão e descarta valor estranho.
function arrumar(m) {
  const c = { ...PADRAO, ...(m && typeof m === 'object' ? m : {}) };
  c.ativo = !!c.ativo;
  const t = Number(c.transparencia);
  c.transparencia = Number.isFinite(t) ? Math.max(0, Math.min(90, Math.round(t))) : PADRAO.transparencia;
  if (!TAMANHOS.includes(c.tamanho)) c.tamanho = PADRAO.tamanho;
  c.contasFora = Array.isArray(c.contasFora) ? c.contasFora.map(String) : [];
  const mostrar = c.mostrar && typeof c.mostrar === 'object' ? c.mostrar : {};
  c.mostrar = Object.fromEntries(Object.entries(PADRAO.mostrar).map(([k, v]) => [k, k in mostrar ? !!mostrar[k] : v]));
  const p = c.pos;
  c.pos = p && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(p[k])) ? { x: p.x, y: p.y, w: p.w, h: p.h } : null;
  return c;
}
// Deixa o retângulo inteiro dentro da área da tela (sem a barra do Windows).
function dentro(b, area) {
  return {
    x: Math.round(Math.max(area.x, Math.min(b.x, area.x + area.width - b.width))),
    y: Math.round(Math.max(area.y, Math.min(b.y, area.y + area.height - b.height))),
    width: Math.round(b.width), height: Math.round(b.height),
  };
}
// Muda o tamanho sem sair do canto: perto da direita ou de baixo, cresce pro lado de dentro da tela.
function redimensionar(b, w, h, area) {
  const direita = b.x + b.width / 2 > area.x + area.width / 2, embaixo = b.y + b.height / 2 > area.y + area.height / 2;
  return dentro({ x: direita ? b.x + b.width - w : b.x, y: embaixo ? b.y + b.height - h : b.y, width: w, height: h }, area);
}

// d: { BrowserWindow, screen, ipcMain, config, saveConfig, contas(), abrirConta(id), abrirApp(), mudou() }
function criarMini(d) {
  let jan = null, posto = null, tPos = null, tDados = null;
  const cfg = () => d.config().mini;
  const viva = () => jan && !jan.isDestroyed();
  const ehMini = (e) => viva() && e.sender === jan.webContents;

  function dados() {
    const c = cfg();
    return { transparencia: c.transparencia, tamanho: c.tamanho, mostrar: c.mostrar, contas: d.contas().filter((a) => !c.contasFora.includes(a.id)) };
  }
  // Vários avisos juntos (leitura de cada conta, estado...) viram um desenho só.
  function atualizar() {
    if (!viva() || tDados) return;
    tDados = setTimeout(() => { tDados = null; if (viva()) jan.webContents.send('deck:mini:dados', dados()); }, 200);
  }
  // O sistema também avisa "mexeu" quando somos nós: por isso guardamos onde pusemos.
  function por(b) { posto = b; jan.setBounds(b); }
  function lugarInicial() {
    const p = cfg().pos;
    if (p) { const b = { x: p.x, y: p.y, width: p.w, height: p.h }; return dentro(b, d.screen.getDisplayMatching(b).workArea); }
    const a = d.screen.getPrimaryDisplay().workArea, w = 320, h = 120;
    return { x: a.x + a.width - w - MARGEM, y: a.y + a.height - h - MARGEM, width: w, height: h };
  }
  function abrir() {
    if (viva()) return;
    posto = lugarInicial();
    const j = jan = new d.BrowserWindow({
      ...posto, show: false, frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false, resizable: false,
      minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, title: 'PokeDeck: mini painel', icon: d.icone,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, spellcheck: false },
    });
    j.setAlwaysOnTop(true, 'screen-saver'); // por cima também de jogo em janela sem borda
    j.removeMenu();
    j.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    j.webContents.on('will-navigate', (e) => e.preventDefault());
    j.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.alt && i.key === 'F4') { e.preventDefault(); mudar({ ativo: false }); } });
    j.webContents.on('render-process-gone', () => { if (jan !== j) return; j.destroy(); setTimeout(aplicar, 2000); });
    j.on('move', () => {
      if (jan !== j) return;
      const b = j.getBounds();
      if (posto && Math.abs(b.x - posto.x) <= 2 && Math.abs(b.y - posto.y) <= 2) return;
      clearTimeout(tPos);
      tPos = setTimeout(() => { if (!viva()) return; const n = jan.getBounds(); cfg().pos = { x: n.x, y: n.y, w: posto.width, h: posto.height }; posto = { ...posto, x: n.x, y: n.y }; d.saveConfig(); }, 500);
    });
    j.on('closed', () => { if (jan === j) jan = null; });
    j.loadFile(path.join(__dirname, 'renderer', 'mini.html'));
  }
  function fechar() { if (viva()) jan.destroy(); jan = null; }
  function aplicar() { if (cfg().ativo) abrir(); else fechar(); }
  function mudar(m) {
    const c = d.config();
    const { pos, ...resto } = m || {}; // o lugar só muda arrastando (ou volta pro canto com recentrar)
    c.mini = arrumar({ ...c.mini, ...resto, mostrar: { ...c.mini.mostrar, ...(resto.mostrar || {}) } });
    d.saveConfig();
    aplicar();
    atualizar();
    d.mudou();
  }
  function recentrar() {
    cfg().pos = null; d.saveConfig();
    if (!viva()) return;
    const a = d.screen.getPrimaryDisplay().workArea;
    por({ ...posto, x: a.x + a.width - posto.width - MARGEM, y: a.y + a.height - posto.height - MARGEM });
  }
  // Tirou um monitor ou mudou a resolução: volta pra dentro da tela, sem esquecer o lugar que você escolheu.
  function conferirTela() {
    if (!viva()) return;
    por(cfg().pos ? { ...lugarInicial(), width: posto.width, height: posto.height } : dentro(posto, d.screen.getDisplayMatching(posto).workArea));
  }
  for (const ev of ['display-removed', 'display-added', 'display-metrics-changed']) d.screen.on(ev, conferirTela);

  d.ipcMain.handle('deck:mini:dados', () => dados());
  d.ipcMain.handle('deck:mini:tamanho', (e, w, h) => {
    if (!ehMini(e)) return;
    w = Math.max(60, Math.min(900, Math.ceil(Number(w) || 0))); h = Math.max(30, Math.min(700, Math.ceil(Number(h) || 0)));
    const b = jan.getBounds(), atual = { x: b.x, y: b.y, width: posto.width, height: posto.height };
    if (w !== posto.width || h !== posto.height) por(redimensionar(atual, w, h, d.screen.getDisplayMatching(atual).workArea));
    if (!jan.isVisible()) jan.showInactive(); // aparece já no tamanho certo e sem tirar o foco do que você está fazendo
  });
  d.ipcMain.handle('deck:mini:abrir', (_e, id) => (id ? d.abrirConta(String(id)) : d.abrirApp()));
  d.ipcMain.handle('deck:mini:desligar', () => mudar({ ativo: false }));
  d.ipcMain.handle('deck:mini:canto', () => recentrar());
  setInterval(atualizar, 15000); // pra perceber a conta que parou de responder

  return { aplicar, atualizar, fechar, mudar, alternar: () => mudar({ ativo: !cfg().ativo }), snapshot: () => { const { pos, ...c } = cfg(); return c; } };
}

module.exports = { criarMini, arrumar, dentro, redimensionar };
