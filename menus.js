/** Menus do Haru-Bot: vigilância, vermelho/preto, organizados por categoria. */
import { descreverHumor } from './core.js';
import { comandosDaCategoria, contarComandosHaru } from './comandos.js';
import { MEDIDORES, ACOES, RANKS } from './dados.js';

function lista(prefixo, nomes) {
  return nomes.map((n) => `⛓️ ${prefixo}${n}`).join('\n');
}
function quadro(titulo, corpo) {
  return `🩸 *${titulo}* 🦇\n${corpo}\n🌑 _Tô de olho._`;
}

export function textoQuadroTematico(titulo, linhas = []) {
  return [
    `🩸 *${titulo}* 🦇`,
    ...linhas.map((linha) => `⛓️ ${linha}`),
  ].join('\n');
}

export function textoMenu(prefixo = '.') {
  const p = prefixo;
  const c = contarComandosHaru();
  return [
    '🩸 *HARU-BOT* 🦇',
    `👁️ ${c.total} comandos`,
    '',
    `🛡️ ${p}menuadm`,
    `🎲 ${p}menubrincadeiras`,
    `🖼️ ${p}menufig`,
    `🧰 ${p}menuutilidades`,
    `🏠 ${p}menualuguel`,
    `🎂 ${p}menuaniversario`,
    `👑 ${p}menudono`,
    '',
    `⚡ ${p}ping · ${p}status · ${p}voz`,
  ].join('\n');
}

export function textoMenuAdm(prefixo = '.') {
  return quadro('MENU ADM', [
    '👁️ *Vigilância*', lista(prefixo, comandosDaCategoria('vigia')),
    '', '🗡️ *Adm e grupo*', lista(prefixo, comandosDaCategoria('adm')),
    '', '⛓️ *Proteções* (on/off)', lista(prefixo, comandosDaCategoria('protecoes')),
  ].join('\n'));
}

export function textoMenuDono(prefixo = '.') {
  return quadro('MENU DONO', lista(prefixo, comandosDaCategoria('geral')));
}

export function textoMenuBrincadeiras(prefixo = '.') {
  return quadro('MENU BRINCADEIRAS', [
    '🎲 *Jogos*',
    lista(prefixo, comandosDaCategoria('brincadeiras')),
    '', `🌡️ *Medidores* (${Object.keys(MEDIDORES).length})`,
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
    `🖼️ _Foto/vídeo + ${prefixo}figurinha cria. ${prefixo}fig <tema> manda salva._`,
  ].join('\n'));
}

export function textoMenuUtilidades(prefixo = '.') {
  return quadro('MENU UTILIDADES', lista(prefixo, comandosDaCategoria('utilidades')));
}

export function textoMenuAluguel(prefixo = '.') {
  return quadro('MENU ALUGUEL', [
    lista(prefixo, comandosDaCategoria('aluguel')),
    '',
    '🏠 _Manual por dias. Só o dono liga._',
  ].join('\n'));
}

export function textoMenuAniversario(prefixo = '.') {
  return quadro('MENU ANIVERSÁRIO', [
    `🎂 ${prefixo}meuaniversario DD/MM`,
    `🎂 ${prefixo}meuniver`,
    `🎂 ${prefixo}aniversarios`,
    `🎂 ${prefixo}excluiraniversario`,
  ].join('\n'));
}

export function textoDono() {
  return [
    '🩸 *QUEM MANDA NO HARU* 🦇',
    '',
    '👑 Dono: *Haruki*, meu mestre.',
    '💎 Subdona: *Neneca* (Momor), minha chefinha.',
    '👻 Irmã: *Sants*.',
  ].join('\n');
}

export function textoStatus({ prefixo = '.', humor = null, conversarIrma = false, ia = null, voz = '', gruposVigiados = 0, uptimeMs = 0 } = {}) {
  const minutos = Math.floor(uptimeMs / 60000);
  const tempo = minutos >= 60 ? `${Math.floor(minutos / 60)}h ${minutos % 60}min` : `${minutos}min`;
  const c = contarComandosHaru();
  return [
    '🩸 *STATUS DO HARU* 🦇',
    `⏱️ Online há: ${tempo}`,
    descreverHumor(humor),
    `👁️ Comandos: ${c.total}`,
    `🛡️ Grupos vigiados: ${gruposVigiados}`,
    `👻 Conversa com a irmã: ${conversarIrma ? 'permitida' : 'bloqueada'}`,
    `🧠 IA: ${ia || 'sem chave'}`,
    `🎙️ Voz: ${voz || 'padrão'}`,
    `⛓️ Prefixo: ${prefixo}`,
  ].join('\n');
}

export function textoRegras(regras = [], prefixo = '.') {
  if (!regras.length) {
    return `👁️ Nenhuma regra registrada neste grupo ainda.\nDono/subdona/admin: ${prefixo}regras add <regra>`;
  }
  return [
    '🩸 *REGRAS DO GRUPO* 🦇',
    ...regras.map((r, i) => `⛓️ ${i + 1}. ${r}`),
  ].join('\n');
}
