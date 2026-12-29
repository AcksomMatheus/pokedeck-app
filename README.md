# PokeDeck

App de PC (Windows e Linux) para o **Pokehunt**: suas contas do jogo num lugar só, com o tempo pro próximo nível e os recordes de XP/h por local já embutidos.

## Baixar

Pegue o **PokeDeck-Setup.exe** na [última versão](https://github.com/AcksomMatheus/pokedeck-app/releases/latest) e instale. O PokeDeck instalado se atualiza sozinho: quando sai uma versão nova, aparece uma faixa no topo com **Baixar e instalar agora** (fecha, instala e abre de novo, com as contas logadas). Também tem o **PokeDeck-portatil**, que roda sem instalar, mas não se atualiza sozinho: ele só avisa que saiu versão nova.

## Recursos

- **Contas:** até 4 contas, cada uma com o login separado (guardado só neste PC). Todas continuam caçando mesmo quando você está vendo outra ou com o app na bandeja.
- **Início:** um cartão por conta com nível, XP/h, XP que falta, tempo e horário do próximo nível, local da caçada e pokémon em campo. Mostra também se você está batendo o recorde daquele local. No alto, a sua equipe anda na estrada com a skin que você está usando (skin de fundador ganha brilho dourado), e a faixa do tipo do dia mostra o bônus e quanto falta pra virar. As metas viram trilhas, com o pokémon correndo até a bandeira.
- **Tempo pro próximo nível:** aparece no HUD do treinador dentro do jogo (⏱), nas abas e no Início.
- **Recordes de XP/h:** a maior média de XP/h numa hora inteira caçando num local com o mesmo pokémon em campo. Cada conta tem os seus. Aparece nos cartões da lista de caçadas, no painel da sessão e na aba Recordes (filtro por conta, busca, ordenação, exportar e importar).
- **Capturas:** o histórico de cada captura das suas contas, com nível, IV, tier, shiny, local, conta e hora, busca, filtros e ordem. As comuns ficam 90 dias; shiny, Tier S e Tier A, para sempre (pasta `capturas/` dos dados do app). Clicar numa captura abre a ficha do pokémon, no estilo da tela do jogo: a nota, a raridade, os seis IVs, o lugar dela entre as suas da mesma espécie e, nas capturas a partir da 0.9.6, a bola e a chance.
- **🍀 Medidor de Sorte:** na aba Capturas (e no celular), compara os shinys, Tier S e Tier A que apareceram com o esperado para o tanto de selvagens que a conta venceu, pelas chances que o próprio jogo divulga. Segue a conta e o período do filtro.
- **🗺 Caçadas:** no PC e no celular, o planejador coloca em ordem as caçadas pro time de cada conta (XP, Tier A e S, espécie nova ou skin), a lista mostra todas as caçadas do jogo com quem aparece em cada uma, os tipos, o que é bom usar e as que o seu principal leva vantagem, com um botão pra ir (pergunta antes), e as skins da temporada vêm com onde caçar e aviso quando uma aparece. Em "Melhor time", ele compara os pokémon do time e do PC do jogo e monta a formação com mais dano, com sinergia, combos e passivas, junto com a caçada que mais rende pra ela, e troca o time depois que você confirma. Em "Rotação", ele simula a caçada com o seu time e preenche os cartões de "Quem entra em campo" do próprio jogo: quem entra contra cada selvagem, na melhor ordem. Em "IV e fusão", cada pokémon ganha uma nota que conta só o IV que vira dano caçando, e a calculadora mostra a chance e o custo médio de cada nível de fusão.
- **Metas:** chegar num nível, ganhar XP ou capturar pokémon (de um tier, shiny ou de uma espécie), por dia, por semana ou até conseguir, com progresso, previsão no ritmo de agora e aviso ao cumprir. O ✎ no cartão edita a meta sem perder o que ela já contou, e quem bate a mesma meta vários dias seguidos recebe a sugestão de um número maior.
- **Atalhos e janela solta:** Ctrl+1 a Ctrl+4 trocam de conta, e o ⧉ abre uma conta numa janela separada, pro segundo monitor.
- **Shinys vistos e pegos:** cada cartão do Início mostra quantos shinys apareceram pra conta hoje (pela aba Sistema do chat, "Um X SHINY apareceu pro <nick>") e quantos ela pegou, e o total da semana. O Diário, o Bom dia e o Wrapped também mostram vistos x pegos e a taxa de captura.
- **Avisos do Windows:** subiu de nível, shiny capturado (só os das suas contas, pelo contador ✦ da sessão e pela aba Sistema do chat), pokémon raro que apareceu ou foi capturado (cada aviso com o seu tier mínimo, em Ajustes), conta sem ganhar XP, conta reaberta e conta que saiu do jogo.
- **Tela dividida:** todas as contas ao mesmo tempo, em dois jeitos: **Dividir tela** (todas do mesmo tamanho: 2 lado a lado, 3 ou 4 em grade) ou **Destaque** (a conta principal ★ grande e as outras empilhadas no canto; ⇱ põe outra no lugar grande). Botões Uma conta / Dividir tela / Destaque no canto das abas.
- **Conta principal (★):** fica sempre em primeiro e é a que abre selecionada. As outras abas mudam de ordem arrastando.
- **📸 Álbum de raros:** print automático de todo shiny e de cada pokémon do tier que você escolher (S, A, B ou C pra cima), quando aparece (recortado em volta dele) e quando é capturado (o cartão da captura), numa galeria com filtros, onde dá pra excluir uma, várias ou todas as imagens. O resto é descartado. Fica só no PC (`album.json` e a pasta `album`).
- **Diário:** horas logadas por conta (hoje, na semana e agora), XP, níveis ganhos, shinys e locais caçados, dia a dia (último ano, em `diario.json`).
- **📈 Evolução:** no Diário, o XP por dia e por hora, com as contas separadas por cor, e um calendário com os melhores dias do mês. As horas ficam guardadas por 90 dias.
- **Bom dia:** quando você volta pro PC depois de pelo menos 3 h longe, o Início mostra o que cada conta fez nesse tempo: horas caçando, XP, níveis, shinys, locais e se alguma caiu e voltou. O botão ☀ Bom dia abre o último de novo.
- **Wrapped:** o resumo da semana ou do mês (no total ou por conta): horas, XP, níveis, shinys, local favorito, melhor recorde e o dia mais forte, num cartão que dá para salvar como PNG ou copiar e colar no Discord ou no WhatsApp.
- **Vigia:** avisa a conta que está caçando sem ganhar XP há X min, reabre sozinho a página que travou ou fechou e volta pro jogo quando a conexão cai ("Jogar grátis" → "Continuar").
- **🧹 Limpar memória:** limpa o cache e recarrega a conta sem perder o login (ela volta a caçar sozinha). Automático quando passa de um limite de memória ou a cada algumas horas, uma conta por vez (Ajustes › Desempenho).
- **🧩 Extensões por conta:** cada conta tem as suas extensões do Chrome, instaladas pela Chrome Web Store ou, no modo desenvolvedor, de uma pasta do computador. Antes de instalar, o PokeDeck mostra o que a extensão vai poder fazer. O Electron só tem parte das funções do Chrome: bloqueadores de anúncio, Tampermonkey, painel lateral e login do Google não funcionam direito.
- **⚔ Tipos:** embaixo do pokémon em campo, o tipo dele, contra quem ele é forte e de quem ele apanha, mais ▲/▼ nos selvagens que aparecem na caçada. A aba ⚔ Tipos mostra o pokémon de cada conta em destaque, como ele se sai na caçada de agora, os melhores tipos de golpe pra ela e a tabela de tipos inteira (por tipo ou 18 × 18). Os tipos de cada espécie (`tipos.json`) vêm dos dados do [PokeAPI](https://github.com/PokeAPI/pokeapi).
- **📊 Mais números no "Esta Sessão":** embaixo do painel do jogo aparecem o Raw XP/h (XP antes do bônus de novato e dos boosts, quando o jogo manda) e, por hora, abates, arremessos, capturas e o gasto, com os ícones do próprio jogo.
- **🍃 Otimização:** por conta (botão 🍃) ou em todas (Ajustes). O jogo continua inteiro na tela, sem sombras, clima, dia e noite nem animações, guardando menos figuras, sem carregar os sons das contas mudas e soltando a memória parada a cada 5 min, sem recarregar. Desligando, as opções do jogo voltam como estavam.
- **🔋 Economia de energia:** por conta (botão 🔋) ou sozinha nas contas que estão no fundo (Ajustes). A página do jogo mostra só a Equipe, a Esta Sessão e a caçada, centralizadas num fundo escuro, sem o mapa: o desenho dele para e a memória que ele usava é solta. A caçada continua normal; desligando, tudo volta como estava.
- **Mais leve sozinho:** com a janela minimizada ou na bandeja, o mapa para de ser desenhado; a conta muda não abre as músicas do jogo; e, com outro programa na frente há 20 s, o mapa cai pra 30 quadros por segundo (ou 15, ou não muda, em Ajustes). A caçada, os avisos e o álbum continuam iguais.
- **Economia:** contas que não estão na tela ficam sem som e sem animações; dá para reabrir sozinha a conta que passar de X MB.
- **Atualização automática:** procura versão nova sozinho, ao abrir e a cada 15 min. Quando sai uma, avisa pelo Windows e mostra no topo **Baixar e instalar agora**: um clique e ele fecha, instala e abre de novo. Quem escolher "Depois" recebe a versão nova ao sair ou na próxima vez que o PokeDeck abrir. Ele nunca fecha sozinho no meio da caçada.
- **Mini painel flutuante:** uma janelinha por cima dos outros programas com o XP/h, o tempo pro próximo nível e os shinys de hoje de cada conta. Liga no botão **Mini** da lateral, em Ajustes ou na bandeja; lembra o lugar e deixa escolher transparência, tamanho, contas e números. Clicar numa conta abre o PokeDeck nela.
- **Painel no celular:** uma página que vira app no iPhone ou no Android, com o XP/h de cada conta, se vale mudar de caçada, as capturas, o resumo do dia, os status, a sinergia e os combos do time, a troca de rota, de time, das regras das pokébolas e do pokémon principal, os prêmios esperando em cada conta, o PC do jogo (com envio ao Prof. Carvalho), a Árvore do Treinador, o próximo ginásio, o Bestiário (com resgate de nível), a venda automática, quem entra em campo, a prioridade dos golpes, quem já pode evoluir. Funciona no Wi-Fi de casa, com a senha que você escolher. O passo a passo, com QR code, está em Ajustes › Celular. Mostra também a skin que cada conta está usando e o tipo do dia, com o bônus de XP que ele dá pros pokémon desse tipo. A skin em uso também passeia numa caçada de mentirinha, com o pokémon em campo e os selvagens do local; é só enfeite, nada dali conta no jogo.
- **Bandeja e abrir com o Windows:** fechar a janela esconde na bandeja; dá para abrir escondido junto com o PC. O menu do ícone também tem "Reiniciar o PokeDeck", que fecha e abre o app de novo.
- **💬 Feedback:** o botão em cima da Ajuda manda pro autor um problema ou uma ideia, com até 3 prints. Vão junto só a versão do PokeDeck e a do Windows, e nada é enviado sem o clique em Enviar.
- **Por conta:** zoom, som ligado/desligado, recarregar e renomear.

## Desenvolvimento

```bash
npm install
npm start          # roda o app
npm run dist       # instalador e versão portátil para Windows em dist/
```

### Estrutura

| Arquivo | O que faz |
|---|---|
| `main.js` | Janela, bandeja, contas (uma sessão por conta), avisos e onde os recordes ficam |
| `game/game-preload.js` | Roda dentro do jogo: tempo pro próximo nível, recordes e a leitura para o Início |
| `tipos.js`, `tipos.json`, `renderer/tipos.js` | ⚔ Tipos: tabela de tipos, tipos de cada espécie e a aba do app |
| `capturas.js`, `renderer/capturas.js` | Histórico de capturas: arquivos por mês, busca e a aba |
| `nota.js`, `celular/ficha.js`, `celular/ficha.css` | A ficha de uma captura: a conta da nota e o desenho, usado no PC e no celular |
| `metas.js`, `renderer/metas.js` | Metas: contagem, previsão e a aba |
| `bestiario.js`, `game/bestiario.js`, `renderer/bestiario.*`, `celular/bestiario.*` | Bestiário: leitura do jogo, avisos, metas por espécie e as telas |
| `game/venda.js`, `celular/venda.*` | Venda automática e evolução pelo celular |
| `game/regras.js`, `celular/regras.*` | Quem entra em campo e a prioridade dos golpes pelo celular |
| `feedback.js`, `renderer/feedback.*` | 💬 Feedback: a tela, os prints e o envio |
| `mini.js`, `renderer/mini.*` | Mini painel flutuante: a janelinha, onde ela fica e o desenho |
| `celular.js`, `celular/` | Painel no celular: o servidor (com senha) e a página |
| `celular/cacada.js`, `game/bonequinho.js` | A caçada de mentirinha: a animação e a folha do bonequinho, montada com as figuras que o jogo já baixou |
| `rede.js`, `renderer/celular.js` | O passo a passo do celular: endereço do PC, QR code, porta no Windows e as telas |
| `game/overlay.css` | Visual das etiquetas dentro do jogo |
| `renderer/` | A tela do app |

O app lê a tela do jogo e acrescenta etiquetas; ele não caça por você. Ele só age em dois casos. O primeiro é voltar pro jogo quando a conexão cai ("Jogar grátis" e depois "Continuar", só no cartão do treinador daquela conta); dá para desligar em Ajustes. O segundo é trocar de caçada, de time, do pokémon principal ou das regras das pokébolas, pegar um prêmio, mandar pokémon ao Prof. Carvalho, gastar um ponto da Árvore, resgatar um nível do Bestiário, evoluir um pokémon, vender agora ou mudar as regras da venda automática, de quem entra em campo e dos golpes, quando você pede e confirma no celular: cada confirmação é uma ação só; também dá para desligar em Ajustes. Ele nunca digita senha. Se o Pokehunt mudar a tela e algo sumir, os seletores ficam em `game/game-preload.js`.

Projeto independente, sem ligação com o Pokehunt. Licença MIT.
