// PokeDeck — Ajustes: um assunto por vez, cada um com a cena que mostra o efeito da escolha.
const AJ_ARTE = 'https://pokehunt.com.br/assets/pokemon';
const ajItem = (n) => `<img class="aj-item" src="${AJ_ARTE}/gba/items/${n}.png" alt="" draggable="false">`;
const ajPoke = (sp, classe = '') => `<img class="aj-poke ${classe}" src="${AJ_ARTE}/battle/${sp}.gif" alt="" draggable="false">`;
const ajIcone = (sp, estilo = '') => `<i class="aj-mini" style="--i:url(${AJ_ARTE}/gba/icons/${sp}.png);${estilo}"></i>`;
const AJ_TIERS = [['', 'Não avisar'], ['S', 'Só S'], ['A', 'A ou melhor'], ['B', 'B ou melhor'], ['C', 'C ou melhor']];
const AJ_CHANCE = { S: '1 em 4.096', A: '1 em 256', B: '1 em 16', C: '1 em 4' };
const MINI_NUMEROS = [['nivel', 'Nível'], ['local', 'Local'], ['xph', 'XP/h'], ['eta', 'Próximo nível'], ['shinys', 'Shinys de hoje']];
const ajHoras = (h) => (h === 1 ? '1 hora' : `${h} horas`);
const ajPct = () => Math.round((1 / (state.camera || 1) - 1) * 100);
const ajVisto = () => (state.avisos.tierS === false ? '' : state.avisos.tierMin || 'A');
const ajPego = () => (state.avisos.tierPego === false ? '' : state.avisos.tierMinPego || 'A');
let ajAba = 'janela';

// ---------- Peças ----------
// "caminho" é a chave do deck:settings: "avisos.nivel" vira { avisos: { nivel: ... } }.
const ajPedido = (caminho, v) => caminho.split('.').reduceRight((x, k) => ({ [k]: x }), v);
const ajLinha = (t, d, controle, classe = '') => `<div class="aj-linha ${classe}"><div class="aj-diz"><b>${t}</b>${d ? `<small>${d}</small>` : ''}</div>${controle}</div>`;
const ajLiga = (id, caminho, on, t, d) => `<label class="aj-linha liga"><span class="aj-diz"><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span><span class="switch"><input type="checkbox" id="${id}" data-liga="${caminho}"${on ? ' checked' : ''}><span></span></span></label>`;
const ajBotoes = (id, caminho, atual, opcoes, dica) => `<div class="aj-seg" id="${id}" role="group" aria-label="${esc(dica)}">${opcoes.map(([v, txt]) => `<button data-poe="${caminho}" data-v="${v}" aria-pressed="${String(atual) === String(v)}">${txt}</button>`).join('')}</div>`;
const ajTier = (id, qual, atual, dica) => `<div class="aj-seg tiers" id="${id}" role="group" aria-label="${esc(dica)}">${AJ_TIERS.map(([v, txt]) => `<button data-tier="${qual}" data-v="${v}" aria-pressed="${atual === v}"${v ? ` class="t${v}"` : ''}>${txt}</button>`).join('')}</div>`;
const ajChips = (nome, itens) => `<div class="aj-chips">${itens.map(([v, t, on]) => `<label><input type="checkbox" data-${nome}="${esc(v)}"${on ? ' checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div>`;
const ajGrupo = (titulo, ...linhas) => `<section class="aj-grupo"><h3>${titulo}</h3>${linhas.join('')}</section>`;
const ajCena = (fundo, dentro, classe = '') => `<div class="aj-cena ${classe}" style="--fundo:url(${AJ_ARTE}/gba/battle_bg/${fundo}.png)">${dentro}</div>`;
const ajFala = (txt) => `<p class="aj-fala">${txt}</p>`;

function textoCelular() {
  const c = state.celular;
  if (!c.ativo) return 'Desligado.';
  if (!c.temSenha) return 'Falta a senha: o painel só abre depois que você escolher uma.';
  if (c.erro) return c.erro;
  if (c.estado !== 'ligado') return 'Abrindo...';
  return `Ligado em http://${c.enderecos[0] || '<IP deste PC>'}:${c.porta}. ${c.soEmCasa ? 'Só abre no Wi-Fi de casa.' : 'De fora de casa, só pelo endereço https do servidor que repassa pra esta porta.'} Não libere essa porta no roteador.`;
}

// ---------- Os assuntos ----------
const AJ_ABAS = {
  janela: { nome: 'Janela e versão', item: 'teachy_tv', cor: '#4f8ef7', resumo: () => `Versão ${esc(state.versao)}`,
    cena: () => ajCena('building', `<div class="aj-pc"><div class="aj-janelinha${state.bandeja ? ' some' : ''}"><i class="ball"></i><u></u></div><div class="aj-barra"><span>${state.iniciarComPC ? 'Abre com o Windows' : ''}</span><i class="ball${state.bandeja ? ' on' : ''}"></i><em>18:40</em></div></div>${ajPoke('porygon')}
      ${ajFala(state.bandeja ? 'No <b>✕</b>, a janela some e eu fico perto do relógio, com as contas caçando.' : 'No <b>✕</b>, o PokeDeck fecha de vez e as contas param.')}`),
    corpo: () => ajGrupo('Abrir e fechar',
      ajLiga('aj-bandeja', 'bandeja', state.bandeja, 'Fechar vai pra bandeja', 'Pra sair de vez, use o ícone perto do relógio.'),
      ajLiga('aj-pc', 'iniciarComPC', state.iniciarComPC, 'Abrir junto com o Windows', 'Abre escondido, já com as contas caçando.'))
    + ajGrupo('Teclado',
      ajLiga('aj-atalhos', 'atalhos', state.atalhos, 'Trocar de conta pelo teclado', 'Com o PokeDeck na frente, na ordem das abas.'),
      `<div class="aj-teclas${state.atalhos ? '' : ' off'}">${state.accounts.map((a, i) => `<span><kbd>Ctrl</kbd><kbd>${i + 1}</kbd>${esc(a.name)}</span>`).join('')}</div>`)
    + ajGrupo('Versão', ajLinha(`PokeDeck ${esc(state.versao)}`, `<span id="aj-upd-txt">${esc(textoUpd())}</span>`, '<button class="btn sm" id="aj-upd">Procurar atualização</button>')) },

  avisos: { nome: 'Avisos', item: 'soothe_bell', cor: '#f0a92e', resumo: () => (ajVisto() ? `Tier ${ajVisto()}${ajVisto() === 'S' ? '' : ' ou melhor'}` : 'Sem aviso de tier'),
    cena: () => {
      const v = ajVisto(), p = ajPego(), exemplo = { S: ['mewtwo', 'Mewtwo'], A: ['dratini', 'Dratini'], B: ['growlithe', 'Growlithe'], C: ['pidgey', 'Pidgey'] };
      const nota = (t, x, verbo) => `<div class="aj-nota t${t}">${ajIcone(x[0])}<span><b>★ Tier ${t} ${verbo}</b><small>${esc((state.accounts[0] || {}).name || 'Conta 1')}: ${x[1]}</small></span></div>`;
      return ajCena('plain', `${ajPoke('jigglypuff')}<div class="aj-notas">${v ? nota(v, exemplo[v], 'apareceu') : ''}${p ? nota(p, exemplo[p], 'capturado') : ''}${v || p ? '' : '<div class="aj-nota vazia">Nenhum aviso de tier</div>'}</div>
        ${ajFala(v === 'C' || v === 'B' ? `Tier ${v} aparece ${AJ_CHANCE[v]}. Vai tocar muito!` : v ? `Tier ${v} aparece ${AJ_CHANCE[v]} selvagens. Quando vier, eu canto.` : 'Fico quietinho quando um raro aparecer.')}`);
    },
    corpo: () => ajGrupo('Pokémon raro',
      ajLinha('Quando aparece na caçada', 'Toca assim que ele entra na tela de uma das suas contas.', ajTier('aj-tiervisto', 'visto', ajVisto(), 'Avisar quando aparecer'), 'alta'),
      ajLinha('Quando você captura', 'Escolha separada da de cima.', ajTier('aj-tierpego', 'pego', ajPego(), 'Avisar quando capturar'), 'alta'),
      ajLiga('aj-shiny', 'avisos.shiny', state.avisos.shiny, 'Shiny capturado', 'Só os das suas contas, não os do resto do servidor.'),
      ajLiga('aj-skin', 'avisos.skin', state.avisos.skin !== false, 'Skin da temporada', 'Quando um selvagem vestido aparece ou a skin cai pra você.'))
    + ajGrupo('Suas conquistas',
      ajLiga('aj-nivel', 'avisos.nivel', state.avisos.nivel, 'Subiu de nível'),
      ajLiga('aj-meta', 'avisos.meta', state.avisos.meta !== false, 'Meta cumprida'),
      ajLiga('aj-bestiario', 'avisos.bestiario', state.avisos.bestiario !== false, 'Nível do Bestiário pronto', 'O PokeDeck avisa uma vez; quem resgata é você.'))
    + ajGrupo('Problema na conta',
      ajLiga('aj-caiu', 'avisos.caiu', state.avisos.caiu, 'Conta saiu do jogo', 'Depois de 2 minutos sem mostrar o jogo.'),
      ajLiga('aj-travou', 'avisos.travou', state.avisos.travou, 'Conta reaberta ou reconectada', 'Diz qual foi e por quê.')) },

  jogo: { nome: 'Dentro do jogo', item: 'town_map', cor: '#35b56a', resumo: () => (ajPct() ? `Câmera ${ajPct()}% mais longe` : 'Câmera normal'),
    cena: () => {
      const bicho = [['pikachu', 0, 0], ['oddish', -120, -34], ['pidgey', 128, 30], ['rattata', 70, -62], ['bellsprout', -210, 52], ['caterpie', 236, -44], ['weedle', -300, -60], ['nidoran_f', 330, 66], ['meowth', -420, 20], ['ekans', 440, -20]];
      return `<div class="aj-cena mapa" id="aj-mapa" style="--z:${state.camera || 1}"><div class="aj-chao">${bicho.map(([sp, x, y], i) => ajIcone(sp, `left:calc(50% + ${x}px);top:calc(50% + ${y}px);animation-delay:-${i * 0.13}s`)).join('')}${state.tiposNoJogo !== false ? '<span class="aj-tipo">Elétrico</span>' : ''}</div></div>`;
    },
    corpo: () => ajGrupo('Câmera do mapa',
      ajLinha(`<span id="aj-camera-txt">${ajPct() ? `${ajPct()}% mais longe` : 'Normal'}</span>`, 'Vale pra todas as contas. A rodinha do mouse em cima do mapa faz o mesmo. Os nomes e as barras de vida ficam menores.', `<input type="range" class="aj-range" id="aj-camera" aria-label="Câmera do mapa" min="0" max="100" step="5" value="${ajPct()}">`, 'alta'))
    + ajGrupo('Na tela da caçada', ajLiga('aj-tipos', 'tiposNoJogo', state.tiposNoJogo !== false, 'Tipos embaixo do pokémon em campo', 'O tipo dele, de quem ele apanha e quem ele vence na caçada.')) },

  leveza: { nome: 'Desempenho', item: 'cell_battery', cor: '#19b3a6', resumo: () => { const t = state.accounts.reduce((s, a) => s + (a.memMb || 0), 0); return t ? `${fmtMem(t)} em uso` : 'Memória e economia'; },
    cena: () => {
      const lim = state.economia.otimizarMb, topo = Math.max(lim || 0, 1200, ...state.accounts.map((a) => a.memMb || 0)) * 1.15;
      const alta = state.accounts.filter((a) => a.memMb && memAlta(a.memMb));
      return ajCena('pond', `${ajPoke('snorlax')}<div class="aj-mem"${lim ? ` style="--lim:${(lim / topo) * 100}%"` : ''}>${state.accounts.map((a) => `<div${a.memMb && memAlta(a.memMb) ? ' class="alta"' : ''}><b>${esc(a.name)}</b><span><i style="width:${((a.memMb || 0) / topo) * 100}%"></i>${lim ? '<u></u>' : ''}</span><em>${a.memMb ? fmtMem(a.memMb) : '—'}</em></div>`).join('')}</div>
        ${ajFala(alta.length ? `${esc(alta[0].name)} está pesada. Limpe a memória que ela volta leve.` : lim ? `Conta que passar de ${fmtMem(lim)} eu limpo sozinho, uma por vez.` : 'A limpeza por tamanho está desligada.')}`);
    },
    corpo: () => ajGrupo('Todas as contas',
      ajLiga('aj-otim', '!otim', state.accounts.length > 0 && state.accounts.every((a) => a.otim), '🍃 Otimização', 'O jogo inteiro na tela, sem sombras, clima nem efeitos. Ligar ou desligar recarrega as contas, uma por vez.'))
    + ajGrupo('Contas que não estão na tela',
      ajLiga('aj-ecofundo', 'economia.ecoFundo', state.economia.ecoFundo, '🔋 Economia de energia', 'Ficam só com a Equipe, a Esta Sessão e a caçada, sem o mapa.'),
      ajLiga('aj-fsom', 'economia.fundoSemSom', state.economia.fundoSemSom, 'Sem som'),
      ajLiga('aj-fanim', 'economia.fundoSemAnimacao', state.economia.fundoSemAnimacao, 'Sem animações'))
    + ajGrupo('Quando você está em outro programa',
      ajLinha('Mapa mais calmo', 'Depois de 20 segundos com outro programa na frente, o mapa desenha menos quadros. A caçada não muda.', ajBotoes('aj-fps', 'economia.fpsFora', state.economia.fpsFora, [[0, 'Não mudar'], [30, 'Leve, 30 quadros'], [15, 'Mais leve, 15 quadros']], 'Quadros por segundo com outro programa na frente'), 'alta'))
    + ajGrupo('Limpar a memória',
      ajLinha('Quando a conta passar de', 'Recarrega a página. O login continua e ela volta a caçar sozinha.', ajBotoes('aj-mb', 'economia.otimizarMb', state.economia.otimizarMb, [[0, 'Nunca'], [900, '900 MB'], [1200, '1,2 GB'], [1500, '1,5 GB'], [2000, '2 GB']], 'Limite de memória'), 'alta'),
      ajLinha('E também a cada', 'Nunca na conta que você está olhando.', ajBotoes('aj-mbh', 'economia.otimizarHoras', state.economia.otimizarHoras, [[0, 'Nunca'], ...[1, 2, 3, 6].map((h) => [h, ajHoras(h)])], 'De quanto em quanto tempo'), 'alta'),
      ajLinha('Limpar todas agora', 'Uns 30 segundos por conta.', '<button class="btn sm" id="aj-limpar">Limpar</button>'))
    + ajGrupo('Painéis da 🔋', ajLinha('Tamanho', 'Na conta grande ou sozinha na tela.', ajBotoes('aj-ecotam', 'economia.tamanho', state.economia.tamanho || 'medio', [['pequeno', 'Pequeno'], ['medio', 'Médio'], ['grande', 'Grande']], 'Tamanho dos painéis'))) },

  vigia: { nome: 'Vigia', item: 'silph_scope', cor: '#e2574c', resumo: () => (state.vigia.reconectar ? 'Volta sozinho pro jogo' : 'Não reconecta'),
    cena: () => ajCena('mountain', `${ajPoke('growlithe')}<ol class="aj-ronda">${[[state.vigia.reconectar, 'Caiu', 'volta pro jogo'], [state.vigia.reabrirTravada, 'Travou', 'abre de novo'], [state.vigia.semXpMin > 0, 'Sem XP', `avisa em ${state.vigia.semXpMin} min`]].map(([on, a, b]) => `<li class="${on ? 'on' : ''}"><b>${a}</b><small>${on ? b : 'não faz nada'}</small></li>`).join('')}</ol>
      ${ajFala('Fico de olho nas contas enquanto você faz outra coisa. Senha, eu nunca digito.')}`),
    corpo: () => ajGrupo('Se algo der errado',
      ajLiga('aj-recon', 'vigia.reconectar', state.vigia.reconectar, 'Voltar pro jogo quando a conexão cair', 'Clica em "Jogar grátis" e "Continuar". Se o login venceu, só avisa.'),
      ajLiga('aj-trava', 'vigia.reabrirTravada', state.vigia.reabrirTravada, 'Reabrir a conta que travar', 'Depois de 2 minutos sem resposta, no máximo uma vez a cada 5 minutos.'))
    + ajGrupo('Conta parada', ajLinha('Avisar se ficar sem ganhar XP por', 'Quando ela está numa caçada e o XP não sobe.', ajBotoes('aj-semxp', '!semxp', state.vigia.semXpMin, [[0, 'Não avisar'], ...[5, 10, 15, 20, 30].map((m) => [m, `${m} min`]), [60, '1 hora']], 'Tempo sem XP'), 'alta')) },

  mini: { nome: 'Mini painel', item: 'fame_checker', cor: '#8b6cf0', resumo: () => (state.mini.ativo ? 'Ligado' : 'Desligado'),
    cena: () => {
      const m = state.mini, contas = state.accounts.filter((a) => !m.contasFora.includes(a.id));
      const linha = (a) => { const l = a.leitura || {}, n = m.mostrar; return `<div>${l.pokemon && imgOk(l.pokemon.img) ? `<img src="${esc(l.pokemon.img)}" alt="">` : '<i class="ball"></i>'}<span><b>${esc(a.name)}</b><small>${[n.nivel && `Nv ${esc(l.nivel || '27')}`, n.local && esc(l.local || 'Mt. Moon')].filter(Boolean).join(' · ')}</small></span>${n.xph ? `<em>${((l.xphMedido || l.xphPainel || 12700) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil<small>XP/h</small></em>` : ''}${n.eta ? `<em class="ouro">${esc(l.eta || '1h 12min')}<small>próx. nível</small></em>` : ''}${n.shinys ? `<em>✦${nf((a.shinys && a.shinys.hojePegos) || 0)}<small>hoje</small></em>` : ''}</div>`; };
      return ajCena('water', `<div class="aj-minip ${m.tamanho}${m.ativo ? '' : ' off'}" id="aj-minip" style="--f:${(100 - m.transparencia) / 100}"><header><i class="ball"></i>PokeDeck</header>${contas.map(linha).join('') || '<p>Nenhuma conta marcada.</p>'}</div>${m.ativo ? '' : '<span class="aj-carimbo">Desligado</span>'}`, 'centro');
    },
    corpo: () => ajGrupo('Janelinha por cima de tudo',
      ajLiga('aj-mini', 'mini.ativo', state.mini.ativo, 'Mostrar o mini painel', 'Arraste pela barrinha de cima. Clicar numa conta abre o PokeDeck nela.'),
      ajLinha('Voltar pro canto da tela', 'Pra quando ele sumir de vista.', '<button class="btn ghost sm" id="aj-mini-canto">Trazer de volta</button>'))
    + ajGrupo('Aparência',
      ajLinha('Tamanho', '', ajBotoes('aj-mini-tam', 'mini.tamanho', state.mini.tamanho, [['pequeno', 'Pequeno'], ['medio', 'Médio'], ['grande', 'Grande']], 'Tamanho do mini painel')),
      ajLinha(`Fundo <span id="aj-mini-transp-txt">${state.mini.transparencia}%</span> transparente`, 'Os números continuam nítidos.', `<input type="range" class="aj-range" id="aj-mini-transp" aria-label="Transparência do fundo" min="0" max="90" step="5" value="${state.mini.transparencia}">`))
    + ajGrupo('O que aparece',
      ajLinha('Contas', '', ajChips('mini-conta', state.accounts.map((a) => [a.id, a.name, !state.mini.contasFora.includes(a.id)]))),
      ajLinha('Números', '', ajChips('mini-num', MINI_NUMEROS.map(([k, t]) => [k, t, state.mini.mostrar[k]])))) },

  celular: { nome: 'Celular', item: 'vs_seeker', cor: '#ec5f9a', resumo: () => (!state.celular.ativo ? 'Desligado' : !state.celular.temSenha ? 'Falta a senha' : state.celular.erro ? 'Com problema' : 'Ligado'),
    cena: () => {
      const c = state.celular, on = c.ativo && c.temSenha && !c.erro;
      return ajCena('long_grass', `<div class="aj-fone${on ? ' on' : ''}"><i class="ball"></i><b>${on ? 'XP de hoje' : 'Desligado'}</b><u></u><u></u><u></u></div>${ajPoke('pikachu')}
        ${ajFala(on ? 'O painel está no ar. Abra pelo ícone no celular.' : c.ativo && !c.temSenha ? 'Falta só escolher uma senha.' : 'Veja as contas pelo celular. Leva uns 3 minutos pra ligar.')}`);
    },
    corpo: () => ajGrupo('Painel no celular',
      ajLiga('aj-cel', '!celular', state.celular.ativo, 'Ligar o painel', `XP/h, capturas${state.celular.comAvisos ? ', avisos' : ''} e resumo do dia, com o PokeDeck aberto no PC.`),
      ajLinha('Passo a passo', 'Senha, Windows, QR code e o ícone na tela do celular.', `<button class="btn sm" id="aj-cel-guia">${state.celular.temSenha ? 'Abrir' : 'Começar'}</button>`),
      ajLiga('aj-cel-trocar', 'celular.trocar', state.celular.trocar, 'Mudar coisas no jogo pelo celular', 'Trocar de caçada, time ou pokébolas, pegar prêmio, mandar pokémon ao Prof. Carvalho e gastar ponto da Árvore. Só depois que você confirma lá.'),
      state.celular.comAvisos ? ajLinha(`Avisos em ${state.celular.aparelhos ? plural(state.celular.aparelhos, 'aparelho', 'aparelhos') : 'nenhum aparelho'}`, 'Shiny, tier raro e conta que saiu do jogo. Liga no próprio celular, no fim da tela Agora.', '') : '')
    + ajGrupo('Conexão',
      ajLinha('Senha', `<span id="aj-cel-senha-txt">${state.celular.temSenha ? 'Trocar desconecta todos os aparelhos.' : 'De 6 a 64 letras ou números. O celular pede uma vez só.'}</span>`, `<form id="aj-cel-senha" class="row" novalidate><input type="password" autocomplete="new-password" minlength="6" maxlength="64" aria-label="Senha do painel" placeholder="${state.celular.temSenha ? 'Senha nova' : 'Senha'}"><button class="btn ghost sm">Salvar</button></form>`),
      ajLinha('Porta', esc(textoCelular()), `<input type="number" id="aj-cel-porta" aria-label="Porta" min="1024" max="65535" value="${state.celular.porta}">`)) },

  dados: { nome: 'Dados guardados', item: 'coin_case', cor: '#a9793f', resumo: () => `${nf(Object.keys(recordes).length)} recordes`,
    cena: () => ajCena('sand', `${ajPoke('kangaskhan')}${ajFala(`Tudo fica só neste PC, até os logins. Cabem ${state.max} contas aqui.`)}`),
    corpo: () => ajGrupo('Apagar',
      ajLinha('Histórico de contas excluídas', 'Diário, Wrapped, recordes, capturas e álbum das contas que você já removeu.', '<button class="btn ghost sm" id="aj-saiu">Ver e apagar</button>'),
      ajLinha('Lista de capturas', 'De uma conta ou de todas. Dá pra manter os raros.', '<button class="btn ghost sm" id="aj-cap">Escolher</button>'),
      ajLinha('Todos os recordes', 'Não dá pra desfazer. Exporte antes na aba Recordes, se quiser guardar.', '<button class="btn perigo sm" id="aj-zerar">Apagar</button>')) },
};

// ---------- Desenho ----------
// Muda só o que mudou: o foco, a rolagem, os botões deslizando e as figuras animadas continuam de onde estavam.
function ajMorfa(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) return a.replaceWith(b);
  if (a.nodeType !== 1) { if (a.data !== b.data) a.data = b.data; return; }
  if (a.dataset.conf) return; // esperando o segundo clique
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  if (a.nodeName === 'INPUT') { if (a.type === 'checkbox') a.checked = b.checked; else if (a !== document.activeElement && a.type !== 'password') a.value = b.value; }
  const de = [...a.childNodes], pra = [...b.childNodes];
  pra.forEach((n, i) => (de[i] ? ajMorfa(de[i], n) : a.append(n)));
  de.slice(pra.length).forEach((n) => n.remove());
}
function ajPor(el, html) {
  const novo = el.cloneNode(false);
  novo.innerHTML = html;
  ajMorfa(el, novo);
}
function renderAjustes() {
  const s = AJ_ABAS[ajAba], troca = $('#ajustes').dataset.aba !== ajAba;
  ajPor($('#aj-lado'), Object.entries(AJ_ABAS).map(([k, x]) => `<button data-aba="${k}" style="--c:${x.cor}"${k === ajAba ? ' aria-current="page"' : ''}>${ajItem(x.item)}<span><b>${x.nome}</b><small>${x.resumo()}</small></span></button>`).join(''));
  const html = `<header><h2>${s.nome}</h2><button class="aj-ajuda" data-ajuda="${ajAba}">Como funciona?</button></header>${s.cena()}${s.corpo()}`;
  if (troca) { $('#ajustes').innerHTML = html; $('#ajustes').dataset.aba = ajAba; $('#ajustes').style.setProperty('--c', s.cor); $('#aj-rola').scrollTop = 0; } else ajPor($('#ajustes'), html);
}
function abrirAjustes(aba) { if (AJ_ABAS[aba]) ajAba = aba; irPara('ajustes'); }

// ---------- Cliques ----------
const ajEspera = {};
const ajDepois = (k, ms, fn) => { clearTimeout(ajEspera[k]); ajEspera[k] = setTimeout(fn, ms); };
const ajCamera = (p) => act('deck:settings', { camera: 1 / (1 + p / 100) });
$('#aj-lado').addEventListener('click', (e) => { const b = e.target.closest('[data-aba]'); if (b) { ajAba = b.dataset.aba; renderAjustes(); } });
$('#ajustes').addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.ajuda) return abrirAjuda(AJ_AJUDA[b.dataset.ajuda]);
  if (b.dataset.tier) { // Desligado só apaga o aviso; o tier escolhido antes continua guardado.
    const [liga, qual] = b.dataset.tier === 'visto' ? ['tierS', 'tierMin'] : ['tierPego', 'tierMinPego'], v = b.dataset.v;
    return act('deck:settings', { avisos: v ? { [liga]: true, [qual]: v } : { [liga]: false } });
  }
  if (b.dataset.poe) {
    const v = /^\d+$/.test(b.dataset.v) ? Number(b.dataset.v) : b.dataset.v;
    return act('deck:settings', b.dataset.poe === '!semxp' ? { vigia: { semXpMin: v }, avisos: { semXp: v > 0 } } : ajPedido(b.dataset.poe, v));
  }
  if (b.id === 'aj-saiu') return abrirSaiu();
  if (b.id === 'aj-cap') return abrirZerar();
  if (b.id === 'aj-cel-guia') return abrirGuiaCelular();
  if (b.id === 'aj-limpar') { act('deck:limpar:todas'); return toast('Limpando a memória das contas, uma por vez...'); }
  if (b.id === 'aj-mini-canto') { window.deck.invoke('deck:mini:canto'); return toast(state.mini.ativo ? 'O mini painel voltou pro canto.' : 'O mini painel está desligado; ele abre no canto quando você ligar.'); }
  if (b.id === 'aj-upd') {
    const ok = await window.deck.invoke('deck:update:procurar');
    if (!ok) toast('A atualização automática só funciona no app instalado ou no portátil.');
    else if (['baixando', 'pronta', 'disponivel'].includes(upd.fase)) { updDepois = null; renderUpd(); }
    return;
  }
  if (b.id === 'aj-zerar') {
    if (b.dataset.conf) { delete b.dataset.conf; recordes = await window.deck.invoke('deck:recorde:apagar', '*'); toast('Recordes apagados.'); renderAjustes(); return; }
    b.dataset.conf = '1'; b.textContent = 'Apagar mesmo?';
    setTimeout(() => { if (b.isConnected && b.dataset.conf) { delete b.dataset.conf; b.textContent = 'Apagar'; } }, 4000);
  }
});
$('#ajustes').addEventListener('change', async (e) => {
  const c = e.target;
  if (c.dataset.liga === '!otim') return act('deck:otim:todas', c.checked);
  if (c.dataset.liga === '!celular') { // Ligar sem senha ainda não abre nada: o passo a passo pede a senha.
    const v = c.checked;
    await act('deck:settings', { celular: { ativo: v } });
    if (v && !state.celular.temSenha) abrirGuiaCelular();
    return;
  }
  if (c.dataset.liga) return act('deck:settings', ajPedido(c.dataset.liga, c.checked));
  if (c.dataset.miniConta) return act('deck:settings', { mini: { contasFora: [...document.querySelectorAll('[data-mini-conta]')].filter((x) => !x.checked).map((x) => x.dataset.miniConta) } });
  if (c.dataset.miniNum) return act('deck:settings', { mini: { mostrar: { [c.dataset.miniNum]: c.checked } } });
  if (c.id === 'aj-camera') { clearTimeout(ajEspera.camera); return ajCamera(Number(c.value)); }
  if (c.id === 'aj-cel-porta') {
    const p = Number(c.value);
    c.blur();
    if (Number.isInteger(p) && p >= 1024 && p <= 65535) return act('deck:settings', { celular: { porta: p } });
    toast('Escolha uma porta entre 1024 e 65535.'); renderAjustes();
  }
});
// Enquanto arrasta, a cena acompanha na hora e o app recebe um pouco depois.
$('#ajustes').addEventListener('input', (e) => {
  const p = Number(e.target.value);
  if (e.target.id === 'aj-camera') {
    $('#aj-camera-txt').textContent = p ? `${p}% mais longe` : 'Normal';
    $('#aj-mapa').style.setProperty('--z', 1 / (1 + p / 100));
    ajDepois('camera', 150, () => ajCamera(p));
  }
  if (e.target.id === 'aj-mini-transp') {
    $('#aj-mini-transp-txt').textContent = `${p}%`;
    $('#aj-minip').style.setProperty('--f', (100 - p) / 100);
    ajDepois('transp', 80, () => act('deck:settings', { mini: { transparencia: p } }));
  }
});
$('#ajustes').addEventListener('submit', async (e) => {
  e.preventDefault();
  const campo = e.target.querySelector('input'), senha = campo.value;
  if (senha.trim().length < 6) { toast('A senha precisa ter pelo menos 6 letras ou números.'); return; }
  campo.value = ''; campo.blur();
  await act('deck:settings', { celular: { senha } });
  toast('Senha do painel salva.');
});
// Figura do jogo que não abriu (sem internet): some, e o texto continua inteiro.
document.querySelector('#page-ajustes').addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);
