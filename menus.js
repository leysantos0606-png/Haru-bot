/** Menus do Haru-Bot: vermelho/preto, vigilância, sem RPG/Gold/downloads. */
import { descreverHumor } from './core.js';
import { comandosDaCategoria, contarComandosHaru } from './comandos.js';
import { MEDIDORES, ACOES, RANKS } from './dados.js';

function lista(prefixo, nomes) {
  return nomes.map((n) => `┃ ⌁ ${prefixo}${n}`).join('\n');
}
function quadro(titulo, corpo) {
  return `🔴⚫ *${titulo}* 👁️\n${corpo}\n_Não enche. Tô de olho._`;
}

export function textoQuadroTematico(titulo, linhas = []) {
  return [
    '┏╾═╼🔴╾═╼👁️╾═╼⚫╾═╼┓',
    `┃ 🔴⚫ *${titulo}* 👁️`,
    ...linhas.map((linha) => `┃ ${linha}`),
    '┗╾═╼⚫╾═╼👁️╾═╼🔴╾═╼┛',
  ].join('\n');
}

export function textoMenu(prefixo = '.') {
  const p = prefixo;
  const c = contarComandosHaru();
  return [
    '🔴⚫ *HARU-BOT* 👁️',
    '_Irmão da Sants. Ela diverte, eu vigio._',
    `_${c.total} comandos. Sem RPG, sem Gold, sem download._`,
    '',
    `┃ ⌁ ${p}menuadm — adm, proteções e vigilância`,
    `┃ ⌁ ${p}menubrincadeiras — jogos, medidores e ações`,
    `┃ ⌁ ${p}menufig — figurinhas`,
    `┃ ⌁ ${p}menuutilidades — utilidades`,
    `┃ ⌁ ${p}menualuguel — aluguel`,
    `┃ ⌁ ${p}menudono — dono/subdona`,
    `┃ ⌁ ${p}ping · ${p}dono · ${p}status · ${p}voz`,
    '',
    '_Manda áudio que eu respondo em áudio._',
  ].join('\n');
}

export function textoMenuAdm(prefixo = '.') {
  return quadro('MENU ADM / VIGILÂNCIA', [
    '👁️ *Vigilância*', lista(prefixo, comandosDaCategoria('vigia')),
    '', '🛡️ *Adm e grupo*', lista(prefixo, comandosDaCategoria('adm')),
    '', '🚫 *Proteções* (on/off)', lista(prefixo, comandosDaCategoria('protecoes')),
  ].join('\n'));
}

export function textoMenuDono(prefixo = '.') {
  return quadro('MENU DONO', lista(prefixo, comandosDaCategoria('geral')));
}

export function textoMenuBrincadeiras(prefixo = '.') {
  return quadro('MENU BRINCADEIRAS', [
    '🎮 *Jogos* (contra mim: velha/jokenpo/forca/adivinhar + haru)',
    lista(prefixo, comandosDaCategoria('brincadeiras')),
    '', `📊 *Medidores* (${Object.keys(MEDIDORES).length})`,
    Object.keys(MEDIDORES).map((n) => `${prefixo}${n}`).join(' · '),
    '', `💥 *Ações* (${Object.keys(ACOES).length})`,
    Object.keys(ACOES).map((n) => `${prefixo}${n}`).join(' · '),
    '', '🏆 *Rankings*',
    Object.keys(RANKS).map((n) => `${prefixo}${n}`).join(' · '),
  ].join('\n'));
}

export function textoMenuFigurinhas(prefixo = '.') {
  return quadro('MENU FIGURINHAS', [
    lista(prefixo, comandosDaCategoria('figurinhas')),
    '',
    `_Responde uma foto/vídeo com ${prefixo}figurinha. ${prefixo}fig <tema> manda salva; ${prefixo}addsticker <tema> salva respondendo uma figurinha._`,
  ].join('\n'));
}

export function textoMenuUtilidades(prefixo = '.') {
  return quadro('MENU UTILIDADES', lista(prefixo, comandosDaCategoria('utilidades')));
}

export function textoMenuAluguel(prefixo = '.') {
  return quadro('MENU ALUGUEL', [
    lista(prefixo, comandosDaCategoria('aluguel')),
    '',
    '_Aluguel manual por dias, começa desligado. Só o dono liga._',
  ].join('\n'));
}

export function textoMenuAniversario(prefixo = '.') {
  return quadro('MENU ANIVERSÁRIO', [
    `┃ ⌁ ${prefixo}meuaniversario DD/MM — registra o seu`,
    `┃ ⌁ ${prefixo}meuniver — seu aniversário`,
    `┃ ⌁ ${prefixo}aniversarios — lista`,
    `┃ ⌁ ${prefixo}excluiraniversario — apaga o seu`,
  ].join('\n'));
}

export function textoDono() {
  return [
    '🔴⚫ *QUEM MANDA NO HARU* 👁️',
    '',
    '👑 Dono: *Haruki*, meu mestre.',
    '💎 Subdona: *Neneca* (Momor), minha chefinha.',
    '👻 Irmã: *Sants*. Brigamos, nos ajudamos e trabalhamos juntos.',
    '',
    '_Com o mestre e com a chefinha eu não sou escroto. Com o resto... depende._',
  ].join('\n');
}

export function textoStatus({ prefixo = '.', humor = null, conversarIrma = false, ia = null, voz = '', gruposVigiados = 0, uptimeMs = 0 } = {}) {
  const minutos = Math.floor(uptimeMs / 60000);
  const tempo = minutos >= 60 ? `${Math.floor(minutos / 60)}h ${minutos % 60}min` : `${minutos}min`;
  const c = contarComandosHaru();
  return [
    '🔴⚫ *STATUS DO HARU* 👁️',
    `Online há: ${tempo}`,
    descreverHumor(humor),
    `Comandos: ${c.total}`,
    `Grupos vigiados: ${gruposVigiados}`,
    `Conversa com a irmã: ${conversarIrma ? 'permitida' : 'bloqueada'}`,
    `IA: ${ia || 'sem chave (comandos básicos funcionam)'}`,
    `Voz: ${voz || 'padrão'}`,
    `Prefixo: ${prefixo}`,
  ].join('\n');
}

export function textoRegras(regras = [], prefixo = '.') {
  if (!regras.length) {
    return `👁️ Nenhuma regra registrada neste grupo ainda.\nDono/subdona/admin: ${prefixo}regras add <regra>`;
  }
  return [
    '🔴⚫ *REGRAS DO GRUPO* 👁️',
    ...regras.map((r, i) => `${i + 1}. ${r}`),
    '',
    '_Quebrou, eu registro e aviso. Quem pune é a Sants._',
  ].join('\n');
}
