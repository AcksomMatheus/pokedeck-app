// 📱 O que o passo a passo do celular precisa da rede: o endereço deste PC, o QR code e a porta liberada no Windows.
const os = require('os');
const dgram = require('dgram');
const { execFile } = require('child_process');
const qrcode = require('qrcode-generator');

// Placas que não são a rede de casa: máquina virtual, VPN e parecidas.
const VIRTUAL = /virtual|vethernet|vmware|vbox|docker|wsl|hyper-v|\bbr-|tailscale|zerotier|hamachi|radmin|vpn|wireguard|\btun|\btap|bluetooth|loopback/i;
const REDE_LOCAL = /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./;
let saida = ''; // o endereço que o Windows usa pra sair pra internet, quase sempre o da rede de casa
function acharSaida() {
  return new Promise((ok) => {
    const s = dgram.createSocket('udp4'), fim = (ip) => { try { s.close(); } catch {} saida = ip || ''; ok(saida); };
    s.on('error', () => fim());
    // Em UDP, "conectar" só escolhe a placa: nada é enviado.
    try { s.connect(53, '1.1.1.1', () => fim(s.address().address)); } catch { fim(); }
  });
}
// Os endereços deste PC na rede de casa, o mais provável primeiro.
function enderecos(placas = os.networkInterfaces(), principal = saida) {
  const l = [];
  for (const [nome, ips] of Object.entries(placas)) for (const i of ips || []) if (i.family === 'IPv4' && !i.internal && REDE_LOCAL.test(i.address)) l.push({ ip: i.address, peso: (VIRTUAL.test(nome) ? 4 : 0) + (i.address === principal ? 0 : 2) + (i.address.startsWith('192.168.') ? 0 : 1) });
  return l.sort((a, b) => a.peso - b.peso).map((x) => x.ip);
}

// O QR code como um caminho de SVG: { n: quadradinhos por lado, d }.
function qr(texto) {
  const q = qrcode(0, 'M');
  q.addData(texto); q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return { n, d };
}

// Libera só a porta do painel e só pra quem está na mesma rede. Vale pra rede "pública" também, porque o Windows marca
// assim o Wi-Fi de muita casa. Se o Windows bloqueou o PokeDeck antes (pergunta fechada sem querer), esse bloqueio sai:
// ele ganharia da liberação.
const REGRA = 'PokeDeck no celular';
function comandoLiberar(porta, exe) {
  if (!Number.isInteger(porta) || porta < 1024 || porta > 65535) throw new Error('porta inválida');
  const l = [`netsh advfirewall firewall delete rule name="${REGRA}"`];
  if (/^[a-z]:\\[^"%]+\.exe$/i.test(exe)) l.push(`netsh advfirewall firewall delete rule name=all dir=in program="${exe}"`);
  l.push(`netsh advfirewall firewall add rule name="${REGRA}" dir=in action=allow protocol=TCP localport=${porta} remoteip=localsubnet profile=any`);
  return `/d /s /c "${l.join(' & ')}"`;
}
// O Windows pergunta ao dono do PC antes (janela do administrador). Devolve 'ok', 'recusou' ou 'erro'.
function liberarNoWindows(porta) {
  if (process.platform !== 'win32') return Promise.resolve('erro');
  const ps = "try { $p = Start-Process cmd.exe -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList $env:POKEDECK_LIBERAR -ErrorAction Stop; exit $p.ExitCode } catch { exit 77 }";
  return new Promise((ok) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: 180000, env: { ...process.env, POKEDECK_LIBERAR: comandoLiberar(porta, process.execPath) } },
      (e) => ok(!e ? 'ok' : e.code === 77 ? 'recusou' : 'erro'));
  });
}
module.exports = { acharSaida, enderecos, qr, comandoLiberar, liberarNoWindows };
