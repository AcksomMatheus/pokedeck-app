// 📸 Álbum de raros: guarda um registro (e um print) de cada pokémon do tier escolhido pra cima que aparece na caçada
// de uma conta ou que ela captura, e de todo shiny, em qualquer tier. O resto é descartado: nem registro, nem print.
// As leituras são as mesmas dos avisos por tier (game-preload.js); aqui nada é mandado pro jogo.
// Fica só neste PC: album.json (os registros) e a pasta album/ (<id>-visto.jpg, <id>-pego.jpg e as miniaturas -m.jpg).
const fs = require('fs');
const path = require('path');

const ORDEM = ['D', 'C', 'B', 'A', 'S']; // do pior pro melhor
const MAX_ITENS = 1000;             // passando disso sai o de pior tier e, entre eles, o mais antigo
const JUNTAR_MS = 10 * 60 * 1000;   // a captura entra no registro de quando ele apareceu, se foi há menos que isso
const REPETIDO_MS = 60 * 1000;      // a reconexão manda a lista de selvagens de novo, com ids novos
const ESPERA_CAPTURA_MS = 4000;     // o jogo manda o resultado antes da animação da bola
const ID = /^[a-z0-9]{6,20}$/, MOMENTOS = ['visto', 'pego'];

function criarAlbum({ ipcMain, readJson, writeJson, pasta, tierVale, minimo, nomeDaEspecie, especieDoNome, fotografar, esperarCartao, copiar, mostrar, avisar, conta }) {
  let itens = readJson('album.json', { itens: [] }).itens;
  itens = Array.isArray(itens) ? itens.filter((x) => x && ID.test(x.id) && (ORDEM.includes(x.tier) || x.shiny)) : [];
  const salvar = () => writeJson('album.json', { itens });
  const mudou = () => { salvar(); avisar(); };
  const arquivo = (id, momento, mini) => path.join(pasta, `${id}-${momento}${mini ? '-m' : ''}.jpg`);
  const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6).padEnd(4, '0');

  function apagarFotos(id) {
    for (const m of MOMENTOS) for (const mini of [false, true]) try { fs.unlinkSync(arquivo(id, m, mini)); } catch {}
  }
  function caber() {
    while (itens.length > MAX_ITENS) {
      let pior = 0;
      const valor = (x) => ORDEM.indexOf(x.tier) + (x.shiny ? ORDEM.length : 0);
      itens.forEach((x, i) => { if (valor(x) < valor(itens[pior])) pior = i; }); // a lista vai do mais antigo pro mais novo
      apagarFotos(itens.splice(pior, 1)[0].id);
    }
  }
  function ler(id, s) {
    const a = conta(id);
    if (!a || !s || !minimo() || (!s.shiny && !tierVale(s.tier, minimo()))) return null;
    const spLido = String(s.sp || '').slice(0, 40), nomeLido = String(s.nome || '').trim().slice(0, 40);
    const nome = nomeLido || nomeDaEspecie(spLido) || 'pokémon';
    return { contaId: id, conta: a.name, nome, sp: spLido || especieDoNome(nome) || '', tier: ORDEM.includes(s.tier) ? s.tier : '', shiny: !!s.shiny, nivel: Number.isFinite(s.nivel) ? s.nivel : null, local: String(s.local || '').slice(0, 80) };
  }
  const mesmo = (x, d) => x.contaId === d.contaId && (x.tier === d.tier || !x.tier || !d.tier) && x.shiny === d.shiny && x.nivel === d.nivel && (x.sp && d.sp ? x.sp === d.sp : x.nome.toLowerCase() === d.nome.toLowerCase());
  const ultimo = (vale) => { for (let i = itens.length - 1; i >= 0; i--) if (vale(itens[i])) return itens[i]; return null; };

  // `alvo`: o id do pokémon no mapa (apareceu) ou o cartão guardado na página (captura).
  async function foto(item, momento, alvo) {
    let img = null;
    try { img = await fotografar(item.contaId, item, momento, alvo); } catch {}
    if (!img || img.isEmpty() || !itens.includes(item)) return; // sem print o registro fica, com a figura do pokémon
    try {
      const largo = (max) => (img.getSize().width > max ? img.resize({ width: max, quality: 'better' }) : img);
      fs.mkdirSync(pasta, { recursive: true });
      fs.writeFileSync(arquivo(item.id, momento), largo(1600).toJPEG(82));
      fs.writeFileSync(arquivo(item.id, momento, true), largo(480).toJPEG(72));
      item.fotos = [...new Set([...(item.fotos || []), momento])];
      mudou();
    } catch {}
  }
  function guardar(d, momento, agora) {
    const item = { id: novoId(), ...d, visto: null, pego: null, fotos: [] };
    item[momento] = agora;
    itens.push(item);
    caber();
    mudou();
    return item;
  }
  function visto(id, s) {
    const d = ler(id, s), agora = Date.now();
    if (!d || ultimo((x) => x.visto && agora - x.visto < REPETIDO_MS && mesmo(x, d))) return;
    foto(guardar(d, 'visto', agora), 'visto', s.bicho);
  }
  function pego(id, s) {
    const d = ler(id, s), agora = Date.now();
    if (!d) return;
    const cartao = esperarCartao(id, d).catch(() => null);
    setTimeout(async () => {
      let item = ultimo((x) => x.visto && !x.pego && agora - x.visto < JUNTAR_MS && mesmo(x, d));
      if (item) { item.pego = agora; mudou(); } else item = guardar(d, 'pego', agora);
      const chave = await cartao;
      if (chave) foto(item, 'pego', chave); // sem o cartão do jogo, a captura fica com a figura do pokémon
    }, ESPERA_CAPTURA_MS);
  }

  const achar = (id) => itens.find((x) => x.id === id);
  const temFoto = (id, momento) => { const x = achar(id); return !!x && MOMENTOS.includes(momento) && (x.fotos || []).includes(momento); };
  const lerFoto = (id, momento, mini) => {
    if (!temFoto(id, momento)) return null;
    try { return 'data:image/jpeg;base64,' + fs.readFileSync(arquivo(id, momento, mini)).toString('base64'); } catch { return null; }
  };
  ipcMain.handle('deck:album', () => [...itens].reverse());
  ipcMain.handle('deck:album:foto', (_e, id, momento, mini) => lerFoto(id, momento, !!mini));
  ipcMain.handle('deck:album:copiar', async (_e, id, momento) => { if (!temFoto(id, momento)) return false; await copiar(arquivo(id, momento)); return true; });
  ipcMain.handle('deck:album:pasta', (_e, id, momento) => {
    try { fs.mkdirSync(pasta, { recursive: true }); } catch {}
    mostrar(temFoto(id, momento) ? arquivo(id, momento) : null, pasta);
    return true;
  });
  // Exclui de vez os registros pedidos, com os prints deles. Devolve quantos saíram.
  ipcMain.handle('deck:album:apagar', (_e, ids) => {
    const quais = new Set(Array.isArray(ids) ? ids : [ids]);
    const saem = itens.filter((x) => quais.has(x.id));
    if (!saem.length) return 0;
    itens = itens.filter((x) => !quais.has(x.id));
    for (const x of saem) apagarFotos(x.id);
    mudou();
    return saem.length;
  });
  // O id da conta removida pode ser usado pela próxima conta: os registros dela passam pra um id que não volta.
  function contaSaiu(id) {
    const saiu = `saiu-${Date.now().toString(36)}`;
    let n = 0;
    for (const x of itens) if (x.contaId === id) { x.contaId = saiu; n++; }
    if (n) mudou();
  }
  // Registros de contas que não estão mais no app: nome -> quantos, e apagar os de uma delas (com os prints).
  const nomeDe = (x) => x.conta || 'Conta removida';
  function deQuemSaiu() {
    const r = new Map();
    for (const x of itens) if (!conta(x.contaId)) r.set(nomeDe(x), (r.get(nomeDe(x)) || 0) + 1);
    return r;
  }
  function apagarDe(nome) {
    const sai = (x) => !conta(x.contaId) && nomeDe(x) === nome;
    for (const x of itens) if (sai(x)) apagarFotos(x.id);
    itens = itens.filter((x) => !sai(x));
    mudou();
  }
  return { visto, pego, contaSaiu, deQuemSaiu, apagarDe };
}
module.exports = { criarAlbum };
