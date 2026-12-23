// 📱 Passo a passo do painel no celular: senha, Windows, QR code e o ícone na Tela de Início.
const CG_PASSOS = ['Senha', 'Windows', 'Abrir', 'Ícone', 'Pronto'];
const CG_JOGO = 'https://pokehunt.com.br/assets/pokemon';
const cg = { passo: 0, ip: '', qr: null, qrDe: '', aparelho: 'iphone', ocupado: false, msg: '' };
const cgPoke = (sp, classe = '') => `<img class="cg-poke ${classe}" src="${CG_JOGO}/battle/${sp}.gif" alt="">`;
const CG_ICONE = {
  compartilhar: '<svg viewBox="0 0 24 24" class="cg-ic"><path d="M12 15V3m0 0L8 7m4-4l4 4M7 11H5v10h14V11h-2"/></svg>',
  mais: '<svg viewBox="0 0 24 24" class="cg-ic"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8m-4-4h8"/></svg>',
  escudo: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
  cadeado: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4M12 15v2"/></svg>',
};
const cgCena = (fundo, dentro) => `<div class="cg-cena" style="--fundo:url(${CG_JOGO}/gba/battle_bg/${fundo}.png)">${dentro}</div>`;
const cgFone = (tela) => `<div class="cg-fone"><div class="cg-tela">${tela}</div></div>`;
const cgEndereco = () => `http://${cg.ip}:${state.celular.porta}`;

function cgPasso() {
  const c = state.celular;
  if (cg.passo === 0) {
    return [cgCena('gym', `<span class="cg-selo">${CG_ICONE.cadeado}</span>${cgPoke('snorlax')}`), `<h3>Escolha uma senha</h3>
      <p>Ela protege o painel: só entra quem souber. O celular pede uma vez e depois lembra.</p>
      <form id="cg-senha"><input type="password" autocomplete="new-password" minlength="6" maxlength="64" aria-label="Senha do painel" placeholder="${c.temSenha ? 'Senha nova (opcional)' : 'De 6 a 64 letras ou números'}"><button class="btn">${c.temSenha ? 'Trocar' : 'Salvar e ligar'}</button></form>
      ${c.erro ? `<p class="cg-ruim">${esc(c.erro)} Dá pra mudar a porta em Ajustes › Celular.</p>` : c.temSenha && c.ativo ? '<p class="cg-ok">✓ Senha salva e painel ligado.</p>' : c.temSenha ? '<p>A senha já existe, mas o painel está desligado.</p><button class="btn ghost" id="cg-ligar">Ligar o painel</button>' : '<p class="dim">Não use a mesma senha do jogo nem a do e-mail.</p>'}`];
  }
  if (cg.passo === 1) {
    return [cgCena('mountain', `<span class="cg-selo">${CG_ICONE.escudo}</span>${cgPoke('charizard')}`), `<h3>Libere no Windows</h3>
      <p>O Windows tem um porteiro, o firewall, que barra visitas de outros aparelhos. Clique no botão e responda <b>Sim</b> na janela que abrir.</p>
      <button class="btn" id="cg-liberar"${cg.ocupado || !c.windows ? ' disabled' : ''}>${cg.ocupado ? 'Esperando a sua resposta...' : c.liberada ? 'Liberar de novo' : 'Liberar no Windows'}</button>
      ${cg.msg ? `<p class="cg-ruim">${esc(cg.msg)}</p>` : c.liberada ? '<p class="cg-ok">✓ Liberado.</p>' : ''}
      <p class="dim">Só a porta ${c.porta} é liberada, e só pra quem está no mesmo Wi-Fi. Você não precisa mexer no roteador.</p>`];
  }
  if (cg.passo === 2) {
    const q = cg.qr, link = cgEndereco();
    const codigo = q ? `<svg class="cg-qr" viewBox="-3 -3 ${q.n + 6} ${q.n + 6}" role="img" aria-label="QR code de ${esc(link)}"><path d="${q.d}"/></svg>` : `<div class="cg-qr vazio">${c.ativo && c.temSenha ? c.enderecos.length ? '' : 'Este PC não está em nenhuma rede.' : 'Volte ao primeiro passo e ligue o painel.'}</div>`;
    return [cgCena('long_grass', `${codigo}${cgPoke('pikachu', 'canto')}`), `<h3>Abra no celular</h3>
      <ol><li>Ponha o celular no <b>mesmo Wi-Fi</b> deste PC.</li><li>Abra a <b>câmera</b> e aponte pro QR code.</li><li>Toque no link que aparecer.</li></ol>
      ${q ? `<p>Ou digite no Safari ou no Chrome:<br><b class="cg-link">${esc(link)}</b></p>` : ''}
      ${c.enderecos.length > 1 ? `<label class="cg-outro">Não abriu? Tente outro endereço: <select id="cg-ip">${c.enderecos.map((ip) => `<option${ip === cg.ip ? ' selected' : ''}>${esc(ip)}</option>`).join('')}</select></label>` : ''}
      ${c.abriu ? '<p class="cg-ok">✓ Um celular abriu o painel. Pode seguir.</p>' : '<p class="cg-espera"><i class="ball"></i>Esperando um celular abrir...</p>'}`];
  }
  if (cg.passo === 3) {
    const iphone = cg.aparelho === 'iphone';
    const l = iphone
      ? [`Com o painel aberto no <b>Safari</b>, toque em ${CG_ICONE.compartilhar} <b>Compartilhar</b>. Se não achar, ele está dentro do botão <b>•••</b>.`, `Role e toque em ${CG_ICONE.mais} <b>Adicionar à Tela de Início</b>. Se aparecer a opção de abrir como app, deixe ligada.`, 'Abra pelo <b>ícone novo</b> e digite a senha ali.']
      : ['Com o painel aberto no <b>Chrome</b>, toque nos <b>⋮</b> três pontinhos.', `Toque em ${CG_ICONE.mais} <b>Adicionar à tela inicial</b>.`, 'Abra pelo <b>ícone novo</b> e digite a senha.'];
    return [cgCena('sand', `${cgFone(`<div class="cg-grade">${'<i></i>'.repeat(7)}<i class="cg-novo"><span class="ball"></span></i></div><small>PokeDeck</small>`)}${cgPoke('clefairy', 'canto')}`), `<h3>Ponha na tela do celular</h3>
      <div class="cg-abas" role="group" aria-label="Aparelho"><button data-aparelho="iphone" aria-pressed="${iphone}">iPhone</button><button data-aparelho="android" aria-pressed="${!iphone}">Android</button></div>
      <ol>${l.map((x) => `<li>${x}</li>`).join('')}</ol>
      ${c.entrou ? '<p class="cg-ok">✓ Um celular já entrou com a senha.</p>' : ''}`];
  }
  return [cgCena('plain', `${cgPoke('ivysaur', 'tres a')}${cgPoke('pikachu', 'tres b')}${cgPoke('charizard', 'tres c')}`), `<h3>Tudo pronto!</h3>
    <p>${c.soEmCasa ? 'O painel funciona no <b>Wi-Fi de casa</b>, com o PC ligado e o PokeDeck aberto. Fora de casa ele não abre.' : 'O painel funciona com o PC ligado e o PokeDeck aberto. Fora de casa, só pelo seu endereço https.'}</p>
    ${c.soEmCasa ? '<p class="cg-nota"><b>O celular não recebe avisos.</b> iPhone e Android só deixam uma página mandar notificação quando o endereço é https, e o do Wi-Fi de casa não é. Os avisos do Windows continuam iguais.</p>' : '<p class="cg-nota"><b>Pra receber avisos,</b> abra pelo seu endereço https e toque em Ligar avisos. Pelo endereço do Wi-Fi, nem iPhone nem Android deixam.</p>'}
    <details><summary>O celular não abre a página</summary><p>Confira se os dois estão no mesmo Wi-Fi, e não na rede de visitantes. Desligue os dados móveis e a VPN do celular por um minuto. Refaça o passo do Windows. Se você usa um antivírus com firewall próprio, libere o PokeDeck nele.</p></details>
    <details><summary>Funcionava e parou</summary><p>O roteador pode ter dado outro endereço pra este PC. Leia o QR code de novo e refaça o ícone. Pra isso não se repetir, procure no roteador a opção de reservar o endereço (reserva de IP ou DHCP estático).</p></details>
    <details><summary>Esqueci a senha</summary><p>Escolha outra no primeiro passo. Os celulares que já entraram vão pedir a senha nova.</p></details>`];
}

let cgHtml = '';
async function desenharGuiaCelular() {
  const el = $('#cel-guia');
  if (!el.open) return;
  const c = state.celular, ultimo = cg.passo === CG_PASSOS.length - 1;
  if (!c.enderecos.includes(cg.ip)) cg.ip = c.enderecos[0] || '';
  const de = cg.ip && c.ativo && c.temSenha ? cgEndereco() : '';
  if (de !== cg.qrDe) { cg.qrDe = de; cg.qr = null; if (de) window.deck.invoke('deck:celular:qr', cg.ip).then((q) => { if (cg.qrDe === de) { cg.qr = q; desenharGuiaCelular(); } }); }
  const [arte, texto] = cgPasso(), trava = !c.temSenha || !c.ativo;
  const html = `<header><h2 id="cg-titulo">PokeDeck no celular</h2><button class="icon-btn" id="cg-x" aria-label="Fechar">✕</button></header>
    <ol class="cg-trilha">${CG_PASSOS.map((n, i) => `<li class="${i < cg.passo ? 'foi' : i === cg.passo ? 'on' : ''}"${i === cg.passo ? ' aria-current="step"' : ''}><i></i>${n}</li>`).join('')}</ol>
    <div class="cg-corpo">${arte}<div class="cg-texto">${texto}</div></div>
    <footer><button class="btn ghost" id="cg-volta"${cg.passo ? '' : ' hidden'}>Voltar</button><span></span><button class="btn" id="cg-vai"${trava ? ' disabled' : ''}>${ultimo ? 'Fechar' : 'Continuar'}</button></footer>`;
  if (html === cgHtml) return; // redesenhar à toa apagaria a senha que está sendo digitada
  cgHtml = html; el.innerHTML = html;
}
function abrirGuiaCelular() {
  Object.assign(cg, { passo: 0, msg: '', qrDe: '' }); cgHtml = '';
  if (!$('#cel-guia').open) $('#cel-guia').showModal();
  desenharGuiaCelular();
}
function cgIr(n) { cg.passo = n; cg.msg = ''; desenharGuiaCelular(); }
$('#cel-guia').addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'cg-x' || (b.id === 'cg-vai' && cg.passo === CG_PASSOS.length - 1)) return $('#cel-guia').close();
  if (b.id === 'cg-vai') return cgIr(cg.passo + 1);
  if (b.id === 'cg-volta') return cgIr(cg.passo - 1);
  if (b.dataset.aparelho) { cg.aparelho = b.dataset.aparelho; return desenharGuiaCelular(); }
  if (b.id === 'cg-ligar') return act('deck:settings', { celular: { ativo: true } }).then(desenharGuiaCelular);
  if (b.id === 'cg-liberar') {
    cg.ocupado = true; cg.msg = ''; desenharGuiaCelular();
    const r = await window.deck.invoke('deck:celular:liberar');
    cg.ocupado = false;
    cg.msg = r === 'recusou' ? 'Você não autorizou, então nada mudou. Clique de novo e responda Sim.' : r === 'erro' ? 'O Windows não deixou criar a regra. Quando ele perguntar sobre o PokeDeck, marque redes privadas e públicas e clique em Permitir.' : '';
    desenharGuiaCelular();
  }
});
$('#cel-guia').addEventListener('change', (e) => { if (e.target.id === 'cg-ip') { cg.ip = e.target.value; desenharGuiaCelular(); } });
$('#cel-guia').addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);
$('#cel-guia').addEventListener('submit', async (e) => {
  if (e.target.id !== 'cg-senha') return;
  e.preventDefault();
  const campo = e.target.querySelector('input'), senha = campo.value;
  if (senha.trim().length < 6) { toast('A senha precisa ter pelo menos 6 letras ou números.'); return; }
  campo.value = '';
  await act('deck:settings', { celular: { senha, ativo: true } });
  cgHtml = ''; desenharGuiaCelular();
});
