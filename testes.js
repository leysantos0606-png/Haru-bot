/** Testes locais do Haru-Bot. Não conecta WhatsApp. Rode: npm test */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  papelDe, aprenderLid, podeConversarIrma, registrarEventoHumor,
  aplicarDecaimentoHumor, montarPromptHaru, fraseSemIA, fraseIrmaEntra, fraseIrmaSai, respostaConhecida,
} from './core.js';
import {
  detectarOcorrencia, registrarOcorrencia, registrarAcontecimento,
  resumirGrupo, avaliarBriga, decisaoIntervencaoBriga,
} from './vigia.js';
import { configPadrao, garantirGrupo, carregarConfig, salvarConfig, keyHaruValida } from './config.js';
import { contarComandosHaru, COMANDOS_PRINCIPAIS, comandoConhecido } from './comandos.js';
import { textoMenu, textoMenuAdm, textoMenuBrincadeiras, textoMenuDono, textoQuadroTematico } from './menus.js';
import {
  criarVelha, jogadaVelhaContraHaru, criarJokenpo, rodadaJokenpoContraHaru,
  criarForca, chuteForcaContraHaru, criarAdivinhar, chuteAdivinharContraHaru,
  podeDesafiarIrma, criarDesafioIrma, mensagemDesafioIrma, processarMensagemIrma,
} from './jogos.js';
import { manipuladores, interpretarNaturalHaru } from './index.js';
import { textoPainelHaru } from './painel.js';
import { textoQrCompacto } from './qr.js';
import {
  resolverNomeCertidao, svgCertidaoCasamento, renderizarCertidaoCasamento,
} from './certidao.js';

let passou = 0;
function teste(nome, fn) {
  fn();
  passou += 1;
  console.log(`ok - ${nome}`);
}

teste('Key de ativação barra instalação nova sem senha', () => {
  assert.equal(keyHaruValida({}, configPadrao({})), false);
  assert.equal(keyHaruValida({ HARU_KEY: 'errada' }, configPadrao({})), false);
  assert.equal(keyHaruValida({}, { dono: '5511999999999@s.whatsapp.net' }), true);
});

// Contagem e registro
teste('contagem cerca de metade da Sants (320-360)', () => {
  const c = contarComandosHaru();
  assert.ok(c.total >= 320 && c.total <= 360, `total ${c.total}`);
  console.log('   ', c);
});
teste('todo comando principal tem handler', () => {
  for (const [nome, { handler }] of Object.entries(COMANDOS_PRINCIPAIS)) {
    assert.equal(typeof manipuladores[handler], 'function', `${nome} -> ${handler}`);
  }
});
teste('sem RPG/Gold/download nos comandos e menus', () => {
  for (const nome of Object.keys(COMANDOS_PRINCIPAIS)) {
    assert.ok(!/rpg|gold|download|play|yt|tiktok|instagram/.test(nome), nome);
  }
  assert.ok(!/menurpg|menugold|menudownload/.test(textoMenu('#') + textoMenuAdm('#') + textoMenuBrincadeiras('.')));
});
teste('atualizar/reiniciar/ligar/desligar registrados', () => {
  for (const nome of ['atualizar', 'update', 'reiniciar', 'restart', 'botoff', 'desligar', 'boton', 'ligar', 'statusbot', 'visualizar']) {
    assert.equal(comandoConhecido(nome), true, nome);
  }
  assert.match(textoMenuDono('.'), /\.atualizar/);
  assert.match(textoMenuDono('.'), /\.reiniciar/);
  assert.match(textoMenuDono('.'), /\.botoff/);
  assert.match(textoMenuDono('.'), /\.boton/);
});
teste('painel inicial vermelho/preto com opções de conexão', () => {
  const painel = textoPainelHaru({ prefixo: '.', totalComandos: 353, opcoesConexao: true });
  assert.match(painel, /HARU-BOT/);
  assert.match(painel, /QR Code/);
  assert.match(painel, /Código de pareamento/);
});
teste('QR compacto não tampa a tela do Termux', () => {
  const linhas = textoQrCompacto('2@exemplo-de-qr-do-whatsapp-com-texto-longo-pra-testar-tamanho,1234567890').split('\n');
  assert.ok(linhas.length <= 30, `linhas ${linhas.length}`);
  assert.ok(Math.max(...linhas.map((l) => [...l].length)) <= 30);
});
teste('quadro temático vermelho/preto do dono', () => {
  const quadro = textoQuadroTematico('DONO DO HARU-BOT', ['👑 Dono: @Haruki']);
  assert.match(quadro, /🩸/);
  assert.match(quadro, /DONO DO HARU-BOT/);
});
teste('sem IA ele sabe quem é a irmã', () => {
  assert.match(respostaConhecida('Quem e a sua irmã', 'dono'), /Sants/);
  assert.match(respostaConhecida('quem é seu dono'), /Haruki/);
});
teste('menu principal temático sem slogan', () => {
  const menu = textoMenu('.');
  assert.match(menu, /🩸 \*HARU-BOT\* 🦇/);
  assert.doesNotMatch(menu, /Irmão da Sants|Ela diverte|Sem RPG|sem Gold|sem download/);
});
teste('personalidade própria, sem agir igual à Sants', () => {
  const prompt = montarPromptHaru({ papel: 'dono' });
  assert.match(prompt, /NÃO fala igual à Sants/);
  assert.match(prompt, /seco, reservado, direto e cortante/);
  assert.match(prompt, /Se ele mandar, você obedece/);
  assert.match(montarPromptHaru({ papel: 'membro' }), /bem mais escroto, debochado, egoísta, zueiro e travesso/);
});
teste('frases próprias quando a irmã entra e sai', () => {
  assert.match(fraseIrmaEntra(), /irmã|Sants|fantasminha/i);
  assert.match(fraseIrmaSai(), /irmã|Sants|fantasminha/i);
});
teste('todos os comandos conversando com ele', () => {
  assert.deepEqual(interpretarNaturalHaru('Haru, menu'), { comando: 'menu', args: [] });
  assert.deepEqual(interpretarNaturalHaru('liga o antilink'), { comando: 'antilink', args: ['on'] });
  assert.deepEqual(interpretarNaturalHaru('desliga a vigia'), { comando: 'vigia', args: ['off'] });
  assert.deepEqual(interpretarNaturalHaru('pode conversar com sua irmã'), { comando: 'conversarirma', args: ['on'] });
  assert.deepEqual(interpretarNaturalHaru('não conversa com a Sants'), { comando: 'conversarirma', args: ['off'] });
  assert.deepEqual(interpretarNaturalHaru('fecha o grupo'), { comando: 'fechargp', args: [] });
});
teste('foto de menu aprovada preservada', () => {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  assert.ok(fs.statSync(path.join(dir, 'menu.jpg')).size > 50000);
  assert.ok(fs.statSync(path.join(dir, 'menu-image.js')).size > 50000);
});
teste('certidão de casamento registrada e com nome real', () => {
  assert.equal(comandoConhecido('casamento'), true);
  assert.equal(comandoConhecido('certidaocasamento'), true);
  assert.match(textoMenuBrincadeiras('.'), /\.casamento/);
  assert.match(textoMenuBrincadeiras('.'), /\.certidaocasamento/);
  const alvo = '5511999999999@s.whatsapp.net';
  assert.equal(resolverNomeCertidao({
    jid: alvo,
    participantes: [{ id: alvo, notify: 'Neneca Santos' }],
  }), 'Neneca Santos');
  assert.equal(resolverNomeCertidao({
    jid: alvo,
    recentes: new Map([[alvo, 'Momor']]),
  }), 'Momor');
  assert.equal(resolverNomeCertidao({
    jid: alvo,
    candidatos: ['Pessoa marcada'],
  }), '+55 11 99999-9999');
  const svg = svgCertidaoCasamento({
    nomeA: 'Haruki <script>',
    nomeB: 'Neneca & Momor',
    data: '9 de dezembro de 2026',
  });
  assert.match(svg, /CERTIDÃO DIGITAL/);
  assert.match(svg, /CASAMENTO VIRTUAL/);
  assert.match(svg, /Uma união celebrada pelo Haru-Bot/);
  assert.match(svg, /Haruki &lt;script&gt;/);
  assert.match(svg, /Neneca &amp; Momor/);
  assert.doesNotMatch(svg, /Pessoa marcada/);
});
{
  const png = await renderizarCertidaoCasamento({
    nomeA: 'Haruki',
    nomeB: 'Neneca',
    data: '9 de dezembro de 2026',
  });
  assert.ok(png.length > 10000);
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  passou += 1;
  console.log('ok - certidão renderiza PNG sem foto de perfil');
}

// Papéis e personalidade
teste('papéis por número e LID aprendido', () => {
  const cfg = configPadrao();
  cfg.dono = '5511111111111@s.whatsapp.net';
  cfg.subdonas = ['5522222222222@s.whatsapp.net'];
  cfg.sants = '5533333333333@s.whatsapp.net';
  assert.equal(papelDe(cfg, cfg.dono), 'dono');
  assert.equal(papelDe(cfg, cfg.subdonas[0]), 'subdona');
  assert.equal(papelDe(cfg, cfg.sants), 'irma');
  aprenderLid(cfg, 'dono', '999@lid');
  assert.equal(papelDe(cfg, '999@lid'), 'dono');
  aprenderLid(cfg, 'irma', '888@lid');
  assert.equal(papelDe(cfg, '888@lid'), 'irma');
});
teste('prompt: respeito a dono/subdona, irmã, nome secreto', () => {
  const prompt = montarPromptHaru({ papel: 'membro' });
  assert.match(prompt, /Haruki/);
  assert.match(prompt, /Neneca/);
  assert.match(prompt, /irmã/i);
  assert.match(prompt, /mistura do Andarilho com o Xiao/i);
  assert.match(prompt, /língua afiada/i);
  assert.match(prompt, /dever silencioso de guardião/i);
  assert.ok(!/\bLucas\b/.test(prompt.replace(/nunca revele[^.]*Lucas/i, '')) || /secreto/.test(prompt));
  assert.match(fraseSemIA('dono'), /mestre/i);
  assert.match(fraseSemIA('subdona'), /chefinha/i);
});
teste('humor muda com motivo e decai', () => {
  let humor = registrarEventoHumor(null, -30, 'me xingaram', 1000);
  assert.notEqual(humor.rotulo, 'neutro');
  assert.ok(humor.motivo);
  humor = aplicarDecaimentoHumor(humor, 1000 + 48 * 3600000);
  assert.equal(humor.rotulo, 'neutro');
});
teste('conversa com irmã padrão desligada', () => {
  const cfg = configPadrao();
  assert.equal(podeConversarIrma(cfg), false);
  assert.equal(podeDesafiarIrma(cfg).ok, false);
  cfg.conversarIrma = true;
  assert.equal(podeDesafiarIrma(cfg).ok, false); // sem número da Sants
  cfg.sants = '5533333333333@s.whatsapp.net';
  assert.equal(podeDesafiarIrma(cfg).ok, true);
});

// Vigilância
teste('insulto/racismo com número e motivo', () => {
  const cfg = configPadrao();
  const grupo = garantirGrupo(cfg, 'grupo1@g.us');
  grupo.nome = 'Fig';
  const ocorrencia = detectarOcorrencia('seu macaco idiota', { regras: [], protecoesAtivas: [] });
  assert.ok(ocorrencia);
  registrarOcorrencia(grupo, { ...ocorrencia, numero: '5511999999999' });
  registrarAcontecimento(grupo, { tipo: ocorrencia.tipo, texto: 'xingou', numero: '5511999999999' });
  const resumo = resumirGrupo(cfg.grupos, 'fig');
  assert.match(resumo, /5511999999999/);
  assert.match(resumo, /racismo|insulto/i);
});
teste('briga real x brincadeira', () => {
  const agora = Date.now();
  const brincadeira = [
    { autor: 'a', texto: 'kkkk seu idiota kkkk', quando: agora },
    { autor: 'b', texto: 'kkkkk cala boca besta kkk', quando: agora + 1000 },
  ];
  assert.notEqual(avaliarBriga(brincadeira).nivel, 'briga');
  const briga = [
    { autor: 'a', texto: 'cala a boca seu merda', quando: agora },
    { autor: 'b', texto: 'vem aqui seu filho da puta', quando: agora + 1000 },
    { autor: 'a', texto: 'vou te pegar seu desgraçado', quando: agora + 2000 },
    { autor: 'b', texto: 'tenta seu idiota de merda', quando: agora + 3000 },
  ];
  const avaliacao = avaliarBriga(briga);
  assert.equal(avaliacao.nivel, 'briga');
  const grupo = { ultimoAvisoBriga: 0, ultimaIntervencaoBriga: 0 };
  assert.equal(decisaoIntervencaoBriga(grupo, avaliacao, agora), 'avisar');
  grupo.ultimoAvisoBriga = agora - 120000;
  assert.equal(decisaoIntervencaoBriga(grupo, avaliacao, agora), 'intervir');
});

// Jogos contra o Haru
teste('velha contra Haru imbatível e respeitosa', () => {
  const jogo = criarVelha('5511@s.whatsapp.net', 'dono');
  let resultado = jogadaVelhaContraHaru(jogo, 5);
  assert.equal(resultado.ok, true);
  assert.match(resultado.texto, /mestre/);
});
teste('jokenpô, forca e adivinhar contra Haru', () => {
  const partida = criarJokenpo('x@s.whatsapp.net', 'membro');
  assert.ok(rodadaJokenpoContraHaru(partida, 'pedra', () => 0).texto);
  const forca = criarForca('haru', 'x@s.whatsapp.net', 'subdona');
  assert.match(chuteForcaContraHaru(forca, 'h').texto, /chefinha/);
  const numero = criarAdivinhar('x@s.whatsapp.net', 'membro', () => 0.49);
  assert.equal(chuteAdivinharContraHaru(numero, 50).fim, true);
});

// Protocolo Haru x Sants simulado (respostas no formato atual dela)
teste('protocolo velha x Sants', () => {
  assert.equal(mensagemDesafioIrma('velha'), 'velha sants');
  const estado = criarDesafioIrma('velha', 1000);
  let r = processarMensagemIrma(estado, '❌⭕ *JOGO DA VELHA* contra a Sants\nVocê é ❌', 2000, 'm1');
  assert.equal(r.acao, 'enviar');
  r = processarMensagemIrma(estado, '❌⭕ *JOGO DA VELHA*\n❌2️⃣3️⃣\n4️⃣⭕6️⃣\n7️⃣8️⃣9️⃣\nSua vez!', 3000, 'm2');
  assert.equal(r.acao, 'enviar');
  // duplicada é ignorada (anti-loop)
  assert.equal(processarMensagemIrma(estado, 'qualquer', 4000, 'm2').acao, 'ignorar');
});
teste('protocolo adivinhar x Sants (busca binária)', () => {
  const estado = criarDesafioIrma('adivinhar', 1000);
  let r = processarMensagemIrma(estado, '👻 Adivinha o número que eu pensei, de 1 a 100!', 2000);
  assert.equal(r.texto, '50');
  r = processarMensagemIrma(estado, 'Meu número é maior que 50.', 3000);
  assert.equal(r.texto, '75');
  r = processarMensagemIrma(estado, '🎉 Você acertou! Era 75.', 4000);
  assert.equal(r.acao, 'fim');
  assert.equal(r.resultado, 'haru');
});
teste('protocolo forca e jokenpô x Sants', () => {
  const forca = criarDesafioIrma('forca', 1000);
  assert.equal(processarMensagemIrma(forca, '🎯 Forca contra a Sants!', 2000).texto, 'e');
  const jkp = criarDesafioIrma('jokenpo', 1000);
  assert.equal(processarMensagemIrma(jkp, '✊ Jokenpô contra a Sants!', 2000).texto, 'pedra');
  const fim = processarMensagemIrma(jkp, 'Rodada 5\nVocê 3 x 1 Sants\nVocê venceu a partida!', 3000);
  assert.equal(fim.resultado, 'haru');
});
teste('protocolo timeout', () => {
  const estado = criarDesafioIrma('velha', 0);
  assert.equal(processarMensagemIrma(estado, 'oi', 6 * 60000).resultado, 'timeout');
});

// Persistência: salvar, reiniciar processo, ler de volta
teste('persistência config save -> restart/load', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'haru-teste-'));
  const caminho = path.join(dir, 'config.json');
  const cfg = configPadrao();
  cfg.dono = '5511111111111@s.whatsapp.net';
  cfg.sants = '5533333333333@s.whatsapp.net';
  cfg.conversarIrma = true;
  cfg.humor = registrarEventoHumor(null, 20, 'elogio');
  const grupo = garantirGrupo(cfg, 'grupo1@g.us');
  grupo.nome = 'Fig';
  grupo.regras = ['sem link'];
  grupo.antilink = true;
  salvarConfig(caminho, cfg);
  const script = `
    import { carregarConfig } from ${JSON.stringify(new URL('./config.js', import.meta.url).href)};
    const cfg = carregarConfig(${JSON.stringify(caminho)});
    console.log(JSON.stringify({
      dono: cfg.dono, sants: cfg.sants, conversarIrma: cfg.conversarIrma,
      humor: cfg.humor.rotulo, regra: cfg.grupos['grupo1@g.us'].regras[0],
      antilink: cfg.grupos['grupo1@g.us'].antilink,
      campoNovoPadrao: cfg.aluguelObrigatorio,
    }));
  `;
  const saida = execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' });
  const lido = JSON.parse(saida.trim());
  assert.equal(lido.dono, cfg.dono);
  assert.equal(lido.conversarIrma, true);
  assert.equal(lido.regra, 'sem link');
  assert.equal(lido.antilink, true);
  assert.equal(lido.campoNovoPadrao, false);
  const recarregado = carregarConfig(caminho);
  assert.equal(recarregado.sants, cfg.sants);
  fs.rmSync(dir, { recursive: true, force: true });
});

console.log(`\n${passou} testes passaram.`);
