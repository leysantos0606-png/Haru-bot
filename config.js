/**
 * Config local do Haru (config.json, fora de zip/Git).
 * Nenhum número real fica no código: dono/subdona/Sants entram por
 * variável de ambiente na primeira vez ou por comando do dono.
 * Campos novos sempre com padrão seguro (proteções desligadas,
 * conversa com a irmã bloqueada, aluguel desligado).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { humorPadrao, jidDeNumero } from './core.js';

export const PROTECOES = [
  'antilink', 'antilink2', 'antilinkgp', 'antispam', 'antipalavrao',
  'antitrava', 'antifake', 'antidelete', 'antivideo', 'antiimg',
  'antiaudio', 'antidoc', 'antictt', 'antisticker', 'anticatalogo',
  'antiloc', 'antistatus', 'antipay', 'antifantasma', 'antiroubo',
];

// Key de ativação: instalação nova só funciona com HARU_KEY no .env.
// Quem já tem config.json com dono configurado não é afetado.
export function keyHaruValida(env = process.env, config = null) {
  if (config?.dono) return true;
  const hashKey = ['83e032a7279088ad', '01dc1b33e34ee596', '9c9f3059761726bf', 'a770a55bc052953b'].join('');
  const keyEnv = String(env.HARU_KEY || '').trim();
  return crypto.createHash('sha256').update(keyEnv).digest('hex') === hashKey;
}

export function configPadrao(env = process.env) {
  return {
    prefixo: '.',
    multiprefix: [],
    dono: jidDeNumero(env.DONO_BOT || ''),
    donoLid: null,
    donoLids: [],
    donoExtras: [],
    subdonas: [jidDeNumero(env.SUBDONA_BOT || '')].filter(Boolean),
    subdonasLid: [],
    sants: jidDeNumero(env.SANTS_BOT || ''),
    santsLid: null,
    santsLids: [],
    // Conversa com a irmã só se dono ou subdona deixar. Padrão: desligado.
    conversarIrma: false,
    botDesligado: false,
    autoVisualizar: true,
    aluguelObrigatorio: false,
    bloqueados: [],
    blacklistCompartilhada: [],
    advertenciasCompartilhadas: {},
    syncIrmaos: { blacklist: {}, adv: {}, ids: [] },
    relatorioNoite: { ativo: true, ultimoEnvio: '' },
    aniversarios: {},
    aniversariosAvisados: {},
    recadosPendentes: [],
    historicoIA: {},
    estatisticas: { jokenpo: {}, forca: {}, velha: {} },
    humor: humorPadrao(),
    grupos: {},
  };
}

export function grupoPadrao() {
  const grupo = {
    nome: '',
    vigia: true,
    ia: true,
    brincadeiras: true,
    soAdm: false,
    autofigu: false,
    welcome: false,
    despedida: false,
    welcomeTexto: null,
    despedidaTexto: null,
    limiteCaracteres: 0,
    regras: [],
    protecoes: [],
    acontecimentos: [],
    ocorrencias: [],
    mutes: [],
    blacklist: [],
    advertencias: {},
    atividade: {},
    ausentes: {},
    fecharEm: null,
    abrirEm: null,
    aluguel: null,
    mural: { ativo: false, inicio: null, momentos: [] },
    silencioAte: 0,
    ultimoAvisoBriga: 0,
    ultimaIntervencaoBriga: 0,
    ultimaNotificacaoIrma: 0,
  };
  for (const protecao of PROTECOES) grupo[protecao] = false;
  return grupo;
}

export function garantirGrupo(config, chatId, nome = '') {
  if (!config.grupos || typeof config.grupos !== 'object') config.grupos = {};
  if (!config.grupos[chatId] || typeof config.grupos[chatId] !== 'object') {
    config.grupos[chatId] = grupoPadrao();
  }
  const grupo = config.grupos[chatId];
  for (const [chave, valor] of Object.entries(grupoPadrao())) {
    if (grupo[chave] === undefined) grupo[chave] = valor;
  }
  for (const campo of ['regras', 'protecoes', 'acontecimentos', 'ocorrencias', 'mutes', 'blacklist']) {
    if (!Array.isArray(grupo[campo])) grupo[campo] = [];
  }
  for (const campo of ['advertencias', 'atividade', 'ausentes']) {
    if (!grupo[campo] || typeof grupo[campo] !== 'object') grupo[campo] = {};
  }
  if (!grupo.mural || typeof grupo.mural !== 'object') grupo.mural = { ativo: false, inicio: null, momentos: [] };
  if (!Array.isArray(grupo.mural.momentos)) grupo.mural.momentos = [];
  // protecoes[] espelha os toggles anti-* ligados (pra vigia saber).
  grupo.protecoes = PROTECOES.filter((p) => grupo[p] === true);
  if (nome) grupo.nome = String(nome).slice(0, 120);
  return grupo;
}

function carregarDeArquivo(caminho, env = process.env) {
  const padrao = configPadrao(env);
  try {
    if (!fs.existsSync(caminho)) return null;
    const salvo = JSON.parse(fs.readFileSync(caminho, 'utf8'));
    const config = {
      ...padrao,
      ...salvo,
      dono: salvo.dono || padrao.dono,
      donoLids: [...new Set([...(Array.isArray(salvo.donoLids) ? salvo.donoLids : []), salvo.donoLid].filter(Boolean))],
      donoLid: salvo.donoLid || (Array.isArray(salvo.donoLids) ? salvo.donoLids[0] : null) || null,
      donoExtras: Array.isArray(salvo.donoExtras) ? salvo.donoExtras : [],
      subdonas: Array.isArray(salvo.subdonas) && salvo.subdonas.length ? salvo.subdonas : padrao.subdonas,
      subdonasLid: Array.isArray(salvo.subdonasLid) ? salvo.subdonasLid : [],
      sants: salvo.sants || padrao.sants,
      santsLids: [...new Set([...(Array.isArray(salvo.santsLids) ? salvo.santsLids : []), salvo.santsLid].filter(Boolean))],
      santsLid: salvo.santsLid || (Array.isArray(salvo.santsLids) ? salvo.santsLids[0] : null) || null,
      conversarIrma: salvo.conversarIrma === true,
      botDesligado: salvo.botDesligado === true,
      autoVisualizar: salvo.autoVisualizar !== false,
      aluguelObrigatorio: salvo.aluguelObrigatorio === true,
      bloqueados: Array.isArray(salvo.bloqueados) ? salvo.bloqueados : [],
      blacklistCompartilhada: Array.isArray(salvo.blacklistCompartilhada) ? salvo.blacklistCompartilhada : [],
      advertenciasCompartilhadas: salvo.advertenciasCompartilhadas && typeof salvo.advertenciasCompartilhadas === 'object' ? salvo.advertenciasCompartilhadas : {},
      syncIrmaos: salvo.syncIrmaos && typeof salvo.syncIrmaos === 'object' ? salvo.syncIrmaos : { blacklist: {}, adv: {}, ids: [] },
      relatorioNoite: {
        ativo: salvo.relatorioNoite?.ativo !== false,
        ultimoEnvio: typeof salvo.relatorioNoite?.ultimoEnvio === 'string' ? salvo.relatorioNoite.ultimoEnvio : '',
      },
      aniversarios: salvo.aniversarios && typeof salvo.aniversarios === 'object' ? salvo.aniversarios : {},
      aniversariosAvisados: salvo.aniversariosAvisados && typeof salvo.aniversariosAvisados === 'object' ? salvo.aniversariosAvisados : {},
      recadosPendentes: Array.isArray(salvo.recadosPendentes) ? salvo.recadosPendentes : [],
      historicoIA: salvo.historicoIA && typeof salvo.historicoIA === 'object' ? salvo.historicoIA : {},
      estatisticas: {
        jokenpo: salvo.estatisticas?.jokenpo || {},
        forca: salvo.estatisticas?.forca || {},
        velha: salvo.estatisticas?.velha || {},
      },
      humor: { ...humorPadrao(), ...(salvo.humor || {}) },
      grupos: salvo.grupos && typeof salvo.grupos === 'object' ? salvo.grupos : {},
    };
    if (typeof config.prefixo !== 'string' || !config.prefixo) config.prefixo = '.';
    config.multiprefix = Array.isArray(salvo.multiprefix) ? salvo.multiprefix.filter((x) => typeof x === 'string' && x).slice(0, 20) : [];
    for (const chatId of Object.keys(config.grupos)) garantirGrupo(config, chatId);
    return config;
  } catch {
    return null; // arquivo existe mas quebrou: quem chama tenta o backup
  }
}

/**
 * Carrega o config sem nunca apagar o que já existe: se o principal
 * estiver corrompido, usa o .bak (última gravação boa); se os dois
 * quebrarem, preserva o arquivo quebrado renomeado em vez de deixar
 * o próximo salvar() sobrescrever grupos/proteções/blacklist com o
 * padrão vazio.
 */
export function carregarConfig(caminho, env = process.env) {
  const principal = carregarDeArquivo(caminho, env);
  if (principal) return principal;
  const backup = carregarDeArquivo(`${caminho}.bak`, env);
  if (backup) return backup;
  try {
    if (fs.existsSync(caminho)) {
      fs.renameSync(caminho, `${caminho}.corrompido-${Date.now()}`);
    }
  } catch {}
  return configPadrao(env);
}

export function salvarConfig(caminho, config) {
  try {
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
    const temporario = `${caminho}.tmp`;
    fs.writeFileSync(temporario, JSON.stringify(config, null, 2));
    fs.renameSync(temporario, caminho);
    // Backup da última gravação boa (recuperação se o principal quebrar).
    try { fs.copyFileSync(caminho, `${caminho}.bak`); } catch {}
    return true;
  } catch {
    return false;
  }
}
