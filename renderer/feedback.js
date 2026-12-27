// PokeDeck — 💬 Feedback: a pessoa escreve, junta até 3 prints e manda pro autor (feedback.js no processo principal).
// Usa $, page, toast e irPara do app.js. O que está escrito fica na tela até enviar, mesmo trocando de aba.
const FB_MAX = 3, FB_DICAS = {
  problema: 'O que você estava fazendo, o que aconteceu e o que você esperava que acontecesse?',
  ideia: 'O que você queria que o PokeDeck fizesse?',
  outro: 'Pode falar.',
};
let fbTipo = 'problema', fbPrints = [], fbTela = null, fbEnviando = false;

const fbCarregar = (src) => new Promise((ok, ruim) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ruim(new Error('imagem')); i.src = src; });
// Todo print vira JPEG de até 1600 px e uns 330 KB: leve pra enviar e ainda dá pra ler.
function fbReduzir(fonte, w, h) {
  for (let lado = 1600, q = 0.85; ;) {
    const k = Math.min(1, lado / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(fonte, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', q);
    if (url.length <= 450000 || lado < 500) return url;
    if (q > 0.6) q -= 0.12; else { lado = Math.round(lado * 0.8); q = 0.8; }
  }
}
async function fbMontarTela(t) {
  const base = await fbCarregar(t.base), k = base.naturalWidth / t.width, c = document.createElement('canvas');
  c.width = base.naturalWidth; c.height = base.naturalHeight;
  const x = c.getContext('2d');
  x.drawImage(base, 0, 0);
  for (const j of t.jogo) x.drawImage(await fbCarregar(j.img), j.x * k, j.y * k, j.width * k, j.height * k);
  return fbReduzir(c, c.width, c.height);
}

function fbDesenhar() {
  document.querySelectorAll('#fb-tipos button').forEach((b) => { const on = b.dataset.tipo === fbTipo; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $('#fb-texto').placeholder = FB_DICAS[fbTipo];
  const cheio = fbPrints.length >= FB_MAX, el = $('#fb-prints');
  el.replaceChildren(...fbPrints.map((src, i) => {
    const d = document.createElement('div'), img = new Image(), b = document.createElement('button');
    d.className = 'fb-print'; img.src = src; img.alt = `Print ${i + 1}`;
    b.type = 'button'; b.textContent = '✕'; b.title = 'Tirar este print'; b.setAttribute('aria-label', `Tirar o print ${i + 1}`);
    b.onclick = () => { fbPrints.splice(i, 1); fbDesenhar(); };
    d.append(img, b);
    return d;
  }));
  $('#fb-soltar').hidden = cheio;
  const s = $('#fb-tela');
  s.hidden = cheio || !fbTela || fbPrints.includes(fbTela);
  if (!s.hidden) $('#fb-tela img').src = fbTela;
  $('#fb-conta').textContent = `${$('#fb-texto').value.length} de 4.000`;
  const b = $('#fb-enviar');
  b.disabled = fbEnviando || (!$('#fb-texto').value.trim() && !fbPrints.length);
  b.textContent = fbEnviando ? 'Enviando...' : 'Enviar';
}
function fbPor(src) {
  if (fbPrints.length >= FB_MAX) { toast(`Cabem até ${FB_MAX} prints.`); return; }
  if (!fbPrints.includes(src)) fbPrints.push(src);
  fbDesenhar();
}
async function fbArquivos(lista) {
  const imgs = [...lista].filter((f) => /^image\//.test(f.type));
  if (!imgs.length) { if (lista.length) toast('Só dá pra mandar imagem.'); return; }
  for (const f of imgs) {
    if (fbPrints.length >= FB_MAX) { toast(`Cabem até ${FB_MAX} prints.`); break; }
    try { const b = await createImageBitmap(f); fbPor(fbReduzir(b, b.width, b.height)); b.close(); } catch { toast('Não consegui abrir essa imagem.'); }
  }
}

// Antes de trocar de tela, guarda como ela estava, pra pessoa poder anexar com um clique.
async function abrirFeedback() {
  if (page === 'feedback') return;
  const nav = $('#nav-feedback');
  if (nav.disabled) return;
  nav.disabled = true;
  try {
    const t = await window.deck.invoke('deck:feedback:tela');
    fbTela = t ? await fbMontarTela(t) : null;
  } catch { fbTela = null; }
  nav.disabled = false;
  $('#fb-pronto').hidden = true; $('#fb-form').hidden = false;
  irPara('feedback');
  fbDesenhar();
  $('#fb-texto').focus();
}

$('#nav-feedback').addEventListener('click', abrirFeedback);
document.querySelectorAll('#fb-tipos button').forEach((b) => b.addEventListener('click', () => { fbTipo = b.dataset.tipo; fbDesenhar(); }));
$('#fb-texto').addEventListener('input', fbDesenhar);
$('#fb-tela button').addEventListener('click', () => fbPor(fbTela));
$('#fb-soltar').addEventListener('click', () => $('#fb-arq').click());
$('#fb-arq').addEventListener('change', async (e) => { await fbArquivos(e.target.files); e.target.value = ''; });
document.addEventListener('paste', (e) => {
  if (page !== 'feedback' || $('#fb-form').hidden) return;
  const f = [...(e.clipboardData ? e.clipboardData.files : [])];
  if (f.length) { e.preventDefault(); fbArquivos(f); }
});
{
  const p = $('#page-feedback');
  p.addEventListener('dragover', (e) => { e.preventDefault(); $('#fb-soltar').classList.add('em-cima'); });
  p.addEventListener('dragleave', () => $('#fb-soltar').classList.remove('em-cima'));
  p.addEventListener('drop', (e) => { e.preventDefault(); $('#fb-soltar').classList.remove('em-cima'); if (!$('#fb-form').hidden) fbArquivos(e.dataTransfer.files); });
}
$('#fb-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (fbEnviando || $('#fb-enviar').disabled) return;
  fbEnviando = true; $('#fb-erro').hidden = true; $('#fb-campos').disabled = true; fbDesenhar();
  const r = await window.deck.invoke('deck:feedback:enviar', { tipo: fbTipo, texto: $('#fb-texto').value.trim(), contato: $('#fb-contato').value.trim(), prints: fbPrints }).catch(() => ({ ok: false, erro: 'Não consegui enviar. Tente de novo' }));
  fbEnviando = false; $('#fb-campos').disabled = false;
  if (r.ok) { $('#fb-texto').value = ''; fbPrints = []; fbTela = null; $('#fb-form').hidden = true; $('#fb-pronto').hidden = false; }
  else { $('#fb-erro').textContent = `${r.erro}. O que você escreveu continua aqui.`; $('#fb-erro').hidden = false; }
  fbDesenhar();
});
$('#fb-outro').addEventListener('click', () => { $('#fb-pronto').hidden = true; $('#fb-form').hidden = false; $('#fb-texto').focus(); });
