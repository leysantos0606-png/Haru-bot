/**
 * QR compacto pro Termux: 2x2 módulos por caractere (quadrantes),
 * metade da largura do qrcode-terminal small. Não tampa a tela.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const QRCode = require('qrcode-terminal/vendor/QRCode');
const QRErrorCorrectLevel = require('qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel');

// Bits = módulos brancos (TL, TR, BL, BR); glifo cheio onde é branco.
const GLIFOS = [
  ' ', '▗', '▖', '▄', '▝', '▐', '▞', '▟',
  '▘', '▚', '▌', '▙', '▀', '▜', '▛', '█',
];

export function textoQrCompacto(texto) {
  const qr = new QRCode(-1, QRErrorCorrectLevel.L);
  qr.addData(String(texto));
  qr.make();
  const n = qr.getModuleCount();
  const margem = 2;
  const total = n + margem * 2;
  const branco = (linha, coluna) => {
    const l = linha - margem;
    const c = coluna - margem;
    if (l < 0 || c < 0 || l >= n || c >= n) return true;
    return !qr.isDark(l, c);
  };
  const linhas = [];
  for (let linha = 0; linha < total; linha += 2) {
    let saida = '';
    for (let coluna = 0; coluna < total; coluna += 2) {
      const bits = (branco(linha, coluna) ? 8 : 0)
        | (branco(linha, coluna + 1) ? 4 : 0)
        | (branco(linha + 1, coluna) ? 2 : 0)
        | (branco(linha + 1, coluna + 1) ? 1 : 0);
      saida += GLIFOS[bits];
    }
    linhas.push(saida);
  }
  return linhas.join('\n');
}
