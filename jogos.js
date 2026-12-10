/**
 * Jogos do Haru: contra pessoas e contra a irmã Sants.
 *
 * Contra a Sants NÃO precisa mudar nada nela: ela já entende, sem
 * prefixo, "velha sants", "jokenpo sants", "forca sants" e
 * "adivinhar sants", e depois aceita a jogada solta de quem desafiou
 * (número 1-9, pedra/papel/tesoura, uma letra, número do chute).
 * O Haru desafia como um participante comum, lê a resposta dela e
 * joga a próxima. Travas anti-loop/spam: um jogo por grupo, só
 * aceita mensagem da Sants configurada, intervalo mínimo entre
 * jogadas, teto de jogadas, timeout e cooldown entre partidas.
 */
import { normalizarTexto } from './core.js';
import { melhorJogadaVelha, vencedorVelha } from './dados.js';

export const TIMEOUT_JOGO_IRMA_MS = 5 * 60 * 1000;
export const COOLDOWN_JOGO_IRMA_MS = 2 * 60 * 1000;
export const INTERVALO_JOGADA_IRMA_MS = 2600;
export const MAX_JOGADAS_IRMA = 40;

const LINHAS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

export function tabuleiroVelha(casas) {
  const numeros = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣'];
  const s = casas.map((c, i) => (c === 'X' ? '❌' : c === 'O' ? '⭕' : numeros[i]));
  return `${s[0]}${s[1]}${s[2]}\n${s[3]}${s[4]}${s[5]}\n${s[6]}${s[7]}${s[8]}`;
}

function vencedor(casas) {
  const v = vencedorVelha(casas);
  if (v) return v;
  return casas.every(Boolean) ? 'empate' : null;
}

/** Minimax genérico: melhor casa para `simbolo` ('X' ou 'O'). */
export function melhorJogadaGenerica(casas, simbolo) {
  const outro = simbolo === 'X' ? 'O' : 'X';
  const avaliar = (tab, vez) => {
    const v = vencedor(tab);
    if (v === simbolo) return 10;
    if (v === outro) return -10;
    if (v === 'empate') return 0;
    let melhor = vez === simbolo ? -Infinity : Infinity;
    for (let i = 0; i < 9; i++) {
      if (tab[i]) continue;
      tab[i] = vez;
      const valor = avaliar(tab, vez === simbolo ? outro : simbolo);
      tab[i] = null;
      melhor = vez === simbolo ? Math.max(melhor, valor) : Math.min(melhor, valor);
    }
    return melhor;
  };
  let melhorPos = null;
  let melhorValor = -Infinity;
  for (let i = 0; i < 9; i++) {
    if (casas[i]) continue;
    casas[i] = simbolo;
    const valor = avaliar(casas, outro);
    casas[i] = null;
    if (valor > melhorValor) { melhorValor = valor; melhorPos = i; }
  }
  return melhorPos;
}

function quem(papel, jid) {
  if (papel === 'dono') return 'mestre';
  if (papel === 'subdona') return 'mãe';
  if (papel === 'irma') return 'irmãzinha';
  return jid ? `@${String(jid).split('@')[0]}` : 'você';
}
function respeito(papel) { return papel === 'dono' || papel === 'subdona'; }

// ---------------------------------------------------------------------------
// Velha contra o Haru (pessoa é X, Haru é O imbatível)
// ---------------------------------------------------------------------------
export function criarVelha(jogador, papel = 'membro') {
  return { casas: Array(9).fill(null), jogador, papel, vez: 'jogador' };
}

export function jogadaVelhaContraHaru(jogo, posicao1a9) {
  const pos = Number(posicao1a9) - 1;
  const q = quem(jogo.papel, jogo.jogador);
  if (!jogo || jogo.vez !== 'jogador' || !(pos >= 0 && pos < 9) || jogo.casas[pos]) {
    return { ok: false, fim: false, texto: `❌⭕ Casa inválida ou ocupada, ${q}. Manda um número de 1 a 9 livre.` };
  }
  jogo.casas[pos] = 'X';
  let v = vencedor(jogo.casas);
  if (v) {
    return {
      ok: true, fim: true, resultado: v === 'empate' ? 'empate' : 'jogador',
      texto: `🔴⚫ *JOGO DA VELHA*\n\n${tabuleiroVelha(jogo.casas)}\n\n${v === 'empate'
        ? `🤝 Empate, ${q}. ${respeito(jogo.papel) ? 'Jogou certinho.' : 'Quase me pegou. Quase.'}`
        : `🏆 Você venceu, ${q}. ${respeito(jogo.papel) ? 'Merecido.' : 'Aproveita, não acostuma.'}`}`,
    };
  }
  const ameaca = LINHAS.some((l) => l.filter((i) => jogo.casas[i] === 'X').length === 2 && l.some((i) => !jogo.casas[i]));
  const posHaru = melhorJogadaVelha(jogo.casas);
  if (posHaru !== null && posHaru !== undefined && posHaru >= 0) jogo.casas[posHaru] = 'O';
  v = vencedor(jogo.casas);
  if (v) {
    return {
      ok: true, fim: true, resultado: v === 'empate' ? 'empate' : 'haru',
      texto: `🔴⚫ *JOGO DA VELHA*\n\n${tabuleiroVelha(jogo.casas)}\n\n${v === 'empate'
        ? `🤝 Empate, ${q}. ${respeito(jogo.papel) ? 'Boa partida.' : 'Sobreviveu. Por pouco.'}`
        : `👁️ *Eu venci, ${q}.* ${respeito(jogo.papel) ? 'Foi mal, mas jogo é jogo.' : 'Eu avisei que tava de olho.'}`}`,
    };
  }
  const comentario = ameaca
    ? (respeito(jogo.papel) ? `Vi a armadilha, ${q}. Bloqueei.` : `Tentou me pegar, ${q}? Eu vi. Bloqueado. 😏`)
    : (respeito(jogo.papel) ? `Sua vez, ${q}.` : `Sua vez, ${q}. Não erra de novo.`);
  return {
    ok: true, fim: false,
    texto: `🔴⚫ *JOGO DA VELHA*\n\n${tabuleiroVelha(jogo.casas)}\n\n👁️ ${comentario} Fui no *${posHaru + 1}*.\n_Manda um número de 1 a 9._`,
  };
}

// ---------------------------------------------------------------------------
// Jokenpô contra o Haru (partida até 3)
// ---------------------------------------------------------------------------
export const EMOJI_JKP = { pedra: '✊', papel: '✋', tesoura: '✌️' };
export function resultadoJokenpo(a, b) {
  if (a === b) return 'empate';
  const ganha = { pedra: 'tesoura', papel: 'pedra', tesoura: 'papel' };
  return ganha[a] === b ? 'a' : 'b';
}
export function criarJokenpo(jogador, papel = 'membro') {
  return { jogador, papel, pontosJogador: 0, pontosHaru: 0, rodada: 0 };
}
export function rodadaJokenpoContraHaru(partida, jogada, aleatorio = Math.random) {
  const opcoes = ['pedra', 'papel', 'tesoura'];
  const jogadaHaru = opcoes[Math.floor(aleatorio() * 3)];
  const q = quem(partida.papel, partida.jogador);
  partida.rodada += 1;
  const r = resultadoJokenpo(jogada, jogadaHaru);
  if (r === 'a') partida.pontosJogador += 1;
  else if (r === 'b') partida.pontosHaru += 1;
  const placar = `🏆 Você ${partida.pontosJogador} x ${partida.pontosHaru} Haru`;
  const fim = partida.pontosJogador >= 3 || partida.pontosHaru >= 3;
  const comentario = r === 'empate'
    ? `Empatou, ${q}. ${respeito(partida.papel) ? 'De novo.' : 'Leu minha mente? Sorte.'}`
    : r === 'a'
      ? (respeito(partida.papel) ? `Essa foi sua, ${q}.` : `Ganhou essa, ${q}. Não se empolga.`)
      : (respeito(partida.papel) ? `Essa foi minha, ${q}.` : `Minha, ${q}. Eu tô sempre um passo à frente. 😏`);
  return {
    fim,
    resultado: fim ? (partida.pontosJogador >= 3 ? 'jogador' : 'haru') : null,
    jogadaHaru,
    texto: `👁️ Rodada ${partida.rodada}: você ${EMOJI_JKP[jogada]} ${jogada} | Haru ${EMOJI_JKP[jogadaHaru]} ${jogadaHaru}\n${comentario}\n${placar}${fim
      ? `\n${partida.pontosJogador >= 3 ? `🎉 Você venceu a partida, ${q}.` : `🔴 *Eu venci a partida, ${q}.*`}`
      : '\n_Manda pedra, papel ou tesoura._'}`,
  };
}

// ---------------------------------------------------------------------------
// Forca contra o Haru e adivinhar número
// ---------------------------------------------------------------------------
export function criarForca(palavra, jogador, papel = 'membro') {
  return { palavra: normalizarTexto(palavra).replace(/[^a-z]/g, ''), jogador, papel, acertos: [], erradas: [], erros: 0 };
}
export function textoForcaHaru(jogo) {
  const letras = jogo.palavra.split('').map((l) => (jogo.acertos.includes(l) ? l.toUpperCase() : '_')).join(' ');
  return `🎯 *Forca*\n${letras}\n❌ Erros: ${jogo.erros}/6${jogo.erradas.length ? ` (${jogo.erradas.join(', ')})` : ''}`;
}
export function chuteForcaContraHaru(jogo, letraBruta, papelRespondente = null, jidRespondente = null) {
  const letra = normalizarTexto(letraBruta).replace(/[^a-z]/g, '').slice(0, 1);
  // Frase respeita quem respondeu (forca do grupo qualquer um chuta).
  const papel = papelRespondente || jogo.papel;
  const q = quem(papel, jidRespondente || jogo.jogador);
  if (!letra) return { ok: false, fim: false, texto: `Manda uma letra só, ${q}.` };
  const jaTentou = jogo.acertos.includes(letra) || jogo.erradas.includes(letra);
  let acertou = false;
  if (jogo.palavra.includes(letra)) {
    acertou = true;
    if (!jogo.acertos.includes(letra)) jogo.acertos.push(letra);
  } else if (!jogo.erradas.includes(letra)) {
    jogo.erradas.push(letra);
    jogo.erros += 1;
  }
  if (jogo.palavra.split('').every((l) => jogo.acertos.includes(l))) {
    return { ok: true, fim: true, resultado: 'jogador', texto: `🎉 Desvendou, ${q}: *${jogo.palavra.toUpperCase()}*. ${respeito(papel) ? 'Boa.' : 'Tá, você ganhou essa.'}` };
  }
  if (jogo.erros >= 6) {
    return { ok: true, fim: true, resultado: 'haru', texto: `💀 Forca pronta, ${q}. Era *${jogo.palavra.toUpperCase()}*. ${respeito(papel) ? 'Na próxima vai.' : 'Meu segredo continua meu.'}` };
  }
  const comentario = jaTentou
    ? respeito(papel) ? `Essa você já tentou, ${q}.` : `Essa você já tentou, ${q}. Presta atenção.`
    : acertou
      ? (respeito(papel) ? `Acertou uma, ${q}.` : `Tinha essa, ${q}. Não comemora ainda.`)
      : jogo.erros >= 5
        ? respeito(papel) ? `Último erro, ${q}.` : `Último erro, ${q}. Pensa bem.`
        : (respeito(papel) ? `Não tem essa, ${q}.` : `Errou, ${q}. A forca agradece. 😏`);
  const dica = jogo.erros === 4 && !acertou ? `\n👁️ Dica: começa com *${jogo.palavra[0].toUpperCase()}*.` : '';
  return { ok: true, fim: false, texto: `👁️ ${comentario}${dica}\n\n${textoForcaHaru(jogo)}\n_Manda a próxima letra._` };
}

export function criarAdivinhar(jogador, papel = 'membro', aleatorio = Math.random) {
  return { numero: Math.floor(aleatorio() * 100) + 1, jogador, papel, tentativas: 0, maxTentativas: 7 };
}
export function chuteAdivinharContraHaru(jogo, chuteBruto) {
  const chute = Number(chuteBruto);
  const q = quem(jogo.papel, jogo.jogador);
  if (!Number.isInteger(chute) || chute < 1 || chute > 100) {
    return { ok: false, fim: false, texto: `Chuta de 1 a 100, ${q}.` };
  }
  jogo.tentativas += 1;
  const restantes = jogo.maxTentativas - jogo.tentativas;
  if (chute === jogo.numero) {
    return { ok: true, fim: true, resultado: 'jogador', texto: `🎉 Acertou, ${q}: era *${jogo.numero}*, em ${jogo.tentativas} tentativa(s). ${respeito(jogo.papel) ? 'Boa.' : 'Sorte de principiante.'}` };
  }
  if (restantes <= 0) {
    return { ok: true, fim: true, resultado: 'haru', texto: `💀 Acabou, ${q}. Era *${jogo.numero}*. ${respeito(jogo.papel) ? 'Na próxima.' : 'Eu guardo bem meus segredos.'}` };
  }
  const distancia = Math.abs(jogo.numero - chute);
  const temperatura = distancia <= 5 ? '🔥 Fervendo.' : distancia <= 15 ? '🌤️ Morno.' : '❄️ Frio.';
  return {
    ok: true, fim: false,
    texto: `👁️ Meu número é *${jogo.numero > chute ? 'maior' : 'menor'}* que ${chute}, ${q}. ${temperatura}\n🎯 Restam *${restantes}* tentativa(s).`,
  };
}

// ---------------------------------------------------------------------------
// Protocolo Haru x Sants (lado do Haru)
// ---------------------------------------------------------------------------
export const JOGOS_IRMA = ['velha', 'jokenpo', 'forca', 'adivinhar'];
const ORDEM_LETRAS_FORCA = 'eaosrindmutclpvgbqhfzjxywk'.split('');

export function podeDesafiarIrma(config = {}, agora = Date.now(), ultimoFim = 0) {
  if (config.conversarIrma !== true) return { ok: false, motivo: 'conversa com a irmã bloqueada (dono/subdona precisa liberar)' };
  if (!config.sants && !config.santsLid) return { ok: false, motivo: 'número da Sants não configurado' };
  if (agora - ultimoFim < COOLDOWN_JOGO_IRMA_MS) return { ok: false, motivo: 'cooldown entre partidas com a irmã' };
  return { ok: true, motivo: '' };
}

export function criarDesafioIrma(tipo, agora = Date.now()) {
  if (!JOGOS_IRMA.includes(tipo)) return null;
  return {
    tipo,
    inicio: agora,
    ultimaJogadaEm: 0,
    jogadas: 0,
    aguardandoIrma: true,
    // velha: Haru é X e começa; casas espelham o tabuleiro dela.
    casas: Array(9).fill(null),
    // jokenpô: placar lido das respostas dela.
    pontosHaru: 0,
    pontosSants: 0,
    // forca: letras já chutadas, na ordem de frequência.
    letrasChutadas: [],
    // adivinhar: busca binária entre min e max.
    min: 1,
    max: 100,
    ultimoChute: null,
    idsVistos: [],
  };
}

/** Mensagem de desafio que a Sants já entende hoje, sem prefixo. */
export function mensagemDesafioIrma(tipo) {
  return `${tipo} sants`;
}

function lerTabuleiro(texto) {
  // Tabuleiro dela: ❌/⭕ nas casas ocupadas e número nas livres.
  const casas = [];
  const re = /❌|⭕|[1-9]️⃣/g;
  let m;
  const bruto = String(texto || '');
  while ((m = re.exec(bruto)) !== null) {
    casas.push(m[0] === '❌' ? 'X' : m[0] === '⭕' ? 'O' : null);
  }
  // O cabeçalho também pode trazer ❌/⭕: vale as últimas 9 casas.
  return casas.length >= 9 ? casas.slice(-9) : null;
}

function fimIrma(resultado, texto) {
  return { acao: 'fim', resultado, texto };
}
function enviarIrma(estado, texto, agora) {
  estado.jogadas += 1;
  estado.ultimaJogadaEm = agora;
  estado.aguardandoIrma = true;
  return { acao: 'enviar', texto, esperaMs: INTERVALO_JOGADA_IRMA_MS };
}

/**
 * Processa uma mensagem da Sants durante o desafio.
 * Devolve { acao: 'enviar'|'fim'|'ignorar', texto?, resultado? }.
 * Quem chama garante: remetente é a Sants configurada, permissão
 * ligada, e respeita esperaMs antes de mandar a próxima jogada.
 */
export function processarMensagemIrma(estado, textoBruto, agora = Date.now(), idMensagem = '') {
  if (!estado) return { acao: 'ignorar' };
  if (agora - estado.inicio > TIMEOUT_JOGO_IRMA_MS) {
    return fimIrma('timeout', '👁️ Minha irmã demorou demais. Partida encerrada por timeout, irmãzinha. 😏');
  }
  if (estado.jogadas >= MAX_JOGADAS_IRMA) {
    return fimIrma('limite', '👁️ Chega, irmãzinha. Partida encerrada pra não virar spam.');
  }
  if (idMensagem) {
    if (estado.idsVistos.includes(idMensagem)) return { acao: 'ignorar' };
    estado.idsVistos.push(idMensagem);
    if (estado.idsVistos.length > 60) estado.idsVistos.shift();
  }
  const texto = String(textoBruto || '');
  const t = normalizarTexto(texto);

  if (estado.tipo === 'velha') {
    // Ela abriu o jogo: Haru (X) joga a primeira.
    if (!estado.jogadas && t.includes('jogo da velha')) {
      const pos = melhorJogadaGenerica(estado.casas, 'X');
      estado.casas[pos] = 'X';
      return enviarIrma(estado, String(pos + 1), agora);
    }
    const tabuleiro = lerTabuleiro(texto);
    if (!tabuleiro) return { acao: 'ignorar' };
    estado.casas = tabuleiro;
    const v = vencedor(estado.casas);
    if (v) {
      return fimIrma(v === 'empate' ? 'empate' : v === 'X' ? 'haru' : 'sants',
        v === 'empate'
          ? '👁️ Empate, irmãzinha. Você joga bem pra uma fantasminha. 😏'
          : v === 'X'
            ? '👁️ Ganhei, irmãzinha. O olho aqui não pisca. 🔴'
            : '👁️ Tá, você ganhou essa, irmãzinha. Revanche depois.');
    }
    if (!t.includes('sua vez') && !t.includes('vou no')) return { acao: 'ignorar' };
    const pos = melhorJogadaGenerica(estado.casas, 'X');
    if (pos === null) return { acao: 'ignorar' };
    estado.casas[pos] = 'X';
    return enviarIrma(estado, String(pos + 1), agora);
  }

  if (estado.tipo === 'jokenpo') {
    if (!estado.jogadas && t.includes('jokenpo contra a sants')) {
      return enviarIrma(estado, 'pedra', agora);
    }
    const placar = t.match(/voce\s+(\d+)\s*x\s+(\d+)\s+sants/);
    if (placar) {
      estado.pontosHaru = Number(placar[1]);
      estado.pontosSants = Number(placar[2]);
    }
    if (t.includes('voce venceu a partida')) return fimIrma('haru', '👁️ Ganhei a partida, irmãzinha. Nem sua lanterninha viu. 🔴');
    if (t.includes('a sants venceu a partida')) return fimIrma('sants', '👁️ Tá, irmãzinha, essa foi sua. Não acostuma.');
    if (!t.includes('rodada') && !placar) return { acao: 'ignorar' };
    const opcoes = ['papel', 'tesoura', 'pedra'];
    return enviarIrma(estado, opcoes[estado.jogadas % 3], agora);
  }

  if (estado.tipo === 'forca') {
    if (t.includes('desvendou meu segredo') || t.includes('voce acertou')) {
      return fimIrma('haru', '👁️ Desvendei seu segredo, irmãzinha. Eu sempre descubro. 🔴');
    }
    if (t.includes('a forca venceu') || t.includes('fim de jogo')) {
      return fimIrma('sants', '👁️ Tá, irmãzinha, guardou bem dessa vez.');
    }
    if (!estado.jogadas && !t.includes('forca contra a sants')) return { acao: 'ignorar' };
    if (estado.jogadas && !t.includes('forca') && !t.includes('letra')) return { acao: 'ignorar' };
    const proxima = ORDEM_LETRAS_FORCA.find((l) => !estado.letrasChutadas.includes(l));
    if (!proxima) return fimIrma('limite', '👁️ Acabaram minhas letras, irmãzinha.');
    estado.letrasChutadas.push(proxima);
    return enviarIrma(estado, proxima, agora);
  }

  if (estado.tipo === 'adivinhar') {
    if (t.includes('acertou') && t.includes('era')) {
      return fimIrma('haru', '👁️ Achei seu número, irmãzinha. Nada escapa do meu olho. 🔴');
    }
    if (t.includes('acabaram as tentativas')) {
      return fimIrma('sants', '👁️ Tá, irmãzinha, escondeu bem dessa vez.');
    }
    if (!estado.jogadas) {
      if (!t.includes('adivinha o numero')) return { acao: 'ignorar' };
    } else {
      if (estado.ultimoChute === null) return { acao: 'ignorar' };
      if (t.includes('maior que')) estado.min = estado.ultimoChute + 1;
      else if (t.includes('menor que')) estado.max = estado.ultimoChute - 1;
      else return { acao: 'ignorar' };
    }
    const chute = Math.floor((estado.min + estado.max) / 2);
    estado.ultimoChute = chute;
    return enviarIrma(estado, String(chute), agora);
  }

  return { acao: 'ignorar' };
}
