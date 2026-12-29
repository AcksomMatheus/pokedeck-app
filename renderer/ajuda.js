// PokeDeck — Ajuda: um mural de assuntos com figura. Cada assunto abre com a tela de verdade, os números e as respostas curtas.
const AU_GRUPOS = ['Primeiros passos', 'Caçar melhor', 'O que fica guardado', 'Deixar rodando', 'Fora da janela'];
const auFoto = (arq) => `<img class="au-foto" src="ajuda/${arq}.webp" alt="" draggable="false">`;
const auCena = (fundo, dentro, classe = '') => `<div class="au-arte ${classe}" style="--fundo:url(${AJ_ARTE}/gba/battle_bg/${fundo}.png)">${dentro}</div>`;
// Uma "tela" de conta em miniatura: fundo de batalha e o pokémon dela.
const auTela = (fundo, sp, nome = '', classe = '') => `<span class="au-tela ${classe}" style="--fundo:url(${AJ_ARTE}/gba/battle_bg/${fundo}.png)">${ajPoke(sp)}${nome ? `<b>${nome}</b>` : ''}</span>`;
const auIr = (aba, txt) => `<button class="au-link" data-ajustes="${aba}">${txt}</button>`;

// marcas: [x%, y%, texto] em cima da figura. mais: perguntas que abrem com um clique.
const AJUDA = [
  { id: 'contas', grupo: 0, nome: 'Suas contas', resumo: 'Entrar, trocar, renomear e escolher a principal', item: 'poke_ball', cor: '#e2574c', ir: ['jogo', 'Abrir Jogar'], foto: 'contas', aspecto: '1436 / 390',
    marcas: [[13.7, 4, 'As abas são as suas contas. Arraste pra mudar a ordem.'], [43.5, 7, 'Aqui entra uma conta nova.'], [47.6, 26, 'A estrela marca a principal: fica em primeiro e abre selecionada.'], [94.3, 26, 'Renomear e remover ficam no fim da barra.']],
    texto: ['Clique em <b>+ Conta</b> e entre no Pokehunt como faria no navegador. Cada conta tem o seu login, guardado só neste PC.', 'Todas continuam caçando, mesmo quando você olha outra conta ou esconde o app na bandeja.'],
    mais: [['Troco de conta pelo teclado?', '<b>Ctrl+1</b> a <b>Ctrl+4</b>, na ordem das abas, com o PokeDeck na frente. Dá pra desligar em ' + auIr('janela', 'Ajustes › Janela') + '.'],
      ['O PokeDeck joga por mim?', 'Não. Ele lê a tela do jogo. Os cliques sozinhos são só pra voltar quando a conexão cai. Trocar de caçada, time ou bola só acontece quando você confirma. Ele nunca digita senha.'],
      ['Removi uma conta. E o histórico?', 'Continua no Diário e no Wrapped. Pra apagar, marque a caixinha na hora de remover ou use ' + auIr('dados', 'Ajustes › Dados guardados') + '.']] },

  { id: 'telas', grupo: 0, nome: 'Dividir a tela', resumo: 'Várias contas juntas ou uma no segundo monitor', item: 'pokemon_box_link', cor: '#4f8ef7', ir: ['jogo', 'Abrir Jogar'],
    arte: () => auCena('building', `<figure><div class="au-modo uma">${auTela('plain', 'charizard')}</div><figcaption>▢ Uma conta</figcaption></figure><figure><div class="au-modo igual">${auTela('plain', 'charizard')}${auTela('cave', 'gengar')}${auTela('water', 'lapras')}${auTela('sand', 'arcanine')}</div><figcaption>▦ Dividir tela</figcaption></figure><figure><div class="au-modo destaque">${auTela('plain', 'charizard')}${auTela('cave', 'gengar')}${auTela('water', 'lapras')}${auTela('sand', 'arcanine')}</div><figcaption>◧ Destaque</figcaption></figure>`, 'modos'),
    texto: ['Os três botões ficam no canto das abas, em Jogar. <b>Dividir tela</b> deixa todas do mesmo tamanho. <b>Destaque</b> põe a principal grande e as outras empilhadas no canto.', 'No Destaque, o <b>⇱</b> de uma conta pequena põe ela no lugar grande. O <b>⤢</b> volta a mostrar só uma.'],
    mais: [['Como ponho uma conta no segundo monitor?', 'Use o <b>⧉</b> dela. A conta vai pra uma janela separada sem recarregar, e o PokeDeck lembra o lugar e o tamanho. Fechar a janela traz a conta de volta.'],
      ['Ficou tudo muito grande', 'O zoom da tela dividida fica na barra de cima, à direita.'],
      ['Sumiram as extensões na janela solta', 'Elas continuam funcionando. Só os botões ficam na janela principal.']] },

  { id: 'inicio', grupo: 0, nome: 'A tela de Início', resumo: 'A estrada, o tipo do dia e o Bom dia', item: 'bicycle', cor: '#35b56a', ir: ['home', 'Abrir o Início'], foto: 'inicio', aspecto: '1180 / 450',
    marcas: [[2.2, 34, 'O XP de hoje, somando todas as contas.'], [80.7, 49, 'Na frente, a skin que a conta usa. Clique nela!'], [1.7, 89.6, 'Tipo do dia: esses pokémon ganham mais XP por abate.']],
    texto: ['A turma anda enquanto alguma conta caça: a skin, o pokémon em campo de cada conta e os mais capturados de hoje. O céu muda com a hora.', 'O <b>tipo do dia</b> é um bônus do próprio jogo e troca à meia-noite de Brasília. O XP do treinador, o dano e a chance de captura não mudam. Ele aparece depois que uma conta entra.'],
    mais: [['O que é o Bom dia?', 'Quando você volta depois de pelo menos 3 horas longe, ele conta o que cada conta fez: horas, XP, níveis, shinys, locais e se alguma caiu. O botão <b>☀ Bom dia</b> abre o último de novo.'],
      ['Como ele sabe o tempo pro próximo nível?', 'Mede o XP que entrou nos últimos 15 minutos. No primeiro minuto usa o XP/h do painel do jogo e mostra um <b>~</b> na frente.']] },

  { id: 'cacadas', grupo: 1, nome: 'Achar a melhor caçada', resumo: 'Planejador, melhor time, rotação, lista de todas e o botão Ir', item: 'town_map', cor: '#35b56a', ir: ['cacadas', 'Abrir Caçadas'], foto: 'cacadas', aspecto: '1180 / 760',
    marcas: [[2.8, 17, 'O Planejador põe em ordem pro seu time.'], [18.9, 17, 'O melhor time com os seus pokémon.'], [35, 17, 'Quem entra contra cada selvagem.'], [51.1, 17, 'A lista inteira, com quem aparece em cada uma.'], [2.6, 26, 'Escolha o objetivo: XP, tier, espécie nova ou skin.'], [2.6, 75, 'O Ir pergunta antes e leva a conta pra lá.']],
    texto: ['O XP/h é uma estimativa: a tabela do próprio jogo, corrigida pelo seu nível, pelos golpes do time e pelos seus recordes.', 'Em <b>Todas as caçadas</b>, toque no seu principal pra ver só onde ele tem vantagem, ou escolha um tipo de golpe. Insígnia nova libera as caçadas em segundos.'],
    mais: [['Como ele monta o melhor time?', 'A aba <b>Melhor time</b> compara todos os seus pokémon, do time e do PC do jogo. Só quem está em campo luta: primeiro vem quem bate mais na caçada, depois os cinco que mais aumentam o dano dele com sinergia, combos e passivas. Junto vem a caçada que mais rende pra esse time. Pra uma caçada só, abra ela e clique em <b>Montar o melhor time pra cá</b>.'],
      ['O que é a Rotação?', 'O jogo tem a janela <b>Quem entra em campo</b>, que troca o pokémon conforme o selvagem que aparece. A aba <b>Rotação</b> simula a caçada com o seu time, escolhe quem entra contra cada um e em que ordem, e preenche essa janela quando você confirma. Mudou de caçada ou de time, monte de novo.'],
      ['O que é a nota de IV?', 'De 0 a 100, contando só o IV que vira dano na caçada. A aba <b>IV e fusão</b> também mostra a chance e o custo médio de cada nível de fusão.'],
      ['E a aba Skins?', 'Mostra as da temporada, onde caçar cada uma e quais você já tem.'], ['Isso muda alguma coisa no jogo?', 'Só os botões Ir, Usar este time e Usar esta rotação, e só depois que você confirma. O resto é consulta. A mesma tela está no celular.']] },

  { id: 'tipos', grupo: 1, nome: 'Vantagem de tipo', resumo: 'Em quem o seu pokémon bate forte', item: 'fire_stone', cor: '#ef7d3a', ir: ['tipos', 'Abrir Tipos'], foto: 'tipos', aspecto: '1180 / 900',
    marcas: [[2.4, 13.3, 'Escolha a conta.'], [66, 19.8, 'Em quem ele bate forte.'], [34, 36, 'De quem ele apanha.'], [2.4, 83.5, 'Como ele vai nos selvagens da caçada de agora.']],
    texto: ['A conta usa os golpes que ele tem de verdade e a regra da caçada: no máximo 2x e no mínimo ½x. 4x e imunidade só existem em ginásio.', 'O mesmo resumo aparece dentro do jogo, embaixo do pokémon em campo: <b>🛡</b> são os tipos que dão 2x nele, <b>▲</b> é vantagem sua e <b>▼</b> é do selvagem.'],
    mais: [['Quero ver outro pokémon', 'Digite o nome na busca, no alto da aba.'], ['Dá pra esconder dentro do jogo?', 'Sim, em ' + auIr('jogo', 'Ajustes › Dentro do jogo') + '.']] },

  { id: 'recordes', grupo: 1, nome: 'Recordes de XP/h', resumo: 'A melhor hora de cada conta em cada local', item: 'amulet_coin', cor: '#f0a92e', ir: ['recordes', 'Abrir Recordes'], foto: 'recordes', aspecto: '1180 / 420',
    marcas: [[23.5, 35, 'Clique no título pra ordenar.'], [52.6, 44, 'O pokémon que fez o recorde.']],
    texto: ['Depois de 1 hora caçando num local com o mesmo pokémon em campo, o PokeDeck guarda a média de XP/h dessa hora. Fica só a maior de cada local.', 'O recorde também aparece na lista de caçadas do jogo e no painel da sessão. Cada conta tem os seus.'],
    mais: [['O que é "antes da 0.56"?', 'A 0.56 do jogo, de 26/12/2026, mudou o XP das caçadas. Os recordes de antes ficam marcados e não entram na comparação. A primeira hora medida depois entra no lugar.']] },

  { id: 'metas', grupo: 1, nome: 'Metas e Bestiário', resumo: 'Onde chegar e quanto falta', item: 'rare_candy', cor: '#4f8ef7', ir: ['metas', 'Abrir Metas'], foto: 'metas', aspecto: '1180 / 388',
    marcas: [[1.7, 33, 'Escolha a conta, o tipo e o número.'], [16.9, 66.5, 'O pokémon anda até a chegada.'], [27.2, 62, 'O lápis muda a meta.']],
    texto: ['Crie metas de nível, de XP ou de capturas, pra uma conta ou pra todas, por dia, por semana ou até conseguir. O PokeDeck avisa quando você cumpre.', 'Embaixo fica o <b>Bestiário</b>: o bônus total, o que falta pouco e onde cada espécie aparece. O <b>⚑ Virar meta</b> cria a meta do próximo nível.'],
    mais: [['A previsão está certa?', 'Ela usa o ritmo de agora, com a conta caçando sem parar. Vários níveis à frente é uma estimativa, que melhora conforme as contas sobem.'],
      ['Mudei a meta. Perdi o que já contou?', 'Trocar só o número mantém a contagem. Trocar a conta, o prazo ou o pokémon recomeça.'],
      ['Por que ele sugeriu um número maior?', 'Você bateu essa meta 3 dias ou 2 semanas seguidas. Um clique aceita; <b>Agora não</b> deixa como está.'],
      ['Quem resgata o Bestiário?', 'Você, no jogo ou pelo celular, com PokeGold. O bônus só vale depois disso.']] },

  { id: 'capturas', grupo: 2, nome: 'Capturas e sorte', resumo: 'Tudo que você pegou e o Medidor de Sorte', item: 'ultra_ball', cor: '#f0a92e', ir: ['capturas', 'Abrir Capturas'], foto: 'capturas', aspecto: '1180 / 780',
    marcas: [[2.4, 14.5, 'Busque e filtre por conta, tier, local e dias.'], [3, 25.8, 'A sua sorte contra o esperado pelas chances do jogo.'], [2.4, 79.6, 'Os números do filtro.']],
    texto: ['A lista guarda nível, IV, tier, local, conta e hora de cada captura feita com o PokeDeck aberto. O IV é a soma dos seis atributos, até 186; passe o mouse pra ver cada um.', 'O <b>Medidor de Sorte</b> compara os shinys, Tier S e Tier A que apareceram com o esperado pro tanto de selvagens vencidos. Vale o que apareceu, porque capturar depende da bola.'],
    mais: [['Por quanto tempo fica guardado?', 'As comuns, 90 dias. Shiny, Tier S e Tier A, pra sempre.'], ['Como limpo a lista?', '<b>🗑 Zerar a lista</b> apaga de uma conta ou de todas, e dá pra manter os raros. Recordes, metas, álbum, diário, Wrapped e o Medidor não mudam.']] },

  { id: 'album', grupo: 2, nome: 'Álbum de raros', resumo: 'Um print de cada raro, sozinho', item: 'scope_lens', cor: '#8b6cf0', ir: ['album', 'Abrir o Álbum'],
    arte: () => auCena('gym', `${[['plain', 'dratini', 'A', 'Dratini'], ['cave', 'gengar', 'S', 'Gengar'], ['pond', 'shiny/psyduck', '✦', 'Psyduck']].map(([f, sp, t, n], i) => `<div class="au-polaroide p${i}">${auTela(f, sp)}<b class="t${t === '✦' ? 'sh' : t}">${t}</b><small>${n}</small></div>`).join('')}`, 'polaroides'),
    texto: ['Quando um raro entra na tela da caçada ou é capturado, o PokeDeck tira o print e guarda. As contas no fundo também entram.', 'Em <b>Guardar</b>, no alto da aba, você escolhe a partir de qual tier. Shiny entra sempre. Essa escolha é separada da dos avisos.'],
    mais: [['Quantos cabem?', 'Até 1.000. Passando disso, sai o de pior tier mais antigo.'], ['Como excluo?', 'O <b>🗑</b> da imagem exclui uma. <b>🗑 Excluir várias</b> marca uma por uma ou todas as do filtro.']] },

  { id: 'diario', grupo: 2, nome: 'Diário e Wrapped', resumo: 'Gráficos, calendário e o resumo do mês', item: 'contest_pass', cor: '#4f8ef7', ir: ['diario', 'Abrir o Diário'], foto: 'diario', aspecto: '1180 / 1100',
    marcas: [[2.4, 10.4, 'Troque o período.'], [2.4, 34, 'XP por dia. Clique num dia pra ver as horas.'], [2.4, 65, 'Os melhores dias do mês.']],
    texto: ['O Diário conta horas, XP, níveis e locais de cada conta, dia a dia. O XP por hora fica guardado por 90 dias.', 'O <b>Wrapped</b> resume a semana ou o mês num cartão pra salvar como imagem ou copiar.'],
    mais: [['Desde quando ele conta?', 'Diário, Wrapped e Recordes contam só do lançamento do jogo, 22/12/2026, em diante. O XP por hora começou na versão 0.9.4.']] },

  { id: 'avisos', grupo: 3, nome: 'Avisos', resumo: 'Shiny, tier raro, meta e conta que caiu', item: 'soothe_bell', cor: '#f0a92e', ajustes: ['avisos', 'Escolher os avisos'],
    arte: () => auCena('plain', `${ajPoke('jigglypuff')}<div class="aj-notas"><div class="aj-nota tS">${ajIcone('mewtwo')}<span><b>★ Tier S apareceu</b><small>Mewtwo</small></span></div><div class="aj-nota tA">${ajIcone('dratini')}<span><b>★ Tier A capturado</b><small>Dratini</small></span></div><div class="aj-nota tB">${ajIcone('magikarp')}<span><b>Meta cumprida</b><small>50 capturas hoje</small></span></div></div>`, 'avisos'),
    texto: ['O aviso é uma notificação do Windows com som. Aparecer e capturar têm escolhas separadas: só S, A ou melhor, B ou melhor, C ou melhor ou nada.', 'De shiny, só valem os das suas contas. Os dos outros jogadores ficam de fora.'],
    mais: [['Está tocando demais', 'No jogo, o Tier C é 1 em 4 e o B é 1 em 16. Escolha A ou S.']] },

  { id: 'vigia', grupo: 3, nome: 'Vigia', resumo: 'Volta sozinho quando cai ou trava', item: 'silph_scope', cor: '#e2574c', ajustes: ['vigia', 'Ajustar o Vigia'],
    arte: () => auCena('mountain', `${ajPoke('growlithe')}<ol class="aj-ronda"><li class="on"><b>Caiu</b><small>volta pro jogo</small></li><li class="on"><b>Travou</b><small>abre de novo</small></li><li class="on"><b>Sem XP</b><small>avisa você</small></li></ol>`, 'vigia'),
    texto: ['Quando a conexão cai, o jogo volta pra página inicial. O Vigia clica em <b>Jogar grátis</b> e <b>Continuar</b> pra entrar de novo.', 'Se a página trava, ele reabre a conta. Se ela caça sem ganhar XP há alguns minutos, ele avisa.'],
    mais: [['Ele digita a minha senha?', 'Nunca. Se o login venceu, ele só avisa.']] },

  { id: 'leveza', grupo: 3, nome: 'Deixar o PC leve', resumo: 'A diferença entre a folhinha, a pilha e a vassoura', item: 'cell_battery', cor: '#19b3a6', ajustes: ['leveza', 'Ajustar o desempenho'],
    arte: () => auCena('pond', `<figure><div class="au-modo uma">${auTela('long_grass', 'snorlax', '', 'efeitos')}</div><figcaption>Normal</figcaption></figure><figure><div class="au-modo uma">${auTela('long_grass', 'snorlax', '', 'seco')}</div><figcaption>🍃 Otimização</figcaption></figure><figure><div class="au-modo uma"><span class="au-tela eco"><i></i><i></i><i></i></span></div><figcaption>🔋 Economia</figcaption></figure>`, 'modos'),
    texto: ['A <b>🍃 Otimização</b> mantém o mapa e poupa memória: tira sombras, clima e efeitos e guarda menos figuras. Ligar ou desligar recarrega a conta.', 'A <b>🔋 Economia de energia</b> esconde o mapa: o jogo para de desenhar e solta a memória que ele usava. Ficam só a Equipe, a Esta Sessão e a caçada, e os avisos continuam. Dá pra usar as duas juntas.', 'A <b>🧹 Limpar memória</b> recarrega a página. O login continua e a conta volta a caçar sozinha.'],
    mais: [['Preciso limpar na mão?', 'Não. O PokeDeck limpa sozinho quando a conta passa do limite ou de tempos em tempos, uma por vez e nunca a que você está olhando.'],
      ['Desliguei a 🍃. O jogo volta como era?', 'Sim, as opções do jogo voltam como estavam.'], ['Liguei o som e a música não veio', 'Ela volta quando você mudar de lugar ou recarregar a conta.'], ['O que o PokeDeck já faz sozinho?', 'Minimizado ou na bandeja, ele para de desenhar o mapa. A conta muda não abre as músicas do jogo. Com outro programa na frente há 20 segundos, o mapa desenha menos quadros. As contas fora da tela ficam sem som e sem animações. Nada disso para a caçada.']] },

  { id: 'problemas', grupo: 3, nome: 'Algo sumiu', resumo: 'O que fazer quando um número para', item: 'full_restore', cor: '#ec5f9a',
    arte: () => auCena('sand', `${ajPoke('psyduck')}<p class="aj-fala">Cadê o tempo pro próximo nível?</p>`, 'fala'),
    texto: ['O Pokehunt muda bastante. Se o tempo ou os recordes sumirem, recarregue a conta no <b>⟳</b>.', 'Continuou? O jogo mudou a tela, e o PokeDeck precisa de uma versão nova. Ele procura sozinho ao abrir e a cada 15 minutos.'],
    mais: [['Este app é do Pokehunt?', 'Não. É um projeto independente, sem ligação com o Pokehunt.']] },

  { id: 'celular', grupo: 4, nome: 'Painel no celular', resumo: 'Veja as contas pelo iPhone ou Android', item: 'vs_seeker', cor: '#ec5f9a', ajustes: ['celular', 'Ligar no celular'], foto: 'celular', aspecto: '1180 / 640', classe: 'fones',
    marcas: [],
    texto: ['O celular mostra o XP/h, se vale mudar de caçada, as capturas e o resumo do dia, e vira um ícone na tela dele. O passo a passo leva uns 3 minutos.', 'O PC precisa estar ligado, com o PokeDeck aberto.'],
    mais: [['Errei a senha várias vezes', 'A entrada fica bloqueada por um tempo. Os aparelhos que já entraram continuam.']] },

  { id: 'mini', grupo: 4, nome: 'Mini painel', resumo: 'Os números por cima de outros programas', item: 'fame_checker', cor: '#8b6cf0', ajustes: ['mini', 'Ajustar o mini painel'],
    arte: () => auCena('water', `<div class="aj-minip medio" style="--f:.85"><header><i class="ball"></i>PokeDeck</header>${[['charizard', 'Conta 1', 'Nv 27 · Mt. Moon', '38,2 mil', '1h 12min', 1], ['dragonite', 'Conta 2', 'Nv 19 · Route 9', '24,1 mil', '2h 40min', 0]].map(([sp, n, s, x, t, q]) => `<div><img src="${AJ_ARTE}/gba/front/${sp}.png" alt=""><span><b>${n}</b><small>${s}</small></span><em>${x}<small>XP/h</small></em><em class="ouro">${t}<small>próx. nível</small></em><em>✦${q}<small>hoje</small></em></div>`).join('')}</div>`, 'centro'),
    texto: ['O botão <b>Mini</b>, na lateral, liga uma janelinha que fica por cima de tudo. Arraste pela barrinha de cima: ela lembra o lugar.', 'Clicar numa conta abre o PokeDeck nela. Ela só mostra o que já foi lido, sem abrir o jogo de novo.'],
    mais: [['Não aparece por cima do meu jogo', 'Em tela cheia exclusiva o Windows não deixa. Use o jogo em janela ou em tela cheia sem borda.']] },

  { id: 'extensoes', grupo: 4, nome: 'Extensões do Chrome', resumo: 'Separadas em cada conta', item: 'tm_case', cor: '#a9793f', ir: ['extensoes', 'Abrir Extensões'],
    arte: () => auCena('gym', `<div class="au-loja"><span><b>Chrome Web Store</b><em>Adicionar</em></span>${['tm_normal', 'pokeblock_case', 'wide_lens'].map((i) => `<i>${ajItem(i)}</i>`).join('')}</div>${ajPoke('magnemite')}`, 'loja'),
    texto: ['Escolha a conta e adicione pela <b>Chrome Web Store</b> ou colando o link. Antes de instalar, aparece o que ela vai poder fazer. O botão da extensão fica na barra da conta, em Jogar.', '<b>Cuidado:</b> uma extensão que enxerga o Pokehunt mexe na sua conta logada. Só instale as que você confia.'],
    mais: [['Por que a minha não funciona?', 'O PokeDeck não é o Chrome inteiro. As que mudam a página e as que têm janelinha costumam funcionar. Bloqueador de anúncio, Tampermonkey, painel lateral e login do Google não funcionam direito.'],
      ['Como atualizo?', 'Clicando em <b>Atualizar</b>. Sozinhas elas não se atualizam.'], ['Tenho uma extensão numa pasta', 'Ligue o <b>Modo desenvolvedor</b>. A pasta é usada direto, e o <b>⟳</b> relê os arquivos que você mudou.']] },
];
// De cada assunto dos Ajustes pra Ajuda dele.
const AJ_AJUDA = { janela: 'contas', avisos: 'avisos', jogo: 'tipos', leveza: 'leveza', vigia: 'vigia', mini: 'mini', celular: 'celular', dados: 'capturas' };

let auAberto = null;
$('#au-poke').innerHTML = ajPoke('chansey');
const auFigura = (x) => (x.foto ? auFoto(x.foto) : x.arte());
const auLimpo = (html) => chave(html.replace(/<[^>]+>/g, ''));
const auTexto = (x) => (x.busca ??= auLimpo([x.nome, x.resumo, ...x.texto, ...(x.marcas || []).map((m) => m[2]), ...x.mais.flat()].join(' ')));
const auQuadro = (x) => `<button class="au-quadro" data-topico="${x.id}" style="--c:${x.cor}"><span class="au-capa ${x.classe || ''}" inert>${auFigura(x)}</span><span class="au-leg">${ajItem(x.item)}<span><b>${x.nome}</b><small>${x.resumo}</small></span></span></button>`;

function auMural() {
  const q = chave($('#au-busca').value), achou = AJUDA.filter((x) => q.split(/\s+/).every((p) => auTexto(x).includes(p)));
  $('#au-mural').innerHTML = q
    ? achou.length ? `<div class="au-grade">${achou.map(auQuadro).join('')}</div>` : `<div class="au-nada">${ajPoke('psyduck')}<p>Nada com "${esc($('#au-busca').value.trim())}". Tente uma palavra só, como <b>shiny</b> ou <b>memória</b>.</p></div>`
    : AU_GRUPOS.map((g, i) => `<h2>${g}</h2><div class="au-grade">${AJUDA.filter((x) => x.grupo === i).map(auQuadro).join('')}</div>`).join('');
}
function auTopico(x) {
  const i = AJUDA.indexOf(x), antes = AJUDA[i - 1], depois = AJUDA[i + 1], marcas = x.marcas || [];
  return `<nav class="au-topo"><button class="btn ghost sm" data-topico="">‹ Todos os assuntos</button><span>${antes ? `<button class="btn ghost sm" data-topico="${antes.id}">‹ ${antes.nome}</button>` : ''}${depois ? `<button class="btn ghost sm" data-topico="${depois.id}">${depois.nome} ›</button>` : ''}</span></nav>
    <header class="au-cab">${ajItem(x.item)}<div><h1 tabindex="-1">${x.nome}</h1><p>${x.resumo}</p></div>${x.ir ? `<button class="btn" data-ir="${x.ir[0]}">${x.ir[1]}</button>` : x.ajustes ? `<button class="btn" data-ajustes="${x.ajustes[0]}">${x.ajustes[1]}</button>` : ''}</header>
    <div class="au-figura ${x.classe || ''}"${x.aspecto ? ` style="aspect-ratio:${x.aspecto}"` : ''}>${auFigura(x)}${marcas.map(([l, t], n) => `<i class="au-pino" style="left:${l}%;top:${t}%">${n + 1}</i>`).join('')}</div>
    ${marcas.length ? `<ol class="au-marcas">${marcas.map((m) => `<li>${m[2]}</li>`).join('')}</ol>` : ''}
    <div class="au-texto">${x.texto.map((p) => `<p>${p}</p>`).join('')}</div>
    <div class="au-mais">${x.mais.map(([p, r]) => `<details><summary>${p}</summary><p>${r}</p></details>`).join('')}</div>`;
}
function renderAjuda() {
  const x = AJUDA.find((t) => t.id === auAberto);
  $('#au-inicio').hidden = !!x;
  $('#au-topico').hidden = !x;
  if (x) { $('#au-topico').style.setProperty('--c', x.cor); $('#au-topico').innerHTML = auTopico(x); $('#au-topico h1').focus({ preventScroll: true }); } else auMural();
  $('#page-ajuda').scrollTop = 0;
}
function abrirAjuda(id) { auAberto = id || null; irPara('ajuda'); renderAjuda(); }

$('#au-busca').addEventListener('input', auMural);
$('#page-ajuda').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if ('topico' in b.dataset) { auAberto = b.dataset.topico || null; return renderAjuda(); }
  if (b.dataset.ajustes) return abrirAjustes(b.dataset.ajustes);
  if (b.dataset.ir) return irPara(b.dataset.ir);
});
$('#page-ajuda').addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);
document.querySelector('.nav[data-page=ajuda]').addEventListener('click', () => { auAberto = null; renderAjuda(); });
