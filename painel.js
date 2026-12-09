/**
 * Painel inicial do Haru no terminal (npm start), vermelho/preto.
 * Estreito pra caber no Termux sem quebrar as linhas.
 */
export function textoPainelHaru({ prefixo = '.', totalComandos = 0, opcoesConexao = false } = {}) {
  const vermelho = '\x1b[38;2;255;45;45m';
  const vermelhoEscuro = '\x1b[38;2;165;20;30m';
  const branco = '\x1b[38;2;245;245;245m';
  const cinza = '\x1b[38;2;150;150;150m';
  const reset = '\x1b[0m';
  const linhas = [
    `${vermelhoEscuro}╔══════════════════════════════╗${reset}`,
    `${vermelhoEscuro}║${reset}  ${vermelho}██╗  ██╗ █████╗ ██████╗ ██╗   ██╗${reset}`,
    `${vermelhoEscuro}║${reset}  ${vermelho}██║  ██║██╔══██╗██╔══██╗██║   ██║${reset}`,
    `${vermelhoEscuro}║${reset}  ${branco}███████║███████║██████╔╝██║   ██║${reset}`,
    `${vermelhoEscuro}║${reset}  ${branco}██╔══██║██╔══██║██╔══██╗██║   ██║${reset}`,
    `${vermelhoEscuro}║${reset}  ${vermelho}██║  ██║██║  ██║██║  ██║╚██████╔╝${reset}`,
    `${vermelhoEscuro}║${reset}  ${vermelho}╚═╝  ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝ ╚═════╝${reset}`,
    `${vermelhoEscuro}║${reset}  ${branco}🔴⚫ HARU-BOT 👁️${reset}`,
    `${vermelhoEscuro}║${reset}  ${cinza}Irmão vigilante da Sants${reset}`,
    `${vermelhoEscuro}║${reset}  ${cinza}Prefixo: ${prefixo} · Comandos: ${totalComandos}${reset}`,
  ];
  if (opcoesConexao) {
    linhas.push(
      `${vermelhoEscuro}║${reset}`,
      `${vermelhoEscuro}║${reset}  ${branco}[1] QR Code${reset}`,
      `${vermelhoEscuro}║${reset}  ${branco}[2] Código de pareamento${reset}`,
    );
  }
  linhas.push(`${vermelhoEscuro}╚══════════════════════════════╝${reset}`);
  return linhas.join('\n');
}
