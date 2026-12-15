/**
 * Haru-Bot — irmão masculino da Sants, tema oposto vermelho/preto.
 * Vigilância de grupo, personalidade rebelde/arrogante (nunca com o
 * dono Haruki/mestre nem com a subdona Neneca/Momor/mãe),
 * sentimentos/humor, conversa por áudio e cerca de metade dos
 * comandos da Sants: sem RPG, sem Gold, sem downloads.
 *
 * Uso:
 *   npm install
 *   npm start                 (QR Code)
 *   node index.js --codigo 55DDDNUMERO   (código de pareamento)
 * Config local em config.json e chaves no .env — nada disso vai
 * para zip/Git. Auth própria na pasta auth/.
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import {
  normalizarTexto, digitos, jidDeNumero, numeroDeJid, mesmoJid, ehLid,
  papelDe, aprenderLid, esquecerLids, candidatosIdentidade, filtrarSaida, chaveHistoricoIA,
  podeConversarIrma, ehTchauConversa, ehOrdemPararIrmaos, timestampMensagemMs, geracaoConversaIrma,
  encerrarConversaIrma, reabrirConversaIrma, conversaIrmaAtiva, deveIgnorarMensagemIrma,
  registrarEventoHumor,
  aplicarDecaimentoHumor, fraseSemIA, fraseIrmaEntra, fraseIrmaSai, respostaConhecida, detectarChamadaHaru, pediuAudio,
} from './core.js';
import {
  detectarOcorrencia, registrarAcontecimento, registrarOcorrencia,
  resumirGrupo, avaliarBriga, decisaoIntervencaoBriga, temPalavrao,
  parseDuracaoSilencio, silencioAtivo, montarFicha, montarRelatorioNoite, deveEnviarRelatorio,
  rotuloPessoa,
} from './vigia.js';
import { carregarConfig, salvarConfig, garantirGrupo, PROTECOES, keyHaruValida } from './config.js';
import {
  carregarArquivoEnv, iaConfigurada, nomeProvedorIA, vozHaru,
  responderComIA, transcreverAudioIA, gerarAudioHaru,
} from './ia.js';
import {
  textoMenu, textoMenuAdm, textoMenuDono, textoMenuBrincadeiras,
  textoMenuFigurinhas, textoMenuUtilidades, textoMenuAluguel,
  textoMenuAniversario, textoDono, textoStatus, textoRegras, textoQuadroTematico,
} from './menus.js';
import {
  COMANDOS_PRINCIPAIS, TEMAS_FIG, CATEGORIAS_GIF_ACAO, contarComandosHaru,
  normalizarComando, comandoConhecido, sugerirComando,
} from './comandos.js';
import {
  MEDIDORES, ACOES, RANKS, PIADAS, CANTADAS, FRASES_VIDENTE, EU_NUNCA,
  PALAVRAS_FORCA, PALAVRAS_ANAGRAMA, PERGUNTAS_QUIZ, fraseShip, embaralhar,
} from './dados.js';
import {
  criarVelha, jogadaVelhaContraHaru, tabuleiroVelha, criarJokenpo,
  rodadaJokenpoContraHaru, resultadoJokenpo, EMOJI_JKP, criarForca,
  chuteForcaContraHaru, textoForcaHaru, criarAdivinhar,
  chuteAdivinharContraHaru, JOGOS_IRMA, podeDesafiarIrma,
  criarDesafioIrma, mensagemDesafioIrma, processarMensagemIrma,
  INTERVALO_JOGADA_IRMA_MS,
} from './jogos.js';
import {
  statusAluguel, adicionarDiasAluguel, textoStatusAluguel,
  listarAlugueis, textoListaAlugueis, podeUsarGrupo,
} from './aluguel.js';
import {
  calcularExpressao, traduzirTexto, climaCidade, buscarCep, buscarDdd,
  cotacaoMoeda, buscarWikipedia, buscarAnime, buscarFutebol,
  converterParaFigurinha, figurinhaParaGif, buscarGifCategoria,
} from './utilidades.js';
import { renderizarCertidaoCasamento, resolverNomeCertidao } from './certidao.js';
import { textoPainelHaru } from './painel.js';
import qrcode from 'qrcode-terminal';
import pino from 'pino';
import { textoQrCompacto } from './qr.js';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CAMINHO_CONFIG = process.env.HARU_CONFIG || path.join(__dirname, 'config.json');
const PASTA_AUTH = process.env.HARU_AUTH || path.join(__dirname, 'auth');
const INICIO = Date.now();
carregarArquivoEnv(path.join(__dirname, '.env'));

let CONFIG = carregarConfig(CAMINHO_CONFIG);
let ultimoSave = 0;
let timerSave = null;
function salvar(forcado = false) {
  const agora = Date.now();
  if (!forcado && agora - ultimoSave < 5000) {
    // Trailing: agenda a gravação em vez de descartar — senão o que
    // mudou nos últimos 5s (histórico, humor, atividade) some num crash.
    if (!timerSave) {
      timerSave = setTimeout(() => { timerSave = null; salvar(true); }, 5000 - (agora - ultimoSave));
      timerSave.unref?.();
    }
    return;
  }
  if (timerSave) { clearTimeout(timerSave); timerSave = null; }
  ultimoSave = agora;
  salvarConfig(CAMINHO_CONFIG, CONFIG);
}
function prefixo() { return CONFIG.prefixo || '.'; }

// Estado em memória (jogos, spam, cache p/ antidelete, fila da irmã).
const jogosVelha = new Map();
const jogosJokenpo = new Map();
const jogosForca = new Map();
const jogosNumero = new Map();
const jogosAnagrama = new Map();
const jogosCaca = new Map();
const jogosMemoria = new Map();
const jogosQuiz = new Map();
const jogosAdedonha = new Map();
const recentesGrupo = new Map();
const historicoSpam = new Map();
const cacheMensagens = new Map();
const metaCache = new Map();
const desafioIrmaPorGrupo = new Map();
// Conversa com a irmã por grupo: tchau encerra e cancela a fila atrasada.
const conversaIrmaPorGrupo = new Map();
const ultimoFimJogoIrma = new Map();
const pendenteBlacklist = new Map();
const ultimoMedidor = new Map();
const nomesRecentes = new Map();
let baileys = null;
let sockAtual = null;
let atualizandoHaru = false;
let ultimoAgendamento = '';

const FRASES = [
  'Quem vigia não dorme.', 'O olho vermelho nunca pisca.',
  'Minha irmã diverte. Eu registro.', 'Respeita o mestre e a mãe.',
];
const CURIOSIDADES = [
  'Polvos têm três corações.', 'O mel não estraga: já acharam mel comestível em tumbas egípcias.',
  'Bananas são levemente radioativas.', 'O coração de uma baleia-azul pesa cerca de 180 kg.',
  'Existem mais árvores na Terra do que estrelas na Via Láctea.',
];
const VERDADES = ['Qual foi sua maior vergonha no grupo?', 'Quem você stalkeia em silêncio?', 'Qual mentira você mais conta?', 'O que você faria com um dia invisível?'];
const DESAFIOS = ['Manda um áudio cantando 10 segundos.', 'Troca sua foto por 1 hora por algo vermelho.', 'Elogia a pessoa acima de você.', 'Fica 10 minutos sem usar emoji.'];
const VERSICULOS = [
  '“O Senhor é o meu pastor; nada me faltará.” — Salmos 23:1',
  '“Sê forte e corajoso.” — Josué 1:9',
  '“O amor é paciente, o amor é bondoso.” — 1 Coríntios 13:4',
  '“Em tudo dai graças.” — 1 Tessalonicenses 5:18',
];

function desembrulhar(mensagem) {
  let m = mensagem || {};
  for (let i = 0; i < 4; i++) {
    const inner = m.ephemeralMessage?.message || m.viewOnceMessage?.message
      || m.viewOnceMessageV2?.message || m.documentWithCaptionMessage?.message;
    if (!inner) break;
    m = inner;
  }
  return m;
}
function extrairTexto(msg) {
  const m = desembrulhar(msg?.message);
  return String(
    m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption
    || m.videoMessage?.caption || m.documentMessage?.caption || '',
  ).trim();
}
function contextoMensagem(msg) {
  const m = desembrulhar(msg?.message);
  return m.extendedTextMessage?.contextInfo || m.imageMessage?.contextInfo
    || m.videoMessage?.contextInfo || m.stickerMessage?.contextInfo
    || m.audioMessage?.contextInfo || m.documentMessage?.contextInfo || {};
}
function tipoMidia(msg) {
  const m = desembrulhar(msg?.message);
  if (m.imageMessage) return 'imagem';
  if (m.videoMessage) return 'video';
  if (m.audioMessage) return 'audio';
  if (m.stickerMessage) return 'figurinha';
  if (m.documentMessage) return 'documento';
  if (m.contactMessage || m.contactsArrayMessage) return 'contato';
  if (m.locationMessage || m.liveLocationMessage) return 'localizacao';
  if (m.productMessage || m.catalogMessage) return 'catalogo';
  if (m.groupStatusMentionMessage || m.statusMentionMessage) return 'status';
  return null;
}
function alvoDaMensagem(ctx) {
  const mencionados = (ctx.mencionados || []).filter((j) => !mesmoJid(j, ctx.botJid) && !mesmoJid(j, ctx.botLid));
  if (mencionados.length) return mencionados[0];
  if (ctx.citadaAutor && !mesmoJid(ctx.citadaAutor, ctx.remetente)) return ctx.citadaAutor;
  const numero = digitos(ctx.args?.[0] || '');
  if (numero.length >= 10) return jidDeNumero(numero);
  return null;
}
function mencao(jid) { return `@${numeroDeJid(jid)}`; }
function registrarNomeRecente(chatId, jid, nome) {
  const limpo = String(nome || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!chatId || !jid || !limpo) return;
  if (!nomesRecentes.has(chatId)) nomesRecentes.set(chatId, new Map());
  const mapa = nomesRecentes.get(chatId);
  mapa.set(jid, limpo);
  // Evita crescimento sem limite em grupos muito ativos.
  while (mapa.size > 500) mapa.delete(mapa.keys().next().value);
}
function nomeConhecidoPorPapel(jid, papelResolvido = null, ctx = null) {
  const papel = papelResolvido || (ctx ? papelDoAlvo(ctx, jid) : papelDe(CONFIG, jid));
  if (papel === 'dono') return 'Haruki';
  if (papel === 'subdona') return 'Neneca';
  if (papel === 'irma') return 'Sants';
  return '';
}
async function obterFotoPerfil(ctx, jid) {
  if (!ctx.sock?.profilePictureUrl || !jid) return null;
  const participante = (ctx.participantesDetalhes || []).find((p) => [p?.id, p?.lid, p?.phoneNumber]
    .filter(Boolean).some((id) => mesmoJid(id, jid) || id === jid));
  const candidatos = [...new Set([
    jid,
    participante?.phoneNumber,
    participante?.id,
    participante?.lid,
  ].filter(Boolean))];
  for (const candidato of candidatos) {
    try {
      const url = await Promise.race([
        ctx.sock.profilePictureUrl(candidato, 'image'),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000)),
      ]);
      if (!url) continue;
      const resposta = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!resposta.ok) continue;
      const tamanho = Number(resposta.headers.get('content-length') || 0);
      if (tamanho > 3 * 1024 * 1024) continue;
      const foto = Buffer.from(await resposta.arrayBuffer());
      if (foto.length && foto.length <= 3 * 1024 * 1024) return foto;
    } catch {}
  }
  return null;
}

function numeroRealRemetente(ctx) {
  const part = participanteDe(ctx, ctx.remetente);
  const candidatos = [ctx.remetentePn, part?.phoneNumber, part?.id, ctx.remetente].filter(Boolean);
  const pn = candidatos.find((j) => String(j).endsWith('@s.whatsapp.net'));
  // Sem número real fica vazio: LID gravado como "número" vira
  // aquele número gigante feio no resumo/relatório.
  return pn ? numeroDeJid(pn) : '';
}
function participanteDe(ctx, jid) {
  if (!jid) return null;
  return (ctx?.participantesDetalhes || []).find((pp) =>
    candidatosIdentidade(pp).some((id) => mesmoJid(id, jid) || id === jid)) || null;
}
/** Papel do alvo resolvendo id+lid+phoneNumber do participante e da citação. */
function papelDoAlvo(ctx, jid, extras = []) {
  if (!jid) return 'membro';
  if (ctx && mesmoJid(jid, ctx.remetente)) return ctx.papel;
  const candidatos = [jid, participanteDe(ctx, jid), ...extras];
  if (ctx && (mesmoJid(jid, ctx.citadaAutor) || mesmoJid(jid, ctx.citadaAutorAlt))) {
    candidatos.push(ctx.citadaAutor, ctx.citadaAutorAlt);
  }
  return papelDe(CONFIG, ...candidatos);
}
function papelSaidaDe(ctx) {
  return ctx?.papelSaida || ctx?.papel || 'desconhecido';
}
// Modo silêncio (.silencio): no grupo ele só vigia e não fala —
// exceto respondendo dono/subdona e alertas internos (irmã/apagar).
function silencioBloqueia(chatId, papel) {
  if (!String(chatId || '').endsWith('@g.us')) return false;
  if (papel === 'dono' || papel === 'subdona') return false;
  return silencioAtivo(CONFIG.grupos?.[chatId]);
}
/** Envio central: texto e legenda sempre pelo filtro de saída. */
async function enviarMensagem(ctx, conteudo, opcoes = {}) {
  const { interno, ...opcoesEnvio } = opcoes;
  if (!interno && silencioBloqueia(ctx.chatId, ctx.papel)) return null;
  opcoes = opcoesEnvio;
  const papel = papelSaidaDe(ctx);
  const filtrado = { ...conteudo };
  if (typeof filtrado.text === 'string') filtrado.text = filtrarSaida(filtrado.text, papel);
  if (typeof filtrado.caption === 'string') filtrado.caption = filtrarSaida(filtrado.caption, papel);
  return ctx.sock.sendMessage(ctx.chatId, filtrado, opcoes); // central
}
async function enviarTextoSolto(sock, chatId, texto, opcoes = {}, papel = 'desconhecido') {
  if (silencioBloqueia(chatId, papel)) return null;
  return sock.sendMessage(chatId, { ...opcoes, text: filtrarSaida(texto, papel) });
}
function quemTexto(ctx, jid = ctx.remetente, papel = null) {
  const papelAlvo = papel || papelDoAlvo(ctx, jid);
  if (papelAlvo === 'dono' && mesmoJid(jid, ctx.remetente)) return 'mestre';
  if (papelAlvo === 'subdona' && mesmoJid(jid, ctx.remetente)) return 'mãe';
  return mencao(jid);
}
async function obterFotoMenu() {
  try {
    const caminho = path.join(__dirname, 'menu.jpg');
    if (fs.existsSync(caminho)) return fs.readFileSync(caminho);
  } catch {}
  try {
    const mod = await import('./menu-image.js');
    if (typeof mod.default === 'string' && mod.default.length > 1000) {
      return Buffer.from(mod.default, 'base64');
    }
  } catch {}
  return null;
}
async function baixarMidia(sock, msg) {
  if (!baileys?.downloadMediaMessage) throw new Error('Baileys não carregado');
  return baileys.downloadMediaMessage(msg, 'buffer', {}, {
    logger: undefined,
    reuploadRequest: sock.updateMediaMessage,
  });
}
function mensagemCitada(ctx) {
  const citada = ctx.contexto?.quotedMessage;
  if (!citada) return null;
  return {
    key: {
      remoteJid: ctx.chatId,
      id: ctx.contexto.stanzaId,
      participant: ctx.contexto.participant,
      fromMe: false,
    },
    message: citada,
  };
}

/** Responde em áudio tentando 3x; nunca cai pra texto se a voz falhar. */
async function enviarAudio(ctx, texto, voz = null) {
  let ultimoErroVoz = null;
  const papel = papelSaidaDe(ctx);
  texto = filtrarSaida(texto, papel);
  const limpo = String(texto || '').replace(/[👁️🔴⚫👑💎👻🎮🏆💀🎉🔥🌤️❄️🎯❌⭕✊✋✌️]/g, '').slice(0, 400).trim();
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      const gerado = await gerarAudioHaru(limpo || 'Tô aqui. De olho.', { voz, papel });
      let audio = gerado.audio;
      let mimetype = gerado.mimetype;
      try {
        const tmp = path.join(__dirname, 'tmp');
        fs.mkdirSync(tmp, { recursive: true });
        const wav = path.join(tmp, `haru-${Date.now()}.wav`);
        const ogg = path.join(tmp, `haru-${Date.now()}.ogg`);
        fs.writeFileSync(wav, audio);
        await execFileAsync('ffmpeg', ['-y', '-i', wav, '-c:a', 'libopus', '-b:a', '32k', ogg], { timeout: 30000 });
        audio = fs.readFileSync(ogg);
        mimetype = 'audio/ogg; codecs=opus';
        fs.rmSync(wav, { force: true });
        fs.rmSync(ogg, { force: true });
      } catch {}
      await enviarMensagem(ctx, { audio, mimetype, ptt: true }, { quoted: ctx.msg });
      return true;
    } catch (e) { ultimoErroVoz = e; }
  }
  // Último recurso: áudio curto pedindo pra repetir, se der.
  try {
    const gerado = await gerarAudioHaru('Não consegui falar agora. Manda de novo pra mim?', { papel });
    await enviarMensagem(ctx, { audio: gerado.audio, mimetype: gerado.mimetype, ptt: true }, { quoted: ctx.msg });
    return true;
  } catch {
    try {
      await enviarMensagem(ctx, { text: texto + '\n\n(voz falhou: ' + String(ultimoErroVoz?.message || 'erro').slice(0,120) + ')' }, { quoted: ctx.msg });
    } catch {}
    return false;
  }
}

// ---------------------------------------------------------------------------
// Guardas e ações de moderação
// ---------------------------------------------------------------------------
function ehDonoOuSub(ctx) { return ctx.papel === 'dono' || ctx.papel === 'subdona'; }
async function exigirDonoSub(ctx) {
  if (ehDonoOuSub(ctx)) return true;
  await ctx.responder(ctx.papel === 'irma'
    ? '👁️ Isso é só pro mestre e pra mãe, irmãzinha.'
    : '👁️ Isso é só pro mestre e pra mãe. Não enche.');
  return false;
}
async function exigirGrupo(ctx) {
  if (ctx.ehGrupo) return true;
  await ctx.responder('👁️ Isso é comando de grupo.');
  return false;
}
async function exigirAdmin(ctx) {
  if (!await exigirGrupo(ctx)) return false;
  if (ehDonoOuSub(ctx) || ctx.ehAdminRemetente) return true;
  await ctx.responder('👁️ Só admin, mestre ou mãe mexem nisso.');
  return false;
}
function protegido(ctx, jid) {
  if (!jid) return false;
  const papel = papelDoAlvo(ctx, jid);
  return papel === 'dono' || papel === 'subdona' || papel === 'irma'
    || mesmoJid(jid, ctx?.botJid) || mesmoJid(jid, ctx?.botLid);
}
function alvoProtegidoDonoSub(ctx, jid) {
  const papel = papelDoAlvo(ctx, jid);
  return papel === 'dono' || papel === 'subdona';
}
async function recusarAlvoProtegido(ctx, jid, frase = '👁️ Com o mestre e com a mãe eu não faço isso.') {
  if (!alvoProtegidoDonoSub(ctx, jid)) return false;
  await ctx.responder(frase);
  return true;
}
async function apagarMensagem(ctx, msg = ctx.msg) {
  try {
    await enviarMensagem(ctx, {
      delete: { remoteJid: ctx.chatId, fromMe: false, id: msg.key.id, participant: msg.key.participant || ctx.remetente },
    }, { interno: true });
    return true;
  } catch { return false; }
}
async function expulsar(ctx, alvo, motivo = '') {
  if (protegido(ctx, alvo)) return false;
  try {
    await ctx.sock.groupParticipantsUpdate(ctx.chatId, [alvo], 'remove');
    if (ctx.grupo && !ctx.grupo.blacklist.some((j) => mesmoJid(j, alvo))) {
      ctx.grupo.blacklist.push(alvo);
      salvar(true);
    }
    await sincronizarBlacklistLocal(ctx.sock, numeroRealAlvo(ctx, alvo), 'blacklist-add').catch(() => {});
    registrarAcontecimento(ctx.grupo, {
      tipo: 'expulsao', texto: `Expulso ${mencao(alvo)}${motivo ? `: ${motivo}` : ''}`,
      numero: numeroDeJid(alvo),
    });
    salvar();
    return true;
  } catch { return false; }
}
async function advertirPessoa(ctx, alvo, motivo = '') {
  const grupo = ctx.grupo;
  const numero = numeroRealAlvo(ctx, alvo);
  const total = await registrarAdvertenciaCompartilhada(ctx.sock, grupo, alvo, numero);
  salvar(true);
  if (total >= 3) {
    const ok = await expulsar(ctx, alvo, motivo || '3 advertências');
    await ctx.responder(ok
      ? `🚫 ${mencao(alvo)} juntou 3 advertências e foi expulso. Eu avisei. 👁️`
      : `⚠️ ${mencao(alvo)} juntou 3 advertências, mas não consegui expulsar (preciso ser admin).`, { mentions: [alvo] });
    return total;
  }
  await ctx.responder(`⚠️ Advertência ${total}/3 pra ${mencao(alvo)}${motivo ? `: ${motivo}` : ''}. Na terceira, rua. 👁️`, { mentions: [alvo] });
  return total;
}
async function alternarToggle(ctx, chave, rotulo) {
  const arg = normalizarTexto(ctx.args[0] || '');
  if (arg === 'on' || arg === 'ligar') ctx.grupo[chave] = true;
  else if (arg === 'off' || arg === 'desligar') ctx.grupo[chave] = false;
  else if (!arg) {
    await ctx.responder(`👁️ ${rotulo}: ${ctx.grupo[chave] ? 'ligado' : 'desligado'}. Use ${prefixo()}${ctx.comando} on/off.`);
    return;
  } else {
    await ctx.responder(`👁️ Use ${prefixo()}${ctx.comando} on ou off.`);
    return;
  }
  garantirGrupo(CONFIG, ctx.chatId);
  salvar(true);
  await ctx.responder(`👁️ ${rotulo} ${ctx.grupo[chave] ? 'ligado' : 'desligado'}.`);
}
function estatistica(tipo, jid, delta = 1) {
  CONFIG.estatisticas[tipo] = CONFIG.estatisticas[tipo] || {};
  CONFIG.estatisticas[tipo][jid] = (CONFIG.estatisticas[tipo][jid] || 0) + delta;
  salvar();
}
function textoRank(titulo, entradas) {
  if (!entradas.length) return `🏆 *${titulo}*\nNinguém pontuou ainda.`;
  return `🏆 *${titulo}*\n${entradas.slice(0, 10).map(([jid, pts], i) => `${i + 1}. ${mencao(jid)} — ${pts}`).join('\n')}`;
}

// ---------------------------------------------------------------------------
// Handlers dos comandos principais
// ---------------------------------------------------------------------------
export const manipuladores = {
  async menu(ctx) {
    const foto = await obterFotoMenu();
    const texto = textoMenu(prefixo());
    if (foto) await enviarMensagem(ctx, { image: foto, caption: texto }, { quoted: ctx.msg });
    else await ctx.responder(texto);
  },
  async menuadm(ctx) { await ctx.responder(textoMenuAdm(prefixo())); },
  async menudono(ctx) { await ctx.responder(textoMenuDono(prefixo())); },
  async menubrincadeiras(ctx) { await ctx.responder(textoMenuBrincadeiras(prefixo())); },
  async menufig(ctx) { await ctx.responder(textoMenuFigurinhas(prefixo())); },
  async menuutilidades(ctx) { await ctx.responder(textoMenuUtilidades(prefixo())); },
  async menualuguel(ctx) { await ctx.responder(textoMenuAluguel(prefixo())); },
  async menuaniversario(ctx) { await ctx.responder(textoMenuAniversario(prefixo())); },
  async ping(ctx) { await ctx.responder(`👁️ Pong. Tô vivo e de olho, ${quemTexto(ctx)}.`); },
  async meupapel(ctx) { await ctx.responder(`👁️ Seu papel pra mim: ${ctx.papel}.`); },
  async dono(ctx) { await ctx.responder(textoDono()); },
  async status(ctx) {
    await ctx.responder(textoStatus({
      prefixo: prefixo(), humor: CONFIG.humor, conversarIrma: podeConversarIrma(CONFIG),
      ia: nomeProvedorIA(), voz: vozHaru(),
      gruposVigiados: Object.values(CONFIG.grupos).filter((g) => g.vigia).length,
      uptimeMs: Date.now() - INICIO,
    }));
  },
  async quantoscomandos(ctx) {
    const c = contarComandosHaru();
    await ctx.responder(`👁️ Tenho ${c.total} comandos, ${quemTexto(ctx)}: ${c.principais} principais/apelidos, ${c.medidores} medidores, ${c.acoes} ações e ${c.ranks} rankings.`);
  },
  async novidades(ctx) {
    await ctx.responder('🔴⚫ *Novidades do Haru*\n• Mestre ou mãe falou *chega* citando/marcando eu ou a Sants, a briga/discussão dos irmãos para na hora\n• Sei tudo do RPG da minha irmã Sants e ajudo: classe, raça, pet, aura, arma, chefe, chance, comando e como ficar forte (ranking/status é com ela)\n• Atualizar, reiniciar, desligar e ligar pelo WhatsApp: .atualizar, .reiniciar, .botoff e .boton\n• Certidão de casamento virtual com fotos e nomes reais: .casamento @pessoa\n• Vigilância com ocorrências e resumo por nome do grupo\n• Jogos contra mim e contra minha irmã Sants (com permissão)\n• Ficha da pessoa (.ficha), modo silêncio (.silencio 30min) e relatório da noite no PV (.relatorio)\n• Proteções anti-*, adm, figurinhas, brincadeiras e aluguel');
  },
  async prefixo(ctx) {
    const extras = (CONFIG.multiprefix || []).length ? ` · multiprefix: ${CONFIG.multiprefix.join(' ')}` : '';
    await ctx.responder(`👁️ Meu prefixo é ${prefixo()}${extras}`);
  },
  async multiprefix(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    if (!ctx.args.length) {
      await ctx.responder(`👁️ Multiprefix: ${(CONFIG.multiprefix || []).join(' ') || 'desligado'}. Use ${prefixo()}multiprefix . ! # / ou ${prefixo()}multiprefix off.`);
      return;
    }
    if (normalizarTexto(ctx.args[0]) === 'off') CONFIG.multiprefix = [];
    else CONFIG.multiprefix = [...new Set(ctx.args.map((x) => String(x).slice(0, 3)).filter(Boolean))].slice(0, 20);
    salvar(true);
    await ctx.responder(CONFIG.multiprefix.length
      ? `👁️ Multiprefix ligado: ${CONFIG.multiprefix.join(' ')}`
      : '👁️ Multiprefix desligado.');
  },
  async setprefix(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    const novo = String(ctx.args[0] || '').slice(0, 3);
    if (!novo) { await ctx.responder(`👁️ Use ${prefixo()}setprefix <símbolo>`); return; }
    CONFIG.prefixo = novo;
    salvar(true);
    await ctx.responder(`👁️ Prefixo agora é ${novo}`);
  },
  async atualizar(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    if (atualizandoHaru) { await ctx.responder('👁️ Já estou atualizando. Espera terminar e reiniciar.'); return; }
    atualizandoHaru = true;
    await ctx.responder(textoQuadroTematico('ATUALIZANDO', ['🩸 Baixando a versão nova...']));
    try {
      let stdout;
      try {
        ({ stdout } = await execFileAsync('git', ['pull'], { cwd: __dirname, timeout: 120000 }));
      } catch {
        // Primeira vez: liga a pasta ao GitHub do Haru sem apagar
        // config.json, .env nem a sessão auth/.
        await execFileAsync('git', ['init'], { cwd: __dirname, timeout: 60000 });
        await execFileAsync('git', ['remote', 'remove', 'origin'], { cwd: __dirname, timeout: 30000 }).catch(() => {});
        await execFileAsync('git', ['remote', 'add', 'origin', 'https://github.com/leysantos0606-png/Haru-bot.git'], { cwd: __dirname, timeout: 30000 });
        await execFileAsync('git', ['fetch', 'origin', 'main'], { cwd: __dirname, timeout: 120000 });
        ({ stdout } = await execFileAsync('git', ['reset', '--hard', 'origin/main'], { cwd: __dirname, timeout: 60000 }));
      }
      await execFileAsync('npm', ['install', '--omit=optional'], { cwd: __dirname, timeout: 300000 });
      salvar(true);
      await ctx.responder(textoQuadroTematico('ATUALIZADO', ['🦇 Versão nova instalada.', '🌑 Reiniciando...']));
      setTimeout(() => process.exit(75), 1000);
    } catch (erro) {
      atualizandoHaru = false;
      await ctx.responder(textoQuadroTematico('ATUALIZAÇÃO FALHOU', ['⚠️ Não consegui atualizar agora.']));
    }
  },
  async reiniciar(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    await ctx.responder('👁️ Reiniciando. Já volto de olho aberto.');
    salvar(true);
    setTimeout(() => process.exit(75), 500);
  },
  async visualizar(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    const arg = normalizarTexto(ctx.args[0] || '');
    if (arg === 'on' || arg === 'ligar') CONFIG.autoVisualizar = true;
    else if (arg === 'off' || arg === 'desligar') CONFIG.autoVisualizar = false;
    else if (arg) { await ctx.responder(`👁️ Use ${prefixo()}visualizar on/off`); return; }
    salvar(true);
    await ctx.responder(CONFIG.autoVisualizar
      ? '👁️ Visualizar ligado. Marco mensagens e status como vistos.'
      : '👁️ Visualizar desligado.');
  },
  async statusbot(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    await ctx.responder(CONFIG.botDesligado
      ? `👁️ Estou desligado. Só volto com ${prefixo()}boton do mestre ou da mãe.`
      : '👁️ Estou ligado, de olho aberto.');
  },
  async diagnostico(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    const memoria = Math.round(process.memoryUsage().rss / 1048576);
    await ctx.responder([
      '🔴⚫ *Diagnóstico do Haru*',
      `Node ${process.version} · memória ${memoria} MB`,
      `IA: ${nomeProvedorIA() || 'sem chave'} · voz: ${vozHaru()}`,
      `Grupos conhecidos: ${Object.keys(CONFIG.grupos).length}`,
      `Conversa com a irmã: ${podeConversarIrma(CONFIG) ? 'permitida' : 'bloqueada'} · Sants configurada: ${CONFIG.sants || CONFIG.santsLid ? 'sim' : 'não'}`,
    ].join('\n'));
  },
  async voz(ctx) {
    if (ctx.argTexto && !ehDonoOuSub(ctx)) {
      await ctx.responder('👁️ Texto livre na minha voz é só pro mestre e pra mãe.');
      return;
    }
    const texto = ctx.argTexto || (ctx.papel === 'dono'
      ? 'Fala, mestre. Tô de olho em tudo.'
      : ctx.papel === 'subdona'
        ? 'Fala, mãe. Tô vigiando aqui.'
        : 'Eu sou o Haru. Tô de olho em você.');
    await enviarAudio(ctx, texto);
  },
  async ia(ctx) {
    if (normalizarTexto(ctx.args[0] || '') === 'status') {
      await ctx.responder(nomeProvedorIA()
        ? `👁️ IA ligada: ${nomeProvedorIA()} · voz ${vozHaru()}`
        : '👁️ IA sem chave no .env. Preenche GEMINI_API_KEY e reinicia.');
      return;
    }
    if (!await exigirAdmin(ctx)) return;
    await alternarToggle(ctx, 'ia', 'IA do grupo');
  },
  async botoff(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    CONFIG.botDesligado = true;
    salvar(true);
    await ctx.responder(`👁️ Desligado. Só volto com ${prefixo()}boton do mestre ou da mãe.`);
  },
  async boton(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    CONFIG.botDesligado = false;
    salvar(true);
    await ctx.responder('👁️ Ligado. Olho aberto de novo.');
  },
  async setdono(ctx) {
    const alvo = alvoDaMensagem(ctx) || ctx.remetente;
    if (CONFIG.dono && ctx.papel !== 'dono') { await ctx.responder('👁️ Já tenho dono. Só ele troca isso.'); return; }
    if (!CONFIG.dono && ctx.ehGrupo) { await ctx.responder('👁️ Primeiro dono só no privado comigo.'); return; }
    const partDono = participanteDe(ctx, alvo);
    const donoNovo = partDono?.phoneNumber || (ehLid(alvo) ? ctx.remetentePn || alvo : alvo);
    if (CONFIG.dono && !mesmoJid(CONFIG.dono, donoNovo)) {
      esquecerLids(CONFIG, CONFIG.donoLids, CONFIG.donoLid);
      CONFIG.donoLids = []; CONFIG.donoLid = null; CONFIG.donoExtras = [];
    }
    CONFIG.dono = donoNovo;
    aprenderLid(CONFIG, 'dono', alvo, partDono);
    salvar(true);
    await ctx.responder(textoQuadroTematico('DONO DO HARU-BOT', [
      `👑 Dono: ${mencao(alvo)}`,
      '⚫ Haruki, meu mestre.',
      '👁️ Eu vigio. Só ele manda aqui.',
    ]), { mentions: [alvo] });
  },
  async adddono(ctx) {
    if (ctx.papel !== 'dono') { await ctx.responder('👁️ Só o mestre adiciona outro número dele.'); return; }
    const alvo = alvoDaMensagem(ctx);
    if (!alvo) { await ctx.responder(`👁️ Use ${prefixo()}adddono @pessoa ou número.`); return; }
    const partExtra = participanteDe(ctx, alvo);
    const extra = partExtra?.phoneNumber || alvo;
    if (!CONFIG.donoExtras.some((j) => mesmoJid(j, extra))) CONFIG.donoExtras.push(extra);
    aprenderLid(CONFIG, 'dono', alvo, partExtra);
    salvar(true);
    await ctx.responder(`👑 Outro número do mestre registrado: ${mencao(alvo)}`, { mentions: [alvo] });
  },
  async deldono(ctx) {
    if (ctx.papel !== 'dono') { await ctx.responder('👁️ Só o mestre mexe nisso.'); return; }
    const alvo = alvoDaMensagem(ctx);
    const partDel = participanteDe(ctx, alvo);
    const idsDel = candidatosIdentidade(alvo, partDel);
    CONFIG.donoExtras = CONFIG.donoExtras.filter((j) => !idsDel.some((id) => mesmoJid(j, id)));
    esquecerLids(CONFIG, idsDel);
    salvar(true);
    await ctx.responder('👁️ Número extra do mestre removido.');
  },
  async addsubdona(ctx) {
    if (ctx.papel !== 'dono') { await ctx.responder('👁️ Só o mestre escolhe a subdona.'); return; }
    const alvo = alvoDaMensagem(ctx);
    if (!alvo) { await ctx.responder(`👁️ Use ${prefixo()}addsubdona @pessoa ou número.`); return; }
    const partAlvo = participanteDe(ctx, alvo);
    const numeroSub = partAlvo?.phoneNumber || (ehLid(alvo) ? null : alvo);
    if (numeroSub && !CONFIG.subdonas.some((j) => mesmoJid(j, numeroSub))) CONFIG.subdonas.push(numeroSub);
    if (!numeroSub && !CONFIG.subdonas.some((j) => mesmoJid(j, alvo))) CONFIG.subdonas.push(alvo);
    aprenderLid(CONFIG, 'subdona', alvo, partAlvo);
    salvar(true);
    await ctx.responder(textoQuadroTematico('SUBDONA DO HARU-BOT', [
      `💎 Subdona: ${mencao(alvo)}`,
      '🔴 Minha mãe.',
      '👁️ Com ela eu não sou escroto.',
    ]), { mentions: [alvo] });
  },
  async delsubdona(ctx) {
    if (ctx.papel !== 'dono') { await ctx.responder('👁️ Só o mestre mexe nisso.'); return; }
    const alvo = alvoDaMensagem(ctx);
    const idsSub = candidatosIdentidade(alvo, participanteDe(ctx, alvo));
    CONFIG.subdonas = CONFIG.subdonas.filter((j) => !idsSub.some((id) => mesmoJid(j, id) || j === id));
    esquecerLids(CONFIG, idsSub);
    salvar(true);
    await ctx.responder('👁️ Subdona removida.');
  },
  async subdonas(ctx) {
    await ctx.responder(CONFIG.subdonas.length
      ? `💎 Subdona(s): ${CONFIG.subdonas.map(mencao).join(', ')}`
      : '👁️ Nenhuma subdona registrada ainda.', { mentions: CONFIG.subdonas });
  },

  // Vigilância
  async vigia(ctx) {
    if (!await exigirAdmin(ctx)) return;
    await alternarToggle(ctx, 'vigia', 'Vigilância');
  },
  async regras(ctx) {
    if (!await exigirGrupo(ctx)) return;
    const sub = normalizarTexto(ctx.args[0] || '');
    if (sub === 'add' || sub === 'adicionar') {
      if (!await exigirAdmin(ctx)) return;
      const regra = ctx.args.slice(1).join(' ').trim();
      if (!regra) { await ctx.responder(`👁️ Use ${prefixo()}regras add <regra>`); return; }
      ctx.grupo.regras.push(regra.slice(0, 200));
      salvar(true);
      await ctx.responder(`👁️ Regra registrada: ${regra}`);
      return;
    }
    if (sub === 'del' || sub === 'apagar' || sub === 'limpar') {
      if (!await exigirAdmin(ctx)) return;
      if (sub === 'limpar') ctx.grupo.regras = [];
      else {
        const indice = Number(ctx.args[1]) - 1;
        if (indice >= 0 && indice < ctx.grupo.regras.length) ctx.grupo.regras.splice(indice, 1);
      }
      salvar(true);
      await ctx.responder('👁️ Regras atualizadas.');
      return;
    }
    await ctx.responder(textoRegras(ctx.grupo.regras, prefixo()));
  },
  async ocorrencias(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    if (ctx.argTexto) { await ctx.responder(resumirGrupo(CONFIG.grupos, ctx.argTexto)); return; }
    if (!ctx.ehGrupo) { await ctx.responder(`👁️ Fala o nome do grupo: ${prefixo()}ocorrencias <nome>`); return; }
    await ctx.responder(resumirGrupo(CONFIG.grupos, ctx.grupo.nome || ctx.chatId));
  },
  async resumo(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    const nome = ctx.argTexto || (ctx.ehGrupo ? ctx.grupo.nome : '');
    if (!nome) { await ctx.responder(`👁️ Fala o nome do grupo: ${prefixo()}resumo <nome>`); return; }
    await ctx.responder(resumirGrupo(CONFIG.grupos, nome));
  },
  async conversarirma(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    const arg = normalizarTexto(ctx.args[0] || '');
    if (arg === 'on' || arg === 'ligar') {
      CONFIG.conversarIrma = true;
      reabrirConversaIrma(conversaIrmaPorGrupo, ctx.chatId);
    } else if (arg === 'off' || arg === 'desligar') {
      CONFIG.conversarIrma = false;
      encerrarConversaIrma(conversaIrmaPorGrupo, ctx.chatId);
    }
    else {
      await ctx.responder(`👁️ Conversa com minha irmã Sants: ${podeConversarIrma(CONFIG) ? 'permitida' : 'bloqueada'}. Use ${prefixo()}conversarirma on/off.`);
      return;
    }
    salvar(true);
    await ctx.responder(podeConversarIrma(CONFIG)
      ? '👁️ Permitido. Posso conversar, jogar e trabalhar com minha irmãzinha.'
      : '👁️ Bloqueado. Não falo com minha irmã até liberarem.');
  },
  async irmaonline(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    await responderChecagemIrma(ctx);
  },
  async setsants(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    if (normalizarTexto(ctx.args[0] || '') === 'off') {
      CONFIG.sants = null;
      CONFIG.santsLid = null;
      CONFIG.santsLids = [];
      salvar(true);
      await ctx.responder('👁️ Número da Sants apagado.');
      return;
    }
    const alvo = alvoDaMensagem(ctx);
    if (!alvo) { await ctx.responder(`👁️ Use ${prefixo()}setsants <número> ou marque ela.`); return; }
    const partIrma = participanteDe(ctx, alvo);
    if (CONFIG.sants && !mesmoJid(CONFIG.sants, partIrma?.phoneNumber || alvo)) {
      CONFIG.santsLids = []; CONFIG.santsLid = null;
    }
    CONFIG.sants = partIrma?.phoneNumber || alvo;
    aprenderLid(CONFIG, 'irma', alvo, partIrma);
    salvar(true);
    await ctx.responder(textoQuadroTematico('IRMÃ REGISTRADA', [
      `👻 Sants: ${mencao(alvo)}`,
      '🔴⚫ Brigamos, nos ajudamos',
      'e trabalhamos juntos.',
    ]), { mentions: [alvo] });
  },
  async bloquear(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    const alvo = alvoDaMensagem(ctx);
    if (!alvo || protegido(ctx, alvo)) { await ctx.responder('👁️ Não bloqueio mestre, mãe nem minha irmã.'); return; }
    if (!CONFIG.bloqueados.some((j) => mesmoJid(j, alvo))) CONFIG.bloqueados.push(alvo);
    salvar(true);
    await ctx.responder(`🚫 ${mencao(alvo)} bloqueado. Ignoro em todo lugar.`, { mentions: [alvo] });
  },
  async desbloquear(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    const alvo = alvoDaMensagem(ctx);
    CONFIG.bloqueados = CONFIG.bloqueados.filter((j) => !mesmoJid(j, alvo));
    salvar(true);
    await ctx.responder('👁️ Desbloqueado.');
  },
  async listabloqueados(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    await ctx.responder(CONFIG.bloqueados.length
      ? `🚫 Bloqueados: ${CONFIG.bloqueados.map(mencao).join(', ')}`
      : '👁️ Ninguém bloqueado.', { mentions: CONFIG.bloqueados });
  },
  async soadm(ctx) {
    if (!await exigirAdmin(ctx)) return;
    await alternarToggle(ctx, 'soAdm', 'Só adm');
  },
  async mural(ctx) {
    if (!await exigirGrupo(ctx)) return;
    const sub = normalizarTexto(ctx.args[0] || '');
    const mural = ctx.grupo.mural;
    if (sub === 'on' || sub === 'off') {
      if (!await exigirAdmin(ctx)) return;
      mural.ativo = sub === 'on';
      if (mural.ativo && !mural.inicio) mural.inicio = Date.now();
      salvar(true);
      await ctx.responder(`🫣 Mural ${mural.ativo ? 'ligado: tô guardando os momentos' : 'desligado'}.`);
      return;
    }
    if (sub === 'limpar') {
      if (!await exigirAdmin(ctx)) return;
      mural.momentos = [];
      mural.inicio = Date.now();
      salvar(true);
      await ctx.responder('🫣 Mural limpo.');
      return;
    }
    if (sub === 'agora' || !sub) {
      const semana = mural.momentos.filter((m) => Date.now() - m.data <= 7 * 24 * 3600000);
      await ctx.responder(semana.length
        ? `🫣 *MURAL DA VERGONHA*\n${semana.slice(-20).map((m) => `• [${m.tipo}] ${mencao(m.autor)}: ${m.texto}`).join('\n')}`
        : '🫣 Mural vazio. Ninguém passou vergonha... ainda.',
      { mentions: [...new Set(semana.map((m) => m.autor))] });
      if (sub === 'agora') { mural.momentos = []; mural.inicio = Date.now(); salvar(true); }
      return;
    }
    await ctx.responder(`👁️ Use ${prefixo()}mural on/off/agora/limpar.`);
  },
  async desafiarirma(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    if (!await exigirGrupo(ctx)) return;
    const tipo = normalizarTexto(ctx.args[0] || '');
    if (!JOGOS_IRMA.includes(tipo)) {
      await ctx.responder(`👁️ Use ${prefixo()}desafiarirma <velha|jokenpo|forca|adivinhar>`);
      return;
    }
    if (desafioIrmaPorGrupo.has(ctx.chatId)) { await ctx.responder('👁️ Já tô jogando com minha irmã aqui. Espera acabar.'); return; }
    const pode = podeDesafiarIrma(CONFIG, Date.now(), ultimoFimJogoIrma.get(ctx.chatId) || 0);
    if (!pode.ok) { await ctx.responder(`👁️ Não posso desafiar minha irmã: ${pode.motivo}.`); return; }
    const estado = criarDesafioIrma(tipo);
    desafioIrmaPorGrupo.set(ctx.chatId, estado);
    await enviarMensagem(ctx, {
      text: `👁️ Ei, irmãzinha ${mencao(CONFIG.sants || CONFIG.santsLid)}, bora jogar ${tipo}? Não foge. 😏`,
      mentions: [CONFIG.sants || CONFIG.santsLid].filter(Boolean),
    });
    await new Promise((r) => setTimeout(r, INTERVALO_JOGADA_IRMA_MS));
    await enviarMensagem(ctx, { text: mensagemDesafioIrma(tipo) });
  },
  async jogosirma(ctx) {
    const estado = desafioIrmaPorGrupo.get(ctx.chatId);
    if (normalizarTexto(ctx.args[0] || '') === 'cancelar') {
      if (!await exigirDonoSub(ctx)) return;
      desafioIrmaPorGrupo.delete(ctx.chatId);
      ultimoFimJogoIrma.set(ctx.chatId, Date.now());
      await ctx.responder('👁️ Partida com minha irmã cancelada.');
      return;
    }
    await ctx.responder(estado
      ? `👁️ Tô jogando ${estado.tipo} com minha irmã. Jogadas: ${estado.jogadas}.`
      : '👁️ Nenhuma partida com minha irmã rolando aqui.');
  },

  async ficha(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const alvo = alvoDaMensagem(ctx);
    if (!alvo) { await ctx.responder(`👁️ Marca a pessoa: ${prefixo()}ficha @pessoa`); return; }
    const numero = numeroRealAlvo(ctx, alvo);
    const pnJid = numero ? `${numero}@s.whatsapp.net` : null;
    const advertencias = Math.max(
      ctx.grupo.advertencias[alvo] || 0,
      pnJid ? ctx.grupo.advertencias[pnJid] || 0 : 0,
      advertenciaCompartilhadaDe(numero),
    );
    const lidAlvo = ehLid(alvo) ? numeroDeJid(alvo) : '';
    await ctx.responder(montarFicha({
      mencaoAlvo: mencao(alvo),
      numero,
      nome: nomeConhecidoPorPapel(alvo, null, ctx)
        || ctx.nomesRecentes?.get(alvo) || (pnJid ? ctx.nomesRecentes?.get(pnJid) : '') || '',
      papelAlvo: papelDoAlvo(ctx, alvo),
      advertencias,
      ocorrencias: ctx.grupo.ocorrencias.filter((o) => (numero && o.numero === numero) || (lidAlvo && o.numero === lidAlvo)),
      naBlacklist: ctx.grupo.blacklist.some((j) => mesmoJid(j, alvo))
        || (numero && (garantirSyncIrmaos().blacklistCompartilhada || []).includes(numero)),
      mutado: ctx.grupo.mutes.some((j) => mesmoJid(j, alvo)),
      bloqueado: CONFIG.bloqueados.some((j) => mesmoJid(j, alvo)),
      admin: (ctx.admins || []).some((j) => mesmoJid(j, alvo)),
    }), { mentions: [alvo] });
  },
  async silencio(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    if (!await exigirGrupo(ctx)) return;
    const arg = normalizarTexto(ctx.argTexto || '').trim();
    if (['off', 'desligar', 'acabou', 'para'].includes(arg)) {
      ctx.grupo.silencioAte = 0;
      salvar(true);
      await ctx.responder('👁️ Silêncio desligado. Voltei a falar no grupo.');
      return;
    }
    if (!arg) {
      await ctx.responder(silencioAtivo(ctx.grupo)
        ? `🤫 Tô em silêncio aqui até ${new Date(ctx.grupo.silencioAte).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })}. Só vigiando.`
        : `👁️ Silêncio desligado. Use ${prefixo()}silencio 30min ou ${prefixo()}silencio off.`);
      return;
    }
    const duracao = parseDuracaoSilencio(arg);
    if (!duracao) { await ctx.responder(`👁️ Use ${prefixo()}silencio 30min, ${prefixo()}silencio 1h ou ${prefixo()}silencio off.`); return; }
    ctx.grupo.silencioAte = Date.now() + duracao;
    salvar(true);
    await ctx.responder(`🤫 Silêncio por ${Math.round(duracao / 60000)}min. Só vigio e registro; só falo com o mestre, com a mãe e nos alertas internos.`);
  },
  async relatorio(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    if (!CONFIG.relatorioNoite || typeof CONFIG.relatorioNoite !== 'object') CONFIG.relatorioNoite = { ativo: true, ultimoEnvio: '' };
    const arg = normalizarTexto(ctx.args[0] || '');
    if (arg === 'on' || arg === 'ligar') {
      CONFIG.relatorioNoite.ativo = true;
      salvar(true);
      await ctx.responder('🌅 Relatório da noite ligado: mando no PV do mestre e da mãe de manhã, umas 8h.');
      return;
    }
    if (arg === 'off' || arg === 'desligar') {
      CONFIG.relatorioNoite.ativo = false;
      salvar(true);
      await ctx.responder('🌅 Relatório da noite desligado.');
      return;
    }
    if (arg === 'agora') {
      if (!ctx.ehGrupo) {
        await ctx.responder(montarRelatorioNoite(CONFIG.grupos, Date.now(), ctx.papel === 'subdona' ? 'mãe' : 'mestre'));
        return;
      }
      const enviou = await enviarRelatorioNoitePv(ctx.sock);
      await ctx.responder(enviou
        ? '🌅 Relatório mandado no PV.'
        : '👁️ Não tenho número de dono/subdona registrado pra mandar no PV.');
      return;
    }
    await ctx.responder(`🌅 Relatório da noite: ${CONFIG.relatorioNoite.ativo ? 'ligado (umas 8h no PV)' : 'desligado'}. Use ${prefixo()}relatorio on/off/agora.`);
  },

  // Adm / grupo
  async kick(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const alvo = alvoDaMensagem(ctx);
    if (!alvo) { await ctx.responder(`👁️ Marca quem vai sair: ${prefixo()}kick @pessoa`); return; }
    if (protegido(ctx, alvo)) { await ctx.responder('👁️ Não vou expulsar mestre, mãe nem minha irmã. Nem tenta.'); return; }
    if (ctx.admins?.some((j) => mesmoJid(j, alvo)) && !ehDonoOuSub(ctx)) {
      await ctx.responder('👁️ Admin só o mestre ou a mãe mandam expulsar.'); return;
    }
    const ok = await expulsar(ctx, alvo, 'expulso por comando');
    if (ok) {
      pendenteBlacklist.set(ctx.chatId, { alvo, por: ctx.remetente, expira: Date.now() + 120000 });
      await ctx.responder(`🚫 ${mencao(alvo)} expulso. ${ctx.papel === 'dono' ? 'Mestre' : mencao(ctx.remetente)}, coloco na lista negra? Responde sim ou não.`,
        { mentions: [alvo, ctx.remetente] });
    } else {
      await ctx.responder('👁️ Não consegui expulsar. Provavelmente preciso ser admin do grupo.');
    }
  },
  async promover(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const alvo = alvoDaMensagem(ctx) || ctx.remetente;
    if (protegido(ctx, alvo) && papelDoAlvo(ctx, alvo) === 'irma' && !podeConversarIrma(CONFIG)) {
      await ctx.responder('👁️ Minha irmã só mexe aqui se mestre/mãe liberar a conversa.'); return;
    }
    try {
      await ctx.sock.groupParticipantsUpdate(ctx.chatId, [alvo], 'promote');
      await ctx.responder(`🛡️ ${mencao(alvo)} agora é admin. Não abusa, tô de olho.`, { mentions: [alvo] });
    } catch { await ctx.responder('👁️ Não consegui promover. Preciso ser admin.'); }
  },
  async rebaixar(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const alvo = alvoDaMensagem(ctx);
    if (!alvo || protegido(ctx, alvo)) { await ctx.responder('👁️ Não rebaixo mestre, mãe nem minha irmã.'); return; }
    try {
      await ctx.sock.groupParticipantsUpdate(ctx.chatId, [alvo], 'demote');
      await ctx.responder(`🛡️ ${mencao(alvo)} rebaixado.`, { mentions: [alvo] });
    } catch { await ctx.responder('👁️ Não consegui rebaixar. Preciso ser admin.'); }
  },
  async mute(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const alvo = alvoDaMensagem(ctx);
    if (!alvo || protegido(ctx, alvo)) { await ctx.responder('👁️ Não muto mestre, mãe nem minha irmã.'); return; }
    if (!ctx.grupo.mutes.includes(alvo)) ctx.grupo.mutes.push(alvo);
    salvar(true);
    await ctx.responder(`🔇 ${mencao(alvo)} mutado. Mensagem dele some.`, { mentions: [alvo] });
  },
  async unmute(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const alvo = alvoDaMensagem(ctx);
    ctx.grupo.mutes = ctx.grupo.mutes.filter((j) => !mesmoJid(j, alvo));
    salvar(true);
    await ctx.responder(`🔊 ${alvo ? mencao(alvo) : 'Ele'} desmutado.`, { mentions: alvo ? [alvo] : [] });
  },
  async advertir(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const alvo = alvoDaMensagem(ctx);
    if (!alvo || protegido(ctx, alvo)) { await ctx.responder('👁️ Não advirto mestre, mãe nem minha irmã.'); return; }
    await advertirPessoa(ctx, alvo, ctx.args.slice(1).join(' '));
  },
  async advertencias(ctx) {
    if (!await exigirGrupo(ctx)) return;
    const alvo = alvoDaMensagem(ctx) || ctx.remetente;
    await ctx.responder(`⚠️ ${mencao(alvo)} tem ${Math.max(ctx.grupo.advertencias[alvo] || 0, advertenciaCompartilhadaDe(numeroRealAlvo(ctx, alvo)))}/3 advertência(s).`, { mentions: [alvo] });
  },
  async limparadv(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const alvo = alvoDaMensagem(ctx);
    if (alvo) {
      delete ctx.grupo.advertencias[alvo];
      await definirAdvertenciaCompartilhada(ctx.sock, numeroRealAlvo(ctx, alvo), 0).catch(() => {});
    } else {
      ctx.grupo.advertencias = {};
      garantirSyncIrmaos().advertenciasCompartilhadas = {};
      CONFIG.advertenciasCompartilhadas = {};
      await enviarSinalIrma(ctx.sock, 'adv-clear', '').catch(() => {});
    }
    salvar(true);
    await ctx.responder('👁️ Advertências limpas.');
  },
  async blacklist(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const alvo = alvoDaMensagem(ctx);
    if (!alvo) {
      await ctx.responder(ctx.grupo.blacklist.length
        ? `🚫 *Lista negra*\n${ctx.grupo.blacklist.map((j, i) => `${i + 1}. ${mencao(j)}`).join('\n')}`
        : '👁️ Lista negra vazia.', { mentions: ctx.grupo.blacklist });
      return;
    }
    if (protegido(ctx, alvo)) { await ctx.responder('👁️ Não coloco mestre, mãe nem minha irmã na lista negra.'); return; }
    if (!ctx.grupo.blacklist.some((j) => mesmoJid(j, alvo))) ctx.grupo.blacklist.push(alvo);
    salvar(true);
    await sincronizarBlacklistLocal(ctx.sock, numeroRealAlvo(ctx, alvo), 'blacklist-add').catch(() => {});
    await ctx.responder(`🚫 ${mencao(alvo)} na lista negra. Se voltar, sai.`, { mentions: [alvo] });
  },
  async unblacklist(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const arg = String(ctx.args[0] || '').trim();
    if (!arg && !ctx.mencionados?.length && !ctx.citadaAutor) {
      await ctx.responder(ctx.grupo.blacklist.length
        ? `🚫 *Lista negra* — tire com ${prefixo()}unblacklist <posição ou número>\n${ctx.grupo.blacklist.map((j, i) => `${i + 1}. ${mencao(j)}`).join('\n')}`
        : '👁️ Lista negra vazia.', { mentions: ctx.grupo.blacklist });
      return;
    }
    let alvo = null;
    if (/^\d{1,3}$/.test(arg)) alvo = ctx.grupo.blacklist[Number(arg) - 1] || null;
    if (!alvo) {
      const candidato = alvoDaMensagem(ctx);
      alvo = ctx.grupo.blacklist.find((j) => mesmoJid(j, candidato)
        || numeroDeJid(j).endsWith(digitos(arg).slice(-8))) || candidato;
    }
    const antes = ctx.grupo.blacklist.length;
    ctx.grupo.blacklist = ctx.grupo.blacklist.filter((j) => !mesmoJid(j, alvo));
    salvar(true);
    if (ctx.grupo.blacklist.length < antes) {
      await sincronizarBlacklistLocal(ctx.sock, numeroRealAlvo(ctx, alvo), 'blacklist-remove').catch(() => {});
    }
    await ctx.responder(ctx.grupo.blacklist.length < antes
      ? `👁️ ${mencao(alvo)} saiu da lista negra.`
      : '👁️ Não achei essa pessoa na lista negra.', { mentions: alvo ? [alvo] : [] });
  },
  async todos(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const participantes = ctx.participantes || [];
    await ctx.responder(`${ctx.argTexto || '👁️ Todo mundo olhando pra cá.'}\n${participantes.map((j) => mencao(j)).join(' ')}`,
      { mentions: participantes });
  },
  async hidetag(ctx) {
    if (!await exigirAdmin(ctx)) return;
    await ctx.responder(ctx.argTexto || '👁️ Atenção.', { mentions: ctx.participantes || [] });
  },
  async fechargp(ctx) {
    if (!await exigirAdmin(ctx)) return;
    try {
      await ctx.sock.groupSettingUpdate(ctx.chatId, 'announcement');
      await ctx.responder('🔴 Grupo fechado. Só admin fala. Eu continuo de olho.');
    } catch { await ctx.responder('👁️ Não consegui fechar. Preciso ser admin.'); }
  },
  async soadmadicionar(ctx) {
    if (!await exigirAdmin(ctx)) return;
    try {
      await ctx.sock.groupMemberAddMode(ctx.chatId, 'admin_add');
      await ctx.responder('👁️ Pronto. Agora só admin adiciona pessoas.');
    } catch { await ctx.responder('👁️ Não consegui. Preciso ser admin.'); }
  },
  async abrirgp(ctx) {
    if (!await exigirAdmin(ctx)) return;
    try {
      await ctx.sock.groupSettingUpdate(ctx.chatId, 'not_announcement');
      await ctx.responder('👁️ Grupo aberto. Comportem-se.');
    } catch { await ctx.responder('👁️ Não consegui abrir. Preciso ser admin.'); }
  },
  async 'tempo-pg'(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const sub = normalizarTexto(ctx.args[0] || '');
    if (sub === 'off' || sub === 'desligar') {
      ctx.grupo.fecharEm = null;
      ctx.grupo.abrirEm = null;
      salvar(true);
      await ctx.responder('👁️ Agendamento de fechar/abrir cancelado.');
      return;
    }
    const hora = String(ctx.args[1] || '').match(/^(\d{1,2}):(\d{2})$/);
    if (!['fechar', 'abrir'].includes(sub) || !hora) {
      await ctx.responder(`👁️ Use ${prefixo()}tempo-pg fechar 21:00, ${prefixo()}tempo-pg abrir 06:00 ou ${prefixo()}tempo-pg off.`);
      return;
    }
    const valor = `${String(Number(hora[1]) % 24).padStart(2, '0')}:${hora[2]}`;
    if (sub === 'fechar') ctx.grupo.fecharEm = valor;
    else ctx.grupo.abrirEm = valor;
    salvar(true);
    await ctx.responder(`👁️ Grupo vai ${sub} todo dia às ${valor} (Brasília).`);
  },
  async setnome(ctx) {
    if (!await exigirAdmin(ctx)) return;
    if (!ctx.argTexto) { await ctx.responder(`👁️ Use ${prefixo()}setnome <nome>`); return; }
    try {
      await ctx.sock.groupUpdateSubject(ctx.chatId, ctx.argTexto.slice(0, 100));
      ctx.grupo.nome = ctx.argTexto.slice(0, 100);
      salvar(true);
      await ctx.responder('👁️ Nome do grupo trocado.');
    } catch { await ctx.responder('👁️ Não consegui trocar. Preciso ser admin.'); }
  },
  async setdesc(ctx) {
    if (!await exigirAdmin(ctx)) return;
    try {
      await ctx.sock.groupUpdateDescription(ctx.chatId, ctx.argTexto.slice(0, 500));
      await ctx.responder('👁️ Descrição trocada.');
    } catch { await ctx.responder('👁️ Não consegui trocar. Preciso ser admin.'); }
  },
  async link(ctx) {
    // Link de convite só pra admin/mestre/mãe: membro comum pegando o
    // link vaza o grupo pra fora (antiroubo não cobre isso).
    if (!await exigirAdmin(ctx)) return;
    try {
      const codigo = await ctx.sock.groupInviteCode(ctx.chatId);
      await ctx.responder(`🔗 https://chat.whatsapp.com/${codigo}`);
    } catch { await ctx.responder('👁️ Não consegui pegar o link. Preciso ser admin.'); }
  },
  async revogarlink(ctx) {
    if (!await exigirAdmin(ctx)) return;
    try {
      await ctx.sock.groupRevokeInvite(ctx.chatId);
      await ctx.responder('👁️ Link revogado. O antigo morreu.');
    } catch { await ctx.responder('👁️ Não consegui revogar. Preciso ser admin.'); }
  },
  async membros(ctx) {
    if (!await exigirGrupo(ctx)) return;
    const participantes = ctx.participantes || [];
    await ctx.responder(`👁️ ${participantes.length} membro(s):\n${participantes.map(mencao).join(' ')}`,
      { mentions: participantes });
  },
  async adms(ctx) {
    if (!await exigirGrupo(ctx)) return;
    const admins = ctx.admins || [];
    await ctx.responder(admins.length
      ? `🛡️ Admins: ${admins.map(mencao).join(', ')}`
      : '👁️ Não achei admin aqui.', { mentions: admins });
  },
  async infogrupo(ctx) {
    if (!await exigirGrupo(ctx)) return;
    await ctx.responder([
      `🔴⚫ *${ctx.grupo.nome || 'Grupo'}*`,
      `Membros: ${(ctx.participantes || []).length} · Admins: ${(ctx.admins || []).length}`,
      `Vigilância: ${ctx.grupo.vigia ? 'ligada' : 'desligada'} · Ocorrências: ${ctx.grupo.ocorrencias.length}`,
      `Regras: ${ctx.grupo.regras.length} · Lista negra: ${ctx.grupo.blacklist.length}`,
      `Aluguel: ${textoStatusAluguel(ctx.grupo.aluguel, { obrigatorio: CONFIG.aluguelObrigatorio, prefixo: prefixo() })}`,
    ].join('\n'));
  },
  async delete(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const citada = mensagemCitada(ctx);
    if (!citada) { await ctx.responder('👁️ Responde a mensagem que quer apagar.'); return; }
    const ok = await apagarMensagem(ctx, citada);
    if (!ok) await ctx.responder('👁️ Não consegui apagar. Preciso ser admin.');
  },
  async seradm(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    if (!await exigirGrupo(ctx)) return;
    try {
      await ctx.sock.groupParticipantsUpdate(ctx.chatId, [ctx.remetente], 'promote');
      await ctx.responder(`🛡️ Pronto, ${quemTexto(ctx)}. Admin de novo.`);
    } catch { await ctx.responder('👁️ Não consegui. Preciso ser admin do grupo.'); }
  },
  async sermembro(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    if (!await exigirGrupo(ctx)) return;
    try {
      await ctx.sock.groupParticipantsUpdate(ctx.chatId, [ctx.remetente], 'demote');
      await ctx.responder(`👁️ Pronto, ${quemTexto(ctx)}. Membro comum.`);
    } catch { await ctx.responder('👁️ Não consegui. Preciso ser admin do grupo.'); }
  },
  async welcome(ctx) {
    if (!await exigirAdmin(ctx)) return;
    await alternarToggle(ctx, 'welcome', 'Bem-vindo');
  },
  async despedida(ctx) {
    if (!await exigirAdmin(ctx)) return;
    await alternarToggle(ctx, 'despedida', 'Despedida');
  },
  async apresentar(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const arg = normalizarTexto(ctx.args[0] || '');
    if (arg === 'on') {
      ctx.grupo.welcome = true;
      ctx.grupo.welcomeTexto = '👁️ Bem-vindo, @user. Se apresenta: foto, nome, idade e cidade. Tô de olho.';
    } else if (arg === 'off') ctx.grupo.welcome = false;
    else { await ctx.responder(`👁️ Use ${prefixo()}apresentar on/off.`); return; }
    salvar(true);
    await ctx.responder(`👁️ Apresentação ${ctx.grupo.welcome ? 'ligada' : 'desligada'}.`);
  },

  // Proteções
  async protecao(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const nome = ctx.comando === 'xingamentos' ? 'antipalavrao' : ctx.comando;
    if (!PROTECOES.includes(nome)) { await ctx.responder('👁️ Proteção desconhecida.'); return; }
    const arg = normalizarTexto(ctx.args[0] || '');
    if (arg === 'on') ctx.grupo[nome] = true;
    else if (arg === 'off') ctx.grupo[nome] = false;
    else if (!arg) {
      await ctx.responder(`👁️ ${nome}: ${ctx.grupo[nome] ? 'ligada' : 'desligada'}. Use ${prefixo()}${nome} on/off.`);
      return;
    } else { await ctx.responder(`👁️ Use ${prefixo()}${nome} on ou off.`); return; }
    ctx.grupo.protecoes = PROTECOES.filter((p) => ctx.grupo[p]);
    salvar(true);
    await ctx.responder(`🛡️ ${nome} ${ctx.grupo[nome] ? 'ligada' : 'desligada'}.`);
  },
  async protecoes(ctx) {
    if (!await exigirGrupo(ctx)) return;
    const ativas = PROTECOES.filter((p) => ctx.grupo[p]);
    await ctx.responder(`🛡️ *Proteções*\nAtivas: ${ativas.length ? ativas.join(', ') : 'nenhuma'}\nTodas: ${PROTECOES.join(', ')}`);
  },
  async limite(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const valor = Number(ctx.args[0]);
    if (!Number.isFinite(valor) || valor < 0) {
      await ctx.responder(`👁️ Limite atual: ${ctx.grupo.limiteCaracteres || 'sem limite'}. Use ${prefixo()}limite <número> (0 desliga).`);
      return;
    }
    ctx.grupo.limiteCaracteres = Math.floor(valor);
    salvar(true);
    await ctx.responder(`👁️ Limite de caracteres: ${ctx.grupo.limiteCaracteres || 'desligado'}.`);
  },

  // Aluguel
  async aluguel(ctx) {
    if (!await exigirGrupo(ctx)) return;
    await ctx.responder(`🔴⚫ *Aluguel*\n${textoStatusAluguel(ctx.grupo.aluguel, { obrigatorio: CONFIG.aluguelObrigatorio, prefixo: prefixo() })}`);
  },
  async aluguelmodo(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    const arg = normalizarTexto(ctx.args[0] || '');
    if (arg === 'on') CONFIG.aluguelObrigatorio = true;
    else if (arg === 'off') CONFIG.aluguelObrigatorio = false;
    else { await ctx.responder(`👁️ Modo aluguel: ${CONFIG.aluguelObrigatorio ? 'ligado' : 'desligado'}.`); return; }
    salvar(true);
    await ctx.responder(`👁️ Modo aluguel ${CONFIG.aluguelObrigatorio ? 'ligado' : 'desligado'}.`);
  },
  async alugar(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    if (!await exigirGrupo(ctx)) return;
    const dias = Number(ctx.args[0]);
    if (!Number.isFinite(dias) || dias < 1 || dias > 365) { await ctx.responder(`👁️ Use ${prefixo()}alugar <1-365 dias>`); return; }
    ctx.grupo.aluguel = adicionarDiasAluguel(ctx.grupo.aluguel, dias);
    salvar(true);
    await ctx.responder(`👁️ Aluguel registrado. ${textoStatusAluguel(ctx.grupo.aluguel, { obrigatorio: CONFIG.aluguelObrigatorio, prefixo: prefixo() })}`);
  },
  async renovar(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    if (!await exigirGrupo(ctx)) return;
    const dias = Number(ctx.args[0]);
    if (!Number.isFinite(dias) || dias < 1 || dias > 365) { await ctx.responder(`👁️ Use ${prefixo()}renovar <dias>`); return; }
    ctx.grupo.aluguel = adicionarDiasAluguel(ctx.grupo.aluguel, dias);
    salvar(true);
    await ctx.responder(`👁️ Renovado. ${textoStatusAluguel(ctx.grupo.aluguel, { obrigatorio: CONFIG.aluguelObrigatorio, prefixo: prefixo() })}`);
  },
  async cancelaraluguel(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    if (!await exigirGrupo(ctx)) return;
    ctx.grupo.aluguel = null;
    salvar(true);
    await ctx.responder('👁️ Aluguel cancelado.');
  },
  async grupolivre(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    if (!await exigirGrupo(ctx)) return;
    ctx.grupo.aluguel = { vitalicio: true, venceEm: null };
    salvar(true);
    await ctx.responder('👁️ Grupo livre pra sempre. Sem aluguel.');
  },
  async listaaluguel(ctx) {
    if (!await exigirDonoSub(ctx)) return;
    await ctx.responder(textoListaAlugueis(listarAlugueis(CONFIG.grupos)));
  },

  // Utilidades
  async calculadora(ctx) {
    const resultado = calcularExpressao(ctx.argTexto);
    await ctx.responder(resultado === null
      ? `👁️ Use ${prefixo()}calculadora 12³ ou 2+3*4`
      : `🧮 ${ctx.argTexto} = *${resultado}*`);
  },
  async traduzir(ctx) {
    const partes = ctx.argTexto.split(/\s+/);
    const idioma = partes[0] || '';
    const texto = partes.slice(1).join(' ');
    if (!idioma || !texto) { await ctx.responder(`👁️ Use ${prefixo()}traduzir inglês bom dia`); return; }
    const resultado = await traduzirTexto(texto, idioma).catch(() => null);
    await ctx.responder(resultado ? `🌐 ${resultado}` : '👁️ Não consegui traduzir agora.');
  },
  async clima(ctx) {
    if (!ctx.argTexto) { await ctx.responder(`👁️ Use ${prefixo()}clima <cidade>`); return; }
    const resultado = await climaCidade(ctx.argTexto).catch(() => null);
    await ctx.responder(resultado || '👁️ Não achei essa cidade.');
  },
  async cep(ctx) {
    const r = await buscarCep(ctx.argTexto).catch(() => null);
    await ctx.responder(r
      ? `📍 ${r.cep}: ${r.logradouro}${r.bairro ? `, ${r.bairro}` : ''} — ${r.cidade}/${r.uf}`
      : `👁️ Use ${prefixo()}cep 01310100`);
  },
  async ddd(ctx) {
    const r = await buscarDdd(ctx.argTexto).catch(() => null);
    await ctx.responder(r
      ? `📞 DDD ${r.ddd} (${r.estado}): ${r.cidades.slice(0, 30).join(', ')}`
      : `👁️ Use ${prefixo()}ddd 31`);
  },
  async hora(ctx) {
    await ctx.responder(`🕐 ${new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' })} (Brasília)`);
  },
  async data(ctx) {
    await ctx.responder(`📅 ${new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}`);
  },
  async cotacao(ctx) {
    const r = await cotacaoMoeda(ctx.argTexto || 'USD').catch(() => null);
    await ctx.responder(r
      ? `💱 ${r.nome} (${r.codigo}): compra R$ ${Number(r.compra).toFixed(2)} · venda R$ ${Number(r.venda).toFixed(2)}`
      : '👁️ Não consegui cotar agora. Tenta USD, EUR, BTC.');
  },
  async wiki(ctx) {
    if (!ctx.argTexto) { await ctx.responder(`👁️ Use ${prefixo()}wiki <assunto>`); return; }
    const r = await buscarWikipedia(ctx.argTexto).catch(() => null);
    await ctx.responder(r ? `📚 *${r.titulo}*\n${r.resumo}\n${r.url}` : '👁️ Não achei nada disso.');
  },
  async anime(ctx) {
    if (!ctx.argTexto) { await ctx.responder(`👁️ Use ${prefixo()}anime <nome>`); return; }
    const r = await buscarAnime(ctx.argTexto).catch(() => null);
    if (!r) { await ctx.responder('👁️ Não achei esse anime.'); return; }
    const texto = `🎌 *${r.titulo}*${r.ano ? ` (${r.ano})` : ''}${r.nota ? ` · nota ${r.nota}` : ''}${r.episodios ? ` · ${r.episodios} eps` : ''}\n${r.sinopse || ''}`;
    const imagem = r.imagem;
    if (imagem) await enviarMensagem(ctx, { image: { url: imagem }, caption: texto }, { quoted: ctx.msg });
    else await ctx.responder(texto);
  },
  async futebol(ctx) {
    if (!ctx.argTexto) { await ctx.responder(`👁️ Use ${prefixo()}futebol <time>`); return; }
    const r = await buscarFutebol(ctx.argTexto).catch(() => null);
    await ctx.responder(r
      ? `⚽ *${r.nome}*${r.liga ? ` — ${r.liga}` : ''}${r.estadio ? `\nEstádio: ${r.estadio}` : ''}${r.proximo ? `\nPróximo: ${r.proximo}` : ''}`
      : '👁️ Não achei esse time.');
  },
  async conselhobiblico(ctx) {
    await ctx.responder(`📖 ${VERSICULOS[Math.floor(Math.random() * VERSICULOS.length)]}`);
  },
  async frase(ctx) { await ctx.responder(`👁️ ${FRASES[Math.floor(Math.random() * FRASES.length)]}`); },
  async piada(ctx) { await ctx.responder(`😏 ${PIADAS[Math.floor(Math.random() * PIADAS.length)]}`); },
  async curiosidade(ctx) { await ctx.responder(`👁️ ${CURIOSIDADES[Math.floor(Math.random() * CURIOSIDADES.length)]}`); },
  async sorteio(ctx) {
    const participantes = ctx.participantes?.length ? ctx.participantes : [ctx.remetente];
    const ganhador = participantes[Math.floor(Math.random() * participantes.length)];
    await ctx.responder(`🎲 Sorteado: ${mencao(ganhador)}`, { mentions: [ganhador] });
  },
  async escolher(ctx) {
    const opcoes = ctx.argTexto.split(/\s+ou\s+|,/i).map((s) => s.trim()).filter(Boolean);
    if (opcoes.length < 2) { await ctx.responder(`👁️ Use ${prefixo()}escolher pizza ou lanche`); return; }
    await ctx.responder(`👁️ Escolho: *${opcoes[Math.floor(Math.random() * opcoes.length)]}*`);
  },
  async dado(ctx) { await ctx.responder(`🎲 Caiu *${Math.floor(Math.random() * 6) + 1}*`); },
  async caraoucoroa(ctx) { await ctx.responder(`🪙 ${Math.random() < 0.5 ? 'Cara' : 'Coroa'}`); },
  async chance(ctx) {
    if (!ctx.argTexto) { await ctx.responder(`👁️ Use ${prefixo()}chance <pergunta>`); return; }
    const pct = Math.floor(Math.random() * 101);
    const frase = pct >= 80 ? 'Bem provável.' : pct >= 50 ? 'Pode ser.' : pct >= 25 ? 'Difícil.' : 'Quase nada.';
    await ctx.responder(`👁️ ${pct}% — ${frase}`);
  },
  async bola(ctx) {
    const respostas = ['Os sinais dizem que sim.', 'Não conte com isso.', 'Pergunta de novo depois.', 'Muito provável.', 'Minha resposta é não.', 'Tudo indica que sim.'];
    await ctx.responder(`🔮 ${respostas[Math.floor(Math.random() * respostas.length)]}`);
  },
  async vidente(ctx) { await ctx.responder(`🔮 ${FRASES_VIDENTE[Math.floor(Math.random() * FRASES_VIDENTE.length)]}`); },
  async cantada(ctx) {
    const alvo = alvoDaMensagem(ctx);
    if (alvo && await recusarAlvoProtegido(ctx, alvo, '👁️ Cantada pro mestre ou pra mãe, não. Respeito.')) return;
    await ctx.responder(`${alvo ? `${mencao(alvo)}, ` : ''}${CANTADAS[Math.floor(Math.random() * CANTADAS.length)]}`,
      { mentions: alvo ? [alvo] : [] });
  },
  async eununca(ctx) { await ctx.responder(`🙊 Eu nunca ${EU_NUNCA[Math.floor(Math.random() * EU_NUNCA.length)]}`); },
  async morte(ctx) {
    const alvo = alvoDaMensagem(ctx) || ctx.remetente;
    if (await recusarAlvoProtegido(ctx, alvo, '👁️ Não falo de morte do mestre nem da mãe.')) return;
    const anos = Math.floor(Math.random() * 70) + 1;
    await ctx.responder(`💀 ${mencao(alvo)} tem mais ${anos} ano(s) de sorte. Aproveita.`, { mentions: [alvo] });
  },
  async detector(ctx) {
    if (!ctx.argTexto) { await ctx.responder(`👁️ Use ${prefixo()}detector <frase>`); return; }
    await ctx.responder(`👁️ Detector: *${Math.random() < 0.5 ? 'VERDADE' : 'MENTIRA'}*`);
  },
  async ausentar(ctx) {
    if (!await exigirGrupo(ctx)) return;
    ctx.grupo.ausentes[ctx.remetente] = { motivo: ctx.argTexto.slice(0, 100), desde: Date.now() };
    salvar(true);
    await ctx.responder(`👁️ Anotado. ${mencao(ctx.remetente)} ausente${ctx.argTexto ? `: ${ctx.argTexto}` : ''}.`, { mentions: [ctx.remetente] });
  },
  async voltar(ctx) {
    if (!await exigirGrupo(ctx)) return;
    delete ctx.grupo.ausentes[ctx.remetente];
    salvar(true);
    await ctx.responder(`👁️ Voltou, ${mencao(ctx.remetente)}. Senti sua falta. Mentira.`, { mentions: [ctx.remetente] });
  },
  async meuaniversario(ctx) {
    const m = ctx.argTexto.match(/^(\d{1,2})[/-](\d{1,2})$/);
    if (!m || Number(m[1]) > 31 || Number(m[2]) > 12) { await ctx.responder(`👁️ Use ${prefixo()}meuaniversario DD/MM`); return; }
    CONFIG.aniversarios[ctx.remetente] = `${String(m[1]).padStart(2, '0')}/${String(m[2]).padStart(2, '0')}`;
    salvar(true);
    await ctx.responder(`🎂 Aniversário registrado: ${CONFIG.aniversarios[ctx.remetente]}`);
  },
  async aniversarios(ctx) {
    const lista = Object.entries(CONFIG.aniversarios);
    await ctx.responder(lista.length
      ? `🎂 *Aniversários*\n${lista.map(([jid, data]) => `${mencao(jid)} — ${data}`).join('\n')}`
      : '👁️ Ninguém registrou aniversário.', { mentions: lista.map(([jid]) => jid) });
  },
  async excluiraniversario(ctx) {
    delete CONFIG.aniversarios[ctx.remetente];
    salvar(true);
    await ctx.responder('👁️ Aniversário apagado.');
  },
  async meuniver(ctx) {
    await ctx.responder(CONFIG.aniversarios[ctx.remetente]
      ? `🎂 Seu aniversário: ${CONFIG.aniversarios[ctx.remetente]}`
      : `👁️ Você não registrou. Use ${prefixo()}meuaniversario DD/MM`);
  },

  // Figurinhas
  async figurinha(ctx) {
    const citada = mensagemCitada(ctx);
    const fonte = citada || (['imagem', 'video'].includes(ctx.tipoMidia) ? ctx.msg : null);
    if (!fonte) { await ctx.responder(`👁️ Responde uma foto/vídeo com ${prefixo()}figurinha.`); return; }
    try {
      const buffer = await baixarMidia(ctx.sock, fonte);
      const tipo = tipoMidia(fonte) === 'video' ? 'video' : 'imagem';
      const sticker = await converterParaFigurinha(buffer, tipo === 'video' ? 'video/mp4' : 'image/jpeg');
      await enviarMensagem(ctx, { sticker }, { quoted: ctx.msg });
    } catch { await ctx.responder('👁️ Não consegui fazer a figurinha.'); }
  },
  async fig(ctx) {
    const tema = normalizarTexto(ctx.args[0] || '').replace(/[^a-z0-9_-]/g, '');
    if (!tema) { await ctx.responder(`👁️ Use ${prefixo()}fig <tema>`); return; }
    const pasta = path.join(__dirname, 'stickers', tema);
    const arquivos = fs.existsSync(pasta) ? fs.readdirSync(pasta).filter((f) => f.endsWith('.webp')) : [];
    if (!arquivos.length) { await ctx.responder(`👁️ Nenhuma figurinha salva no tema ${tema}.`); return; }
    const arquivo = arquivos[Math.floor(Math.random() * arquivos.length)];
    await enviarMensagem(ctx, { sticker: fs.readFileSync(path.join(pasta, arquivo)) }, { quoted: ctx.msg });
  },
  async take(ctx) {
    const citada = mensagemCitada(ctx);
    if (!citada || tipoMidia(citada) !== 'figurinha') { await ctx.responder('👁️ Responde uma figurinha pra renomear.'); return; }
    try {
      const buffer = await baixarMidia(ctx.sock, citada);
      await enviarMensagem(ctx, { sticker: buffer }, { quoted: ctx.msg });
      await ctx.responder(`👁️ Figurinha de ${ctx.argTexto || 'Haru-Bot'}.`);
    } catch { await ctx.responder('👁️ Não consegui pegar a figurinha.'); }
  },
  async togif(ctx) {
    const citada = mensagemCitada(ctx);
    if (!citada || tipoMidia(citada) !== 'figurinha') { await ctx.responder('👁️ Responde uma figurinha animada.'); return; }
    try {
      const buffer = await baixarMidia(ctx.sock, citada);
      const gif = await figurinhaParaGif(buffer);
      await enviarMensagem(ctx, { video: gif, gifPlayback: true, caption: '👁️' }, { quoted: ctx.msg });
    } catch { await ctx.responder('👁️ Não consegui converter.'); }
  },
  async addsticker(ctx) {
    // Grava arquivo no disco do bot: só mestre/mãe ou admin do grupo,
    // senão qualquer membro enche o disco de figurinha.
    if (!ehDonoOuSub(ctx) && !ctx.ehAdminRemetente) {
      await ctx.responder('👁️ Salvar figurinha no meu acervo é só pro mestre, pra mãe ou admin.');
      return;
    }
    const tema = normalizarTexto(ctx.args[0] || '').replace(/[^a-z0-9_-]/g, '');
    const citada = mensagemCitada(ctx);
    if (!tema || !citada || tipoMidia(citada) !== 'figurinha') {
      await ctx.responder(`👁️ Responde uma figurinha com ${prefixo()}addsticker <tema>`); return;
    }
    try {
      const buffer = await baixarMidia(ctx.sock, citada);
      const pasta = path.join(__dirname, 'stickers', tema);
      fs.mkdirSync(pasta, { recursive: true });
      fs.writeFileSync(path.join(pasta, `${Date.now()}.webp`), buffer);
      await ctx.responder(`👁️ Salva no tema ${tema}.`);
    } catch { await ctx.responder('👁️ Não consegui salvar.'); }
  },
  async figs(ctx) {
    const raiz = path.join(__dirname, 'stickers');
    const temas = fs.existsSync(raiz) ? fs.readdirSync(raiz) : [];
    await ctx.responder(temas.length
      ? `👁️ Temas salvos: ${temas.map((t) => `${t} (${fs.readdirSync(path.join(raiz, t)).length})`).join(', ')}`
      : '👁️ Nenhum tema salvo ainda.');
  },
  async delfig(ctx) {
    if (!await exigirAdmin(ctx)) return;
    const tema = normalizarTexto(ctx.args[0] || '').replace(/[^a-z0-9_-]/g, '');
    const pasta = path.join(__dirname, 'stickers', tema);
    if (!tema || !fs.existsSync(pasta)) { await ctx.responder('👁️ Tema não encontrado.'); return; }
    fs.rmSync(pasta, { recursive: true, force: true });
    await ctx.responder(`👁️ Tema ${tema} apagado.`);
  },
  async figauto(ctx) {
    if (!await exigirAdmin(ctx)) return;
    await alternarToggle(ctx, 'autofigu', 'Figurinha automática');
  },
  async figtema(ctx) {
    const quantidade = Math.min(10, Math.max(1, Number(ctx.args[0]) || 1));
    const categoria = TEMAS_FIG[ctx.comando] || 'happy';
    let enviadas = 0;
    for (let i = 0; i < quantidade; i++) {
      try {
        const url = await buscarGifCategoria(categoria);
        if (!url) break;
        const resposta = await fetch(url);
        const buffer = Buffer.from(await resposta.arrayBuffer());
        const sticker = await converterParaFigurinha(buffer, 'image/gif');
        await enviarMensagem(ctx, { sticker }, { quoted: ctx.msg });
        enviadas += 1;
      } catch { break; }
    }
    if (!enviadas) await ctx.responder('👁️ Não achei figurinha desse tema agora.');
  },

  // Brincadeiras / jogos
  async ship(ctx) {
    const mencionados = ctx.mencionados || [];
    const a = mencionados[0] || ctx.remetente;
    const b = mencionados[1] || alvoDaMensagem(ctx) || ctx.remetente;
    if (a === b) { await ctx.responder(`👁️ Marca duas pessoas: ${prefixo()}ship @a @b`); return; }
    if (await recusarAlvoProtegido(ctx, a, '👁️ Ship com o mestre ou com a mãe, não.')) return;
    if (await recusarAlvoProtegido(ctx, b, '👁️ Ship com o mestre ou com a mãe, não.')) return;
    const pct = Math.floor(Math.random() * 101);
    await ctx.responder(`💘 ${mencao(a)} + ${mencao(b)} = *${pct}%*\n${fraseShip(pct)}`, { mentions: [a, b] });
  },
  async casamento(ctx) {
    const mencionados = (ctx.mencionados || []).filter((j) => !mesmoJid(j, ctx.botJid) && !mesmoJid(j, ctx.botLid));
    let alvo = mencionados[0] || null;
    if (!alvo && ctx.citadaAutor && !mesmoJid(ctx.citadaAutor, ctx.remetente)) alvo = ctx.citadaAutor;
    if (!alvo) {
      const numero = digitos(ctx.args?.[0] || '');
      if (numero.length >= 10) alvo = jidDeNumero(numero);
    }
    if (!alvo || mesmoJid(alvo, ctx.remetente)) {
      await ctx.responder(`👁️ Marca a pessoa ou responde a mensagem dela: ${prefixo()}casamento @pessoa`);
      return;
    }
    if (await recusarAlvoProtegido(ctx, alvo, '👁️ Casamento com o mestre ou com a mãe, não. Respeito.')) return;

    const nomeA = resolverNomeCertidao({
      jid: ctx.remetente,
      nomeFixo: nomeConhecidoPorPapel(ctx.remetente, ctx.papel, ctx),
      candidatos: [ctx.nomeRemetente],
      participantes: ctx.participantesDetalhes,
      recentes: ctx.nomesRecentes,
    });
    const nomeB = resolverNomeCertidao({
      jid: alvo,
      nomeFixo: nomeConhecidoPorPapel(alvo, null, ctx),
      candidatos: [],
      participantes: ctx.participantesDetalhes,
      recentes: ctx.nomesRecentes,
    });
    const [fotoA, fotoB] = await Promise.all([
      obterFotoPerfil(ctx, ctx.remetente),
      obterFotoPerfil(ctx, alvo),
    ]);
    try {
      const imagem = await renderizarCertidaoCasamento({ nomeA, nomeB, fotoA, fotoB });
      await enviarMensagem(ctx, {
        image: imagem,
        caption: `🔴⚫💍 *CASAMENTO VIRTUAL*\n${mencao(ctx.remetente)} + ${mencao(alvo)}\nCertidão assinada pelo Haru-Bot. Tô de olho nessa união. 👁️`,
        mentions: [ctx.remetente, alvo],
      }, { quoted: ctx.msg });
    } catch {
      await ctx.responder('👁️ Não consegui gerar a certidão agora. Tenta de novo daqui a pouco.');
    }
  },
  async forca(ctx) {
    const chave = ctx.chatId;
    if (normalizarTexto(ctx.args[0] || '') === 'haru') {
      const palavra = PALAVRAS_FORCA[Math.floor(Math.random() * PALAVRAS_FORCA.length)];
      jogosForca.set(chave, { contraHaru: true, jogo: criarForca(palavra, ctx.remetente, ctx.papel) });
      await ctx.responder(`👁️ Forca contra mim, ${quemTexto(ctx)}. Adivinha meu segredo.\n\n${textoForcaHaru(jogosForca.get(chave).jogo)}\n_Manda uma letra._`);
      return;
    }
    if (normalizarTexto(ctx.args[0] || '') === 'sants') {
      await ctx.responder('👁️ Forca com minha irmã é pelo desafiarirma, com permissão do mestre/mãe.');
      return;
    }
    const palavra = PALAVRAS_FORCA[Math.floor(Math.random() * PALAVRAS_FORCA.length)];
    jogosForca.set(chave, { contraHaru: false, jogo: criarForca(palavra, ctx.remetente, ctx.papel) });
    await ctx.responder(`🎯 *Forca do grupo*\n${textoForcaHaru(jogosForca.get(chave).jogo)}\n_Quem quiser chuta com ${prefixo()}chute <letra> ou só a letra._`);
  },
  async chute(ctx) {
    const estado = jogosForca.get(ctx.chatId);
    if (!estado) { await ctx.responder(`👁️ Nenhuma forca rolando. Começa com ${prefixo()}forca`); return; }
    if (estado.contraHaru && estado.jogo.jogador !== ctx.remetente) {
      await ctx.responder('👁️ Essa forca é contra mim e de outra pessoa. Não mete o bedelho.'); return;
    }
    const resultado = chuteForcaContraHaru(estado.jogo, ctx.args[0] || '', ctx.papel, ctx.remetente);
    if (resultado.fim) {
      jogosForca.delete(ctx.chatId);
      if (resultado.resultado === 'jogador') estatistica('forca', ctx.remetente);
    }
    await ctx.responder(resultado.texto);
  },
  async velha(ctx) {
    const alvoTexto = normalizarTexto(ctx.args[0] || '');
    if (alvoTexto === 'sants') {
      await ctx.responder('👁️ Velha com minha irmã é pelo desafiarirma, com permissão do mestre/mãe.');
      return;
    }
    if (alvoTexto === 'haru' || alvoTexto === 'bot' || alvoTexto === 'voce' || !alvoTexto) {
      jogosVelha.set(ctx.chatId, criarVelha(ctx.remetente, ctx.papel));
      await ctx.responder(`🔴⚫ *JOGO DA VELHA contra o Haru*\nVocê é ❌, eu sou ⭕.\n\n${tabuleiroVelha(Array(9).fill(null))}\n_Manda um número de 1 a 9, ${quemTexto(ctx)}._`);
      return;
    }
    const alvo = alvoDaMensagem(ctx);
    if (!alvo) { await ctx.responder(`👁️ Use ${prefixo()}velha haru ou ${prefixo()}velha @pessoa`); return; }
    jogosVelha.set(ctx.chatId, { casas: Array(9).fill(null), jogador: ctx.remetente, oponente: alvo, vez: ctx.remetente, papel: ctx.papel });
    await ctx.responder(`🔴⚫ *JOGO DA VELHA*\n${mencao(ctx.remetente)} ❌ x ${mencao(alvo)} ⭕\n\n${tabuleiroVelha(Array(9).fill(null))}\n_${mencao(ctx.remetente)} começa: manda 1-9._`,
      { mentions: [ctx.remetente, alvo] });
  },
  async jogada(ctx) {
    await ctx.responder(`👁️ Na velha é só mandar o número de 1 a 9. Começa com ${prefixo()}velha haru`);
  },
  async resetvelha(ctx) {
    jogosVelha.delete(ctx.chatId);
    await ctx.responder('👁️ Velha resetada.');
  },
  async jokenpo(ctx) {
    const alvoTexto = normalizarTexto(ctx.args[0] || '');
    if (alvoTexto === 'haru' || alvoTexto === 'bot' || alvoTexto === 'voce') {
      jogosJokenpo.set(ctx.chatId, criarJokenpo(ctx.remetente, ctx.papel));
      await ctx.responder(`👁️ Jokenpô contra mim, ${quemTexto(ctx)}. Até 3 vitórias.\n_Manda pedra, papel ou tesoura._`);
      return;
    }
    if (alvoTexto === 'sants') {
      await ctx.responder('👁️ Jokenpô com minha irmã é pelo desafiarirma, com permissão do mestre/mãe.');
      return;
    }
    const jogada = ['pedra', 'papel', 'tesoura'].includes(alvoTexto) ? alvoTexto : null;
    const partida = jogosJokenpo.get(ctx.chatId);
    if (jogada && partida && partida.jogador === ctx.remetente) {
      const resultado = rodadaJokenpoContraHaru(partida, jogada);
      if (resultado.fim) {
        jogosJokenpo.delete(ctx.chatId);
        if (resultado.resultado === 'jogador') estatistica('jokenpo', ctx.remetente);
        else estatistica('jokenpoHaru', ctx.remetente);
      }
      await ctx.responder(resultado.texto);
      return;
    }
    if (jogada) {
      const opcoes = ['pedra', 'papel', 'tesoura'];
      const minha = opcoes[Math.floor(Math.random() * 3)];
      const r = resultadoJokenpo(jogada, minha);
      await ctx.responder(`👁️ Você ${EMOJI_JKP[jogada]} ${jogada} | Haru ${EMOJI_JKP[minha]} ${minha} — ${r === 'empate' ? 'empate' : r === 'a' ? 'você ganhou' : 'eu ganhei'}.`);
      return;
    }
    await ctx.responder(`👁️ Use ${prefixo()}jokenpo haru ou ${prefixo()}jokenpo pedra`);
  },
  async adivinhar(ctx) {
    const alvoTexto = normalizarTexto(ctx.args[0] || '');
    if (alvoTexto === 'sants') {
      await ctx.responder('👁️ Adivinhar com minha irmã é pelo desafiarirma, com permissão do mestre/mãe.');
      return;
    }
    jogosNumero.set(ctx.chatId, criarAdivinhar(ctx.remetente, ctx.papel));
    await ctx.responder(`👁️ Pensei num número de 1 a 100, ${quemTexto(ctx)}. Tem 7 tentativas.\n_Manda o número._`);
  },
  async anagrama(ctx) {
    const palavra = PALAVRAS_ANAGRAMA[Math.floor(Math.random() * PALAVRAS_ANAGRAMA.length)];
    jogosAnagrama.set(ctx.chatId, { palavra: normalizarTexto(palavra), inicio: Date.now() });
    await ctx.responder(`🔀 *Anagrama*: ${embaralhar(palavra).toUpperCase()}\n_Quem descobrir manda a palavra._`);
  },
  async cacapalavras(ctx) {
    const palavra = PALAVRAS_ANAGRAMA[Math.floor(Math.random() * PALAVRAS_ANAGRAMA.length)].toUpperCase();
    const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const linhas = [];
    const linhaAlvo = Math.floor(Math.random() * 8);
    const coluna = Math.floor(Math.random() * Math.max(1, 9 - palavra.length));
    for (let i = 0; i < 8; i++) {
      let linha = '';
      for (let j = 0; j < 8; j++) {
        linha += i === linhaAlvo && j >= coluna && j < coluna + palavra.length
          ? palavra[j - coluna]
          : letras[Math.floor(Math.random() * letras.length)];
      }
      linhas.push(linha.split('').join(' '));
    }
    jogosCaca.set(ctx.chatId, { palavra: normalizarTexto(palavra), inicio: Date.now() });
    await ctx.responder(`🔎 *Caça-palavras* — ache a palavra escondida:\n\`\`\`\n${linhas.join('\n')}\n\`\`\`\n_Manda a palavra quando achar._`);
  },
  async memoria(ctx) {
    const emojis = ['🔴', '⚫', '👁️', '🌙', '🔥', '💀', '🦇', '🕯️'];
    const sequencia = Array.from({ length: 5 }, () => emojis[Math.floor(Math.random() * emojis.length)]);
    jogosMemoria.set(ctx.chatId, { sequencia, jogador: ctx.remetente, expira: Date.now() + 60000 });
    await ctx.responder(`🧠 *Memória*: ${sequencia.join(' ')}\n_Repete a sequência separada por espaço._`);
  },
  async quiz(ctx) {
    const pergunta = PERGUNTAS_QUIZ[Math.floor(Math.random() * PERGUNTAS_QUIZ.length)];
    jogosQuiz.set(ctx.chatId, { ...pergunta, jogador: ctx.remetente });
    await ctx.responder(`❓ *Quiz*\n${pergunta.pergunta}\n${pergunta.opcoes.map((o, i) => `${i + 1}. ${o}`).join('\n')}\n_Responde o número._`);
  },
  async rankativo(ctx) {
    const entradas = Object.entries(ctx.grupo?.atividade || {}).sort((a, b) => b[1] - a[1]);
    await ctx.responder(textoRank('Mais ativos', entradas), { mentions: entradas.slice(0, 10).map(([j]) => j) });
  },
  async rankinativo(ctx) {
    const atividade = ctx.grupo?.atividade || {};
    const entradas = (ctx.participantes || []).map((j) => [j, atividade[j] || 0]).sort((a, b) => a[1] - b[1]);
    await ctx.responder(textoRank('Menos ativos', entradas), { mentions: entradas.slice(0, 10).map(([j]) => j) });
  },
  async rankjkp(ctx) {
    const entradas = Object.entries(CONFIG.estatisticas.jokenpo || {}).sort((a, b) => b[1] - a[1]);
    await ctx.responder(textoRank('Vitórias no jokenpô contra o Haru', entradas), { mentions: entradas.slice(0, 10).map(([j]) => j) });
  },
  async rankforca(ctx) {
    const entradas = Object.entries(CONFIG.estatisticas.forca || {}).sort((a, b) => b[1] - a[1]);
    await ctx.responder(textoRank('Vitórias na forca', entradas), { mentions: entradas.slice(0, 10).map(([j]) => j) });
  },
  async rankvelha(ctx) {
    const entradas = Object.entries(CONFIG.estatisticas.velha || {}).sort((a, b) => b[1] - a[1]);
    await ctx.responder(textoRank('Vitórias na velha', entradas), { mentions: entradas.slice(0, 10).map(([j]) => j) });
  },
  async verdade(ctx) { await ctx.responder(`👁️ Verdade: ${VERDADES[Math.floor(Math.random() * VERDADES.length)]}`); },
  async desafio(ctx) { await ctx.responder(`👁️ Desafio: ${DESAFIOS[Math.floor(Math.random() * DESAFIOS.length)]}`); },
  async adedonha(ctx) {
    const letras = 'ABCDEFGHIJKLMNOPRSTUV';
    const letra = letras[Math.floor(Math.random() * letras.length)];
    jogosAdedonha.set(ctx.chatId, { letra, jogador: ctx.remetente, respostas: {} });
    await ctx.responder(`🔤 *Adedonha* — letra *${letra}*\nManda: nome, animal, fruta, objeto (separado por vírgula).`);
  },
  async stop(ctx) {
    const jogo = jogosAdedonha.get(ctx.chatId);
    if (!jogo) { await ctx.responder(`👁️ Nenhuma adedonha rolando. Começa com ${prefixo()}adedonha`); return; }
    jogosAdedonha.delete(ctx.chatId);
    await ctx.responder('🛑 STOP! Adedonha encerrada.');
  },
  async roleta(ctx) {
    const alvo = alvoDaMensagem(ctx) || ctx.remetente;
    if (await recusarAlvoProtegido(ctx, alvo, '👁️ Roleta com o mestre ou com a mãe, nem pensar.')) return;
    const morreu = Math.random() < 1 / 6;
    await ctx.responder(morreu
      ? `💀 BANG! ${mencao(alvo)} perdeu na roleta.`
      : `👁️ Clique. ${mencao(alvo)} sobreviveu... dessa vez.`, { mentions: [alvo] });
  },
  async numero(ctx) {
    const max = Math.min(1000000, Math.max(2, Number(ctx.args[0]) || 100));
    await ctx.responder(`🎲 Número sorteado: *${Math.floor(Math.random() * max) + 1}* (1-${max})`);
  },
  async sorte(ctx) {
    const pct = Math.floor(Math.random() * 101);
    await ctx.responder(`🍀 Sua sorte hoje, ${quemTexto(ctx)}: *${pct}%*`);
  },
};

// ---------------------------------------------------------------------------
// Medidores, ações e rankings
// ---------------------------------------------------------------------------
async function executarMedidor(ctx, nome) {
  const alvo = alvoDaMensagem(ctx) || ctx.remetente;
  if (await recusarAlvoProtegido(ctx, alvo, '👁️ Não meço o mestre nem a mãe. Respeito.')) return;
  if (papelDoAlvo(ctx, alvo) === 'irma' && !podeConversarIrma(CONFIG)) {
    await ctx.responder('👁️ Não meço minha irmã sem permissão do mestre/mãe.');
    return;
  }
  const pct = Math.floor(Math.random() * 101);
  const rotulo = typeof MEDIDORES[nome] === 'string' ? MEDIDORES[nome] : nome;
  ultimoMedidor.set(ctx.chatId, { alvo, nome, rotulo, pct, quando: Date.now() });
  await ctx.responder(`📊 *${rotulo}* de ${mencao(alvo)}: *${pct}%*`, { mentions: [alvo] });
}
async function executarAcao(ctx, nome) {
  const acao = ACOES[nome];
  const alvo = alvoDaMensagem(ctx);
  if (!alvo) { await ctx.responder(`👁️ Marca alguém: ${prefixo()}${nome} @pessoa`); return; }
  if (await recusarAlvoProtegido(ctx, alvo, '👁️ Isso com o mestre ou com a mãe, não. Respeito.')) return;
  if (papelDoAlvo(ctx, alvo) === 'irma' && !podeConversarIrma(CONFIG)) {
    await ctx.responder('👁️ Com minha irmã só se mestre/mãe liberar.');
    return;
  }
  const texto = `👁️ ${mencao(ctx.remetente)} ${typeof acao === 'string' ? acao : acao.texto} ${mencao(alvo)}`;
  const categoria = CATEGORIAS_GIF_ACAO[nome];
  if (categoria) {
    try {
      const url = await buscarGifCategoria(categoria);
      if (url) {
        await enviarMensagem(ctx, {
          video: { url }, gifPlayback: true, caption: texto, mentions: [ctx.remetente, alvo],
        }, { quoted: ctx.msg });
        return;
      }
    } catch {}
  }
  await ctx.responder(texto, { mentions: [ctx.remetente, alvo] });
}
async function executarRank(ctx, nome) {
  const rotulo = typeof RANKS[nome] === 'string' ? RANKS[nome] : nome;
  const participantes = (ctx.participantes?.length ? ctx.participantes : [ctx.remetente])
    .filter((jid) => !protegido(ctx, jid));
  const entradas = participantes
    .map((jid) => [jid, Math.floor(Math.random() * 101)])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  await ctx.responder(
    `🏆 *Top ${rotulo}*\n${entradas.map(([jid, pct], i) => `${i + 1}. ${mencao(jid)} — ${pct}%`).join('\n')}`,
    { mentions: entradas.map(([jid]) => jid) },
  );
}

// ---------------------------------------------------------------------------
// Proteções anti-* e vigilância
// ---------------------------------------------------------------------------
function detectarTrava(msg, texto) {
  const m = desembrulhar(msg.message);
  const invisiveis = (String(texto).match(/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g) || []).length;
  if (texto.length > 3000) return 'texto gigante (trava)';
  if (invisiveis > 100) return 'trava invisível';
  if ((texto.match(/\n/g) || []).length > 200) return 'texto com linhas demais (trava)';
  if ((texto.match(/@\d{5,}/g) || []).length > 20) return 'marcação em massa (trava)';
  if (m.groupStatusMentionMessage || m.statusMentionMessage) return 'marcação de status';
  const doc = m.documentMessage;
  if (doc && Number(doc.fileLength || 0) > 20 * 1024 * 1024) return 'documento gigante (trava)';
  const fig = m.stickerMessage;
  if (fig && Number(fig.fileLength || 0) > 1024 * 1024) return 'figurinha gigante (trava)';
  const loc = m.locationMessage || m.liveLocationMessage;
  if (loc && (!Number.isFinite(Number(loc.degreesLatitude)) || Math.abs(Number(loc.degreesLatitude)) > 90)) return 'localização inválida (trava)';
  return null;
}

// Aviso no PV do dono/subdona (briga/spam pesado e irmã caída).
// Só números registrados (PN), com cooldown pra não virar spam.
const ultimoAvisoPv = new Map();
function destinatariosPv() {
  const lista = [
    ...(CONFIG.dono ? [{ jid: CONFIG.dono, papel: 'dono', tratamento: 'mestre' }] : []),
    ...(CONFIG.donoExtras || []).filter((j) => String(j).endsWith('@s.whatsapp.net')).map((jid) => ({ jid, papel: 'dono', tratamento: 'mestre' })),
    ...(CONFIG.subdonas || []).filter((j) => String(j).endsWith('@s.whatsapp.net')).map((jid) => ({ jid, papel: 'subdona', tratamento: 'mãe' })),
  ];
  return lista.filter((d, i) => lista.findIndex((x) => mesmoJid(x.jid, d.jid)) === i);
}
async function avisarPvDonoSub(sock, chave, texto, cooldownMs = 30 * 60000) {
  const agora = Date.now();
  if (agora - (ultimoAvisoPv.get(chave) || 0) < cooldownMs) return false;
  ultimoAvisoPv.set(chave, agora);
  let enviou = false;
  for (const d of destinatariosPv()) {
    try {
      await sock.sendMessage(d.jid, { text: filtrarSaida(texto.replaceAll('{tratamento}', d.tratamento), d.papel) });
      enviou = true;
    } catch {}
  }
  return enviou;
}
async function enviarRelatorioNoitePv(sock) {
  let enviou = 0;
  for (const d of destinatariosPv()) {
    try {
      await sock.sendMessage(d.jid, { text: filtrarSaida(montarRelatorioNoite(CONFIG.grupos, Date.now(), d.tratamento), d.papel) });
      enviou += 1;
    } catch {}
  }
  return enviou;
}
// Cobertura entre irmãos: ping interno no PV bot<->bot (não é conversa,
// não ativa comando). Sem pong no prazo, avisa dono/subdona no PV.
const coberturaIrma = { pendenteDesde: 0, ultimoPong: 0, alertado: false, timer: null, aguardandoPong: [] };
const TIMEOUT_CHECAGEM_IRMA_MS = 20000;
const ultimaChecagemIrmaPorChat = new Map();
// Cooldown do "marca o seu dono" por grupo (não marcar em spam).
const ultimaMarcaDono = new Map();
function registrarPongIrma() {
  coberturaIrma.ultimoPong = Date.now();
  coberturaIrma.pendenteDesde = 0;
  coberturaIrma.alertado = false;
  const aguardando = coberturaIrma.aguardandoPong.splice(0);
  for (const resolver of aguardando) resolver(true);
}
// Checagem REAL a pedido do dono/subdona: manda o ping interno agora e
// espera o pong. Nunca responde de cabeça nem finge que olhou.
async function checarIrmaOnline(sock, timeoutMs = TIMEOUT_CHECAGEM_IRMA_MS) {
  const destino = CONFIG.sants && String(CONFIG.sants).endsWith('@s.whatsapp.net') ? CONFIG.sants : null;
  if (!destino) return { estado: 'sem-registro' };
  if (!sock) return { estado: 'erro' };
  const inicio = Date.now();
  let resolverPong;
  const promessaPong = new Promise((r) => { resolverPong = r; });
  coberturaIrma.aguardandoPong.push(resolverPong);
  try {
    await sock.sendMessage(destino, { text: `[HARU-PING] ${inicio}` });
  } catch {
    coberturaIrma.aguardandoPong = coberturaIrma.aguardandoPong.filter((r) => r !== resolverPong);
    return { estado: 'erro' };
  }
  coberturaIrma.ultimoPing = inicio;
  coberturaIrma.pendenteDesde = inicio;
  const respondeu = await Promise.race([
    promessaPong,
    new Promise((r) => { const t = setTimeout(() => r(false), timeoutMs); if (t.unref) t.unref(); }),
  ]);
  coberturaIrma.aguardandoPong = coberturaIrma.aguardandoPong.filter((r) => r !== resolverPong);
  if (respondeu) return { estado: 'online', ms: Date.now() - inicio };
  return { estado: 'sem-resposta', segundos: Math.round(timeoutMs / 1000) };
}
export function pedidoIrmaOnline(textoOriginal) {
  const t = normalizarTexto(textoOriginal).replace(/@\d+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return false;
  const irma = /\b(sants|irma|fantasminha)\b/.test(t);
  const estado = /\b(online|acordada|viva|ligada|respondendo|responde|responder|ai|de pe|funcionando)\b/.test(t);
  const olhar = /\b(ver|ve|olha|olhar|checa|checar|confere|conferir|testa|testar)\b/.test(t);
  if (irma && (estado || olhar)) return true;
  if (olhar && estado) return true;
  return false;
}
async function responderChecagemIrma(ctx) {
  ultimaChecagemIrmaPorChat.set(ctx.chatId, Date.now());
  const trat = ctx.papel === 'dono' ? 'mestre' : 'mãe';
  await ctx.responder(`👁️ Checando a Sants de verdade agora, ${trat}. Mandei o sinal interno pra ela.`);
  const r = await checarIrmaOnline(ctx.sock);
  if (r.estado === 'online') await ctx.responder(`👁️ A Sants tá online, ${trat}. Respondeu meu sinal em ${Math.max(1, Math.round(r.ms / 1000))}s.`);
  else if (r.estado === 'sem-resposta') await ctx.responder(`👁️ A Sants não respondeu meu sinal em ${r.segundos}s, ${trat}. Pode estar caída ou sem rede.`);
  else if (r.estado === 'sem-registro') await ctx.responder(`👁️ Não tenho o número da Sants registrado, ${trat}. Registra com ${prefixo()}setsants <número>.`);
  else await ctx.responder(`👁️ Não consegui mandar o sinal pra Sants, ${trat}. Tenta de novo.`);
}
async function verificarCoberturaIrma(sock) {
  const destino = CONFIG.sants && String(CONFIG.sants).endsWith('@s.whatsapp.net') ? CONFIG.sants : null;
  if (!destino || !sock) return;
  const agora = Date.now();
  if (coberturaIrma.pendenteDesde && agora - coberturaIrma.pendenteDesde > 3 * 60000) {
    if (!coberturaIrma.alertado) {
      coberturaIrma.alertado = true;
      await avisarPvDonoSub(sock, 'sants-caida',
        '👁️ {tratamento}, a Sants não respondeu meu sinal interno. Ela pode estar caída. Dá uma olhada nela, por favor.',
        6 * 60 * 60000).catch(() => {});
    }
    coberturaIrma.pendenteDesde = 0;
    return;
  }
  if (!coberturaIrma.pendenteDesde && agora - (coberturaIrma.ultimoPing || 0) > 10 * 60000) {
    coberturaIrma.ultimoPing = agora;
    coberturaIrma.pendenteDesde = agora;
    try { await sock.sendMessage(destino, { text: `[HARU-PING] ${agora}` }); }
    catch { /* sem rede: o timeout acima avisa */ }
  }
}
function agendarCoberturaIrma(sock) {
  if (coberturaIrma.timer) clearInterval(coberturaIrma.timer);
  coberturaIrma.timer = setInterval(() => verificarCoberturaIrma(sock).catch(() => {}), 2 * 60000);
  if (coberturaIrma.timer.unref) coberturaIrma.timer.unref();
}

// ---------------------------------------------------------------------------
// Trabalho conjunto Haru<->Sants: lista negra e advertências
// compartilhadas por sinal interno no PV bot<->bot (mesmo padrão do
// ping de cobertura; não é conversa nem comando). Só número real (PN)
// sincroniza; dono/subdona/herdeiro/irmã nunca entram. Id + timestamp
// evitam duplicar o mesmo evento ou aplicar sinal velho por cima.
// ---------------------------------------------------------------------------
function garantirSyncIrmaos() {
  if (!Array.isArray(CONFIG.blacklistCompartilhada)) CONFIG.blacklistCompartilhada = [];
  if (!CONFIG.advertenciasCompartilhadas || typeof CONFIG.advertenciasCompartilhadas !== 'object') CONFIG.advertenciasCompartilhadas = {};
  if (!CONFIG.syncIrmaos || typeof CONFIG.syncIrmaos !== 'object') CONFIG.syncIrmaos = { blacklist: {}, adv: {}, ids: [] };
  if (!CONFIG.syncIrmaos.blacklist) CONFIG.syncIrmaos.blacklist = {};
  if (!CONFIG.syncIrmaos.adv) CONFIG.syncIrmaos.adv = {};
  if (!Array.isArray(CONFIG.syncIrmaos.ids)) CONFIG.syncIrmaos.ids = [];
  return CONFIG;
}
function numeroRealAlvo(ctx, alvo) {
  if (!alvo) return '';
  const part = ctx ? participanteDe(ctx, alvo) : null;
  const candidatos = [part?.phoneNumber, part?.id, alvo].filter(Boolean);
  const pn = candidatos.find((j) => String(j).endsWith('@s.whatsapp.net'));
  const numero = pn ? digitos(numeroDeJid(pn)) : '';
  return numero.length >= 8 && numero.length <= 15 ? numero : '';
}
function numeroProtegidoSync(numero) {
  if (!numero) return true;
  const jid = jidDeNumero(numero);
  return papelDe(CONFIG, jid) !== 'membro'
    || (CONFIG.herdeiros || []).some((j) => mesmoJid(j, jid));
}
function advertenciaCompartilhadaDe(numero) {
  garantirSyncIrmaos();
  return numero ? Number(CONFIG.advertenciasCompartilhadas[numero] || 0) : 0;
}
async function enviarSinalIrma(sock, tipo, numero, extra = '') {
  const destino = CONFIG.sants && String(CONFIG.sants).endsWith('@s.whatsapp.net') ? CONFIG.sants : null;
  if (!destino || !sock) return false;
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  try {
    await sock.sendMessage(destino, { text: `[HARU-SYNC] tipo=${tipo} numero=${numero || '-'} id=${id} ts=${Date.now()}${extra ? ` ${extra}` : ''}` });
    return true;
  } catch { return false; }
}
async function sincronizarBlacklistLocal(sock, numero, tipo) {
  garantirSyncIrmaos();
  if (!numero || numeroProtegidoSync(numero)) return false;
  if (tipo === 'blacklist-add' && !CONFIG.blacklistCompartilhada.includes(numero)) CONFIG.blacklistCompartilhada.push(numero);
  if (tipo === 'blacklist-remove') CONFIG.blacklistCompartilhada = CONFIG.blacklistCompartilhada.filter((n) => n !== numero);
  CONFIG.syncIrmaos.blacklist[numero] = Date.now();
  salvar(true);
  return enviarSinalIrma(sock, tipo, numero);
}
async function registrarAdvertenciaCompartilhada(sock, grupo, alvo, numero) {
  garantirSyncIrmaos();
  const pnJid = numero ? jidDeNumero(numero) : null;
  const seed = Math.max(grupo.advertencias[alvo] || 0, pnJid ? grupo.advertencias[pnJid] || 0 : 0,
    numero ? CONFIG.advertenciasCompartilhadas[numero] || 0 : 0);
  const total = seed + 1;
  grupo.advertencias[alvo] = total;
  if (numero && !numeroProtegidoSync(numero)) {
    // Na 3ª a contagem zera (regra atual); o sinal leva total=3 pra
    // irmã banir/blacklistar lá também, sem contar o evento 2x.
    if (total >= 3) delete CONFIG.advertenciasCompartilhadas[numero];
    else CONFIG.advertenciasCompartilhadas[numero] = total;
    CONFIG.syncIrmaos.adv[numero] = Date.now();
    salvar(true);
    await enviarSinalIrma(sock, 'adv', numero, `total=${total}`).catch(() => {});
  }
  return total;
}
async function definirAdvertenciaCompartilhada(sock, numero, total) {
  garantirSyncIrmaos();
  if (!numero || numeroProtegidoSync(numero)) return false;
  if (total > 0) CONFIG.advertenciasCompartilhadas[numero] = total;
  else delete CONFIG.advertenciasCompartilhadas[numero];
  CONFIG.syncIrmaos.adv[numero] = Date.now();
  salvar(true);
  return enviarSinalIrma(sock, 'adv', numero, `total=${total}`);
}
async function expulsarDeGruposConhecidos(sock, numero) {
  const pnJid = jidDeNumero(numero);
  for (const chatId of Object.keys(CONFIG.grupos || {})) {
    try {
      const meta = await sock.groupMetadata(chatId);
      const part = (meta.participants || []).find((pp) =>
        candidatosIdentidade(pp).some((j) => mesmoJid(j, pnJid)));
      if (!part || part.admin) continue; // admin/dono/subdona/irmã não sai por sync
      if (papelDe(CONFIG, part) !== 'membro') continue;
      await sock.groupParticipantsUpdate(chatId, [part.id], 'remove').catch(() => {});
    } catch {}
  }
}
function aplicarBlacklistCompartilhada(numero, adicionar) {
  garantirSyncIrmaos();
  const pnJid = jidDeNumero(numero);
  if (adicionar && !CONFIG.blacklistCompartilhada.includes(numero)) CONFIG.blacklistCompartilhada.push(numero);
  if (!adicionar) CONFIG.blacklistCompartilhada = CONFIG.blacklistCompartilhada.filter((n) => n !== numero);
  for (const chatId of Object.keys(CONFIG.grupos || {})) {
    const grupo = garantirGrupo(CONFIG, chatId);
    if (adicionar) {
      if (!grupo.blacklist.some((j) => mesmoJid(j, pnJid))) grupo.blacklist.push(pnJid);
    } else {
      grupo.blacklist = grupo.blacklist.filter((j) => digitos(numeroDeJid(j)) !== numero);
    }
  }
}
async function processarSinalIrma(sock, texto) {
  const m = String(texto || '').trim().match(/^\[SANTS-SYNC\]\s+tipo=([\w-]+)\s+numero=(\d{8,15}|-)\s+id=([\w-]+)\s+ts=(\d+)(?:\s+total=(\d+))?/);
  if (!m) return false;
  garantirSyncIrmaos();
  const [, tipo, numeroBruto, id, tsBruto, totalBruto] = m;
  const numero = numeroBruto === '-' ? '' : numeroBruto;
  const ts = Number(tsBruto) || 0;
  if (CONFIG.syncIrmaos.ids.includes(id)) return true; // mesmo evento, não duplica
  CONFIG.syncIrmaos.ids.push(id);
  if (CONFIG.syncIrmaos.ids.length > 200) CONFIG.syncIrmaos.ids = CONFIG.syncIrmaos.ids.slice(-200);
  if (numero && numeroProtegidoSync(numero)) { salvar(true); return true; }
  const categoria = tipo.startsWith('blacklist') ? 'blacklist' : 'adv';
  if (numero && ts && ts < (CONFIG.syncIrmaos[categoria][numero] || 0)) { salvar(true); return true; }
  if (numero) CONFIG.syncIrmaos[categoria][numero] = Math.max(ts, Date.now());
  if (tipo === 'blacklist-add' && numero) {
    aplicarBlacklistCompartilhada(numero, true);
    salvar(true);
    await expulsarDeGruposConhecidos(sock, numero).catch(() => {});
  } else if (tipo === 'blacklist-remove' && numero) {
    aplicarBlacklistCompartilhada(numero, false);
    salvar(true);
  } else if (tipo === 'adv' && numero) {
    const total = Number(totalBruto || 0);
    const pnJid = jidDeNumero(numero);
    if (total >= 3) {
      delete CONFIG.advertenciasCompartilhadas[numero];
      for (const chatId of Object.keys(CONFIG.grupos || {})) {
        const grupo = garantirGrupo(CONFIG, chatId);
        delete grupo.advertencias[pnJid];
      }
      aplicarBlacklistCompartilhada(numero, true);
      salvar(true);
      await expulsarDeGruposConhecidos(sock, numero).catch(() => {});
    } else {
      if (total > 0) CONFIG.advertenciasCompartilhadas[numero] = total;
      else delete CONFIG.advertenciasCompartilhadas[numero];
      for (const chatId of Object.keys(CONFIG.grupos || {})) {
        const grupo = garantirGrupo(CONFIG, chatId);
        if (total > 0) grupo.advertencias[pnJid] = total;
        else delete grupo.advertencias[pnJid];
      }
      salvar(true);
    }
  } else if (tipo === 'adv-clear') {
    CONFIG.advertenciasCompartilhadas = {};
    salvar(true);
  }
  return true;
}
// Um chama o outro: pedido que só a Sants faz (música/download/RPG/
// Gold — Haru não tem) chama a irmã no grupo marcando ela. Cooldown
// por grupo+pessoa e marcador anti-loop; irmã nunca dispara isso.
const ultimoChamaIrma = new Map();
const COMANDOS_DA_SANTS = new Set(['play', 'yt', 'youtube', 'musica', 'download', 'baixar', 'tiktok', 'instagram', 'rpg', 'gold', 'menugold', 'menurpg', 'dailygold', 'statusrpg', 'cacar', 'loja', 'inventario']);
// Comando com o prefixo da irmã (#statusrpg @Haru-bot, #menu, #anomalia...)
// é pra SANTS responder, mesmo marcando o Haru como alvo do comando:
// ele ignora em silêncio — não responde por ela, não chama ela, não vira
// conversa com a IA. Só deixa de ser "dela" se o prefixo principal dele
// for # também; aí só ignora o que é comando só dela e ele não tem.
export function ehComandoDaSants(texto) {
  const m = String(texto || '').trim().match(/^#\s*([\p{L}\p{N}_-]+)/u);
  if (!m) return false;
  if (prefixo() !== '#') return true;
  const nome = normalizarComando(m[1]);
  return COMANDOS_DA_SANTS.has(nome) && !comandoConhecido(nome);
}
function detectarPedidoSants(texto, comando) {
  if (comando && COMANDOS_DA_SANTS.has(comando) && !comandoConhecido(comando)) return true;
  const t = normalizarTexto(texto);
  return /\b(toca|tocar|coloca|bota|manda|baixa|baixar|download)\b.*\b(musica|som|video|youtube|yt|tiktok)\b/.test(t)
    || /\b(quero|manda|faz|jogar|joga)\b.*\b(rpg|gold)\b/.test(t);
}
async function chamarIrmaSePedidoDela(ctx, chamado) {
  if (!ctx.ehGrupo || ctx.papel === 'irma' || !chamado) return false;
  if (/\[HARU-CHAMA\]|\[SANTS-CHAMA\]/.test(ctx.texto || '')) return false;
  if (!detectarPedidoSants(ctx.texto, ctx.comando)) return false;
  const irmaJid = CONFIG.sants || CONFIG.santsLid;
  if (!irmaJid) return false;
  const chave = `${ctx.chatId}:${ctx.remetente}`;
  if (Date.now() - (ultimoChamaIrma.get(chave) || 0) < 2 * 60000) return false;
  ultimoChamaIrma.set(chave, Date.now());
  const trat = ctx.papel === 'dono' ? 'mestre' : ctx.papel === 'subdona' ? 'mãe' : mencao(ctx.remetente);
  const pedido = String(ctx.texto || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  await enviarMensagem(ctx, {
    text: `👁️ ${trat}, isso é com minha irmã ${mencao(irmaJid)}. Ei, irmãzinha, pediram aqui: "${pedido}" [HARU-CHAMA]`,
    mentions: [irmaJid, ctx.remetente].filter(Boolean),
  });
  return true;
}

async function avisarIrma(ctx, ocorrencia) {
  if (!ocorrencia?.numero) return false;
  if (!podeConversarIrma(CONFIG) || !(CONFIG.sants || CONFIG.santsLid)) return false;
  const agora = Date.now();
  ctx.grupo.ultimaNotificacaoIrma = agora;
  salvar(true);
  const alvoJid = jidDeNumero(ocorrencia.numero);
  await enviarMensagem(ctx, {
    text: `👁️ Ei, irmãzinha ${mencao(CONFIG.sants || CONFIG.santsLid)}, vi isso aqui: ${mencao(alvoJid)} (${ocorrencia.numero}) — ${ocorrencia.motivo}. Decide aí: ban, mute ou advertência.\n[HARU-ALERTA] numero=${ocorrencia.numero} motivo=${ocorrencia.motivo}`,
    mentions: [CONFIG.sants || CONFIG.santsLid, alvoJid].filter(Boolean),
  }, { interno: true });
  return true;
}
async function aplicarProtecoes(ctx) {
  const grupo = ctx.grupo;
  const p = grupo;
  const texto = ctx.texto || '';
  const limpo = texto.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, '');
  const isento = protegido(ctx, ctx.remetente) || ctx.ehAdminRemetente;
  let motivo = null;
  let advertencia = false;

  if (p.antitrava) motivo = detectarTrava(ctx.msg, texto);
  if (!motivo && p.antistatus && tipoMidia(ctx.msg) === 'status') motivo = 'marcação de status';
  if (!motivo && p.antilink && /(https?:\/\/|www\.|chat\.whatsapp\.com)/i.test(limpo)) motivo = 'link';
  if (!motivo && p.antilinkgp && /chat\.whatsapp\.com/i.test(limpo)) motivo = 'link de grupo';
  if (!motivo && p.antilink2 && /(\.com|\.net|\.org|\.br)\b/i.test(limpo)) motivo = 'link disfarçado';
  if (!motivo && p.antipay && /(meu pix|chave pix|pix\s*[:=]|\bpix\b.*\d{8,})/i.test(limpo)) motivo = 'pagamento/pix';
  if (!motivo && p.antifantasma && texto && !limpo.trim()) motivo = 'mensagem fantasma/invisível';
  if (!motivo && grupo.limiteCaracteres > 0 && texto.length > grupo.limiteCaracteres) motivo = 'limite de caracteres';
  const midia = tipoMidia(ctx.msg);
  const mapaMidia = {
    video: 'antivideo', imagem: 'antiimg', audio: 'antiaudio', documento: 'antidoc',
    contato: 'antictt', figurinha: 'antisticker', catalogo: 'anticatalogo', localizacao: 'antiloc',
  };
  if (!motivo && midia && mapaMidia[midia] && p[mapaMidia[midia]]) motivo = `mídia proibida (${midia})`;
  if (!motivo && p.antipalavrao && temPalavrao(texto)) { motivo = 'xingamento'; advertencia = true; }
  if (!motivo && p.antispam) {
    const chave = `${ctx.chatId}:${ctx.remetente}`;
    const agora = Date.now();
    const lista = (historicoSpam.get(chave) || []).filter((t) => agora - t < 5000);
    lista.push(agora);
    historicoSpam.set(chave, lista);
    if (lista.length >= 5) { motivo = 'spam (5 mensagens em 5s)'; advertencia = true; historicoSpam.set(chave, []); }
  }
  if (!motivo) return false;

  const ocorrencia = { numero: numeroRealRemetente(ctx), nome: ctx.nomeRemetente || '', motivo: `quebrou proteção: ${motivo}`, tipo: 'protecao' };
  registrarOcorrencia(grupo, ocorrencia);
  registrarAcontecimento(grupo, { tipo: 'protecao', texto: `${rotuloPessoa(ocorrencia)}: ${motivo}`, numero: ocorrencia.numero, nome: ocorrencia.nome });
  salvar();
  if (isento) return false;
  await apagarMensagem(ctx);
  if (advertencia) {
    await advertirPessoa(ctx, ctx.remetente, motivo);
  } else {
    const ok = await expulsar(ctx, ctx.remetente, motivo);
    await ctx.responder(ok
      ? `🚫 ${mencao(ctx.remetente)} expulso e na lista negra: ${motivo}. 👁️`
      : `👁️ ${mencao(ctx.remetente)} quebrou proteção (${motivo}), mas não consegui expulsar. Preciso ser admin.`,
    { mentions: [ctx.remetente] });
  }
  await avisarIrma(ctx, ocorrencia).catch(() => {});
  return true;
}
async function vigiarMensagem(ctx) {
  const grupo = ctx.grupo;
  if (!grupo.vigia || !ctx.texto) return;
  const recentes = recentesGrupo.get(ctx.chatId) || [];
  recentes.push({ autor: ctx.remetente, remetente: ctx.remetente, texto: ctx.texto, quando: Date.now() });
  while (recentes.length > 30) recentes.shift();
  recentesGrupo.set(ctx.chatId, recentes);

  if (grupo.mural.ativo && (temPalavrao(ctx.texto) || /kkk|vergonha|briga|treta/i.test(ctx.texto))) {
    grupo.mural.momentos.push({
      autor: ctx.remetente, texto: ctx.texto.slice(0, 200),
      tipo: temPalavrao(ctx.texto) ? 'xingamento' : 'momento', data: Date.now(),
    });
    if (grupo.mural.momentos.length > 100) grupo.mural.momentos.shift();
    salvar();
  }

  const agoraSpam = Date.now();
  const doAutor = recentes.filter((r) => r.autor === ctx.remetente && agoraSpam - r.quando < 5000);
  if (doAutor.length >= 5 && !protegido(ctx, ctx.remetente)) {
    const registroSpam = { tipo: 'spam', motivo: 'spam (5 mensagens em 5s)', numero: numeroRealRemetente(ctx), nome: ctx.nomeRemetente || '' };
    registrarOcorrencia(grupo, registroSpam);
    salvar(true);
    await avisarIrma(ctx, registroSpam).catch(() => {});
    await avisarPvDonoSub(ctx.sock, `spam:${ctx.chatId}`,
      `👁️ {tratamento}, spam pesado no grupo "${grupo.nome || 'sem nome'}": ${rotuloPessoa(registroSpam)} mandou 5 mensagens em 5 segundos. Já avisei a Sants.`).catch(() => {});
  }
  const ocorrencia = detectarOcorrencia(ctx.texto, {
    regras: grupo.regras,
    protecoes: PROTECOES.filter((nome) => grupo[nome]),
  });
  if (ocorrencia && !protegido(ctx, ctx.remetente)) {
    const registro = { ...ocorrencia, numero: numeroRealRemetente(ctx), nome: ctx.nomeRemetente || '' };
    registrarOcorrencia(grupo, registro);
    registrarAcontecimento(grupo, {
      tipo: ocorrencia.tipo, texto: `${rotuloPessoa(registro)}: ${ocorrencia.motivo}`,
      numero: registro.numero, nome: registro.nome,
    });
    salvar(true);
    await avisarIrma(ctx, registro).catch(() => {});
  }

  const briga = avaliarBriga(recentes);
  const decisao = decisaoIntervencaoBriga(grupo, briga);
  if (decisao === 'avisar') {
    grupo.ultimoAvisoBriga = Date.now();
    salvar(true);
    await ctx.responder('👁️ Ei. Para com essa briga. Tô registrando tudo e, se continuar, intervenho.');
  } else if (decisao === 'intervir') {
    grupo.ultimaIntervencaoBriga = Date.now();
    grupo.ultimoAvisoBriga = 0;
    salvar(true);
    let fechou = false;
    if (ctx.botAdmin) {
      try {
        await ctx.sock.groupSettingUpdate(ctx.chatId, 'announcement');
        fechou = true;
      } catch {}
    }
    await ctx.responder(fechou
      ? '🔴 Chega. Fechei o grupo pra separar a briga. Esfriem a cabeça.'
      : '🔴 Chega de briga. Não consegui fechar (preciso ser admin), mas tá tudo registrado.');
    await avisarPvDonoSub(ctx.sock, `briga:${ctx.chatId}`,
      `👁️ {tratamento}, briga pesada no grupo "${grupo.nome || 'sem nome'}". ${fechou ? 'Fechei o grupo pra separar.' : 'Não consegui fechar o grupo (preciso ser admin).'}`).catch(() => {});
    if (!fechou) {
      await avisarIrma(ctx, { numero: numeroRealRemetente(ctx), motivo: 'briga no grupo sem parar' }).catch(() => {});
    }
  }
}

// ---------------------------------------------------------------------------
// Conversa (texto e áudio) e jogadas soltas
// ---------------------------------------------------------------------------
async function conversar(ctx, texto, { audio = false, geracaoIrma } = {}) {
  if (ctx.papel === 'irma' && ehTchauConversa(texto)) {
    const tsIrma = timestampMensagemMs(ctx.msg);
    if (deveIgnorarMensagemIrma(conversaIrmaPorGrupo, ctx.chatId, tsIrma)) return false;
    encerrarConversaIrma(conversaIrmaPorGrupo, ctx.chatId, Date.now(), tsIrma || Date.now());
    await ctx.responder('Tchau.');
    return true;
  }
  // Fila atrasada da irmã: se deu tchau/encerrou enquanto esperava, cancela.
  if (ctx.papel === 'irma' && geracaoIrma !== undefined
    && !conversaIrmaAtiva(conversaIrmaPorGrupo, ctx.chatId, geracaoIrma)) return false;
  const medidor = ultimoMedidor.get(ctx.chatId);
  let contextoMedidor = '';
  if (medidor && Date.now() - medidor.quando < 10 * 60000 && /%|porcent|resultado|medidor/i.test(texto)) {
    contextoMedidor = ` Contexto: o último medidor foi ${medidor.rotulo} de ${mencao(medidor.alvo)} = ${medidor.pct}%. A porcentagem é da pessoa medida, nunca sua.`;
    ultimoMedidor.delete(ctx.chatId);
  }
  const conhecida = (ctx.papel === 'dono' || ctx.papel === 'subdona') && /^haru[.!? ]*$/i.test(texto.trim())
    ? (ctx.papel === 'subdona' ? 'Oi, mãe. Tô aqui.' : 'Oi, mestre. Tô aqui.')
    : respostaConhecida(texto, ctx.papel);
  const papelSaida = papelSaidaDe(ctx);
  const chaveHist = chaveHistoricoIA(ctx.chatId, ctx.remetentePn || ctx.remetente);
  const resposta = conhecida ? { texto: conhecida } : await responderComIA({
    texto: texto + contextoMedidor,
    papel: papelSaida,
    nome: nomeConhecidoPorPapel(ctx.remetente, ctx.papel, ctx) || ctx.nomeRemetente || '',
    humor: CONFIG.humor,
    ehGrupo: ctx.ehGrupo, prefixo: prefixo(),
    historico: CONFIG.historicoIA[chaveHist] || [],
  }).catch(() => null);
  let final = resposta?.texto || fraseSemIA(papelSaida, CONFIG.humor);
  if ((ctx.papel === 'dono' || ctx.papel === 'subdona') && /^haru[.!? ]*$/i.test(texto.trim())) final = ctx.papel === 'subdona' ? 'Oi, mãe. Tô aqui.' : 'Oi, mestre. Tô aqui.';
  final = filtrarSaida(final, papelSaida);
  // Tchau pode ter chegado durante a geração da IA: não envia atrasado.
  if (ctx.papel === 'irma' && geracaoIrma !== undefined
    && !conversaIrmaAtiva(conversaIrmaPorGrupo, ctx.chatId, geracaoIrma)) return false;
  CONFIG.historicoIA[chaveHist] = [
    ...(CONFIG.historicoIA[chaveHist] || []),
    { role: 'user', content: texto },
    { role: 'assistant', content: final },
  ].slice(-30);
  salvar();
  if (audio) await enviarAudio(ctx, final);
  else await ctx.responder(final);
  // Ele mesmo deu tchau: encerra e cancela qualquer outra resposta pendente.
  if (ctx.papel === 'irma' && ehTchauConversa(final)) {
    encerrarConversaIrma(conversaIrmaPorGrupo, ctx.chatId);
  }
  return true;
}
async function jogadaSolta(ctx) {
  const t = normalizarTexto(ctx.texto).trim();
  if (t === 'desistir') {
    const tinha = jogosVelha.delete(ctx.chatId) || jogosJokenpo.delete(ctx.chatId)
      || jogosForca.delete(ctx.chatId) || jogosNumero.delete(ctx.chatId);
    if (tinha) { await ctx.responder('👁️ Desistiu. Anotado.'); return true; }
    return false;
  }
  const velha = jogosVelha.get(ctx.chatId);
  if (velha && /^[1-9]$/.test(t)) {
    if (velha.oponente) {
      if (ctx.remetente !== velha.vez) return true;
      const pos = Number(t) - 1;
      if (velha.casas[pos]) { await ctx.responder('👁️ Casa ocupada.'); return true; }
      velha.casas[pos] = ctx.remetente === velha.jogador ? 'X' : 'O';
      const linhas = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
      const venceu = linhas.some((l) => l.every((i) => velha.casas[i] === velha.casas[pos]));
      const empate = velha.casas.every(Boolean);
      if (venceu || empate) {
        jogosVelha.delete(ctx.chatId);
        if (venceu) estatistica('velha', ctx.remetente);
        await ctx.responder(`🔴⚫ *JOGO DA VELHA*\n\n${tabuleiroVelha(velha.casas)}\n\n${venceu ? `🏆 ${mencao(ctx.remetente)} venceu!` : '🤝 Empate.'}`,
          { mentions: [ctx.remetente] });
      } else {
        velha.vez = velha.vez === velha.jogador ? velha.oponente : velha.jogador;
        await ctx.responder(`🔴⚫ *JOGO DA VELHA*\n\n${tabuleiroVelha(velha.casas)}\n\nVez de ${mencao(velha.vez)}.`,
          { mentions: [velha.vez] });
      }
      return true;
    }
    if (velha.jogador !== ctx.remetente) return false;
    const resultado = jogadaVelhaContraHaru(velha, Number(t));
    if (resultado.fim) {
      jogosVelha.delete(ctx.chatId);
      if (resultado.resultado === 'jogador') estatistica('velha', ctx.remetente);
    }
    await ctx.responder(resultado.texto, { mentions: [ctx.remetente] });
    return true;
  }
  const partida = jogosJokenpo.get(ctx.chatId);
  if (partida && partida.jogador === ctx.remetente && ['pedra', 'papel', 'tesoura'].includes(t)) {
    const resultado = rodadaJokenpoContraHaru(partida, t);
    if (resultado.fim) {
      jogosJokenpo.delete(ctx.chatId);
      if (resultado.resultado === 'jogador') estatistica('jokenpo', ctx.remetente);
    }
    await ctx.responder(resultado.texto);
    return true;
  }
  const forca = jogosForca.get(ctx.chatId);
  if (forca && /^[a-z]$/.test(t) && (!forca.contraHaru || forca.jogo.jogador === ctx.remetente)) {
    const resultado = chuteForcaContraHaru(forca.jogo, t, ctx.papel, ctx.remetente);
    if (resultado.fim) {
      jogosForca.delete(ctx.chatId);
      if (resultado.resultado === 'jogador') estatistica('forca', ctx.remetente);
    }
    await ctx.responder(resultado.texto);
    return true;
  }
  const numero = jogosNumero.get(ctx.chatId);
  if (numero && numero.jogador === ctx.remetente && /^\d{1,3}$/.test(t)) {
    const resultado = chuteAdivinharContraHaru(numero, Number(t));
    if (resultado.fim) jogosNumero.delete(ctx.chatId);
    await ctx.responder(resultado.texto);
    return true;
  }
  const anagrama = jogosAnagrama.get(ctx.chatId);
  if (anagrama && t === anagrama.palavra) {
    jogosAnagrama.delete(ctx.chatId);
    estatistica('anagrama', ctx.remetente);
    await ctx.responder(`🎉 ${quemTexto(ctx)} acertou o anagrama: *${anagrama.palavra.toUpperCase()}*`, { mentions: [ctx.remetente] });
    return true;
  }
  const caca = jogosCaca.get(ctx.chatId);
  if (caca && t === caca.palavra) {
    jogosCaca.delete(ctx.chatId);
    await ctx.responder(`🎉 ${quemTexto(ctx)} achou: *${caca.palavra.toUpperCase()}*`, { mentions: [ctx.remetente] });
    return true;
  }
  const memoria = jogosMemoria.get(ctx.chatId);
  if (memoria && memoria.jogador === ctx.remetente && Date.now() < memoria.expira) {
    const tentativa = ctx.texto.trim().split(/\s+/);
    if (tentativa.length === memoria.sequencia.length) {
      const certo = tentativa.every((e, i) => e === memoria.sequencia[i]);
      jogosMemoria.delete(ctx.chatId);
      await ctx.responder(certo ? `🧠 Memória perfeita, ${quemTexto(ctx)}. Respeitei.` : `👁️ Errou, ${quemTexto(ctx)}. Era: ${memoria.sequencia.join(' ')}`);
      return true;
    }
  }
  const quiz = jogosQuiz.get(ctx.chatId);
  if (quiz && /^[1-4]$/.test(t)) {
    jogosQuiz.delete(ctx.chatId);
    const certo = Number(t) - 1 === quiz.resposta;
    if (certo) estatistica('quiz', ctx.remetente);
    await ctx.responder(certo
      ? `🎉 Certo, ${quemTexto(ctx)}!`
      : `👁️ Errado, ${quemTexto(ctx)}. Era *${quiz.opcoes[quiz.resposta]}*.`, { mentions: [ctx.remetente] });
    return true;
  }
  const adedonha = jogosAdedonha.get(ctx.chatId);
  if (adedonha && ctx.texto.includes(',')) {
    const respostas = ctx.texto.split(',').map((s) => s.trim()).filter(Boolean);
    const validas = respostas.filter((r) => normalizarTexto(r).startsWith(adedonha.letra.toLowerCase()));
    jogosAdedonha.delete(ctx.chatId);
    const respeitoResp = ehDonoOuSub(ctx) || papelSaidaDe(ctx) === 'desconhecido';
    await ctx.responder(`🔤 Adedonha letra ${adedonha.letra}: ${validas.length}/${respostas.length} válidas, ${quemTexto(ctx)}. ${validas.length >= 3 ? 'Boa.' : respeitoResp ? 'Valeu a tentativa.' : 'Fraco.'}`,
      { mentions: [ctx.remetente] });
    return true;
  }
  return false;
}
async function processarMensagemIrmaNoGrupo(ctx) {
  const estado = desafioIrmaPorGrupo.get(ctx.chatId);
  if (!estado || ctx.papel !== 'irma') return false;
  if (!podeConversarIrma(CONFIG)) {
    desafioIrmaPorGrupo.delete(ctx.chatId);
    return true;
  }
  const resultado = processarMensagemIrma(estado, ctx.texto, Date.now(), ctx.msg.key.id);
  if (resultado.acao === 'enviar') {
    await new Promise((r) => setTimeout(r, resultado.esperaMs || INTERVALO_JOGADA_IRMA_MS));
    if (desafioIrmaPorGrupo.get(ctx.chatId) === estado) {
      await enviarMensagem(ctx, { text: resultado.texto });
    }
    return true;
  }
  if (resultado.acao === 'fim') {
    desafioIrmaPorGrupo.delete(ctx.chatId);
    ultimoFimJogoIrma.set(ctx.chatId, Date.now());
    if (resultado.texto) {
      await enviarMensagem(ctx, {
        text: resultado.texto,
        mentions: [CONFIG.sants || CONFIG.santsLid].filter(Boolean),
      });
    }
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Pipeline de mensagens
// ---------------------------------------------------------------------------
async function metadadosGrupo(sock, chatId) {
  const cache = metaCache.get(chatId);
  if (cache) {
    if (Date.now() - cache.quando > 10 * 60000 && !cache.atualizando) {
      cache.atualizando = true;
      sock.groupMetadata(chatId)
        .then((meta) => metaCache.set(chatId, { meta, quando: Date.now() }))
        .catch(() => { cache.atualizando = false; });
    }
    return cache.meta;
  }
  try {
    const meta = await Promise.race([sock.groupMetadata(chatId), new Promise((r) => setTimeout(() => r(null), 3000))]);
    if (!meta) return null;
    metaCache.set(chatId, { meta, quando: Date.now() });
    return meta;
  } catch { return null; }
}
function chamouHaru(texto, ehGrupoMsg) {
  return detectarChamadaHaru({ texto, ehGrupo: ehGrupoMsg }).chamar;
}
export function interpretarNaturalHaru(textoOriginal) {
  let texto = String(textoOriginal || '').replace(/@\d{5,20}\b/g, ' ').replace(/\s+/g, ' ').trim();
  texto = texto.replace(/^(haru[,! ]*)?(por favor[, ]*)?/i, '').trim();
  const t = normalizarTexto(texto);
  const desligar = /\b(desliga|desligar|desativa|desativar|para|parar|proibe|proibir|bloqueia|bloquear|off|nao)\b/.test(t);
  const ligar = /\b(liga|ligar|ativa|ativar|permite|permitir|libera|liberar|on)\b/.test(t);
  if (/\b(conversar|conversa|falar|fala|trabalhar|jogar)\b.*\b(irma|sants)\b|\b(irma|sants)\b.*\b(conversar|conversa|falar|fala)\b/.test(t)) {
    return { comando: 'conversarirma', args: [desligar ? 'off' : 'on'] };
  }
  if (/\b(repassa|repassar|avisa|avisar|conta|contar)\b.*\b(irma|sants)\b/.test(t)) {
    return { comando: 'conversarirma', args: ['on'] };
  }
  if (pedidoIrmaOnline(texto)) return { comando: 'irmaonline', args: [] };
  if (/\bsilencio\b/.test(t)) {
    const dur = t.match(/(\d{1,3}h(?:\d{1,2}(?:min|m)?)?|\d{1,4}\s*(?:min|m))\b/);
    return { comando: 'silencio', args: desligar ? ['off'] : dur ? [dur[1].replace(/\s+/g, '')] : [] };
  }
  if (/\b(vigia|vigiar|olhando|de olho)\b/.test(t) && !/\b(ocorrencias|resumo)\b/.test(t)) {
    return { comando: 'vigia', args: [desligar ? 'off' : 'on'] };
  }
  if (/\bso\b.*\badm/.test(t) && /adicionar/.test(t)) return { comando: 'soadmadicionar', args: [] };
  if (/\bfecha(r)?\b.*\bgrupo\b/.test(t)) return { comando: 'fechargp', args: [] };
  if (/\babre(r)?\b.*\bgrupo\b/.test(t)) return { comando: 'abrirgp', args: [] };
  const verbos = { banir: 'kick', bane: 'kick', expulsar: 'kick', mutar: 'mute', muta: 'mute', desmutar: 'unmute', promover: 'promover', rebaixar: 'rebaixar', advertir: 'adverter' };
  const partes = texto.split(/\s+/).filter(Boolean);
  if (!partes.length) return null;
  let primeira = normalizarComando(partes[0]);
  if (['manda', 'mostra', 'mostrar', 'quero', 'faz', 'fazer', 'usa', 'usar'].includes(primeira) && partes[1]) {
    partes.shift();
    primeira = normalizarComando(partes[0]);
  }
  if ((ligar || desligar) && partes[1]) {
    const resto = partes.slice(1).filter((x) => !['o', 'a', 'os', 'as', 'um', 'uma'].includes(normalizarTexto(x)));
    const alvo = normalizarComando(resto[0] || '');
    if (comandoConhecido(alvo)) return { comando: alvo, args: [desligar ? 'off' : 'on', ...resto.slice(1)] };
  }
  if (verbos[primeira] && comandoConhecido(verbos[primeira])) {
    return { comando: verbos[primeira], args: partes.slice(1) };
  }
  if (comandoConhecido(primeira)) return { comando: primeira, args: partes.slice(1) };
  return null;
}
function interpretarComando(texto, conversando = false) {
  // #comando é da Sants: nem interpreta como comando natural dele
  // (#silencio/#menu não podem virar comando do Haru por engano).
  if (ehComandoDaSants(texto)) return null;
  const prefixos = [...new Set([prefixo(), ...(CONFIG.multiprefix || [])])]
    .sort((a, b) => b.length - a.length);
  const p = prefixos.find((x) => texto.startsWith(x));
  if (p) {
    const partes = texto.slice(p.length).trim().split(/\s+/).filter(Boolean);
    if (!partes.length) return null;
    return { comando: normalizarComando(partes[0]), args: partes.slice(1) };
  }
  if (conversando) return interpretarNaturalHaru(texto);
  return null;
}
export async function processarMensagem(sock, msg, botJid, botLid) {
  if (!msg?.message || msg.key.fromMe) return;
  const chatId = msg.key.remoteJid;
  if (!chatId || chatId === 'status@broadcast') return;
  const ehGrupo = chatId.endsWith('@g.us');
  const remetente = ehGrupo ? (msg.key.participant || '') : chatId;
  if (!remetente) return;

  // Aprende LID de dono/subdona/irmã quando a mensagem traz os dois.
  let remetentePn = msg.key.participantAlt || msg.key.remoteJidAlt
    || msg.key.participantPn || msg.key.senderPn || null;
  let papel = papelDe(CONFIG, remetente, remetentePn);
  // LID sem alt (ou PN com só o LID salvo): resolve o par pelo
  // lidMapping, senão dono/subdona/irmã viram "membro comum".
  if (papel === 'membro') {
    try {
      const resolvido = String(remetente).endsWith('@lid')
        ? await sock.signalRepository?.lidMapping?.getPNForLID?.(remetente).catch(() => null)
        : await sock.signalRepository?.lidMapping?.getLIDForPN?.(remetente).catch(() => null);
      if (resolvido) {
        if (String(resolvido).endsWith('@s.whatsapp.net')) remetentePn = remetentePn || resolvido;
        papel = papelDe(CONFIG, remetente, remetentePn, resolvido);
      }
    } catch {}
  }
  if (papel !== 'membro' && aprenderLid(CONFIG, papel, remetente)) salvar(true);
  const texto = extrairTexto(msg);
  const contexto = contextoMensagem(msg);
  const mencionados = contexto.mentionedJid || [];
  const citadaAutor = contexto.participant || contexto.participantAlt || null;
  const citadaAutorAlt = contexto.participantAlt || null;
  let citouBot = [citadaAutor, citadaAutorAlt].some((j) => j && (mesmoJid(j, botJid) || mesmoJid(j, botLid)));
  const grupo = ehGrupo ? garantirGrupo(CONFIG, chatId) : null;

  const conversandoCedo = !ehGrupo || chamouHaru(texto, ehGrupo)
    || mencionados.some((j) => mesmoJid(j, botJid) || mesmoJid(j, botLid))
    || citouBot;
  const interpretadoCedo = interpretarComando(texto, conversandoCedo && papel !== 'irma');
  const comandoRapido = ['conversarirma', 'atualizar', 'update', 'reiniciar', 'restart', 'boton', 'ligar', 'botoff', 'desligar', 'statusbot', 'ping', 'irmaonline', 'menu', 'setprefix', 'multiprefix', 'prefixo']
    .includes(interpretadoCedo?.comando || '');
  let participantes = [];
  let participantesDetalhes = [];
  let admins = [];
  let botAdmin = false;
  let metaObtida = !ehGrupo;
  let euRemetente = null;
  // Comando rápido só pula metadados se o papel já é conhecido:
  // membro em grupo pode ser dono/subdona ainda não resolvido (LID).
  if (ehGrupo && (!comandoRapido || papel === 'membro')) {
    const meta = await metadadosGrupo(sock, chatId);
    if (meta) {
      metaObtida = true;
      grupo.nome = meta.subject || grupo.nome;
      participantesDetalhes = meta.participants || [];
      participantes = participantesDetalhes.map((p) => p.id);
      admins = participantesDetalhes.filter((p) => p.admin).map((p) => p.id);
      const eu = participantesDetalhes.find((p) =>
        candidatosIdentidade(p).some((j) => mesmoJid(j, botJid) || mesmoJid(j, botLid)));
      botAdmin = Boolean(eu?.admin) || admins.some((j) => mesmoJid(j, botJid) || mesmoJid(j, botLid));
      euRemetente = participantesDetalhes.find((p) =>
        candidatosIdentidade(p).some((j) => mesmoJid(j, remetente) || mesmoJid(j, remetentePn))) || null;
      if (euRemetente) {
        const papelReal = papelDe(CONFIG, euRemetente, remetente, remetentePn);
        if (papelReal !== 'membro') papel = papelReal;
        // Aprende o LID depois do upgrade de papel pelos metadados.
        if (papel !== 'membro' && aprenderLid(CONFIG, papel, euRemetente, remetente)) salvar(true);
      }
      if (eu) citouBot = citouBot || [citadaAutor, citadaAutorAlt].some((j) => j && candidatosIdentidade(eu).some((id) => mesmoJid(j, id)));
    }
  }
  // Dúvida de papel em grupo (sem metadados): saída neutra/respeitosa.
  const papelSaida = papel !== 'membro' ? papel : (ehGrupo && !remetentePn && (!metaObtida || !euRemetente) ? 'desconhecido' : 'membro');
  const nomeRemetente = String(msg.pushName || msg.notify || '').trim();
  registrarNomeRecente(chatId, remetente, nomeRemetente);
  if (remetentePn) registrarNomeRecente(chatId, remetentePn, nomeRemetente);
  const ehAdminRemetente = Boolean(euRemetente?.admin)
    || admins.some((j) => mesmoJid(j, remetente) || mesmoJid(j, remetentePn));

  const ctx = {
    sock, msg, chatId, remetente, remetentePn, papel, papelSaida, ehGrupo, grupo, texto, contexto,
    mencionados, citadaAutor, citadaAutorAlt, botJid, botLid, participantes, participantesDetalhes, admins,
    nomeRemetente, nomesRecentes: nomesRecentes.get(chatId) || new Map(),
    botAdmin, ehAdminRemetente, tipoMidia: tipoMidia(msg),
    comando: '', args: [], argTexto: '',
    responder: async (resposta, opcoes = {}) => (silencioBloqueia(chatId, papel)
      ? null
      : sock.sendMessage(
        chatId, { text: filtrarSaida(String(resposta), papelSaida), mentions: opcoes.mentions || [] }, { quoted: msg },
      )),
  };

  // Sinal interno da irmã (cobertura): responde pong e encerra, sem conversa/comando.
  if (papel === 'irma' && /^\[SANTS-PING\]/.test(texto.trim())) {
    await sock.sendMessage(chatId, { text: `[HARU-PONG] ${Date.now()}` }).catch(() => {});
    return;
  }
  if (papel === 'irma' && /^\[SANTS-PONG\]/.test(texto.trim())) {
    registrarPongIrma();
    return;
  }
  // Sinal interno de sync (blacklist/advertências): aplica e encerra.
  if (papel === 'irma' && /^\[SANTS-SYNC\]/.test(texto.trim())) {
    await processarSinalIrma(sock, texto).catch(() => {});
    return;
  }
  // Chamada da irmã pedindo resumo (só se quem pediu pra ela era
  // dono/subdona — resumo continua só pro mestre e pra mãe).
  if (papel === 'irma' && ehGrupo && /\[SANTS-CHAMA\]/.test(texto)) {
    const papelPedido = (texto.match(/papel=(dono|subdona|membro)/) || [])[1];
    if (papelPedido === 'dono' || papelPedido === 'subdona') {
      const grupoResumo = garantirGrupo(CONFIG, chatId);
      await enviarTextoSolto(sock, chatId, resumirGrupo(CONFIG.grupos, grupoResumo.nome || chatId), {}, papelPedido).catch(() => {});
    }
    return;
  }

  if (ehGrupo) {
    grupo.atividade[remetente] = (grupo.atividade[remetente] || 0) + 1;
    if ((grupo.blacklist.some((j) => mesmoJid(j, remetente) || mesmoJid(j, remetentePn)) || (garantirSyncIrmaos().blacklistCompartilhada || []).includes(numeroRealRemetente(ctx))) && !protegido(ctx, remetente)) {
      await expulsar(ctx, remetente, 'lista negra');
      return;
    }
    if (grupo.mutes.some((j) => mesmoJid(j, remetente) || mesmoJid(j, remetentePn)) && !protegido(ctx, remetente)) {
      await apagarMensagem(ctx);
      return;
    }
    if (grupo.ausentes[remetente] && mencionados.length) {
      const ausente = mencionados.find((j) => grupo.ausentes[j]);
      if (ausente) {
        await ctx.responder(`👁️ ${mencao(ausente)} tá ausente${grupo.ausentes[ausente].motivo ? `: ${grupo.ausentes[ausente].motivo}` : ''}.`,
          { mentions: [ausente] });
      }
    }
  }

  const interpretado = interpretadoCedo;
  const comando = interpretado?.comando || '';
  ctx.comando = comando;
  ctx.args = interpretado?.args || [];
  ctx.argTexto = ctx.args.join(' ');
  // "olha dnv/de novo" logo depois de uma checagem = checar de verdade
  // de novo (não fingir). Só dono/subdona, só com checagem recente.
  if (!comando && !CONFIG.botDesligado && (papel === 'dono' || papel === 'subdona')
    && /^(haru[,! ]*)?(olha|ve|checa|confere)( ai)? (dnv|de novo|outra vez|novamente)[.!?]*$/.test(normalizarTexto(texto).trim())
    && Date.now() - (ultimaChecagemIrmaPorChat.get(chatId) || 0) < 30 * 60000) {
    await responderChecagemIrma(ctx);
    return;
  }

  // Dono/subdona encerra ("chega") ou reabre a conversa entre irmãos.
  // "Chega" citando/marcando a mensagem de um dos dois para a briga na
  // hora nos DOIS bots (cada um fecha a própria conversa e cancela a
  // resposta pendente pela geração); só o bot mirado confirma, o outro
  // fecha em silêncio. Citar/marcar um terceiro não encerra nada.
  if (ehGrupo && ehDonoOuSub(ctx) && texto) {
    const tDono = normalizarTexto(texto);
    if (ehOrdemPararIrmaos(texto)) {
      const citadosChega = [citadaAutor, citadaAutorAlt, contexto.participantPn, contexto.participant_pn].filter(Boolean);
      const alvosChega = [...citadosChega, ...mencionados];
      const mirouHaru = alvosChega.some((j) => mesmoJid(j, botJid) || mesmoJid(j, botLid))
        || /\bharu\b/.test(tDono);
      const idsSantsChega = [CONFIG.sants, CONFIG.santsLid, ...(CONFIG.santsLids || [])].filter(Boolean);
      const mirouSants = alvosChega.some((j) => idsSantsChega.some((id) => mesmoJid(j, id)))
        || /\bsants\b/.test(tDono);
      const mirouTerceiro = alvosChega.length > 0 && !mirouHaru && !mirouSants;
      if (!mirouTerceiro) {
        encerrarConversaIrma(conversaIrmaPorGrupo, chatId);
        if (mirouHaru && !CONFIG.botDesligado) await ctx.responder(`Tá bom, ${papel === 'subdona' ? 'mãe' : 'mestre'}. Parei.`);
        return;
      }
    } else if (!/\b(nao|para|chega)\b/.test(tDono)
      && /\b(podem conversar|conversar de novo|falar de novo|conversa com (a |sua )?irma|fala com (a |sua )?irma|conversem)\b/.test(tDono)) {
      reabrirConversaIrma(conversaIrmaPorGrupo, chatId);
    }
  }

  // Bot desligado: só dono/subdona religam.
  if (CONFIG.botDesligado && !(ehDonoOuSub(ctx) && ['boton', 'ligar', 'statusbot'].includes(comando))) return;
  if (CONFIG.bloqueados.some((j) => mesmoJid(j, remetente) || mesmoJid(j, remetentePn)) && !protegido(ctx, remetente)) return;

  // Pedido dirigido à Sants (citando ela ou chamando pelo nome) não é pro
  // Haru — senão os dois respondem a mesma coisa.
  // Comando com prefixo # é da Sants (ex.: #statusrpg @Haru-bot — a
  // marcação nele é só o ALVO do comando dela): ele não responde nada.
  const comandoDaSants = papel !== 'irma' && ehComandoDaSants(texto);
  const pedidoPraIrma = (() => {
    const idsIrma = [CONFIG.sants, CONFIG.santsLid, ...(CONFIG.santsLids || [])].filter(Boolean);
    if ([citadaAutor, citadaAutorAlt].some((j) => j && idsIrma.some((id) => mesmoJid(j, id)))) return true;
    const tP = normalizarTexto(texto);
    if (/^sants\b/.test(tP)) return true;
    const digSants = String(CONFIG.sants || '').replace(/\D/g, '');
    return Boolean(digSants && tP.startsWith(`@${digSants}`));
  })();

  // "marca o seu dono": ele marca o mestre no grupo (pedido do dono).
  // Marca pelo id que ele tem no grupo (LID ou número) pra notificar sem
  // expor o número; se não achar, marca o JID do config. Cooldown 20s.
  {
    const tMarca = normalizarTexto(texto);
    const pediuMarca = ehGrupo && papel !== 'irma' && !pedidoPraIrma && !comandoDaSants
      && (/\bmarca(r)?\s+(o\s+)?(seu|teu)\s+dono\b/.test(tMarca) || /\bmarca(r)?\s+o\s+dono\b/.test(tMarca));
    if (pediuMarca && Date.now() - (ultimaMarcaDono.get(chatId) || 0) > 20000) {
      ultimaMarcaDono.set(chatId, Date.now());
      const idsDono = [CONFIG.dono, CONFIG.donoLid, ...(CONFIG.donoLids || []), ...(CONFIG.donoExtras || [])].filter(Boolean);
      const partDono = (participantesDetalhes || []).find((p) =>
        candidatosIdentidade(p).some((j) => idsDono.some((id) => mesmoJid(j, id))));
      const alvoMarca = partDono?.id || CONFIG.dono;
      if (alvoMarca) {
        await ctx.responder(`👁️ Meu mestre é esse aí: ${mencao(alvoMarca)}`, { mentions: [alvoMarca] });
        return;
      }
    }
  }

  // "adiciona meu número aí" / .addcontato: dono/subdona manda salvar
  // contato na conta do Haru (addOrEditContact do Baileys). Aceita o
  // próprio número, @pessoa "nos contatos" ou número solto, com nome
  // opcional no fim ("como Haruki"). .contatos lista os salvos.
  {
    const tCont = String(texto || '').trim();
    const tContNorm = normalizarTexto(tCont);
    const cmdCont = tContNorm.startsWith(`${prefixo()}addcontato`) || tContNorm.startsWith(`${prefixo()}contatos`);
    const fraseCont = /\b(adiciona|salva|coloca)\b/.test(tContNorm)
      && (/\b(meu|o meu)\s+(numero|contato)\b/.test(tContNorm)
        || /\b(nos|nos meus|em)\s+(contatos|ctt)\b/.test(tContNorm)
        || /\bo numero\s+\+?\d/.test(tContNorm));
    if ((papel === 'dono' || papel === 'subdona') && !pedidoPraIrma && !comandoDaSants && (cmdCont || fraseCont)) {
      if (tContNorm.startsWith(`${prefixo()}contatos`)) {
        const salvos = Object.entries(CONFIG.contatosSalvos || {});
        await ctx.responder(salvos.length
          ? `📇 *Meus contatos salvos:*\n${salvos.map(([j, n]) => `• ${n} — ${String(j).split('@')[0]}`).join('\n')}`
          : '📇 Nenhum contato salvo ainda. Fala "adiciona meu número aí".');
        return;
      }
      const mComo = tCont.match(/\bcomo\s+(.{1,40})$/i);
      let nomeCont = mComo ? mComo[1].trim() : '';
      if (cmdCont && !nomeCont) {
        const prefEsc = prefixo().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const resto = tCont.replace(new RegExp(`^${prefEsc}addcontato\\s*`, 'i'), '')
          .replace(/@\d+/g, '').replace(/\+?\d[\d\s()-]{9,}\d/, '').trim();
        if (resto) nomeCont = resto.slice(0, 40);
      }
      let alvoCont = null;
      if (!cmdCont && /\b(meu|o meu)\s+(numero|contato)\b/.test(tContNorm)) {
        alvoCont = [remetente, remetentePn].find((j) => j && String(j).endsWith('@s.whatsapp.net')) || remetente;
        if (!nomeCont) nomeCont = papel === 'dono' ? 'Haruki' : 'Momor';
      } else if (mencionados.length) {
        alvoCont = mencionados[0];
      } else {
        const mNum = tCont.replace(/[()-]/g, ' ').match(/(\+?\d[\d ]{9,}\d)/);
        if (mNum) {
          const dig = mNum[1].replace(/\D/g, '');
          if (dig.length >= 10) alvoCont = `${dig}@s.whatsapp.net`;
        }
      }
      if (!alvoCont) {
        await ctx.responder('👁️ Quem eu adiciono? Fala "adiciona meu número", marca a pessoa falando "nos contatos" ou manda o número.');
        return;
      }
      let pnCont = String(alvoCont).endsWith('@s.whatsapp.net') ? alvoCont : null;
      if (!pnCont && String(alvoCont).endsWith('@lid')) {
        pnCont = await sock.signalRepository?.lidMapping?.getPNForLID?.(alvoCont).catch(() => null);
      }
      const lidCont = String(alvoCont).endsWith('@lid') ? alvoCont : null;
      const jidCont = pnCont || alvoCont;
      if (!nomeCont) nomeCont = ctx.nomesRecentes?.get(alvoCont) || (pnCont && ctx.nomesRecentes?.get(pnCont)) || String(jidCont).split('@')[0];
      try {
        await sock.addOrEditContact(jidCont, {
          fullName: nomeCont,
          firstName: nomeCont.split(' ')[0],
          ...(lidCont ? { lidJid: lidCont } : {}),
          saveOnPrimaryAddressbook: true,
        });
        CONFIG.contatosSalvos = CONFIG.contatosSalvos || {};
        CONFIG.contatosSalvos[jidCont] = nomeCont;
        salvar(true);
        await ctx.responder(`📇 Adicionado nos meus contatos: *${nomeCont}* (${String(jidCont).split('@')[0]}).`);
      } catch (e) {
        await ctx.responder(`👁️ Tentei adicionar, mas o WhatsApp recusou (${String(e?.message || e).slice(0, 80)}).`);
      }
      return;
    }
  }

  // Irmã: jogo em andamento tem prioridade; sem permissão, não conversa.
  if (papel === 'irma') {
    const sync = texto.match(/\[SANTS-PROTECOES\]\s*([a-z0-9,]*)/i);
    if (sync && ehGrupo) {
      const ativas = new Set(sync[1].split(',').filter(Boolean));
      for (const nome of PROTECOES) grupo[nome] = ativas.has(nome);
      grupo.protecoes = PROTECOES.filter((nome) => grupo[nome]);
      salvar(true);
      return;
    }
    if (await processarMensagemIrmaNoGrupo(ctx)) return;
    const tsIrma = timestampMensagemMs(msg);
    // Tchau solto no grupo (sem citar/marcar/chamar) também encerra:
    // antes ele era ignorado e a fila atrasada continuava a briga.
    // Check + encerrar síncronos: o segundo tchau não dispara outro.
    if ((!comando || comando === 'tchau') && texto && ehTchauConversa(texto)) {
      if (!deveIgnorarMensagemIrma(conversaIrmaPorGrupo, chatId, tsIrma)) {
        encerrarConversaIrma(conversaIrmaPorGrupo, chatId, Date.now(), tsIrma || Date.now());
        if (podeConversarIrma(CONFIG)) await ctx.responder('Tchau.');
      }
      return;
    }
    // Conversa encerrada: silêncio (texto e áudio), sem IA/frase pronta.
    if (!comando && deveIgnorarMensagemIrma(conversaIrmaPorGrupo, chatId, tsIrma)) return;
    if (!podeConversarIrma(CONFIG)) return;
    // Áudio da irmã citando/marcando (ou no PV): transcreve; tchau em
    // áudio encerra igual ao texto, sem cair em conversa vazia.
    if (!comando && tipoMidia(msg) === 'audio'
      && (!ehGrupo || mencionados.some((j) => mesmoJid(j, botJid) || mesmoJid(j, botLid)) || citouBot)) {
      try {
        const buffer = await baixarMidia(sock, msg);
        const transcricao = await transcreverAudioIA(buffer, desembrulhar(msg.message).audioMessage?.mimetype);
        if (!transcricao || transcricao.includes('[inaudível]')) return;
        if (ehTchauConversa(transcricao)) {
          if (!deveIgnorarMensagemIrma(conversaIrmaPorGrupo, chatId, tsIrma)) {
            encerrarConversaIrma(conversaIrmaPorGrupo, chatId, Date.now(), tsIrma || Date.now());
            await ctx.responder('Tchau.');
          }
          return;
        }
        const geracaoIrma = geracaoConversaIrma(conversaIrmaPorGrupo, chatId);
        await new Promise((r) => setTimeout(r, 20000 + Math.random() * 20000));
        if (!conversaIrmaAtiva(conversaIrmaPorGrupo, chatId, geracaoIrma)) return;
        await conversar(ctx, transcricao, { audio: true, geracaoIrma });
      } catch {}
      return;
    }
    if (!comando && (chamouHaru(texto, ehGrupo) || mencionados.some((j) => mesmoJid(j, botJid) || mesmoJid(j, botLid)) || citouBot)) {
      const geracaoIrma = geracaoConversaIrma(conversaIrmaPorGrupo, chatId);
      CONFIG.humor = registrarEventoHumor(CONFIG.humor, 8, 'minha irmã apareceu');
      salvar();
      await new Promise((r) => setTimeout(r, 20000 + Math.random() * 20000));
      if (!conversaIrmaAtiva(conversaIrmaPorGrupo, chatId, geracaoIrma)) return;
      await conversar(ctx, texto, { geracaoIrma });
      return;
    }
    if (!comando) return;
  }

  if (ehGrupo) {
    if (grupo.soAdm && !ehAdminRemetente && !ehDonoOuSub(ctx)) {
      await vigiarMensagem(ctx).catch(() => {});
      return;
    }
    if (!podeUsarGrupo({ obrigatorio: CONFIG.aluguelObrigatorio, aluguel: grupo.aluguel, souDonoOuSub: ehDonoOuSub(ctx), comando }) && !['aluguel', 'dono', 'menualuguel'].includes(comando)) {
      if (comando) await ctx.responder(`👁️ Grupo sem aluguel ativo. ${textoStatusAluguel(grupo.aluguel, { obrigatorio: CONFIG.aluguelObrigatorio, prefixo: prefixo() })}`);
      return;
    }
    const puniu = await aplicarProtecoes(ctx).catch(() => false);
    if (puniu) return;
    await vigiarMensagem(ctx).catch(() => {});
  }

  // Comando da Sants (#...): proteções/vigia já rodaram acima; daqui pra
  // frente é silêncio total — quem responde é ela, mesmo se marcaram ele.
  if (comandoDaSants) return;

  // Resposta sim/não da lista negra após kick.
  if (ehGrupo && !comando) {
    const pendente = pendenteBlacklist.get(chatId);
    if (pendente && Date.now() < pendente.expira && mesmoJid(remetente, pendente.por)) {
      const resposta = normalizarTexto(texto).trim();
      if (['sim', 's'].includes(resposta)) {
        pendenteBlacklist.delete(chatId);
        if (!grupo.blacklist.some((j) => mesmoJid(j, pendente.alvo))) grupo.blacklist.push(pendente.alvo);
        salvar(true);
        await sincronizarBlacklistLocal(sock, numeroRealAlvo(ctx, pendente.alvo), 'blacklist-add').catch(() => {});
        await ctx.responder(`🚫 ${mencao(pendente.alvo)} na lista negra.`, { mentions: [pendente.alvo] });
        return;
      }
      if (['nao', 'n'].includes(resposta)) {
        pendenteBlacklist.delete(chatId);
        await ctx.responder('👁️ Beleza, fora da lista negra.');
        return;
      }
    }
  }

  // Pedido que só a Sants faz: chama a irmã marcando ela no grupo.
  {
    const chamadoIrma = ehGrupo && (chamouHaru(texto, ehGrupo)
      || mencionados.some((j) => mesmoJid(j, botJid) || mesmoJid(j, botLid)) || citouBot
      || (comando && COMANDOS_DA_SANTS.has(comando)));
    if (await chamarIrmaSePedidoDela(ctx, chamadoIrma).catch(() => false)) return;
  }

  if (comando) {
    if (ehGrupo && grupo.brincadeiras === false
      && (MEDIDORES[comando] || ACOES[comando] || COMANDOS_PRINCIPAIS[comando]?.categoria === 'brincadeiras')) {
      return;
    }
    if (MEDIDORES[comando]) { await executarMedidor(ctx, comando); return; }
    if (ACOES[comando]) { await executarAcao(ctx, comando); return; }
    if (RANKS[comando]) { await executarRank(ctx, comando); return; }
    const registro = COMANDOS_PRINCIPAIS[comando];
    if (registro && manipuladores[registro.handler]) {
      await manipuladores[registro.handler](ctx);
      return;
    }
    const sugestao = sugerirComando(comando);
    await ctx.responder(sugestao
      ? `👁️ Comando errado. Quis dizer ${prefixo()}${sugestao}?`
      : `👁️ Não conheço ${prefixo()}${comando}. Olha o ${prefixo()}menu.`);
    return;
  }

  if (await jogadaSolta(ctx).catch(() => false)) return;

  // Áudio: transcreve e responde em áudio.
  if (tipoMidia(msg) === 'audio') {
    const chamado = !ehGrupo || chamouHaru(texto, ehGrupo)
      || mencionados.some((j) => mesmoJid(j, botJid) || mesmoJid(j, botLid))
      || citouBot;
    if (!chamado) return;
    try {
      const buffer = await baixarMidia(sock, msg);
      const transcricao = await transcreverAudioIA(buffer, desembrulhar(msg.message).audioMessage?.mimetype);
      if (!transcricao || transcricao.includes('[inaudível]')) {
        await enviarAudio(ctx, 'Não entendi o que você falou. Manda o áudio de novo pra mim?');
        return;
      }
      if (ehComandoDaSants(transcricao)) return;
      const comandoAudio = interpretarComando(transcricao, true);
      if (comandoAudio && comandoConhecido(comandoAudio.comando)) {
        ctx.comando = comandoAudio.comando;
        ctx.args = comandoAudio.args;
        ctx.argTexto = comandoAudio.args.join(' ');
        ctx.texto = transcricao;
        const registro = COMANDOS_PRINCIPAIS[comandoAudio.comando];
        if (registro && manipuladores[registro.handler]) await manipuladores[registro.handler](ctx);
        else if (MEDIDORES[comandoAudio.comando]) await executarMedidor(ctx, comandoAudio.comando);
        else if (ACOES[comandoAudio.comando]) await executarAcao(ctx, comandoAudio.comando);
        else if (RANKS[comandoAudio.comando]) await executarRank(ctx, comandoAudio.comando);
        return;
      }
      await conversar(ctx, transcricao, { audio: true });
    } catch {
      await enviarAudio(ctx, 'Não entendi o que você falou. Manda o áudio de novo pra mim?');
    }
    return;
  }

  // Figurinha automática só conversando com ele.
  if (ehGrupo && grupo.autofigu && ['imagem', 'video'].includes(tipoMidia(msg))
    && (chamouHaru(texto, ehGrupo) || mencionados.some((j) => mesmoJid(j, botJid) || mesmoJid(j, botLid)))) {
    await manipuladores.figurinha(ctx).catch(() => {});
    return;
  }

  const chamado = !ehGrupo || chamouHaru(texto, ehGrupo)
    || mencionados.some((j) => mesmoJid(j, botJid) || mesmoJid(j, botLid))
    || citouBot;
  const conhecidaDonoSub = ehDonoOuSub(ctx)
    && (/^haru[.!? ]*$/i.test(texto.trim()) || respostaConhecida(texto, ctx.papel));
  if (texto && chamado && (grupo?.ia !== false || conhecidaDonoSub)) {
    if (ehGrupo && temPalavrao(texto) && !ehDonoOuSub(ctx)) {
      CONFIG.humor = registrarEventoHumor(CONFIG.humor, -30, 'me xingaram');
    } else if (/obrigado|valeu|boa,? haru/i.test(texto)) {
      CONFIG.humor = registrarEventoHumor(CONFIG.humor, 20, 'me elogiaram');
    }
    salvar();
    await conversar(ctx, texto);
  }
}

// ---------------------------------------------------------------------------
// Conexão Baileys (QR ou código), reconexão com backoff
// ---------------------------------------------------------------------------
function perguntar(pergunta) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(pergunta, (resposta) => { rl.close(); resolve(resposta.trim()); }));
}
async function iniciar() {
  if (!keyHaruValida(process.env, CONFIG)) {
    console.log('\n🔑 Haru-Bot precisa da Key de ativação.');
    console.log('Coloque no arquivo .env: HARU_KEY=sua-key');
    console.log('Pegue a Key com o dono do Haru.\n');
    process.exit(1);
  }
  baileys = await import('@whiskeysockets/baileys');
  const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = baileys;
  const { state, saveCreds } = await useMultiFileAuthState(PASTA_AUTH);
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));

  const args = process.argv.slice(2);
  const indiceCodigo = args.indexOf('--codigo');
  let numeroPareamento = indiceCodigo >= 0 ? digitos(args[indiceCodigo + 1] || '') : '';
  // Quem pareia por QR fica com registered:false; sessão válida tem creds.me.
  const temSessao = Boolean(state.creds.me || state.creds.registered);
  const interativo = process.stdin.isTTY && !temSessao && indiceCodigo < 0;
  console.log(`\n${textoPainelHaru({ prefixo: prefixo(), totalComandos: contarComandosHaru().total, opcoesConexao: interativo })}`);
  if (interativo) {
    const escolha = await perguntar('Escolhe (1/2): ');
    if (escolha === '2') numeroPareamento = digitos(await perguntar('Número com DDI+DDD: '));
  }

  let tentativas = 0;
  const conectar = () => {
    const sock = makeWASocket({
      version,
      auth: state,
      printQRInTerminal: false,
      logger: pino({ level: 'silent' }),
      browser: ['Haru-Bot', 'Chrome', '1.0'],
      markOnlineOnConnect: false,
    });
    sockAtual = sock;
    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;
      if (qr && !numeroPareamento && !temSessao) {
        console.log('\n👁️ Escaneia o QR Code com o WhatsApp do Haru:');
        try { console.log(textoQrCompacto(qr)); } catch { qrcode.generate(qr, { small: true }); }
      }
      if (qr && numeroPareamento && !temSessao) {
        try {
          const codigo = await sock.requestPairingCode(numeroPareamento);
          console.log(`👁️ Código de pareamento do Haru: ${codigo}`);
        } catch (erro) { console.error('Falha no código de pareamento:', erro.message); }
      }
      if (connection === 'open') {
        tentativas = 0;
        console.log('🔴⚫ Haru-Bot conectado. Olho aberto.');
        salvar(true);
        agendarCoberturaIrma(sock);
      }
      if (connection === 'close') {
        const codigo = lastDisconnect?.error?.output?.statusCode;
        if (codigo === DisconnectReason.loggedOut) {
          console.error('Sessão desconectada (logged out). Apague a pasta auth/ só se for parear de novo.');
          return;
        }
        tentativas += 1;
        const espera = Math.min(60000, 2000 * 2 ** tentativas);
        console.log(`Conexão caiu. Reconectando em ${Math.round(espera / 1000)}s...`);
        setTimeout(conectar, espera);
      }
    });
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (CONFIG.autoVisualizar && !CONFIG.botDesligado) {
        const chaves = (messages || [])
          .filter((m) => m?.message && !m.key.fromMe && m.key.remoteJid)
          .map((m) => m.key);
        if (chaves.length) sock.readMessages(chaves).catch(() => {});
      }
      if (type !== 'notify') return;
      await Promise.all(messages.map(async (msg) => {
        try {
          await processarMensagem(sock, msg, sock.user?.id, sock.user?.lid);
        } catch (erro) {
          console.error('Erro ao processar mensagem:', erro.message);
        }
      }));
    });
    sock.ev.on('group-participants.update', async (evento) => {
      try {
        const grupo = garantirGrupo(CONFIG, evento.id);
        const papelAutor = papelDe(CONFIG, evento.author, evento.authorPn, evento.authorAlt);
        if (papelAutor !== 'membro') aprenderLid(CONFIG, papelAutor, evento.author);
        for (const participante of evento.participants || []) {
          const jid = typeof participante === 'string' ? participante : participante.id;
          const idsPart = candidatosIdentidade(participante);
          const papel = papelDe(CONFIG, participante);
          if (papel !== 'membro') aprenderLid(CONFIG, papel, participante);
          if (evento.action === 'add') {
            if ((grupo.blacklist.some((j) => idsPart.some((id) => mesmoJid(j, id))) || idsPart.some((id) => String(id).endsWith('@s.whatsapp.net') && (garantirSyncIrmaos().blacklistCompartilhada || []).includes(digitos(numeroDeJid(id))))) && papel === 'membro') {
              await sock.groupParticipantsUpdate(evento.id, [jid], 'remove').catch(() => {});
              continue;
            }
            if (papel === 'dono') await enviarTextoSolto(sock, evento.id, '👑 Meu mestre chegou ao grupo. Respeita. 👁️');
            else if (papel === 'subdona') await enviarTextoSolto(sock, evento.id, '💎 Minha mãe chegou. Comportem-se. 👁️');
            else if (papel === 'irma') {
              await enviarTextoSolto(sock, evento.id, fraseIrmaEntra());
            } else if (grupo.antifake && !ehLid(jid) && !numeroDeJid(jid).startsWith('55')) {
              await sock.groupParticipantsUpdate(evento.id, [jid], 'remove').catch(() => {});
            } else if (grupo.welcome) {
              await enviarTextoSolto(sock, evento.id,
                (grupo.welcomeTexto || '👁️ Bem-vindo, @user. Tô de olho.').replace('@user', mencao(jid)),
                { mentions: [jid] });
            }
          }
          if (evento.action === 'remove') {
            if (papel === 'dono') await enviarTextoSolto(sock, evento.id, '👑 Meu mestre saiu do grupo... 👁️');
            else if (papel === 'subdona') await enviarTextoSolto(sock, evento.id, '💎 Minha mãe saiu do grupo...');
            else if (papel === 'irma') await enviarTextoSolto(sock, evento.id, fraseIrmaSai());
            else if (grupo.despedida) {
              await enviarTextoSolto(sock, evento.id, `👁️ ${mencao(jid)} saiu. Menos um pra vigiar.`, { mentions: [jid] });
            }
          }
          if (grupo.antiroubo && evento.author && papelAutor === 'membro') {
            if (['promote', 'demote'].includes(evento.action)) {
              // Desfaz mudança de admin feita por quem não é dono/subdona/irmã.
              await sock.groupParticipantsUpdate(evento.id, [jid], evento.action === 'promote' ? 'demote' : 'promote').catch(() => {});
            } else if (evento.action === 'remove' && papel !== 'membro') {
              // Recoloca dono/subdona/irmã removido sem autorização.
              await sock.groupParticipantsUpdate(evento.id, [jid], 'add').catch(() => {});
            }
          }
        }
        metaCache.delete(evento.id);
        salvar();
      } catch (erro) {
        console.error('Erro em group-participants.update:', erro.message);
      }
    });
    sock.ev.on('messages.update', async (updates) => {
      for (const update of updates) {
        const chatId = update.key?.remoteJid;
        if (!chatId?.endsWith('@g.us')) continue;
        const grupo = garantirGrupo(CONFIG, chatId);
        if (!grupo.antidelete) continue;
        const apagada = update.update?.message === null || update.update?.messageStubType;
        if (!apagada) continue;
        const original = cacheMensagens.get(update.key.id);
        if (original?.texto) {
          await enviarTextoSolto(sock, chatId,
            `👁️ ${mencao(original.remetente)} apagou: "${original.texto}"`,
            { mentions: [original.remetente] }).catch(() => {});
        }
      }
    });
    // Cache p/ antidelete + humor decaindo + agendamentos.
    const originalProcessar = processarMensagem;
    sock.ev.on('messages.upsert', ({ messages }) => {
      for (const msg of messages) {
        const texto = extrairTexto(msg);
        if (texto && msg.key.id) {
          cacheMensagens.set(msg.key.id, {
            texto, remetente: msg.key.participant || msg.key.remoteJid, quando: Date.now(),
          });
          if (cacheMensagens.size > 500) cacheMensagens.delete(cacheMensagens.keys().next().value);
        }
      }
    });
    void originalProcessar;
    return sock;
  };
  conectar();

  setInterval(() => {
    CONFIG.humor = aplicarDecaimentoHumor(CONFIG.humor);
    salvar();
    const agora = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
    const hhmm = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
    const dataRelatorio = sockAtual && !CONFIG.botDesligado && destinatariosPv().length
      ? deveEnviarRelatorio(CONFIG.relatorioNoite) : null;
    if (dataRelatorio) {
      CONFIG.relatorioNoite.ultimoEnvio = dataRelatorio;
      salvar(true);
      enviarRelatorioNoitePv(sockAtual).catch(() => {});
    }
    if (sockAtual && ultimoAgendamento !== hhmm) {
      ultimoAgendamento = hhmm;
      for (const [chatId, grupo] of Object.entries(CONFIG.grupos)) {
        if (grupo.fecharEm === hhmm) {
          sockAtual.groupSettingUpdate(chatId, 'announcement')
            .then(() => enviarTextoSolto(sockAtual, chatId, '🔴 Grupo fechado pelo horário. Boa noite. Eu continuo de olho.'))
            .catch(() => {});
        }
        if (grupo.abrirEm === hhmm) {
          sockAtual.groupSettingUpdate(chatId, 'not_announcement')
            .then(() => enviarTextoSolto(sockAtual, chatId, '👁️ Grupo aberto pelo horário. Bom dia. Comportem-se.'))
            .catch(() => {});
        }
      }
    }
  }, 60000);
}

const ehPrincipal = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (ehPrincipal) {
  iniciar().catch((erro) => {
    console.error('Falha ao iniciar o Haru-Bot:', erro.message);
    process.exit(1);
  });
}

export { CONFIG, salvar };
