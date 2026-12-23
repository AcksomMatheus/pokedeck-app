// PokeDeck — vantagens de tipo.
// A tabela de tipos (a partir da 6ª geração, com Fada) e os tipos de cada pokémon da lista do jogo (tipos.json,
// gerado a partir dos dados do PokeAPI, com a mesma chave de especies.json). Só dados: o app e as páginas do jogo
// recebem tudo pronto pelo IPC e fazem as contas sozinhos.
const fs = require('fs');
const path = require('path');

// Ordem, nome, cor e ícone de cada tipo.
const TIPOS = [
  ['normal', 'Normal', '#a8a77a', '●'],
  ['fogo', 'Fogo', '#ee8130', '🔥'],
  ['agua', 'Água', '#6390f0', '💧'],
  ['planta', 'Planta', '#7ac74c', '🌿'],
  ['eletrico', 'Elétrico', '#f7d02c', '⚡'],
  ['gelo', 'Gelo', '#96d9d6', '❄'],
  ['lutador', 'Lutador', '#c22e28', '👊'],
  ['venenoso', 'Venenoso', '#a33ea1', '☠'],
  ['terrestre', 'Terrestre', '#e2bf65', '⛰'],
  ['voador', 'Voador', '#a98ff3', '🪶'],
  ['psiquico', 'Psíquico', '#f95587', '🔮'],
  ['inseto', 'Inseto', '#a6b91a', '🐛'],
  ['pedra', 'Pedra', '#b6a136', '🪨'],
  ['fantasma', 'Fantasma', '#735797', '👻'],
  ['dragao', 'Dragão', '#6f35fc', '🐉'],
  ['sombrio', 'Sombrio', '#705746', '🌙'],
  ['aco', 'Aço', '#b7b7ce', '⚙'],
  ['fada', 'Fada', '#d685ad', '✨'],
].map(([id, nome, cor, icone]) => ({ id, nome, cor, icone }));
// O nome que o jogo usa por dentro, na mesma ordem (classes da página e figuras em /assets/ui/tipo).
'normal fire water grass electric ice fighting poison ground flying psychic bug rock ghost dragon dark steel fairy'.split(' ').forEach((n, i) => { TIPOS[i].jogo = n; });

// Atacante -> { defensor: multiplicador }. O que não está aqui é 1x.
const forte = (l) => Object.fromEntries(l.split(' ').filter(Boolean).map((t) => [t, 2]));
const fraco = (l) => Object.fromEntries(l.split(' ').filter(Boolean).map((t) => [t, 0.5]));
const nada = (l) => Object.fromEntries(l.split(' ').filter(Boolean).map((t) => [t, 0]));
const TABELA = {
  normal: { ...fraco('pedra aco'), ...nada('fantasma') },
  fogo: { ...forte('planta gelo inseto aco'), ...fraco('fogo agua pedra dragao') },
  agua: { ...forte('fogo terrestre pedra'), ...fraco('agua planta dragao') },
  planta: { ...forte('agua terrestre pedra'), ...fraco('fogo planta venenoso voador inseto dragao aco') },
  eletrico: { ...forte('agua voador'), ...fraco('eletrico planta dragao'), ...nada('terrestre') },
  gelo: { ...forte('planta terrestre voador dragao'), ...fraco('fogo agua gelo aco') },
  lutador: { ...forte('normal gelo pedra sombrio aco'), ...fraco('venenoso voador psiquico inseto fada'), ...nada('fantasma') },
  venenoso: { ...forte('planta fada'), ...fraco('venenoso terrestre pedra fantasma'), ...nada('aco') },
  terrestre: { ...forte('fogo eletrico venenoso pedra aco'), ...fraco('planta inseto'), ...nada('voador') },
  voador: { ...forte('planta lutador inseto'), ...fraco('eletrico pedra aco') },
  psiquico: { ...forte('lutador venenoso'), ...fraco('psiquico aco'), ...nada('sombrio') },
  inseto: { ...forte('planta psiquico sombrio'), ...fraco('fogo lutador venenoso voador fantasma aco fada') },
  pedra: { ...forte('fogo gelo voador inseto'), ...fraco('lutador terrestre aco') },
  fantasma: { ...forte('psiquico fantasma'), ...fraco('sombrio'), ...nada('normal') },
  dragao: { ...forte('dragao'), ...fraco('aco'), ...nada('fada') },
  sombrio: { ...forte('psiquico fantasma'), ...fraco('lutador sombrio fada') },
  aco: { ...forte('gelo pedra fada'), ...fraco('fogo agua eletrico aco') },
  fada: { ...forte('lutador dragao sombrio'), ...fraco('fogo venenoso aco') },
};

let cache = null;
function dados() {
  if (cache) return cache;
  const ler = (n, def) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, n), 'utf8').replace(/^\uFEFF/, '')); } catch { return def; } };
  const especies = ler('especies.json', []);
  const porEspecie = ler('tipos.json', {});
  cache = { tipos: TIPOS, tabela: TABELA, especies: especies.filter((e) => porEspecie[e[0]]).map(([id, dex, nome]) => [id, dex, nome, porEspecie[id]]) };
  return cache;
}

module.exports = { TIPOS, TABELA, dados };
