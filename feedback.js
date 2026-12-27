// PokeDeck — 💬 Feedback: manda pro autor o que a pessoa escreveu e os prints que ela escolheu.
// Nada sai do PC sem o clique em Enviar. Vai junto só a versão do PokeDeck e a do Windows (a tela avisa).
const os = require('os');
const URL_FEEDBACK = 'https://pokedeck-feedback.pokedeck.workers.dev';
const ERROS = {
  muitos: 'Você já mandou vários seguidos. Tente de novo daqui a uma hora',
  cheio: 'Não cabe mais print por enquanto. Tire os prints e mande só o texto',
  print: 'Um dos prints não pôde ser enviado. Tire e coloque de novo',
  vazio: 'Escreva alguma coisa ou coloque um print',
};

function criarFeedback({ ipcMain, net, versao, janela, vistas }) {
  const url = process.env.POKEDECK_FEEDBACK || URL_FEEDBACK;

  // A tela em que a pessoa estava. O jogo é desenhado por cima da janela, então vem em pedaços: a janela e cada conta à mostra.
  // Fica só na memória da tela de Feedback, e só é enviada se a pessoa anexar.
  ipcMain.handle('deck:feedback:tela', async () => {
    const win = janela();
    if (!win || win.isDestroyed()) return null;
    const prazo = (p) => Promise.race([p.catch(() => null), new Promise((r) => setTimeout(r, 2500, null))]);
    const foto = (wc) => prazo(wc.capturePage()).then((i) => (i && !i.isEmpty() ? `data:image/jpeg;base64,${i.toJPEG(90).toString('base64')}` : null));
    const { width, height } = win.getContentBounds();
    const [base, ...jogo] = await Promise.all([foto(win.webContents), ...vistas().map(async (v) => ({ ...v.getBounds(), img: await foto(v.webContents) }))]);
    return base ? { width, height, base, jogo: jogo.filter((j) => j.img) } : null;
  });

  ipcMain.handle('deck:feedback:enviar', async (_e, d) => {
    const x = d && typeof d === 'object' ? d : {};
    const corpo = {
      tipo: String(x.tipo || ''), texto: String(x.texto || '').slice(0, 4000), contato: String(x.contato || '').slice(0, 80),
      prints: (Array.isArray(x.prints) ? x.prints : []).slice(0, 3).map((p) => String(p).replace(/^data:image\/jpeg;base64,/, '')),
      versao: versao(), sistema: `${os.type() === 'Windows_NT' ? 'Windows' : os.type()} ${os.release()}`,
    };
    try {
      const r = await net.fetch(`${url}/enviar`, { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(45000) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) return { ok: true };
      return { ok: false, erro: ERROS[j.erro] || 'O servidor não respondeu direito. Tente de novo daqui a pouco' };
    } catch {
      return { ok: false, erro: 'Sem conexão com o servidor. Confira a internet e tente de novo' };
    }
  });
}
module.exports = { criarFeedback };
