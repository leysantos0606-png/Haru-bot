/**
 * Vigilância do Haru: detecção de insulto/racismo/regra quebrada,
 * registro resumido por grupo e separação de briga.
 *
 * O Haru NÃO pune sozinho por ocorrência: ele registra número e
 * motivo, resume pro dono/subdona e, se tiver permissão e o número
 * da Sants, avisa a irmã pra ela decidir ban/mute/advertência.
 * Na briga ele avisa primeiro; só depois intervém.
 */
import { normalizarTexto } from './core.js';

export const LIMITE_ACONTECIMENTOS = 200;
export const LIMITE_OCORRENCIAS = 100;
export const EXPIRACAO_MS = 7 * 24 * 60 * 60 * 1000;

// Palavrões e insultos dirigidos (formas normalizadas, sem acento).
const PALAVROES = [
  'fdp', 'filho da puta', 'filha da puta', 'puta', 'puto', 'merda', 'bosta',
  'caralho', 'krl', 'crlh', 'porra', 'cuzao', 'cu', 'arrombado', 'arrombada',
  'desgracado', 'desgracada', 'miseravel', 'lixo', 'verme', 'otario', 'otaria',
  'idiota', 'imbecil', 'retardado', 'retardada', 'burro', 'burra', 'babaca',
  'trouxa', 'corno', 'corna', 'vagabundo', 'vagabunda', 'safado', 'safada',
  'vsf', 'vsfd', 'vsfdr', 'vtnc', 'tnc', 'tmnc', 'pqp', 'fodase', 'foda se',
  'vai se fuder', 'vai tomar no cu', 'cala a boca', 'cala boca', 'seu lixo',
  'sua lixo', 'escroto', 'escrota', 'nojento', 'nojenta', 'podre',
];

// Racismo: expressões e insultos raciais (normalizados). Termo solto
// ambíguo (ex.: "macaco" falando do animal) só conta dirigido a pessoa.
const RACISMO_DIRETO = [
  'preto fedido', 'preta fedida', 'negro fedido', 'negra fedida',
  'preto de merda', 'negro de merda', 'volta pra africa', 'volta para africa',
  'cabelo ruim', 'cabelo de bombril', 'crioulo', 'crioula', 'negrinho',
  'negrinha', 'pretinho', 'pretinha', 'raca inferior', 'sua raca',
  'lugar de preto', 'preto nojento', 'negro nojento', 'macaco fedido',
];
const RACISMO_DIRIGIDO = ['macaco', 'macaca', 'gorila', 'chimpanze'];

function contemTermo(textoNorm, termo) {
  const escapado = termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escapado}([^a-z0-9]|$)`).test(textoNorm);
}

function dirigidoAPessoa(textoNorm) {
  return /@\d{5,20}/.test(textoNorm)
    || /\b(voce|vc|tu|seu|sua|teu|tua|te|ti|contigo)\b/.test(textoNorm);
}

export function temPalavrao(texto = '') {
  const t = normalizarTexto(texto);
  return PALAVROES.some((p) => contemTermo(t, p));
}

function detectarRacismo(textoNorm) {
  const direto = RACISMO_DIRETO.find((p) => contemTermo(textoNorm, p));
  if (direto) return direto;
  if (dirigidoAPessoa(textoNorm)) {
    return RACISMO_DIRIGIDO.find((p) => contemTermo(textoNorm, p)) || null;
  }
  return null;
}

function detectarProtecao(texto, textoNorm, protecoes = []) {
  const ativas = new Set((protecoes || []).map((p) => normalizarTexto(p).replace(/\s+/g, '')));
  if ((ativas.has('antilink') || ativas.has('antilinkgp') || ativas.has('antilink2'))
    && /(https?:\/\/|www\.|chat\.whatsapp\.com\/)/i.test(texto)) {
    return 'mandou link com antilink ligado';
  }
  if ((ativas.has('antipay') || ativas.has('antipagamento'))
    && /\b(pix|pagamento|transferencia|deposito)\b/.test(textoNorm)
    && /\d{6,}/.test(textoNorm.replace(/\s/g, ''))) {
    return 'mandou pagamento/pix com antipay ligado';
  }
  if (ativas.has('antipalavrao') && temPalavrao(texto)) {
    return 'xingou com antipalavrão ligado';
  }
  return null;
}

function detectarRegra(textoNorm, regras = []) {
  for (const regra of regras || []) {
    const r = normalizarTexto(regra);
    if (!r) continue;
    // Regra curta casa a frase; regra longa casa por 2+ palavras-chave.
    if (r.length <= 40 && textoNorm.includes(r)) return regra;
    const chaves = r.split(' ').filter((w) => w.length > 3
      && !['proibido', 'proibida', 'nao', 'pode', 'sem', 'grupo', 'aqui'].includes(w));
    const achadas = chaves.filter((w) => contemTermo(textoNorm, w));
    if (chaves.length >= 2 && achadas.length >= 2) return regra;
    if (chaves.length === 1 && achadas.length === 1 && /\b(proibido|proibida|sem|nao pode)\b/.test(r)) return regra;
  }
  return null;
}

/**
 * Detecta ocorrência numa mensagem de texto.
 * Devolve { tipo, motivo, termo } ou null.
 * tipo: 'racismo' | 'protecao' | 'regra' | 'insulto'
 */
export function detectarOcorrencia(texto = '', { regras = [], protecoes = [] } = {}) {
  const bruto = String(texto || '');
  const t = normalizarTexto(bruto);
  if (!t) return null;

  const racismo = detectarRacismo(t);
  if (racismo) return { tipo: 'racismo', motivo: `racismo: "${racismo}"`, termo: racismo };

  const protecao = detectarProtecao(bruto, t, protecoes);
  if (protecao) return { tipo: 'protecao', motivo: `quebrou proteção ativa: ${protecao}`, termo: protecao };

  const regra = detectarRegra(t, regras);
  if (regra) return { tipo: 'regra', motivo: `quebrou a regra: ${regra}`, termo: regra };

  const insulto = PALAVROES.find((p) => contemTermo(t, p));
  if (insulto) return { tipo: 'insulto', motivo: `insulto/xingamento: "${insulto}"`, termo: insulto };

  return null;
}

// ---------------------------------------------------------------------------
// Registro por grupo (limite + expiração de 7 dias)
// ---------------------------------------------------------------------------

function podar(lista, limite, agora) {
  const validos = (Array.isArray(lista) ? lista : [])
    .filter((item) => item && agora - (Number(item.quando) || 0) <= EXPIRACAO_MS);
  return validos.slice(-limite);
}

export function registrarAcontecimento(grupo, acontecimento, agora = Date.now()) {
  grupo.acontecimentos = podar(grupo.acontecimentos, LIMITE_ACONTECIMENTOS - 1, agora);
  grupo.acontecimentos.push({
    quando: agora,
    tipo: String(acontecimento?.tipo || 'nota'),
    texto: String(acontecimento?.texto || '').slice(0, 240),
    numero: acontecimento?.numero ? String(acontecimento.numero) : '',
    nome: String(acontecimento?.nome || '').slice(0, 60),
  });
  return grupo.acontecimentos[grupo.acontecimentos.length - 1];
}

export function registrarOcorrencia(grupo, ocorrencia, agora = Date.now()) {
  grupo.ocorrencias = podar(grupo.ocorrencias, LIMITE_OCORRENCIAS - 1, agora);
  const registro = {
    quando: agora,
    tipo: String(ocorrencia?.tipo || 'insulto'),
    motivo: String(ocorrencia?.motivo || '').slice(0, 200),
    numero: ocorrencia?.numero ? String(ocorrencia.numero) : '',
    nome: String(ocorrencia?.nome || '').slice(0, 60),
    trecho: String(ocorrencia?.trecho || '').slice(0, 160),
  };
  grupo.ocorrencias.push(registro);
  registrarAcontecimento(grupo, {
    tipo: 'ocorrencia',
    texto: `${registro.tipo}: ${registro.motivo}`,
    numero: registro.numero,
    nome: registro.nome,
  }, agora);
  return registro;
}

function formatarQuando(quando) {
  try {
    return new Date(quando).toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit',
      hour: '2-digit', minute: '2-digit',
    });
  } catch { return ''; }
}

/** Acha grupo pelo nome (exato ou parcial, sem acento/caixa). */
export function acharGrupoPorNome(grupos = {}, nomeBusca = '') {
  const busca = normalizarTexto(nomeBusca);
  if (!busca) return { grupo: null, chatId: null, ambiguos: [] };
  const entradas = Object.entries(grupos || {})
    .filter(([, g]) => g && normalizarTexto(g.nome || ''));
  const exatos = entradas.filter(([, g]) => normalizarTexto(g.nome) === busca);
  if (exatos.length === 1) return { grupo: exatos[0][1], chatId: exatos[0][0], ambiguos: [] };
  const parciais = entradas.filter(([, g]) => normalizarTexto(g.nome).includes(busca)
    || busca.includes(normalizarTexto(g.nome)));
  if (parciais.length === 1) return { grupo: parciais[0][1], chatId: parciais[0][0], ambiguos: [] };
  return {
    grupo: null,
    chatId: null,
    ambiguos: (exatos.length ? exatos : parciais).map(([, g]) => g.nome),
  };
}

/** Resumo do que aconteceu num grupo, pelo nome que o dono/subdona falar. */
export function resumirGrupo(grupos = {}, nomeBusca = '', agora = Date.now()) {
  const { grupo, ambiguos } = acharGrupoPorNome(grupos, nomeBusca);
  if (!grupo) {
    if (ambiguos.length) {
      return `Achei mais de um grupo com esse nome: ${ambiguos.join(', ')}. Fala o nome certinho.`;
    }
    return `Não conheço nenhum grupo chamado "${nomeBusca}". Ou eu não tô nele, ou a vigia nunca registrou nada lá.`;
  }
  const acontecimentos = podar(grupo.acontecimentos, LIMITE_ACONTECIMENTOS, agora);
  const ocorrencias = podar(grupo.ocorrencias, LIMITE_OCORRENCIAS, agora);
  const linhas = [`👁️ *Resumo do grupo "${grupo.nome}"* (últimos 7 dias)`];
  if (!acontecimentos.length && !ocorrencias.length) {
    linhas.push('Nada de importante registrado. Grupo quieto, do jeito que eu gosto.');
    return linhas.join('\n');
  }
  const porTipo = {};
  for (const o of ocorrencias) porTipo[o.tipo] = (porTipo[o.tipo] || 0) + 1;
  const contagem = Object.entries(porTipo).map(([t, n]) => `${n} ${t}`).join(', ');
  if (ocorrencias.length) linhas.push(`Ocorrências: ${ocorrencias.length} (${contagem}).`);
  // Agrupa por pessoa+tipo: contagem e até 3 exemplos curtos, sem repetir linha a linha.
  const gruposOco = new Map();
  for (const o of ocorrencias) {
    const chave = `${o.numero || o.nome || '?'}|${o.tipo}`;
    if (!gruposOco.has(chave)) gruposOco.set(chave, { numero: o.numero, nome: o.nome, tipo: o.tipo, itens: [] });
    gruposOco.get(chave).itens.push(o);
  }
  const ordenados = [...gruposOco.values()].sort((a, b) => b.itens.length - a.itens.length);
  for (const g of ordenados.slice(0, 8)) {
    const quem = g.numero ? `+${g.numero}` : (g.nome || 'número desconhecido');
    const exemplos = [...new Set(g.itens.map((o) => String(o.trecho || o.motivo || '').slice(0, 60)).filter(Boolean))].slice(0, 3);
    const ultima = g.itens[g.itens.length - 1];
    linhas.push(`• ${quem}${g.nome && g.numero ? ` (${g.nome})` : ''} — ${g.tipo} ${g.itens.length}x (última ${formatarQuando(ultima.quando)})${exemplos.length ? `: ${exemplos.map((e) => `"${e}"`).join(', ')}` : ''}`);
  }
  if (ordenados.length > 8) linhas.push(`…e mais ${ordenados.length - 8} pessoa(s)/tipo(s).`);
  const outros = acontecimentos.filter((a) => a.tipo !== 'ocorrencia').slice(-8);
  if (outros.length) {
    linhas.push('Acontecimentos:');
    for (const a of outros) linhas.push(`• ${formatarQuando(a.quando)} — ${a.texto}`);
  }
  return linhas.join('\n');
}

// ---------------------------------------------------------------------------
// Briga x brincadeira x conversa normal
// ---------------------------------------------------------------------------

const SINAIS_BRINCADEIRA = [
  'kkkk', 'kkk', 'rsrs', 'haha', 'brincadeira', 'brincando', 'zoando',
  'zueira', 'meme', '😂', '🤣', '😅', '🙃',
];
const AMEACAS = [
  'vou te pegar', 'te mato', 'vou te matar', 'te quebro', 'vou te bater',
  'sai na mao', 'vem pra cima', 'te arrebento', 'vou acabar com voce',
];

/**
 * Avalia as mensagens recentes do grupo.
 * mensagens: [{ autor, texto, quando }]
 * Devolve { nivel: 'normal'|'brincadeira'|'tensao'|'briga', pontos, motivos, participantes }
 */
export function avaliarBriga(mensagens = [], agora = Date.now()) {
  const recentes = (mensagens || []).filter((m) => m && agora - (Number(m.quando) || 0) <= 3 * 60 * 1000);
  let pontos = 0;
  const motivos = [];
  const participantes = new Set();
  let xingamentosDirigidos = 0;
  let sinaisBrincadeira = 0;
  const autoresXingando = new Set();

  for (const m of recentes) {
    const bruto = String(m.texto || '');
    const t = normalizarTexto(bruto);
    if (!t) continue;
    const brincando = SINAIS_BRINCADEIRA.some((s) => t.includes(s) || bruto.includes(s));
    if (brincando) sinaisBrincadeira += 1;
    const xingou = temPalavrao(bruto);
    const dirigido = dirigidoAPessoa(t) || /@\d{5,20}/.test(bruto);
    const ameaca = AMEACAS.some((a) => t.includes(a));
    if (ameaca && !brincando) {
      pontos += 4; motivos.push('ameaça'); participantes.add(m.autor);
    }
    if (xingou && dirigido && !brincando) {
      xingamentosDirigidos += 1;
      autoresXingando.add(m.autor);
      participantes.add(m.autor);
      pontos += 2;
    } else if (xingou && !brincando) {
      pontos += 0.5;
    }
    const letras = bruto.replace(/[^A-Za-zÀ-ÿ]/g, '');
    if (letras.length >= 8 && letras === letras.toUpperCase() && xingou) pontos += 1;
    if ((bruto.match(/!/g) || []).length >= 3 && xingou) pontos += 0.5;
  }

  // Troca de xingamentos entre 2+ pessoas pesa muito mais que um só falando.
  if (autoresXingando.size >= 2) { pontos += 3; motivos.push('troca de xingamentos'); }
  if (xingamentosDirigidos >= 3) motivos.push('xingamentos dirigidos repetidos');
  // Risada/brincadeira derruba a leitura: zoação não é briga.
  pontos -= sinaisBrincadeira * 2.5;

  let nivel = 'normal';
  if (sinaisBrincadeira > 0 && pontos < 4) nivel = 'brincadeira';
  else if (pontos >= 7 && xingamentosDirigidos >= 2) nivel = 'briga';
  else if (pontos >= 4) nivel = 'tensao';

  return {
    nivel,
    pontos: Math.round(pontos * 10) / 10,
    motivos: [...new Set(motivos)],
    participantes: [...participantes].filter(Boolean),
    xingamentosDirigidos,
    sinaisBrincadeira,
  };
}

/**
 * Avisar primeiro, intervir só depois se continuar.
 * Devolve 'avisar' | 'intervir' | 'nenhuma'.
 */
export function decisaoIntervencaoBriga(grupo = {}, avaliacao, agora = Date.now()) {
  if (!avaliacao || avaliacao.nivel !== 'briga') return 'nenhuma';
  const ultimoAviso = Number(grupo.ultimoAvisoBriga) || 0;
  const ultimaIntervencao = Number(grupo.ultimaIntervencaoBriga) || 0;
  if (agora - ultimaIntervencao < 10 * 60 * 1000) return 'nenhuma';
  if (!ultimoAviso || agora - ultimoAviso > 10 * 60 * 1000) return 'avisar';
  if (agora - ultimoAviso >= 20 * 1000) return 'intervir';
  return 'nenhuma';
}
