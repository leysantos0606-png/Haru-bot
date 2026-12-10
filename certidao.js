/**
 * Certidão digital de casamento virtual do Haru-Bot.
 * Tema vermelho/preto, fotos circulares e nomes de exibição reais.
 * Renderiza via sharp (opcional), rsvg-convert ou ffmpeg/librsvg.
 * No Termux, a instalação leve usa ffmpeg e não precisa do sharp.
 */
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { digitos, numeroDeJid } from './core.js';

const execFileAsync = promisify(execFile);

export function escaparXml(valor = '') {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function truncarNome(nome = '', limite = 24) {
  const limpo = String(nome || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const caracteres = [...limpo];
  if (caracteres.length <= limite) return limpo;
  return `${caracteres.slice(0, Math.max(1, limite - 1)).join('').trimEnd()}…`;
}

export function formatarNumeroJid(jid = '') {
  const numero = digitos(numeroDeJid(jid));
  if (!numero) return 'Sem nome';
  if (numero.startsWith('55') && (numero.length === 12 || numero.length === 13)) {
    const ddd = numero.slice(2, 4);
    const resto = numero.slice(4);
    const corte = resto.length - 4;
    return `+55 ${ddd} ${resto.slice(0, corte)}-${resto.slice(corte)}`;
  }
  return `+${numero.replace(/(\d{4})(?=\d)/g, '$1 ')}`;
}

function nomeValido(nome) {
  const limpo = truncarNome(nome, 40);
  if (!limpo) return '';
  // Nunca deixa o placeholder da imagem de referência vazar para a certidão.
  if (/^pessoa marcada$/i.test(limpo)) return '';
  return limpo;
}

function mesmoIdentificador(a, b) {
  if (!a || !b) return false;
  if (String(a) === String(b)) return true;
  const da = digitos(a);
  const db = digitos(b);
  return da.length >= 10 && da === db;
}

function nomeDoParticipante(participante) {
  if (!participante || typeof participante !== 'object') return '';
  return nomeValido(
    participante.notify
    || participante.name
    || participante.verifiedName
    || participante.pushName
    || participante.displayName
    || '',
  );
}

/**
 * Resolve o nome de exibição sem inventar placeholder.
 * Ordem: candidatos explícitos, participante do grupo, nomes recentes
 * e, só no fim, o número formatado.
 */
export function resolverNomeCertidao({ jid = '', nomeFixo = '', candidatos = [], participantes = [], recentes = null } = {}) {
  const fixo = nomeValido(nomeFixo);
  if (fixo) return truncarNome(fixo);
  for (const candidato of candidatos || []) {
    const nome = nomeValido(candidato);
    if (nome) return truncarNome(nome);
  }

  for (const participante of participantes || []) {
    const ids = [
      participante?.id,
      participante?.lid,
      participante?.phoneNumber,
      participante?.jid,
      participante?.participant,
    ].filter(Boolean);
    if (ids.some((id) => mesmoIdentificador(id, jid))) {
      const nome = nomeDoParticipante(participante);
      if (nome) return truncarNome(nome);
    }
  }

  const recentesLista = recentes instanceof Map
    ? [...recentes.entries()]
    : Array.isArray(recentes)
      ? recentes
      : recentes && typeof recentes === 'object'
        ? Object.entries(recentes)
        : [];
  for (const entrada of recentesLista) {
    const [chave, valor] = Array.isArray(entrada) ? entrada : [entrada?.jid, entrada?.nome];
    const nome = nomeValido(typeof valor === 'string' ? valor : valor?.nome);
    if (nome && mesmoIdentificador(chave, jid)) return truncarNome(nome);
  }

  return truncarNome(formatarNumeroJid(jid), 28);
}

export function dataCertidao(data = new Date()) {
  const partes = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).formatToParts(data);
  const valor = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  return `${valor.day} de ${valor.month} de ${valor.year}`;
}

function mimeDaFoto(foto) {
  if (!Buffer.isBuffer(foto) || foto.length < 12) return null;
  if (foto[0] === 0xff && foto[1] === 0xd8 && foto[2] === 0xff) return 'image/jpeg';
  if (foto.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (foto.subarray(0, 4).toString('ascii') === 'RIFF' && foto.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  if (foto.subarray(0, 3).toString('ascii') === 'GIF') return 'image/gif';
  return null;
}

function fotoDataUri(foto) {
  if (typeof foto === 'string' && /^data:image\/(jpeg|png|webp|gif);base64,[a-z0-9+/=]+$/i.test(foto)) return foto;
  const mime = mimeDaFoto(foto);
  if (!mime) return null;
  return `data:${mime};base64,${foto.toString('base64')}`;
}

function inicial(nome) {
  const letra = [...String(nome || '').trim()].find((c) => /[\p{L}\p{N}]/u.test(c));
  return escaparXml((letra || '♥').toLocaleUpperCase('pt-BR'));
}

function tamanhoFonteNome(nome) {
  const tamanho = [...String(nome || '')].length;
  if (tamanho <= 12) return 54;
  if (tamanho <= 18) return 46;
  if (tamanho <= 24) return 38;
  return 34;
}

function blocoFoto({ id, cx, nome, foto }) {
  const cy = 610;
  const raio = 150;
  const uri = fotoDataUri(foto);
  const conteudo = uri
    ? `<image href="${uri}" x="${cx - raio}" y="${cy - raio}" width="${raio * 2}" height="${raio * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#clip-${id})"/>`
    : `<circle cx="${cx}" cy="${cy}" r="${raio}" fill="url(#gradiente-foto)"/>
       <text x="${cx}" y="${cy + 58}" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="150" font-weight="700" fill="#fff5f5">${inicial(nome)}</text>`;
  return `
    <circle cx="${cx}" cy="${cy}" r="${raio + 14}" fill="#24070d" stroke="#e11d2e" stroke-width="5"/>
    <circle cx="${cx}" cy="${cy}" r="${raio + 5}" fill="none" stroke="#d4af37" stroke-width="2"/>
    ${conteudo}
    <circle cx="${cx}" cy="${cy}" r="${raio}" fill="none" stroke="#ff3347" stroke-width="4"/>`;
}

export function svgCertidaoCasamento({ nomeA, nomeB, fotoA = null, fotoB = null, data = new Date() } = {}) {
  const a = truncarNome(resolverNomeCertidao({ candidatos: [nomeA] }), 24);
  const b = truncarNome(resolverNomeCertidao({ candidatos: [nomeB] }), 24);
  const dataTexto = typeof data === 'string' ? data : dataCertidao(data);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
  <defs>
    <linearGradient id="fundo" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1c060b"/>
      <stop offset="0.55" stop-color="#0b0507"/>
      <stop offset="1" stop-color="#260711"/>
    </linearGradient>
    <radialGradient id="gradiente-foto" cx="35%" cy="30%" r="80%">
      <stop offset="0" stop-color="#ff3347"/>
      <stop offset="0.55" stop-color="#8f0f22"/>
      <stop offset="1" stop-color="#2b0710"/>
    </radialGradient>
    <clipPath id="clip-a"><circle cx="300" cy="610" r="150"/></clipPath>
    <clipPath id="clip-b"><circle cx="780" cy="610" r="150"/></clipPath>
  </defs>

  <rect width="1080" height="1350" fill="url(#fundo)"/>
  <rect x="34" y="34" width="1012" height="1282" fill="none" stroke="#e11d2e" stroke-width="5"/>
  <rect x="58" y="58" width="964" height="1234" fill="none" stroke="#d4af37" stroke-width="2"/>
  <circle cx="540" cy="610" r="245" fill="#e11d2e" opacity="0.07"/>

  <text x="540" y="145" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" letter-spacing="8" fill="#ff8a96">CERTIDÃO DIGITAL</text>
  <text x="540" y="245" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="76" font-weight="800" letter-spacing="2" fill="#fff5f5">CASAMENTO VIRTUAL</text>
  <text x="540" y="320" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="36" fill="#f3c6cc">Uma união celebrada pelo Haru-Bot</text>
  <line x1="250" y1="370" x2="830" y2="370" stroke="#e11d2e" stroke-width="3"/>
  <circle cx="540" cy="370" r="8" fill="#d4af37"/>

  ${blocoFoto({ id: 'a', cx: 300, nome: a, foto: fotoA })}
  ${blocoFoto({ id: 'b', cx: 780, nome: b, foto: fotoB })}

  <path d="M540 665 C505 620 455 635 455 680 C455 720 505 745 540 780 C575 745 625 720 625 680 C625 635 575 620 540 665 Z" fill="#e11d2e" stroke="#ff8a96" stroke-width="4"/>

  <text x="300" y="855" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="${tamanhoFonteNome(a)}" font-weight="800" fill="#ffffff">${escaparXml(a)}</text>
  <text x="780" y="855" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="${tamanhoFonteNome(b)}" font-weight="800" fill="#ffffff">${escaparXml(b)}</text>

  <text x="540" y="930" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" fill="#ff8a96">♥ unidos pelo destino digital ♥</text>
  <text x="540" y="1045" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="42" font-weight="700" fill="#fff5f5">Que nunca faltem carinho, risada</text>
  <text x="540" y="1105" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="42" font-weight="700" fill="#fff5f5">e muitos memes nessa união!</text>

  <text x="540" y="1205" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" fill="#f3c6cc">${escaparXml(dataTexto)}</text>
  <text x="540" y="1255" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="25" letter-spacing="4" fill="#d4af37">COM CARINHO • HARU-BOT</text>
</svg>`;
}

export async function renderizarCertidaoCasamento(opcoes = {}) {
  const svg = svgCertidaoCasamento(opcoes);
  try {
    const { default: sharp } = await import('sharp');
    return await sharp(Buffer.from(svg)).png().toBuffer();
  } catch {
    // Sem sharp (instalação leve no Termux): usa ferramentas do sistema.
  }

  // Temporários dentro da pasta do bot: no Android/Termux, /tmp nem sempre
  // existe ou é gravável quando o processo é iniciado fora do start.sh.
  const raiz = path.dirname(fileURLToPath(import.meta.url));
  const baseTmp = process.env.TMPDIR || path.join(raiz, 'tmp');
  await mkdir(baseTmp, { recursive: true });
  const pasta = await mkdtemp(path.join(baseTmp, 'haru-certidao-'));
  try {
    const entrada = path.join(pasta, 'certidao.svg');
    const saida = path.join(pasta, 'certidao.png');
    await writeFile(entrada, svg, 'utf8');

    try {
      await execFileAsync('rsvg-convert', [
        '-w', '1080', '-h', '1350', '-o', saida, entrada,
      ], { timeout: 30000, maxBuffer: 4 * 1024 * 1024 });
      return await readFile(saida);
    } catch {
      // rsvg-convert é opcional; o ffmpeg do Termux é o caminho principal.
    }

    try {
      await execFileAsync('ffmpeg', [
        '-y', '-i', entrada,
        '-frames:v', '1',
        '-vf', 'scale=1080:1350',
        saida,
      ], { timeout: 30000, maxBuffer: 4 * 1024 * 1024 });
    } catch (erro) {
      if (erro.code === 'ENOENT') {
        throw new Error('ffmpeg não está instalado (no Termux: pkg install ffmpeg)');
      }
      throw new Error('ffmpeg não conseguiu renderizar a certidão; confira se ele tem suporte a SVG/librsvg');
    }
    return await readFile(saida);
  } finally {
    await rm(pasta, { recursive: true, force: true }).catch(() => {});
  }
}
