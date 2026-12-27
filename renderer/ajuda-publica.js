// PokeDeck — o que a Ajuda tem só na versão pública.
AJUDA.splice(AJUDA.findIndex((x) => x.id === 'celular'), 0, { id: 'feedback', grupo: 3, nome: 'Mandar um feedback', resumo: 'Um problema ou uma ideia, com print', item: 'letter', cor: '#4f8ef7', ir: ['feedback', 'Escrever um feedback'],
  arte: () => auCena('plain', `${ajPoke('pidgeot')}<div class="aj-notas"><div class="aj-nota tB">${ajItem('letter')}<span><b>Ideia</b><small>Dava pra ter um tema claro?</small></span></div><div class="aj-nota tS">${ajItem('letter')}<span><b>Problema, com 2 prints</b><small>A aba Metas não abriu</small></span></div></div>`, 'avisos'),
  texto: ['Clique em <b>Feedback</b>, em cima da Ajuda, e escreva. Dá pra juntar até 3 prints: cole com <b>Ctrl+V</b>, arraste, escolha um arquivo ou anexe a tela em que você estava.', 'Nada é enviado sem o clique em <b>Enviar</b>. Se quiser resposta, deixe o seu nick ou Discord.'],
  mais: [['O que vai junto?', 'Só a versão do PokeDeck e a do Windows.']] });
