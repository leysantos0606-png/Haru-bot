/**
 * Utilidades do Haru-Bot: calculadora, consultas em APIs públicas sem
 * chave e conversão de figurinha via ffmpeg.
 *
 * Convenções de retorno:
 * - entrada inválida ou "não encontrado" -> null (nas consultas);
 * - falha de rede/HTTP -> lança Error (quem chama responde no chat);
 * - buscarGifCategoria nunca lança: devolve Buffer ou null;
 * - calculadora e conversões lançam Error com motivo claro.
 * Sem RPG e sem Gold.
 */

import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const CABECALHOS = { 'User-Agent': 'HaruBot/1.0', Accept: 'application/json' };

// ---------------------------------------------------------------------------
// HTTP com timeout (todas as consultas passam por aqui)
// ---------------------------------------------------------------------------

async function buscarResposta(url, opcoes = {}, timeoutMs = 12000) {
  const res = await fetch(url, {
    ...opcoes,
    headers: { ...CABECALHOS, ...(opcoes.headers || {}) },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const erro = new Error(`HTTP ${res.status} em ${new URL(url).hostname}`);
    erro.status = res.status;
    throw erro;
  }
  return res;
}

async function buscarJson(url, opcoes = {}, timeoutMs) {
  return (await buscarResposta(url, opcoes, timeoutMs)).json();
}

function limparHtml(texto, limite = 600) {
  return String(texto || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, limite);
}

// ---------------------------------------------------------------------------
// Calculadora segura (parser próprio, sem eval/Function)
// Aceita + - * / % ^ parênteses, x/×/÷, vírgula decimal, multiplicação
// implícita antes de "(" e sobrescritos (2³, 2¹⁰, (1+2)², 2⁻¹).
// "%" entre números é resto (10%3 = 1); no fim é porcentagem (50% = 0,5).
// ---------------------------------------------------------------------------

export function calcularExpressao(expr) {
  const sobrescritos = {
    '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
    '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-',
  };
  const texto = String(expr ?? '')
    .trim()
    .replace(/,/g, '.')
    .replace(/[×x]/gi, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/([0-9)])([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)/g,
      (_, base, expoente) => `${base}^(${[...expoente].map((c) => sobrescritos[c]).join('')})`);
  if (!texto || texto.length > 200) throw new Error('expressão vazia ou longa demais');

  const tokens = [];
  for (let i = 0; i < texto.length;) {
    const resto = texto.slice(i);
    const numero = resto.match(/^(?:\d+(?:\.\d*)?|\.\d+)/);
    if (numero) {
      tokens.push({ tipo: 'numero', valor: Number(numero[0]) });
      i += numero[0].length;
    } else if ('+-*/%^()'.includes(texto[i])) {
      tokens.push({ tipo: texto[i] });
      i += 1;
    } else if (/\s/.test(texto[i])) {
      i += 1;
    } else {
      throw new Error(`caractere inválido na expressão: ${texto[i]}`);
    }
  }
  if (!tokens.some((t) => t.tipo === 'numero')) throw new Error('expressão sem número');

  let pos = 0;
  const atual = () => tokens[pos];
  const seguinte = () => tokens[pos + 1];

  function primario() {
    const token = atual();
    if (!token) throw new Error('expressão incompleta');
    if (token.tipo === 'numero') {
      pos += 1;
      return token.valor;
    }
    if (token.tipo === '(') {
      pos += 1;
      const valor = soma();
      if (atual()?.tipo !== ')') throw new Error('parêntese sem fechar');
      pos += 1;
      return valor;
    }
    throw new Error('expressão inválida');
  }

  function porcentagem(valor) {
    // Só é porcentagem se o % NÃO estiver entre dois operandos (aí é resto).
    while (atual()?.tipo === '%'
      && seguinte()?.tipo !== 'numero' && seguinte()?.tipo !== '(') {
      pos += 1;
      valor /= 100;
    }
    return valor;
  }

  function potencia() {
    const base = porcentagem(primario());
    if (atual()?.tipo !== '^') return base;
    pos += 1;
    return base ** unario(); // associativa à direita: 2^3^2 = 512
  }

  function unario() {
    if (atual()?.tipo === '-') { pos += 1; return -unario(); }
    if (atual()?.tipo === '+') { pos += 1; return unario(); }
    return potencia();
  }

  function termo() {
    let valor = unario();
    for (;;) {
      const op = atual()?.tipo;
      if (op === '(') { // multiplicação implícita: 2(3+1)
        valor *= unario();
      } else if (op === '*' || op === '/' || op === '%') {
        pos += 1;
        const outro = unario();
        if ((op === '/' || op === '%') && outro === 0) {
          throw new Error(op === '/' ? 'divisão por zero' : 'resto por zero');
        }
        valor = op === '*' ? valor * outro : op === '/' ? valor / outro : valor % outro;
      } else {
        return valor;
      }
    }
  }

  function soma() {
    let valor = termo();
    while (atual()?.tipo === '+' || atual()?.tipo === '-') {
      const op = atual().tipo;
      pos += 1;
      valor = op === '+' ? valor + termo() : valor - termo();
    }
    return valor;
  }

  const resultado = soma();
  if (pos !== tokens.length) throw new Error('expressão inválida');
  if (!Number.isFinite(resultado)) throw new Error('resultado fora do limite');
  // Evita 0.30000000000000004 sem estragar número grande.
  return Math.abs(resultado) < 1e6
    ? Math.round(resultado * 1e10) / 1e10
    : Number(resultado.toPrecision(15));
}

// ---------------------------------------------------------------------------
// Tradução (Google translate_a/single; MyMemory de reserva)
// ---------------------------------------------------------------------------

const IDIOMAS = {
  portugues: 'pt', ingles: 'en', espanhol: 'es', frances: 'fr', alemao: 'de',
  italiano: 'it', japones: 'ja', coreano: 'ko', chines: 'zh', russo: 'ru',
  arabe: 'ar', hindi: 'hi', holandes: 'nl', polones: 'pl', turco: 'tr',
};

function codigoIdioma(idioma, padrao) {
  const bruto = String(idioma || padrao).trim().toLowerCase();
  const semAcento = bruto.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return IDIOMAS[semAcento] || bruto;
}

export async function traduzirTexto(texto, destino = 'pt', origem = 'auto') {
  const original = String(texto || '').trim();
  if (!original) return null;
  const para = codigoIdioma(destino, 'pt');
  const de = codigoIdioma(origem, 'auto');
  // O endpoint gratuito aceita texto curto por vez: quebra em pedaços.
  const pedacos = [];
  let resto = original;
  while (resto.length > 450) {
    let corte = resto.lastIndexOf(' ', 450);
    if (corte < 200) corte = 450;
    pedacos.push(resto.slice(0, corte));
    resto = resto.slice(corte).trimStart();
  }
  pedacos.push(resto);

  const traduzidos = [];
  for (const pedaco of pedacos) {
    try {
      const dados = await buscarJson(
        'https://translate.googleapis.com/translate_a/single'
        + `?client=gtx&sl=${encodeURIComponent(de)}&tl=${encodeURIComponent(para)}`
        + `&dt=t&q=${encodeURIComponent(pedaco)}`,
      );
      const junto = (dados?.[0] || []).map((parte) => parte?.[0] || '').join('');
      if (!junto) throw new Error('tradução vazia');
      traduzidos.push(junto);
    } catch (erro) {
      if (de === 'auto') throw erro; // MyMemory não detecta idioma sozinho
      const dados = await buscarJson(
        'https://api.mymemory.translated.net/get'
        + `?q=${encodeURIComponent(pedaco)}&langpair=${encodeURIComponent(de)}|${encodeURIComponent(para)}`,
      );
      const traduzido = dados?.responseData?.translatedText;
      if (!traduzido) throw erro;
      traduzidos.push(traduzido);
    }
  }
  return traduzidos.join(' ');
}

// ---------------------------------------------------------------------------
// Clima (wttr.in; open-meteo de reserva) -> texto pronto pra enviar
// ---------------------------------------------------------------------------

const CODIGOS_CLIMA = {
  0: 'céu limpo', 1: 'quase limpo', 2: 'parcialmente nublado', 3: 'nublado',
  45: 'neblina', 48: 'neblina', 51: 'garoa fraca', 53: 'garoa', 55: 'garoa forte',
  61: 'chuva fraca', 63: 'chuva', 65: 'chuva forte', 71: 'neve fraca',
  73: 'neve', 75: 'neve forte', 80: 'pancadas de chuva', 81: 'pancadas de chuva',
  82: 'pancadas fortes', 95: 'trovoada', 96: 'trovoada com granizo', 99: 'trovoada com granizo',
};

export async function climaCidade(cidade) {
  const nome = String(cidade || '').trim();
  if (!nome) return null;
  try {
    const dados = await buscarJson(
      `https://wttr.in/${encodeURIComponent(nome)}?format=j1&lang=pt`,
      { headers: { 'User-Agent': 'curl' } },
    );
    const atual = dados?.current_condition?.[0];
    if (!atual) throw new Error('wttr sem condição atual');
    const area = dados?.nearest_area?.[0];
    const local = [area?.areaName?.[0]?.value, area?.region?.[0]?.value]
      .filter(Boolean).join(', ') || nome;
    const descricao = atual.lang_pt?.[0]?.value || atual.weatherDesc?.[0]?.value || '';
    return `${local}: ${descricao} ${atual.temp_C}°C `
      + `(sensação ${atual.FeelsLikeC}°C), umidade ${atual.humidity}%, `
      + `vento ${atual.windspeedKmph} km/h`;
  } catch {
    // Reserva: geocodifica e lê a previsão atual do open-meteo.
    const busca = await buscarJson(
      'https://geocoding-api.open-meteo.com/v1/search'
      + `?name=${encodeURIComponent(nome)}&count=1&language=pt&format=json`,
    );
    const lugar = busca?.results?.[0];
    if (!lugar) return null;
    const dados = await buscarJson(
      'https://api.open-meteo.com/v1/forecast'
      + `?latitude=${lugar.latitude}&longitude=${lugar.longitude}`
      + '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m'
      + '&timezone=auto',
    );
    const atual = dados?.current;
    if (!atual) return null;
    const local = [lugar.name, lugar.admin1].filter(Boolean).join(', ');
    const descricao = CODIGOS_CLIMA[atual.weather_code] || 'tempo atual';
    return `${local}: ${descricao} ${Math.round(atual.temperature_2m)}°C `
      + `(sensação ${Math.round(atual.apparent_temperature)}°C), `
      + `umidade ${atual.relative_humidity_2m}%, `
      + `vento ${Math.round(atual.wind_speed_10m)} km/h`;
  }
}

// ---------------------------------------------------------------------------
// CEP (ViaCEP), DDD (BrasilAPI) e cotação (AwesomeAPI economia)
// ---------------------------------------------------------------------------

export async function buscarCep(cep) {
  const digitos = String(cep || '').replace(/\D/g, '');
  if (digitos.length !== 8) return null;
  const dados = await buscarJson(`https://viacep.com.br/ws/${digitos}/json/`);
  if (!dados || dados.erro) return null;
  return {
    cep: dados.cep,
    logradouro: dados.logradouro || '',
    complemento: dados.complemento || '',
    bairro: dados.bairro || '',
    cidade: dados.localidade || '',
    uf: dados.uf || '',
    estado: dados.estado || '',
    ddd: dados.ddd || '',
    ibge: dados.ibge || '',
  };
}

export async function buscarDdd(ddd) {
  const digitos = String(ddd || '').replace(/\D/g, '');
  if (digitos.length !== 2) return null;
  let dados;
  try {
    dados = await buscarJson(`https://brasilapi.com.br/api/ddd/v1/${digitos}`);
  } catch (erro) {
    if (erro.status === 404) return null;
    throw erro;
  }
  if (!dados?.state) return null;
  return { ddd: digitos, estado: dados.state, cidades: dados.cities || [] };
}

const MOEDAS = {
  dolar: 'USD', euro: 'EUR', libra: 'GBP', iene: 'JPY', bitcoin: 'BTC',
  peso: 'ARS', franco: 'CHF', yuan: 'CNY', real: 'BRL',
};

export async function cotacaoMoeda(codigo = 'USD') {
  const bruto = String(codigo || 'USD').trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let moeda = MOEDAS[bruto] || bruto.toUpperCase().replace(/[^A-Z]/g, '');
  if (moeda.length > 3 && moeda.endsWith('BRL')) moeda = moeda.slice(0, -3);
  if (!/^[A-Z]{3,4}$/.test(moeda) || moeda === 'BRL') return null;
  let dados;
  try {
    dados = await buscarJson(
      `https://economia.awesomeapi.com.br/json/last/${moeda}-BRL`,
    );
  } catch (erro) {
    if (erro.status === 404) return null;
    throw erro;
  }
  const cotacao = dados?.[`${moeda}BRL`];
  if (!cotacao) return null;
  const numero = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
  return {
    codigo: moeda,
    nome: String(cotacao.name || moeda).split('/')[0],
    compra: numero(cotacao.bid),
    venda: numero(cotacao.ask),
    maxima: numero(cotacao.high),
    minima: numero(cotacao.low),
    variacao: numero(cotacao.varBid),
    variacaoPercentual: numero(cotacao.pctChange),
    atualizadoEm: cotacao.create_date || null,
  };
}

// ---------------------------------------------------------------------------
// Wikipedia PT, anime (AniList) e futebol (TheSportsDB, chave de teste 123)
// ---------------------------------------------------------------------------

export async function buscarWikipedia(termo) {
  const busca = String(termo || '').trim();
  if (!busca) return null;
  const params = new URLSearchParams({
    action: 'query', format: 'json', generator: 'search',
    gsrsearch: busca, gsrlimit: '1',
    prop: 'extracts|pageimages|info', exintro: '1', explaintext: '1',
    exchars: '900', piprop: 'original', inprop: 'url',
  });
  const dados = await buscarJson(`https://pt.wikipedia.org/w/api.php?${params}`);
  const pagina = Object.values(dados?.query?.pages || {})[0];
  if (!pagina?.title) return null;
  return {
    titulo: pagina.title,
    resumo: limparHtml(pagina.extract, 900),
    url: pagina.fullurl || `https://pt.wikipedia.org/wiki/${encodeURIComponent(pagina.title)}`,
    imagem: pagina.original?.source || null,
  };
}

export async function buscarAnime(termo) {
  const busca = String(termo || '').trim();
  if (!busca) return null;
  const dados = await buscarJson('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: 'query($s:String){Media(search:$s,type:ANIME){'
        + 'title{romaji english} averageScore episodes status seasonYear format '
        + 'genres description coverImage{large} siteUrl}}',
      variables: { s: busca },
    }),
  });
  const anime = dados?.data?.Media;
  if (!anime) return null;
  return {
    titulo: anime.title?.english || anime.title?.romaji || busca,
    tituloRomaji: anime.title?.romaji || null,
    nota: anime.averageScore ? anime.averageScore / 10 : null,
    episodios: anime.episodes ?? null,
    status: anime.status || null,
    ano: anime.seasonYear ?? null,
    formato: anime.format || null,
    generos: anime.genres || [],
    sinopse: limparHtml(anime.description, 600),
    imagem: anime.coverImage?.large || null,
    url: anime.siteUrl || null,
  };
}

export async function buscarFutebol(time) {
  const busca = String(time || '').trim();
  if (!busca) return null;
  const dados = await buscarJson(
    `https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t=${encodeURIComponent(busca)}`,
  );
  const equipe = dados?.teams?.[0];
  if (!equipe) return null;
  let proximo = null;
  try {
    const eventos = await buscarJson(
      `https://www.thesportsdb.com/api/v1/json/123/eventsnext.php?id=${equipe.idTeam}`,
    );
    const evento = eventos?.events?.[0];
    if (evento) {
      proximo = `${evento.strEvent} — ${evento.dateEvent}`
        + `${evento.strTime ? ` ${evento.strTime.slice(0, 5)}` : ''}`;
    }
  } catch { /* próximo jogo é bônus: sem ele, o resto continua válido */ }
  return {
    nome: equipe.strTeam,
    liga: equipe.strLeague || null,
    pais: equipe.strCountry || null,
    estadio: equipe.strStadium || null,
    fundacao: equipe.intFormedYear ? Number(equipe.intFormedYear) : null,
    proximo,
    imagem: equipe.strBadge || null,
  };
}

// ---------------------------------------------------------------------------
// Figurinha via ffmpeg (imagem/vídeo/gif -> webp 512x512, recorte central)
// ---------------------------------------------------------------------------

function extensaoDe(buffer, mimetype = '') {
  const tipo = String(mimetype).toLowerCase().split(';')[0].trim();
  const porTipo = {
    'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif',
    'image/webp': 'webp', 'image/bmp': 'bmp', 'video/mp4': 'mp4',
    'video/webm': 'webm', 'video/quicktime': 'mov', 'video/3gpp': '3gp',
  };
  if (porTipo[tipo]) return porTipo[tipo];
  // Sem mimetype confiável, fareja a assinatura do arquivo.
  if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.toString('ascii', 0, 4) === 'GIF8') return 'gif';
  if (buffer.toString('ascii', 0, 4) === 'RIFF'
    && buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (buffer.toString('ascii', 4, 8) === 'ftyp') return 'mp4';
  if (buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return 'webm';
  return 'bin';
}

function ehWebpAnimado(buffer) {
  return buffer.toString('ascii', 0, 4) === 'RIFF'
    && buffer.toString('ascii', 8, 12) === 'WEBP'
    && buffer.includes(Buffer.from('ANIM'));
}

async function comTemporarios(buffer, extEntrada, extSaida, trabalho) {
  // No Termux/Android, usa tmp/ dentro da pasta do bot em vez de /tmp.
  const raiz = path.dirname(fileURLToPath(import.meta.url));
  const baseTmp = process.env.TMPDIR || path.join(raiz, 'tmp');
  await mkdir(baseTmp, { recursive: true });
  const pasta = await mkdtemp(path.join(baseTmp, 'haru-fig-'));
  const entrada = path.join(pasta, `entrada.${extEntrada}`);
  const saida = path.join(pasta, `saida.${extSaida}`);
  try {
    await writeFile(entrada, buffer);
    return await trabalho(entrada, saida, pasta);
  } finally {
    await rm(pasta, { recursive: true, force: true }).catch(() => {});
  }
}

async function rodarFfmpeg(args, timeoutMs = 60000) {
  try {
    await execFileAsync('ffmpeg', args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 });
  } catch (erro) {
    if (erro.code === 'ENOENT') throw new Error('ffmpeg não está instalado');
    const detalhe = String(erro.stderr || erro.message || '')
      .split('\n').filter(Boolean).slice(-1)[0] || 'erro desconhecido';
    throw new Error(`ffmpeg falhou: ${detalhe.slice(0, 160)}`);
  }
}

export async function converterParaFigurinha(buffer, mimetype = '') {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw new Error('buffer de mídia vazio');
  }
  if (buffer.length > 50 * 1024 * 1024) throw new Error('mídia grande demais (máx. 50 MB)');
  const ext = extensaoDe(buffer, mimetype);
  const animado = ['gif', 'mp4', 'webm', 'mov', '3gp'].includes(ext)
    || (ext === 'webp' && ehWebpAnimado(buffer));
  const recorte = "crop='min(iw,ih)':'min(iw,ih)',scale=512:512";

  return comTemporarios(buffer, ext, 'webp', async (entrada, saida) => {
    if (!animado) {
      // Qualidade caindo até caber no limite de figurinha parada (~100 KB).
      let menor = null;
      for (const qualidade of [80, 60, 40]) {
        await rodarFfmpeg(['-y', '-i', entrada, '-vf', recorte,
          '-vframes', '1', '-c:v', 'libwebp', '-q:v', String(qualidade), saida]);
        menor = await readFile(saida);
        if (menor.length <= 100 * 1024) return menor;
      }
      return menor;
    }
    // Animada: até 10s, fps/qualidade caindo até caber em ~500 KB.
    let menor = null;
    let ultimoErro = null;
    for (const [fps, qualidade] of [[15, 75], [12, 60], [10, 50]]) {
      try {
        await rodarFfmpeg(['-y', '-i', entrada, '-t', '10',
          '-vf', `${recorte},fps=${fps}`,
          '-loop', '0', '-c:v', 'libwebp', '-lossless', '0',
          '-q:v', String(qualidade), '-preset', 'default',
          '-an', '-vsync', '0', saida]);
        menor = await readFile(saida);
        if (menor.length <= 500 * 1024) return menor;
      } catch (erro) {
        ultimoErro = erro;
      }
    }
    if (menor) return menor;
    throw ultimoErro || new Error('não consegui converter a figurinha animada');
  });
}

/**
 * Figurinha (webp) -> MP4 (formato que o WhatsApp exibe como GIF).
 * O ffmpeg sozinho não decodifica webp animado, então
 * nesse caso usa o sharp se ele estiver instalado; sem sharp, avisa.
 */
export async function figurinhaParaGif(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw new Error('buffer de figurinha vazio');
  }
  if (buffer.length > 50 * 1024 * 1024) throw new Error('figurinha grande demais (máx. 50 MB)');
  const ext = extensaoDe(buffer);
  const filtro = 'scale=512:512:force_original_aspect_ratio=decrease,'
    + 'pad=512:512:(ow-iw)/2:(oh-ih)/2:color=white,fps=20,format=yuv420p';
  const paraMp4 = (entrada, saida, antes = []) => rodarFfmpeg(
    ['-y', ...antes, '-i', entrada, '-t', '10', '-vf', filtro,
      '-c:v', 'libx264', '-movflags', '+faststart', '-an', saida],
  ).then(() => readFile(saida));

  if (ext === 'webp' && ehWebpAnimado(buffer)) {
    let sharp;
    try {
      ({ default: sharp } = await import('sharp'));
    } catch {
      throw new Error('figurinha animada precisa do sharp instalado para virar GIF');
    }
    const gif = await sharp(buffer, { animated: true }).gif().toBuffer();
    return comTemporarios(gif, 'gif', 'mp4', (entrada, saida) => paraMp4(entrada, saida));
  }
  if (['gif', 'mp4', 'webm', 'mov', '3gp'].includes(ext)) {
    return comTemporarios(buffer, ext, 'mp4', (entrada, saida) => paraMp4(entrada, saida));
  }
  // Figurinha parada: vira MP4 curto com o quadro repetido.
  return comTemporarios(buffer, ext, 'mp4',
    (entrada, saida) => paraMp4(entrada, saida, ['-loop', '1']));
}

// ---------------------------------------------------------------------------
// GIF de anime por categoria (nekos.best API v2, sem chave)
// ---------------------------------------------------------------------------

export async function buscarGifCategoria(categoria) {
  const nome = String(categoria || '').trim().toLowerCase();
  if (!/^[a-z]{2,30}$/.test(nome)) return null;
  try {
    const dados = await buscarJson(`https://nekos.best/api/v2/${nome}`, {}, 8000);
    const url = dados?.results?.[0]?.url;
    if (!url || !String(url).startsWith('https://')) return null;
    const res = await buscarResposta(url, {}, 20000);
    if (Number(res.headers.get('content-length')) > 20 * 1024 * 1024) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    return buffer.length && buffer.length <= 20 * 1024 * 1024 ? buffer : null;
  } catch {
    return null;
  }
}
