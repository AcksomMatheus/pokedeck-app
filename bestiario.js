// PokeDeck: Bestiário das contas. Lê de minuto em minuto as capturas por espécie que o próprio jogo guarda, leva o número
// pras metas, avisa uma vez quando um nível fica pronto e responde às telas do PC e do celular. Nada é resgatado sozinho:
// o resgate só sai quando você confirma no celular. O que já foi avisado fica em bestiario.json.
const n0 = (n) => Math.round(n).toLocaleString('pt-BR');
const ganhoDe = (prox) => (prox === 'tonto' ? '+1% de chance de atordoar' : '+1% de chance de Tier A, S e shiny');

function criarBestiario({ pagina, contas, account, logado, metas, readJson, writeJson, nomeDaEspecie, tiposDa, ligado, avisar, mudou, sorte }) {
  const lido = readJson('bestiario.json', { visto: {} });
  const visto = lido.visto && typeof lido.visto === 'object' ? lido.visto : {}; // conta -> { nick, sp: { espécie: maior nível já visto pronto } }
  const cartoes = new Map(); // conta -> { prontos, sp, falta }

  function anotar(id, r) {
    const l = r.lista || [], prontos = l.filter((x) => x.prontos > 0), quase = l.filter((x) => !x.prontos).sort((a, b) => a.falta - b.falta)[0];
    cartoes.set(id, { prontos: prontos.length, sp: (prontos[0] || quase || {}).sp || '', falta: quase ? quase.falta : null });
    if (!r.nick) return;
    const feitas = metas.bestiario(id, new Map(l.map((x) => [x.sp, x.n])));
    const antes = visto[id] && visto[id].nick === r.nick ? visto[id].sp || {} : null; // primeira leitura (ou outro treinador): só registra
    const agora = {}, novos = [];
    for (const x of l) {
      const n = x.rank + x.prontos;
      if (!n) continue;
      agora[x.sp] = n;
      if (antes && n > (antes[x.sp] || 0) && x.prontos > 0 && !feitas.has(x.sp)) novos.push({ ...x, nivel: n });
    }
    if (antes && JSON.stringify(antes) === JSON.stringify(agora)) return;
    visto[id] = { nick: r.nick, sp: agora };
    writeJson('bestiario.json', { visto });
    if (!novos.length || !ligado()) return;
    const nome = account(id).name, x = novos[0];
    if (novos.length > 1) return avisar(`📖 Bestiário de ${nome}: ${novos.length} níveis prontos`, `${novos.slice(0, 4).map((y) => nomeDaEspecie(y.sp)).join(', ')}${novos.length > 4 ? ' e mais' : ''}. O bônus só vale depois de resgatar.`, `best-${id}`);
    avisar(`📖 ${nomeDaEspecie(x.sp)}: nível ${x.nivel} pronto`, `${nome}: resgate por ${n0(x.preco)} PokeGold e ganhe ${ganhoDe(x.prox)}.`, `best-${id}`);
  }
  async function ler(id) {
    const r = await pagina(id, { op: 'resumo' }, 25000);
    if (!account(id)) return cartoes.delete(id);
    if (r.ok && sorte) sorte(id, r.sorte);
    if (r.ok) anotar(id, r); else if (!logado(id)) cartoes.delete(id);
  }
  let lendo = false;
  async function lerTodas() {
    if (lendo) return;
    lendo = true;
    try { for (const a of contas()) if (logado(a.id)) await ler(a.id); else cartoes.delete(a.id); } finally { lendo = false; }
  }
  // A tela inteira de uma conta, com nomes, cor do tipo e as metas que ela já tem no Bestiário.
  function enfeitar(id, r) {
    if (!r.ok) return r;
    for (const x of r.lista) Object.assign(x, tiposDa(x.sp), { nome: nomeDaEspecie(x.sp) });
    return { ...r, metas: metas.snapshot().filter((m) => m.tipo === 'bestiario' && m.conta === id).map((m) => ({ id: m.id, sp: m.sp, nivel: m.alvo, cumprida: !!m.cumprida })) };
  }
  const tudo = async (id) => enfeitar(id, await pagina(id, { op: 'tudo' }));
  async function pegar(id, { sp, at, preco }) {
    const r = await pagina(id, { op: 'pegar', sp, at, preco }, 40000);
    if (r.ok) { ler(id).catch(() => {}); mudou(); }
    return enfeitar(id, r);
  }
  const daMeta = (id, sp, nivel) => pagina(id, { op: 'meta', sp, ...(nivel ? { nivel } : {}) });
  function contaSaiu(id) { cartoes.delete(id); if (visto[id]) { delete visto[id]; writeJson('bestiario.json', { visto }); } }
  return { ler, lerTodas, tudo, pegar, daMeta, cartao: (id) => cartoes.get(id) || null, contaSaiu };
}
module.exports = { criarBestiario };
