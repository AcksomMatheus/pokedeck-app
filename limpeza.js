// PokeDeck — 🧹 limpeza do histórico: zerar a lista de capturas e apagar o que sobrou de contas que já saíram do app.
// Nada aqui roda sozinho: só apaga o que você escolheu e confirmou, e uma conta que ainda está no app nunca perde nada por engano.
const NOME_PADRAO = /^Conta \d+$/; // nome que a conta tem antes de o PokeDeck ler o nick

// diario(): { dias, totais, marca, bomDia }; recordes(): o objeto dos recordes. Os dois são mudados aqui e gravados pelo salvar().
function criarLimpeza({ contas, diario, recordes, capturas, album, sorte, salvar }) {
  const viva = (id) => contas().find((a) => a.id === id);

  // Uma linha por conta que saiu: { chave, nome, dias, ms, xp, recordes, capturas, album, junto }.
  // `junto`: até a 0.9.2, uma conta nova podia usar o lugar (id) de uma excluída, e os dias da antiga ficaram com a nova. Esses
  // dias têm outro nome gravado. Mas trocar o nome da conta dá no mesmo, então a tela avisa e quem decide é você.
  async function lista() {
    const r = new Map();
    const de = (nome, junto) => {
      const chave = JSON.stringify([nome, junto ? junto.id : '']);
      if (!r.has(chave)) r.set(chave, { chave, nome, dias: 0, ms: 0, xp: 0, recordes: 0, capturas: 0, album: 0, junto: junto ? junto.name : '' });
      return r.get(chave);
    };
    for (const dia of Object.values(diario().dias)) for (const [id, e] of Object.entries(dia)) {
      const a = viva(id), nome = e.conta || 'Conta removida';
      if (a && (!e.conta || e.conta === a.name || NOME_PADRAO.test(e.conta))) continue;
      const x = de(nome, a);
      x.dias++; x.ms += e.ms || 0; x.xp += e.xp || 0;
    }
    for (const x of Object.values(recordes())) if (!viva(x.contaId)) de(x.conta || 'Conta removida').recordes++;
    for (const [nome, n] of await capturas.deQuemSaiu()) de(nome).capturas += n;
    for (const [nome, n] of album.deQuemSaiu()) de(nome).album += n;
    return [...r.values()].sort((a, b) => !!a.junto - !!b.junto || a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  // Apaga o diário (de onde sai o Wrapped), os recordes e as capturas das contas escolhidas; o álbum só se pedir.
  async function apagar(chaves, comAlbum) {
    const quais = (await lista()).filter((x) => chaves.includes(x.chave)); // só o que está na lista de agora
    let ok = true;
    for (const x of quais) {
      const d = diario(), [, junto] = JSON.parse(x.chave);
      const dela = (id, e) => (junto ? id === junto && !!viva(id) : !viva(id)) && (e.conta || 'Conta removida') === x.nome;
      const ids = new Set();
      for (const [dia, porConta] of Object.entries(d.dias)) {
        for (const [id, e] of Object.entries(porConta)) if (dela(id, e)) { delete porConta[id]; ids.add(id); }
        if (!Object.keys(porConta).length) delete d.dias[dia];
      }
      if (junto) continue; // o resto já é da conta que está no app
      const rec = recordes();
      for (const [k, r] of Object.entries(rec)) if (!viva(r.contaId) && (r.conta || 'Conta removida') === x.nome) { delete rec[k]; ids.add(r.contaId); }
      for (const id of ids) {
        if (Object.values(d.dias).some((p) => p[id])) continue; // outra conta que também saiu usou o mesmo lugar
        if (d.totais) delete d.totais[id];
        if (d.marca && d.marca.totais) delete d.marca.totais[id];
        if (d.bomDia && Array.isArray(d.bomDia.contas)) d.bomDia.contas = d.bomDia.contas.filter((c) => c.id !== id);
      }
      if ((await capturas.apagar({ saiu: x.nome })) === null) ok = false;
      sorte.apagarDe(x.nome);
      if (comAlbum) album.apagarDe(x.nome);
    }
    if (quais.length) salvar();
    return ok;
  }

  // Uma conta vai sair: os dias de quando ela ainda se chamava "Conta 2" ficam com o nome certo.
  function contaSaiu(id, nome) {
    for (const dia of Object.values(diario().dias)) if (dia[id] && (!dia[id].conta || NOME_PADRAO.test(dia[id].conta))) dia[id].conta = nome;
    salvar();
  }

  // Lugar (id) pra uma conta nova: nunca o de uma conta que saiu e ainda tem dados, senão ela herdaria o histórico da outra.
  function idNovo() {
    const d = diario(), usados = new Set([...contas().map((a) => a.id), ...Object.keys(d.totais || {}), ...Object.values(d.dias).flatMap(Object.keys), ...Object.values(recordes()).map((r) => r.contaId)]);
    let n = 1;
    while (usados.has(`a${n}`)) n++;
    return `a${n}`;
  }
  return { lista, apagar, contaSaiu, idNovo };
}
module.exports = { criarLimpeza };
