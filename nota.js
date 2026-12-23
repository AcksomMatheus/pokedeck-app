// PokeDeck — a nota de um pokémon, com a mesma conta que o jogo faz na tela de detalhes.
// A soma dos seis IVs (0 a 186) é comparada com todas as somas possíveis: a nota diz quantos nascem piores que ele.
// Entre pokémon de soma igual, o jogo desempata com um número sorteado (tb, 0 a 65535). Nas capturas guardadas sem
// esse número a conta usa o meio, e a nota sai aproximada.
const CHANCE = (() => { // chance de cada soma: seis dados de 0 a 31
  let d = [1];
  for (let i = 0; i < 6; i++) {
    const n = new Array(d.length + 31).fill(0);
    d.forEach((p, s) => { for (let v = 0; v < 32; v++) n[s + v] += p / 32; });
    d = n;
  }
  return d;
})();
const ABAIXO = CHANCE.reduce((l, p) => [...l, l[l.length - 1] + p], [0]);
// Onde começa cada tier na nota.
const CORTES = [['D', 0], ['C', 1 - 1 / 4096 - 1 / 256 - 1 / 16 - 1 / 4], ['B', 1 - 1 / 4096 - 1 / 256 - 1 / 16], ['A', 1 - 1 / 4096 - 1 / 256], ['S', 1 - 1 / 4096]];
// A barra dos tiers anda pela soma, não pela nota: senão o S e o A não apareceriam.
function lugar(q) {
  let s = 0;
  while (s < 186 && q >= ABAIXO[s + 1]) s++;
  return (s + Math.min(1, Math.max(0, (q - ABAIXO[s]) / CHANCE[s]))) / CHANCE.length;
}
const FAIXAS = CORTES.map(([tier, q], i) => ({ tier, de: lugar(q), ate: i < 4 ? lugar(CORTES[i + 1][1]) : 1 }));
const tbOk = (tb) => Number.isInteger(tb) && tb >= 0 && tb <= 65535;

function notaDe(iv, tb) {
  if (!Array.isArray(iv) || iv.length !== 6 || !iv.every((v) => Number.isInteger(v) && v >= 0 && v <= 31)) return null;
  const soma = iv.reduce((s, v) => s + v, 0);
  const nota = ABAIXO[soma] + CHANCE[soma] * (((tbOk(tb) ? tb : 32768) + 0.5) / 65536), top = 1 - nota;
  return { soma, nota, top, umEm: top <= 0.5 ? Math.max(2, Math.floor(1 / top)) : null, exata: tbOk(tb), lugar: lugar(nota), faixas: FAIXAS, tier: [...CORTES].reverse().find((c) => nota >= c[1])[0] };
}

// Raridade de cada espécie no jogo, pelo número da Pokédex (0 comum ... 5 mítico, x não aparece no jogo).
const RARIDADES = ['Comum', 'Incomum', 'Raro', 'Muito raro', 'Lendário', 'Mítico'];
const POR_DEX = `
  2222222220120120120101010 2010120120302020101202020 2010202020120120120120201 2020202202020202012202020 2120222202123220202022222
  2220223222222222234442224 5222222222010101011020000 2020122022201220120122322 x220202302230221202022022 3312212222222222344422244
  5222222222010101212012012 0202012020101201201200000 2220120112000000202120010 2001202021122020001222202 2002010231020120223022233
  3444444445522222222201201 0201202222212x12002020221 2022302102010113122222212 1212002312233333333223232 22224444444444555x5222222
  2220001201020202020120201 2021200120122201201202020 0121200201201222202220201 2012020120200202022020112 3023010122221230220220112
  20202112222344444444455x2 2222222201012xxx02x1x0202 x020120101021202020222222 1022222121202024445552222 2222201201012022020120202
  0102021212012222121224xx2 2022232224444444444444444 5544445552222222220101201 2010201020201202201202220 202120120122132210x220222
  3001222222224444454444423 3232422222222201010302202 0101200121330201020102011 0202120120230202032312102 1312122332233332233323322
  4444444444212444x33444445`.replace(/\s/g, '');
const raridadeDe = (dex) => { const n = POR_DEX[dex - 1]; return !RARIDADES[n] ? null : { n: Number(n), nome: RARIDADES[n] }; };

module.exports = { notaDe, raridadeDe, tbOk };
