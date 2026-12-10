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


// ---------------------------------------------------------------------------
// Exibição: quadro no padrão dos menus, sem LID gigante.
// Ocorrência antiga pode ter LID (14-15 dígitos) gravado como "número":
// isso nunca vai pra tela — vira nome, número real ou "pessoa sem número".
// ---------------------------------------------------------------------------

/** Número real exibível (8-13 dígitos) ou ''. LID não passa. */
export function numeroExibivel(numero = '') {
  const bruto = String(numero || '');
  if (bruto.includes('@lid')) return '';
  const d = bruto.replace(/\D/g, '');
  return d.length >= 8 && d.length <= 13 ? d : '';
}

function nomeExibivel(nome = '') {
  const limpo = String(nome || '').replace(/[*_~`]/g, '').replace(/\s+/g, ' ').trim();
  if (!limpo || /^\+?[\d\s-]+$/.test(limpo)) return '';
  return limpo.length > 28 ? `${limpo.slice(0, 27)}…` : limpo;
}

/** Nome se tiver, senão +número real, senão "pessoa sem número". */
export function rotuloPessoa({ numero = '', nome = '' } = {}) {
  const n = nomeExibivel(nome);
  if (n) return n;
  const num = numeroExibivel(numero);
  return num ? `+${num}` : 'pessoa sem número';
}

function limparLids(texto = '') {
  return String(texto || '').replace(/@?\b\d{14,}\b/g, 'pessoa sem número');
}

function cortar(texto = '', max = 48) {
  const limpo = limparLids(texto).replace(/\s+/g, ' ').trim();
  return limpo.length > max ? `${limpo.slice(0, max - 1)}…` : limpo;
}

function nomeGrupoExibivel(nome = '') {
  const limpo = String(nome || '').replace(/[*_~`"]/g, '').replace(/\s+/g, ' ').trim();
  return cortar(limpo || 'grupo sem nome', 34);
}

/** Quadro 🩸🦇⛓️ igual ao dos menus; linha vazia vira respiro. */
function quadroVigia(titulo, linhas = []) {
  return [
    `🩸 *${titulo}* 🦇`,
    ...linhas.map((l) => (l ? `⛓️ ${l}` : '')),
    '🌑 _Tô de olho._',
  ].join('\n');
}

/** Resumo do que aconteceu num grupo, pelo nome que o dono/subdona falar. */
export function resumirGrupo(grupos = {}, nomeBusca = '', agora = Date.now()) {
  const { grupo, ambiguos } = acharGrupoPorNome(grupos, nomeBusca);
  if (!grupo) {
    if (ambiguos.length) {
      return quadroVigia('RESUMO DO GRUPO', [
        'Achei mais de um grupo:',
        ...ambiguos.slice(0, 5).map((n) => `↳ ${nomeGrupoExibivel(n)}`),
        'Fala o nome certinho.',
      ]);
    }
    return quadroVigia('RESUMO DO GRUPO', [
      `Não conheço "${cortar(nomeBusca, 30)}".`,
      'Ou eu não tô nele,',
      'ou nunca registrei nada lá.',
    ]);
  }
  const acontecimentos = podar(grupo.acontecimentos, LIMITE_ACONTECIMENTOS, agora);
  const ocorrencias = podar(grupo.ocorrencias, LIMITE_OCORRENCIAS, agora);
  const cabeca = [`*${nomeGrupoExibivel(grupo.nome)}*`, 'últimos 7 dias'];
  if (!acontecimentos.length && !ocorrencias.length) {
    return quadroVigia('RESUMO DO GRUPO', [...cabeca, '', 'Nada registrado.', 'Grupo quieto.']);
  }
  const linhas = [...cabeca];
  if (ocorrencias.length) {
    const porTipo = {};
    for (const o of ocorrencias) porTipo[o.tipo] = (porTipo[o.tipo] || 0) + 1;
    const contagem = Object.entries(porTipo).map(([t, n]) => `${n} ${t}`).join(' · ');
    linhas.push(`${ocorrencias.length} ocorrência(s)`, `↳ ${cortar(contagem, 44)}`, '');
  }
  // Agrupa por pessoa+tipo. Quem só tem LID entra junto em
  // "pessoas sem número" (contando quantas são), sem mostrar o LID.
  const gruposOco = new Map();
  for (const o of ocorrencias) {
    const num = numeroExibivel(o.numero);
    const nome = nomeExibivel(o.nome);
    const chave = `${num || nome || 'sem-numero'}|${o.tipo}`;
    if (!gruposOco.has(chave)) {
      gruposOco.set(chave, { numero: num, nome, tipo: o.tipo, itens: [], pessoas: new Set() });
    }
    const g = gruposOco.get(chave);
    g.itens.push(o);
    g.pessoas.add(String(o.numero || o.nome || '?'));
  }
  const ordenados = [...gruposOco.values()].sort((a, b) => b.itens.length - a.itens.length);
  for (const g of ordenados.slice(0, 6)) {
    const quem = !g.numero && !g.nome && g.pessoas.size > 1
      ? `${g.pessoas.size} pessoas sem número`
      : rotuloPessoa(g);
    const comNumero = g.nome && g.numero ? `${quem} (+${g.numero})` : quem;
    linhas.push(`${comNumero} — ${g.tipo} ${g.itens.length}x`);
    const ultima = g.itens[g.itens.length - 1];
    linhas.push(`↳ última ${formatarQuando(ultima.quando)}`);
    const exemplos = [...new Set(g.itens
      .map((o) => cortar(o.trecho || o.motivo || '', 44)).filter(Boolean))].slice(0, 2);
    for (const e of exemplos) linhas.push(`↳ "${e}"`);
  }
  if (ordenados.length > 6) linhas.push(`…e mais ${ordenados.length - 6} pessoa(s)/tipo(s).`);
  const outros = acontecimentos.filter((a) => a.tipo !== 'ocorrencia').slice(-5);
  if (outros.length) {
    linhas.push('', '*Acontecimentos*');
    for (const a of outros) linhas.push(`↳ ${formatarQuando(a.quando)} — ${cortar(a.texto, 52)}`);
  }
  return quadroVigia('RESUMO DO GRUPO', linhas);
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

// ---------------------------------------------------------------------------
// Ficha da pessoa, modo silêncio e relatório da noite
// ---------------------------------------------------------------------------

/** "30min", "30", "90m", "1h", "2h30", "1h30min" -> ms (teto 24h) ou null. */
export function parseDuracaoSilencio(texto = '') {
  const t = normalizarTexto(texto).replace(/\s+/g, '');
  if (!t) return null;
  let minutos = null;
  let m = t.match(/^(\d{1,3})h(?:(\d{1,2})(?:min|m)?)?$/);
  if (m) minutos = Number(m[1]) * 60 + Number(m[2] || 0);
  else if ((m = t.match(/^(\d{1,4})(?:min|m)?$/))) minutos = Number(m[1]);
  if (!minutos || minutos <= 0) return null;
  return Math.min(minutos, 24 * 60) * 60000;
}

export function silencioAtivo(grupo, agora = Date.now()) {
  return Number(grupo?.silencioAte || 0) > agora;
}

function formatarHoraSP(quando) {
  try {
    return new Date(quando).toLocaleTimeString('pt-BR', {
      timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit',
    });
  } catch { return ''; }
}

/** Ficha resumida de uma pessoa num grupo (só dados já registrados). */
export function montarFicha({ mencaoAlvo = '', numero = '', nome = '', papelAlvo = 'membro',
  advertencias = 0, ocorrencias = [], naBlacklist = false, mutado = false,
  bloqueado = false, admin = false, agora = Date.now() } = {}) {
  const recentes = (ocorrencias || []).filter((o) => o && agora - (Number(o.quando) || 0) <= EXPIRACAO_MS);
  const porTipo = {};
  for (const o of recentes) porTipo[o.tipo] = (porTipo[o.tipo] || 0) + 1;
  const contagem = Object.entries(porTipo).map(([t, n]) => `${n} ${t}`).join(' · ');
  const rotuloPapel = papelAlvo === 'dono' ? 'dono (mestre)'
    : papelAlvo === 'subdona' ? 'subdona (mãe)'
      : papelAlvo === 'irma' ? 'minha irmã Sants'
        : admin ? 'admin do grupo' : 'membro';
  // Menção só se for número real; @LID gigante vira nome/sem número.
  const mencaoLimpa = numeroExibivel(mencaoAlvo) ? `@${numeroExibivel(mencaoAlvo)}` : '';
  const quem = mencaoLimpa || rotuloPessoa({ numero, nome });
  const num = numeroExibivel(numero);
  const linhas = [
    `👁️ ${quem}`,
    `↳ ${rotuloPapel}${num && !mencaoLimpa ? ` · +${num}` : ''}`,
    '',
    `⚠️ Advertências: ${advertencias}/3`,
    `📋 Ocorrências (7 dias): ${recentes.length}`,
  ];
  if (contagem) linhas.push(`↳ ${cortar(contagem, 44)}`);
  linhas.push(
    `🚫 Lista negra: ${naBlacklist ? 'sim' : 'não'}`,
    `🔇 Mutado: ${mutado ? 'sim' : 'não'}`,
  );
  if (bloqueado) linhas.push('⛔ Bloqueado pelo Haru: sim');
  if (recentes.length) {
    linhas.push('', '*Últimas*');
    for (const o of recentes.slice(-5)) {
      linhas.push(`↳ ${formatarQuando(o.quando)} — ${cortar(o.motivo, 48)}`);
    }
  } else if (!advertencias && !naBlacklist && !mutado) {
    linhas.push('', 'Nada contra. Ficha limpa.');
  }
  return quadroVigia('FICHA', linhas);
}

/** Data/hora em America/Sao_Paulo: { data: 'AAAA-MM-DD', hora, minuto }. */
export function partesSP(agora = Date.now()) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(agora));
  const p = Object.fromEntries(partes.map((x) => [x.type, x.value]));
  return { data: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour), minuto: Number(p.minute) };
}

/** Relatório da manhã: 1x/dia a partir das 8h (SP), se ligado. */
export function deveEnviarRelatorio(relatorio, agora = Date.now()) {
  if (!relatorio || relatorio.ativo === false) return null;
  const { data, hora } = partesSP(agora);
  if (hora < 8) return null;
  if (relatorio.ultimoEnvio === data) return null;
  return data;
}

/** Resumo das ocorrências das últimas 24h em todos os grupos. */
export function montarRelatorioNoite(grupos = {}, agora = Date.now(), tratamento = 'mestre') {
  const desde = agora - 24 * 60 * 60 * 1000;
  const trat = tratamento === 'mãe' ? 'Mãe' : 'Mestre';
  let total = 0;
  const porGrupo = [];
  for (const grupo of Object.values(grupos || {})) {
    if (!grupo) continue;
    const recentes = (grupo.ocorrencias || []).filter((o) => o && Number(o.quando) >= desde);
    if (!recentes.length) continue;
    total += recentes.length;
    const porTipo = {};
    const porPessoa = new Map();
    const semNumero = { pessoas: new Set(), n: 0 };
    for (const o of recentes) {
      porTipo[o.tipo] = (porTipo[o.tipo] || 0) + 1;
      const quem = rotuloPessoa(o);
      if (quem === 'pessoa sem número') {
        semNumero.pessoas.add(String(o.numero || o.nome || '?'));
        semNumero.n += 1;
      } else {
        porPessoa.set(quem, (porPessoa.get(quem) || 0) + 1);
      }
    }
    const piores = [...porPessoa.entries()].map(([quem, n]) => ({ quem, n }));
    if (semNumero.n) {
      piores.push({
        quem: semNumero.pessoas.size > 1
          ? `${semNumero.pessoas.size} pessoas sem número` : 'pessoa sem número',
        n: semNumero.n,
      });
    }
    piores.sort((a, b) => b.n - a.n);
    porGrupo.push({
      nome: nomeGrupoExibivel(grupo.nome),
      n: recentes.length,
      tipos: Object.entries(porTipo).map(([t, n]) => `${n} ${t}`).join(' · '),
      piores: piores.slice(0, 3),
    });
  }
  if (!total) {
    return quadroVigia('RELATÓRIO DA NOITE', [
      `${trat}, últimas 24h:`,
      'Noite quieta. 👁️',
      'Nenhuma ocorrência.',
    ]);
  }
  const linhas = [
    `${trat}, últimas 24h:`,
    `${total} ocorrência(s) · ${porGrupo.length} grupo(s)`,
    '',
  ];
  for (const g of porGrupo.sort((a, b) => b.n - a.n).slice(0, 6)) {
    linhas.push(`*${g.nome}* — ${g.n}`);
    linhas.push(`↳ ${cortar(g.tipos, 44)}`);
    for (const p of g.piores) linhas.push(`↳ ${p.quem} · ${p.n}x`);
    linhas.push('');
  }
  if (porGrupo.length > 6) linhas.push(`…e mais ${porGrupo.length - 6} grupo(s).`, '');
  linhas.push('Detalhe: .resumo <nome do grupo>');
  return quadroVigia('RELATÓRIO DA NOITE', linhas);
}
