// Refaz cacadas.json, sorte.json e formacao.json com o código público do jogo, usando o mesmo leitor que roda no app (game/dados.js).
// Uso: node ferramentas/gerar-dados.mjs [pasta pra guardar os arquivos do jogo]. Rode antes de cada versão. Não vai no instalador.
import fs from 'fs'; import os from 'os'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath, pathToFileURL } from 'url';
const SITE = 'https://pokehunt.com.br/', RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PASTA = path.resolve(process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'jogo-')));
const pegar = async (n) => { const r = await fetch(SITE + n, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw Error(`${n}: ${r.status}`); return r.text(); };
fs.mkdirSync(PASTA, { recursive: true }); fs.writeFileSync(path.join(PASTA, 'package.json'), '{"type":"module"}');
let principal = path.join(PASTA, 'principal.txt');
if (!fs.existsSync(principal)) {
  const nome = (await pegar('')).match(/main-[\w-]+\.js/)[0], vistos = new Set(); let fila = [nome];
  while (fila.length) {
    const novos = new Set();
    for (let i = 0; i < fila.length; i += 8) await Promise.all(fila.slice(i, i + 8).map(async (n) => { vistos.add(n); let t; try { t = await pegar(n); } catch (e) { console.log('pulei', e.message); return; } fs.writeFileSync(path.join(PASTA, n), t); for (const [x] of t.matchAll(/chunk-[A-Z0-9]+\.js/g)) novos.add(x); }));
    fila = [...novos].filter((n) => !vistos.has(n));
  }
  fs.writeFileSync(path.join(PASTA, 'cacadas-do-site.json'), await pegar('api/wiki/cacadas')); fs.writeFileSync(principal, nome);
}
principal = fs.readFileSync(principal, 'utf8').trim();
// O pouco de navegador que o leitor usa.
const url = (n) => pathToFileURL(path.join(PASTA, n)).href;
Object.assign(globalThis, { window: globalThis, location: { origin: 'file://' }, document: { documentElement: {}, scripts: [{ src: url(principal) }] }, localStorage: { getItem: () => null, setItem() {} } });
Object.defineProperty(performance, 'getEntriesByType', { value: () => fs.readdirSync(PASTA).filter((f) => /^(chunk|main)-.*\.js$/.test(f)).map((f) => ({ name: url(f) })) });
globalThis.fetch = async (u) => { const t = fs.readFileSync(u === '/api/wiki/cacadas' ? path.join(PASTA, 'cacadas-do-site.json') : fileURLToPath(u), 'utf8'); return { text: async () => t, json: async () => JSON.parse(t) }; };
const pedir = createRequire(import.meta.url)(path.join(RAIZ, 'game/dados.js')), d = await pedir({ falar: true });
if (!d.ok || d.faltou.length) { console.error('Não deu:', d.erro || d.faltou.join(', ')); process.exit(1); }
const linhas = (o) => `{\n${Object.entries(o).map(([a, b]) => `${JSON.stringify(a)}:${JSON.stringify(b)}`).join(',\n')}\n}`, gravar = (n, t) => fs.writeFileSync(path.join(RAIZ, n), `${t}\n`);
gravar('cacadas.json', `{"versao":${JSON.stringify(d.versao)},"feito":${Date.now()},"ritmo":${JSON.stringify(d.ritmo)},\n"especies":${linhas(d.especies)},\n"golpes":${linhas(d.golpes)},\n"cacadas":${linhas(d.cacadas)},\n"temporadas":${JSON.stringify(d.temporadas)},\n"umaSkinEm":${JSON.stringify(d.umaSkinEm)}}`);
gravar('sorte.json', linhas(d.porHora));
const antigo = JSON.parse(fs.readFileSync(path.join(RAIZ, 'formacao.json'), 'utf8'));
gravar('formacao.json', JSON.stringify({ ...antigo, ...d.time, especies: d.extras, golpes: {} }));
fs.writeFileSync(path.join(PASTA, 'lido.json'), JSON.stringify(d));
console.log(d.versao, Object.keys(d.especies).length, 'espécies', Object.keys(d.extras).length, 'de fora', Object.keys(d.golpes).length, 'golpes', Object.keys(d.cacadas).length, 'caçadas', Object.keys(d.porHora).length, 'com vencidos/h, ritmo', d.ritmo.join('/'));
process.exit(0);
