// Roda dentro da página do jogo e só lê o código público dele: status e golpes das espécies, a tabela de cada caçada, o ritmo
// dos golpes, as skins da temporada e as regras de time. É o que as contas do Planejador e do Melhor time usam (caca.js,
// sorte.js e formacao.js), e muda quando o jogo muda. Nada é mandado pro jogo.
// Cada parte é achada pelo formato, porque os nomes mudam a cada versão. A que não for achada vai em "faltou" e o app segue
// com a que já tinha. O ferramentas/gerar-dados.mjs usa este mesmo código pra refazer os arquivos que vão no app.
module.exports = async function dados(pedido) {
  const principal = [...document.scripts].map((s) => (s.src || '').split('/').pop().split('?')[0]).find((n) => /^main-[\w-]+\.js$/.test(n)) || '';
  if (principal && principal === pedido.tem) return { ok: true, igual: true };
  // Uma página aberta desde antes da atualização ainda tem os números velhos: eles não podem voltar por cima dos novos.
  const noSite = principal ? await fetch('/', { cache: 'no-store' }).then((r) => r.text()).then((t) => (t.match(/main-[\w-]+\.js/) || [])[0]).catch(() => '') : '';
  if (noSite && noSite !== principal) return { ok: true, igual: true, velha: true };
  const faltou = [], parte = (nome, f) => { try { const v = f(); if (v === null || v === undefined) throw 0; return v; } catch (e) { if (pedido.falar) console.error(nome, e); faltou.push(nome); return null; } };
  const urls = [...new Set(performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin) && /\.js(\?|$)/.test(u)))];
  const modulo = {}; // nome -> { url, txt, tudo }
  const QUAL = { especies: /dex:1,name:"Bulbasaur"/, temporadas: /season:"[\w-]+",de:/, combos: /need:\[\["\w+",\d/ };
  for (const u of urls) {
    let txt = ''; try { txt = await (await fetch(u, { cache: 'force-cache' })).text(); } catch { continue; }
    for (const k in QUAL) if (!modulo[k] && QUAL[k].test(txt)) modulo[k] = { url: u, txt };
    if (Object.keys(modulo).length === Object.keys(QUAL).length) break;
  }
  if (!modulo.especies) return { ok: false, erro: 'O código das espécies ainda não carregou.' };
  for (const m of Object.values(modulo)) { try { m.tudo = Object.values(await import(m.url)); } catch (e) { if (pedido.falar) console.error(m.url, e); m.tudo = []; } }
  const { txt, tudo } = modulo.especies, fns = tudo.filter((v) => typeof v === 'function');
  const um = (l) => { const r = [...new Set(l)]; if (r.length !== 1) throw Error('não achei'); return r[0]; };
  const so = (re, l = fns) => um(l.filter((f) => re.test(String(f))));
  const mapa = parte('especies', () => um(tudo.filter((v) => v instanceof Map && v.get('bulbasaur') && v.get('bulbasaur').types)));
  const golpesDoJogo = parte('golpes', () => um(tudo.filter((v) => v && v.absorb && v.absorb.power && v.absorb.type)));
  const aprende = parte('aprende', () => so(/lv:Math\.max\(1,[\w$]+\),move:/)), fisico = parte('fisico', () => so(/\.atk>=[\w$]+\.spa/)), alvos = parte('alvos', () => so(/==="tackle"\?1:[\w$]+\.startsWith\("sig_"\)\?8/));
  const criticos = parte('criticos', () => new Set(JSON.parse(txt.match(/new Set\((\["air_cutter","crabhammer"[^\]]*\])\)/)[1])));
  const lista = await fetch('/api/wiki/cacadas').then((r) => r.json()).then((d) => d.cacadas).catch(() => null);
  if (!Array.isArray(lista)) faltou.push('lista');
  const r = { ok: true, versao: principal || modulo.especies.url.split('/').pop().split('?')[0], faltou };

  // ---------- Espécies e golpes ----------
  const golpe = (id) => { const g = golpesDoJogo[id]; return [g.en, g.type, g.power, alvos(id), fisico(id, g.type) ? 1 : 0, criticos.has(id) ? 1 : 0]; };
  const status = (e) => [e.hp, e.atk, e.def, e.spa, e.spd, e.spe, aprende(e.id).map((x) => [x.lv, x.id])];
  const pronto = mapa && golpesDoJogo && aprende && fisico && alvos && criticos;
  if (pronto) {
    r.golpes = parte('golpes', () => Object.fromEntries(Object.keys(golpesDoJogo).filter((id) => !id.startsWith('sig_')).sort().map((id) => [id, golpe(id)])));
    r.especies = parte('especies', () => { const E = {}, vistas = new Set(); for (const e of mapa.values()) if (e.dex >= 1 && e.dex <= 151 && !vistas.has(e.dex)) { vistas.add(e.dex); E[e.id] = [e.dex, ...status(e)]; } return E; });
    // As de fora dos 151: as evoluções que dá pra ter e as selvagens que o jogo passar a ter.
    r.extras = parte('extras', () => {
      const X = {}, fila = [...Object.keys(r.especies), ...(lista || []).flatMap((h) => h.sp)], vistas = new Set();
      for (const sp of fila) {
        const e = mapa.get(sp); if (vistas.has(sp) || !e) continue;
        vistas.add(sp); if (!r.especies[sp]) X[sp] = [e.dex, e.name, e.types, ...status(e)];
        for (const { to } of e.evolves || []) fila.push(to);
      }
      return X;
    });
  }
  // De quanto em quanto tempo ele bate: base menos tanto por ponto de Velocidade, entre o mínimo e o máximo.
  r.ritmo = parte('ritmo', () => {
    const m = txt.match(/Math\.max\((\d+),Math\.min\((\d+),([\w$]+)-[\w$]+\*([\w$]+)\)\)/), valor = (n) => (/^\d+$/.test(n) ? +n : +txt.match(new RegExp(`[ ,;]${n.replace(/\$/g, '\\$')}=(\\d+)[,;]`))[1]);
    return [valor(m[3]), valor(m[4]), +m[1], +m[2]];
  });

  // ---------- Caçadas ----------
  // A tabela de referência (desmaios e XP por hora) e a de vencidos por hora não são exportadas: vêm do texto do código.
  const objeto = (n) => { const i = txt.search(new RegExp(`[ ,;]${n.replace(/\$/g, '\\$')}=\\{"`)); let p = txt.indexOf('{', i), q = p, d = 0; do { d += (txt[q] === '{') - (txt[q] === '}'); q++; } while (d && q < txt.length); return JSON.parse(txt.slice(p, q).replace(/([[,:])\./g, '$10.')); };
  const tabela = parte('tabela', () => objeto(txt.match(/\{let [\w$]+=([\w$]+)\[[\w$]+\];if\([\w$]+===void 0\)return null;let ([\w$]+)=[\w$]+-[\w$]+;return \2>=15\?/)[1]));
  const vencidos = parte('porHora', () => { const m = txt.match(/let ([\w$]+)=[\w$]+\?([\w$]+)\[[\w$]+\]\?\?([\w$]+)\[[\w$]+\]:void 0;if\(\1!==void 0\)return \1\[1\]/); return { ...objeto(m[3]), ...objeto(m[2]) }; });
  if (vencidos) r.porHora = vencidos;
  const pesos = parte('pesos', () => { const P = {}; for (const x of txt.matchAll(/[\w$]+\("([\w-]+)","[\w-]+",\d+,"\w+",(\[\[.*?\]\])\)/g)) P[x[1]] = JSON.parse(x[2]); return Object.keys(P).length ? P : null; });
  const bando = parte('bando', () => so(/for\(let [\w$]+ of [\w$]+\)[\w$]+>=[\w$]+\.de&&/));
  const insignia = parte('insignia', () => so(/^function [\w$]+\(([\w$]+),([\w$]+)\)\{if\(\2==null\)return null;let ([\w$]+)=[\w$]+\([\w$]+\(\2\)\);return \3!==null&&!\1\.includes\(\3\.id\)\?\3:null\}$/));
  const juntos = (b) => { const j = b && (b.juntos || b); return j === null || j === undefined ? '' : Array.isArray(j) ? (j[0] === j[1] ? `${j[0]}` : j.join('-')) : `${j}`; };
  if (Array.isArray(lista) && tabela && bando && insignia) {
    r.cacadas = parte('cacadas', () => Object.fromEntries(lista.map((h) => {
      const p = (pesos || {})[h.id], b = insignia([], h.lv), certo = p && p.length === h.sp.length && h.sp.every((s) => p.some((y) => y[0] === s));
      return [h.id, [h.nome, h.lv, h.sp, certo ? h.sp.map((s) => p.find((y) => y[0] === s)[1]) : 0, juntos(bando(h.lv, h.id)), b ? [b.id, b.leader] : 0, (tabela[h.id] || []).slice(0, 6)]];
    })));
  }
  if (modulo.temporadas) {
    const l = modulo.temporadas.tudo;
    r.temporadas = parte('temporadas', () => { const agenda = l.find((v) => Array.isArray(v) && v[0] && v[0].season && v[0].de), skins = l.find((v) => v && !Array.isArray(v) && Array.isArray(v[agenda[0].season])); return agenda.map((a) => ({ id: a.season, de: a.de, ate: a.ate, skins: skins[a.season] || [] })); });
    r.umaSkinEm = parte('umaSkinEm', () => { const c = l.filter((v) => typeof v === 'number' && v > 1e-4 && v < 0.01).map((v) => Math.round(1 / v)); return c.length === 2 ? c : null; });
  } else faltou.push('temporadas');

  // ---------- Regras de time ----------
  r.time = parte('time', () => {
    const c = modulo.combos.tudo, sin = um(tudo.filter((v) => v && Array.isArray(v.degraus))), passiva = so(/^function [\w$]+\(([\w$]+)\)\{return \1\?[\w$]+\.get\(\1\)\?\?null:null\}$/), P = {};
    const raiz = (sp) => { let a = sp; for (let i = 0; i < 8 && mapa.get(a) && mapa.get(a).from; i++) a = mapa.get(a).from; return a; };
    for (const sp of [...Object.keys(r.especies), ...Object.keys(r.extras)]) { const p = passiva(sp); if (p) P[sp] = [p.k, p.v, raiz(sp)]; }
    return {
      degraus: sin.degraus.map((x) => ({ n: x.n, pct: Math.round(x.bonus * 1000) / 10 })).sort((a, b) => a.n - b.n), banco: sin.banco, tetoBanco: sin.teto, premios: um(tudo.filter((v) => v && v.fire && typeof v.fire.k === 'string')),
      combos: um(c.filter((v) => Array.isArray(v) && v[0] && v[0].need)).map(({ id, name, pct, need, distinct }) => ({ id, nome: name, pct, need, distinct: !!distinct })), passivas: P,
    };
  });

  // ---------- A prova ----------
  // O dano por segundo que o próprio jogo dá pra alguns pokémon. O app refaz a conta: se não bater, a fórmula do jogo mudou.
  r.prova = parte('prova', () => {
    const dps = so(/ctx:\(\)=>\(\{alvos:1,vida:100,alvo:100\}\)/), golpes = so(/gk:[\w$]+\.gk\}\)\.filter\(/), sps = Object.keys(r.especies);
    return Array.from({ length: 40 }, (_, i) => {
      const m = { uid: i + 1, sp: sps[(i * 37) % sps.length], lv: 5 + ((i * 17) % 90), iv: [0, 1, 2, 3, 4, 5].map((j) => (i * 7 + j * 13) % 32), tb: (i * 9111) % 65536, rf: i % 4, fu: i % 5 }, alvo = mapa.get(sps[(i * 53 + 11) % sps.length]).types;
      return { ...m, golpes: golpes(m).map((g) => [g.id, g.en, g.type, g.power]), alvo, dps: dps(m, alvo) };
    });
  });
  return r;
};
