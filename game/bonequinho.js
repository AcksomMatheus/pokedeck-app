// Roda dentro da página do jogo. Monta a folha do bonequinho de uma skin (parado e andando, nas 4 direções) com as
// mesmas figuras que o jogo usa no mapa, e diz quantos quadros tem a caminhada de cada pokémon.
// Só lê arquivos do próprio jogo, que já estão no cache: não clica em nada e não fala com o servidor da partida.
// Os nomes dos arquivos do jogo mudam a cada versão, então procura pelo conteúdo. Se não achar, devolve null.
module.exports = async function bonequinho(skin) {
  const arte = new URL(skin, location.origin).pathname, treinador = /\/gba\/trainers\/([\w-]+)\.png$/.exec(arte);
  const novo = (u) => /\/[\w-]+\.js$/.test(u) && u.startsWith(location.origin + '/') && !vistos.has(u);
  const vistos = new Set(), fila = [];
  const por = (u) => { if (novo(u)) { vistos.add(u); fila.push(u); } };
  for (const e of document.querySelectorAll('script[src], link[rel=modulepreload]')) por(e.src || e.href);
  for (const r of performance.getEntriesByType('resource')) por(r.name);
  let look = 0, leitor = null;
  function olhar(u, t) {
    if (!look && t.includes('season:"')) {
      for (const m of t.matchAll(/\{id:(\d+),key:"[^"]*",name:"(?:[^"\\]|\\.)*",season:"([^"]*)",base:"([^"]*)",art:"([^"]*)"/g)) {
        if (m[4] === arte || (treinador && !m[2] && !m[4] && m[3] === treinador[1])) { look = Number(m[1]); break; }
      }
    }
    if (!look && treinador && t.includes('mArt:"')) {
      for (const m of t.matchAll(/\{m:(\d+),f:(\d+),mName:"[^"]*",fName:"[^"]*",mArt:"([^"]*)",fArt:"([^"]*)"/g)) {
        if (m[3] === treinador[1]) look = Number(m[1]); else if (m[4] === treinador[1]) look = Number(m[2]);
        if (look) break;
      }
    }
    if (!leitor && t.includes('appearancesUrl')) {
      const f = /function ([\w$]+)\(\)\{if\(![\w$]+\)\{let [\w$]+=\(async\(\)=>\{.{0,500}?return\{loader:[\w$]+,appearances:[\w$]+\}\}\)\(\)/s.exec(t);
      const s = f && t.slice(t.lastIndexOf('export{') + 7).replace(/\}[^}]*$/, '').split(',').map((x) => x.trim().split(' as ')).find((x) => x[0] === f[1]);
      if (s) leitor = { u, nome: s[1] || s[0] };
    }
    for (const m of t.matchAll(/["']\.\/([\w-]+\.js)["']/g)) por(new URL(m[1], u).href);
  }
  while (fila.length && !(look && leitor) && vistos.size < 400) {
    await Promise.all(fila.splice(0, 8).map(async (u) => {
      try { const r = await fetch(u, { cache: 'force-cache' }); if (r.ok) olhar(u, await r.text()); } catch {}
    }));
  }
  let folha = null, quadros = 0;
  if (look && leitor) {
    const { loader, appearances } = await (await import(leitor.u))[leitor.nome]();
    const grupos = (appearances.outfit.get(look) || {}).frameGroups || [];
    const andando = (grupos.find((g) => g.fixedFrameGroup === 1) || grupos[0] || {}).spriteInfo, parado = (grupos.find((g) => g.fixedFrameGroup === 0) || {}).spriteInfo;
    if (andando && andando.patternWidth === 4) {
      // Uma linha por quadro: a primeira parada, as outras andando. Colunas: costas, direita, frente, esquerda.
      const linhas = [], passo = (s) => 4 * s.patternHeight * s.patternDepth * s.layers;
      const quadro = (s, q) => Array.from({ length: 4 }, (_, d) => s.spriteIds[q * passo(s) + d * s.layers]);
      linhas.push(quadro(parado || andando, 0));
      for (let q = 0; q < Math.min(8, Math.floor(andando.spriteIds.length / passo(andando))); q++) linhas.push(quadro(andando, q));
      const figs = await Promise.all(linhas.flat().map((id) => loader.getSprite(id)));
      // O quadro do treinador é mais alto que largo (32x64): largura e altura vêm cada uma da sua medida.
      const l = Math.max(...figs.map((f) => (f ? f.w : 0))), h = Math.max(...figs.map((f) => (f ? f.h : 0))), c = document.createElement('canvas');
      if (l > 0 && l <= 128 && h > 0 && h <= 128) {
        c.width = l * 4; c.height = h * linhas.length; quadros = linhas.length;
        const x = c.getContext('2d');
        figs.forEach((f, i) => { if (f) x.drawImage(f.bitmap, f.x, f.y, f.w, f.h, (i % 4) * l + l - f.w, Math.floor(i / 4) * h + h - f.h, f.w, f.h); });
        folha = c.toDataURL('image/png');
      }
    }
  }
  const passos = {};
  try {
    const r = await fetch('/assets/pokemon/walk/index.json', { cache: 'force-cache' });
    for (const [sp, q] of Object.entries(await r.json())) if (Array.isArray(q.d)) passos[sp] = q.d.length;
  } catch {}
  return folha ? { folha, quadros, passos } : null;
};
