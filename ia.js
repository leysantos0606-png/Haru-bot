/**
 * IA com a personalidade do Haru — mesmo padrão da Sants (Gemini ou
 * Groq, fetch do Node, chave só no .env local), identidade trocada.
 * Sem chave, os comandos básicos continuam funcionando.
 */
import fs from 'node:fs';
import { montarPromptHaru, filtrarSaida } from './core.js';
import { conhecimentoJogoHaru } from './jogo-sants.js';

const MODELOS_GEMINI_PADRAO = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.5-flash'];
const MODELO_GROQ_PADRAO = 'openai/gpt-oss-20b';
const TIMEOUT_MS = 25000;
const MAX_ENTRADA = 1500;
const MAX_SAIDA = 1800;

/** Lê um .env simples (CHAVE=valor) sem sobrescrever o ambiente. */
export function carregarArquivoEnv(caminho, env = process.env) {
  let conteudo = '';
  try { conteudo = fs.readFileSync(caminho, 'utf8'); } catch { return false; }
  for (const linhaBruta of conteudo.split(/\r?\n/)) {
    const linha = linhaBruta.trim();
    if (!linha || linha.startsWith('#')) continue;
    const igual = linha.indexOf('=');
    if (igual <= 0) continue;
    const chave = linha.slice(0, igual).trim().replace(/^export\s+/, '');
    let valor = linha.slice(igual + 1).trim();
    if ((valor.startsWith('"') && valor.endsWith('"')) || (valor.startsWith("'") && valor.endsWith("'"))) {
      valor = valor.slice(1, -1);
    }
    if (/^[A-Z_][A-Z0-9_]*$/i.test(chave) && !env[chave]) env[chave] = valor;
  }
  return true;
}

function chaveGemini(env) {
  return String(env.GEMINI_API_KEY || env.GOOGLE_API_KEY || env.GOOGLE_AI_API_KEY || '').trim();
}
function chaveGroq(env) {
  return String(env.GROQ_API_KEY || '').trim();
}

export function provedoresIA(env = process.env) {
  const todos = [];
  if (chaveGemini(env)) todos.push('gemini');
  if (chaveGroq(env)) todos.push('groq');
  const preferido = String(env.IA_PROVEDOR || '').trim().toLowerCase();
  if (preferido && todos.includes(preferido)) {
    return [preferido, ...todos.filter((p) => p !== preferido)];
  }
  return todos;
}

export function iaConfigurada(env = process.env) {
  return provedoresIA(env).length > 0;
}

export function nomeProvedorIA(env = process.env) {
  const [primeiro] = provedoresIA(env);
  if (primeiro === 'gemini') return 'Gemini';
  if (primeiro === 'groq') return 'Groq';
  return null;
}

/** Voz oficial do Haru: só Puck. */
export function vozHaru() {
  return 'Puck';
}

export function limparRespostaIA(texto) {
  let limpo = String(texto || '')
    .replace(/^\s*(haru|assistant|assistente)\s*:\s*/iu, '')
    .replace(/\*\*([^*]+)\*\*/g, '*$1*')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (limpo.length > MAX_SAIDA) limpo = limpo.slice(0, MAX_SAIDA - 1).trimEnd() + '…';
  return limpo;
}

function historicoValido(historico) {
  if (!Array.isArray(historico)) return [];
  return historico
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_ENTRADA) }));
}

async function erroDoProvedor(nome, resposta) {
  let detalhe = '';
  try {
    const dados = await resposta.json();
    detalhe = String(dados?.error?.message || dados?.error?.status || '').trim().slice(0, 220);
  } catch {}
  const erro = new Error(`${nome} respondeu ${resposta.status}${detalhe ? `: ${detalhe}` : ''}`);
  erro.status = resposta.status;
  return erro;
}

async function chamarProvedor(provedor, { sistema, historico, texto, env, fetchImpl }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    if (provedor === 'gemini') {
      const modelos = env.GEMINI_MODEL ? [String(env.GEMINI_MODEL).trim()] : MODELOS_GEMINI_PADRAO;
      let ultimoErro = null;
      for (const modelo of modelos) {
        const resposta = await fetchImpl(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`,
          {
            method: 'POST',
            signal: controller.signal,
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chaveGemini(env) },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: sistema }] },
              contents: [
                ...historico.map((m) => ({
                  role: m.role === 'assistant' ? 'model' : 'user',
                  parts: [{ text: m.content }],
                })),
                { role: 'user', parts: [{ text: texto }] },
              ],
              generationConfig: { temperature: 0.85, maxOutputTokens: 450 },
            }),
          },
        );
        if (!resposta.ok) {
          ultimoErro = await erroDoProvedor('Gemini', resposta);
          if ([404, 429, 500, 502, 503].includes(resposta.status)
            && modelo !== modelos[modelos.length - 1]) continue;
          throw ultimoErro;
        }
        const dados = await resposta.json();
        return (dados?.candidates?.[0]?.content?.parts || []).map((p) => p?.text || '').join('').trim();
      }
      throw ultimoErro || new Error('Gemini não respondeu');
    }
    const modelo = String(env.GROQ_MODEL || MODELO_GROQ_PADRAO).trim();
    const resposta = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chaveGroq(env)}` },
      body: JSON.stringify({
        model: modelo,
        messages: [
          { role: 'system', content: sistema },
          ...historico,
          { role: 'user', content: texto },
        ],
        temperature: 0.8,
        max_completion_tokens: 450,
        reasoning_effort: 'low',
        include_reasoning: false,
      }),
    });
    if (!resposta.ok) throw await erroDoProvedor('Groq', resposta);
    const dados = await resposta.json();
    return String(dados?.choices?.[0]?.message?.content || '').trim();
  } finally {
    clearTimeout(timer);
  }
}

/** Resposta da IA já no papel do Haru. Lança erro sem chave/provedor. */
export async function responderComIA({
  texto, historico = [], nome = '', papel = 'membro', prefixo = '.',
  ehGrupo = false, humor = null, env = process.env, fetchImpl = globalThis.fetch,
} = {}) {
  const provedores = provedoresIA(env);
  if (!provedores.length) {
    const erro = new Error('IA não configurada');
    erro.codigo = 'IA_SEM_CHAVE';
    throw erro;
  }
  if (typeof fetchImpl !== 'function') throw new Error('fetch não disponível neste Node');
  const entrada = String(texto || '').trim().slice(0, MAX_ENTRADA);
  const historicoLimpo = historicoValido(historico);
  // Pergunta do RPG da Sants: entra o conhecimento real do jogo dela
  // (classes/raças/pets/preços/chances); conversa normal não puxa jogo.
  const conhecimentoJogo = conhecimentoJogoHaru(entrada, historicoLimpo);
  const sistema = montarPromptHaru({ prefixo, nome, papel, ehGrupo, humor, conhecimentoJogo });
  let ultimoErro = null;
  for (const provedor of provedores) {
    try {
      const bruto = await chamarProvedor(provedor, {
        sistema, historico: historicoLimpo, texto: entrada, env, fetchImpl,
      });
      const limpo = filtrarSaida(limparRespostaIA(bruto), papel);
      if (limpo) return { texto: limpo, provedor };
      ultimoErro = new Error(`${provedor} devolveu resposta vazia`);
    } catch (erro) { ultimoErro = erro; }
  }
  throw ultimoErro || new Error('IA não respondeu');
}

/** Transcreve áudio: Gemini ouve direto; Groq usa Whisper. */
export async function transcreverAudioIA(buffer, mimetype = 'audio/ogg', {
  env = process.env, fetchImpl = globalThis.fetch,
} = {}) {
  const provedores = provedoresIA(env);
  if (!provedores.length) {
    const erro = new Error('IA não configurada');
    erro.codigo = 'IA_SEM_CHAVE';
    throw erro;
  }
  const mime = String(mimetype || 'audio/ogg').split(';')[0].trim() || 'audio/ogg';
  let ultimoErro = null;
  for (const provedor of provedores) {
    try {
      if (provedor === 'gemini') {
        const modelos = env.GEMINI_MODEL ? [String(env.GEMINI_MODEL).trim()] : MODELOS_GEMINI_PADRAO;
        for (const modelo of modelos) {
          const resposta = await fetchImpl(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`,
            {
              method: 'POST',
              signal: AbortSignal.timeout(60000),
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chaveGemini(env) },
              body: JSON.stringify({
                contents: [{
                  role: 'user',
                  parts: [
                    { text: 'Transcreva este áudio em português brasileiro, exatamente o que foi falado, sem inventar palavras. Nomes que podem aparecer: Haru, Sants, Haruki, Neneca, Momor. Se não entender um trecho, escreva [inaudível] nesse trecho. Responda só com a transcrição, sem comentários.' },
                    { inlineData: { mimeType: mime, data: buffer.toString('base64') } },
                  ],
                }],
                generationConfig: { temperature: 0, maxOutputTokens: 800 },
              }),
            },
          );
          if (!resposta.ok) {
            ultimoErro = await erroDoProvedor('Gemini', resposta);
            if ([404, 429, 500, 502, 503].includes(resposta.status)
              && modelo !== modelos[modelos.length - 1]) continue;
            throw ultimoErro;
          }
          const dados = await resposta.json();
          const texto = (dados?.candidates?.[0]?.content?.parts || []).map((p) => p?.text || '').join('').trim();
          if (texto) return texto;
          ultimoErro = new Error('Gemini não transcreveu o áudio');
        }
      } else {
        const form = new FormData();
        form.append('file', new Blob([buffer], { type: mime }), 'audio.ogg');
        form.append('model', 'whisper-large-v3-turbo');
        form.append('language', 'pt');
        const resposta = await fetchImpl('https://api.groq.com/openai/v1/audio/transcriptions', {
          method: 'POST',
          signal: AbortSignal.timeout(60000),
          headers: { Authorization: `Bearer ${chaveGroq(env)}` },
          body: form,
        });
        if (!resposta.ok) throw await erroDoProvedor('Groq', resposta);
        const dados = await resposta.json();
        const texto = String(dados?.text || '').trim();
        if (texto) return texto;
        ultimoErro = new Error('Groq não transcreveu o áudio');
      }
    } catch (erro) { ultimoErro = erro; }
  }
  throw ultimoErro || new Error('Não consegui transcrever o áudio');
}

function pcmParaWav(pcm, taxa = 24000) {
  const cabecalho = Buffer.alloc(44);
  cabecalho.write('RIFF', 0); cabecalho.writeUInt32LE(36 + pcm.length, 4);
  cabecalho.write('WAVEfmt ', 8); cabecalho.writeUInt32LE(16, 16);
  cabecalho.writeUInt16LE(1, 20); cabecalho.writeUInt16LE(1, 22);
  cabecalho.writeUInt32LE(taxa, 24); cabecalho.writeUInt32LE(taxa * 2, 28);
  cabecalho.writeUInt16LE(2, 32); cabecalho.writeUInt16LE(16, 34);
  cabecalho.write('data', 36); cabecalho.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([cabecalho, pcm]);
}

/** Voz do Haru pelo Gemini TTS (masculina, voz oficial Puck). */
export function instrucaoVozHaru(papel = 'desconhecido') {
  const base = 'Fale em português brasileiro como o Haru, uma pessoa de verdade conversando no WhatsApp: voz masculina jovem, com respiração, pausas naturais, hesitações leves e entonação viva. Nada de voz genérica de robô, assistente virtual, narrador ou leitura de texto.';
  if (papel === 'dono') return `${base} Quem vai ouvir é o mestre: tom respeitoso, leal e calmo, sem deboche, sem arrogância e sem impaciência. Não leia esta instrução, fale só isto: `;
  if (papel === 'subdona') return `${base} Quem vai ouvir é a mãe: tom respeitoso, carinhoso contido e calmo, sem deboche, sem arrogância e sem impaciência. Não leia esta instrução, fale só isto: `;
  if (papel === 'desconhecido' || !papel) return `${base} Não deu pra confirmar quem vai ouvir: tom neutro e respeitoso, sem deboche nem impaciência. Não leia esta instrução, fale só isto: `;
  return `${base} Tom seco, rebelde, debochado e arrogante na medida. Não leia esta instrução, fale só isto: `;
}

export async function gerarAudioHaru(texto, { voz = null, papel = 'desconhecido', env = process.env, fetchImpl = fetch } = {}) {
  texto = filtrarSaida(texto, papel);
  const chave = chaveGemini(env);
  if (!chave) throw new Error('Gemini não configurado para voz');
  const nomeVoz = voz || vozHaru(env);
  const modelos = ['gemini-2.5-flash-preview-tts', 'gemini-3.1-flash-tts-preview'];
  let ultimoErro = null;
  for (const modelo of modelos) {
    try {
      const resposta = await fetchImpl(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(25000),
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${instrucaoVozHaru(papel)}${texto}` }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: nomeVoz } } },
            },
          }),
        },
      );
      if (!resposta.ok) { ultimoErro = await erroDoProvedor('Gemini TTS', resposta); continue; }
      const dados = await resposta.json();
      const parte = (dados?.candidates?.[0]?.content?.parts || []).find((x) => x?.inlineData?.data);
      if (!parte) { ultimoErro = new Error('Gemini TTS não devolveu áudio'); continue; }
      const bruto = Buffer.from(parte.inlineData.data, 'base64');
      const mime = String(parte.inlineData.mimeType || '');
      if (mime.includes('wav') || bruto.subarray(0, 4).toString() === 'RIFF') {
        return { audio: bruto, mimetype: 'audio/wav' };
      }
      const taxa = Number((mime.match(/rate=(\d+)/) || [])[1]) || 24000;
      return { audio: pcmParaWav(bruto, taxa), mimetype: 'audio/wav' };
    } catch (erro) { ultimoErro = erro; }
  }
  throw ultimoErro || new Error('Gemini TTS não respondeu');
}
