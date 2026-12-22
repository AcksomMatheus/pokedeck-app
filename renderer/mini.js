// 🗔 Mini painel: desenha os números que o app manda (mini.js no processo principal).
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const imgOk = (u) => /^(https?:|data:image\/)/.test(u || '');
// 850 · 12,3 mil · 1,25 mi
function curto(n) {
  if (!Number.isFinite(n)) return '—';
  const f = (v, casas) => v.toLocaleString('pt-BR', { maximumFractionDigits: casas });
  if (n >= 999950) return `${f(n / 1e6, 2)} mi`;
  return n >= 1000 ? `${f(n / 1000, n < 99950 ? 1 : 0)} mil` : f(n, 0);
}
let ultimo = '';
const shinysAntes = new Map(), brilhaAte = new Map();

function linha(a, m) {
  const sub = [m.nivel && a.nivel ? `Nv ${esc(a.nivel)}` : '', m.local && a.local ? esc(a.local) : ''].filter(Boolean).join(' · ');
  const nums = [
    m.xph ? `<span class="n xph">${curto(a.xph)}<small>XP/h</small></span>` : '',
    m.eta ? `<span class="n eta">${a.eta ? esc((a.etaAprox ? '~' : '') + a.eta) : '—'}<small>próx. nível</small></span>` : '',
    m.shinys ? `<span class="n shinys${a.shinys ? ' tem' : ''}">✦${a.shinys}<small>hoje</small></span>` : '',
  ].join('');
  return `<div class="conta${brilhaAte.get(a.id) > Date.now() ? ' brilha' : ''}" data-id="${esc(a.id)}" title="Abrir ${esc(a.nome)} no PokeDeck">
    <span class="foto">${imgOk(a.img) ? `<img src="${esc(a.img)}" alt="">` : ''}<i class="${esc(a.cor)}"></i></span>
    <span class="quem"><b>${esc(a.nome)}</b>${sub ? `<small>${sub}</small>` : ''}</span>
    ${a.aviso ? `<span class="aviso ${esc(a.cor)}">${esc(a.aviso)}</span>` : nums}</div>`;
}
function desenhar(d) {
  // Shiny novo: a linha da conta brilha dourado por uns segundos.
  for (const a of d.contas) {
    if (shinysAntes.has(a.id) && a.shinys > shinysAntes.get(a.id)) brilhaAte.set(a.id, Date.now() + 4800);
    shinysAntes.set(a.id, a.shinys);
  }
  const txt = JSON.stringify(d);
  if (txt === ultimo) return; // nada mudou: não redesenha
  ultimo = txt;
  document.documentElement.style.setProperty('--fundo', (100 - d.transparencia) / 100);
  $('#mini').className = d.tamanho;
  const cols = ['xph', 'eta', 'shinys'].filter((k) => d.mostrar[k]).length;
  $('#contas').style.setProperty('--cols', Math.max(1, cols));
  $('#contas').innerHTML = d.contas.map((a) => linha(a, d.mostrar)).join('') || '<div class="vazio">Nenhuma conta escolhida.<br>Marque em Ajustes › Mini painel.</div>';
}
$('#contas').addEventListener('click', (e) => { const c = e.target.closest('.conta'); if (c) window.deck.invoke('deck:mini:abrir', c.dataset.id); });
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.remove(); }, true); // imagem que não abriu: fica só o fundo
$('#m-abrir').addEventListener('click', () => window.deck.invoke('deck:mini:abrir'));
$('#m-fechar').addEventListener('click', () => window.deck.invoke('deck:mini:desligar'));

// A janela acompanha o tamanho do conteúdo.
const medir = () => { const r = $('#mini').getBoundingClientRect(); window.deck.invoke('deck:mini:tamanho', r.width, r.height); };
window.deck.on('deck:mini:dados', (d) => { desenhar(d); medir(); }); // trocar o tamanho (zoom) não dispara o ResizeObserver
window.deck.invoke('deck:mini:dados').then((d) => { desenhar(d); medir(); new ResizeObserver(medir).observe($('#mini')); });
