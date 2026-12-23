/** Testes locais do Haru-Bot. Não conecta WhatsApp. Rode: npm test */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  papelDe, aprenderLid, esquecerLids, candidatosIdentidade, filtrarSaida, chaveHistoricoIA,
  podeConversarIrma, ehTchauConversa, timestampMensagemMs, geracaoConversaIrma,
  encerrarConversaIrma, reabrirConversaIrma, conversaIrmaAtiva, deveIgnorarMensagemIrma,
  registrarEventoHumor,
  aplicarDecaimentoHumor, montarPromptHaru, fraseSemIA, fraseIrmaEntra, fraseIrmaSai, respostaConhecida,
} from './core.js';
import { instrucaoVozHaru } from './ia.js';
import {
  detectarOcorrencia, registrarOcorrencia, registrarAcontecimento,
  resumirGrupo, avaliarBriga, decisaoIntervencaoBriga,
  parseDuracaoSilencio, silencioAtivo, montarFicha, montarRelatorioNoite, deveEnviarRelatorio,
} from './vigia.js';
import { configPadrao, garantirGrupo, carregarConfig, salvarConfig, keyHaruValida } from './config.js';
import { contarComandosHaru, COMANDOS_PRINCIPAIS, comandoConhecido } from './comandos.js';
import { textoMenu, textoMenuAdm, textoMenuBrincadeiras, textoMenuDono, textoQuadroTematico } from './menus.js';
import {
  criarVelha, jogadaVelhaContraHaru, criarJokenpo, rodadaJokenpoContraHaru,
  criarForca, chuteForcaContraHaru, criarAdivinhar, chuteAdivinharContraHaru,
  podeDesafiarIrma, criarDesafioIrma, mensagemDesafioIrma, processarMensagemIrma,
} from './jogos.js';
import { manipuladores, interpretarNaturalHaru, pedidoIrmaOnline, processarMensagem, CONFIG } from './index.js';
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
teste('contagem cerca de metade da Sants (320-365)', () => {
  const c = contarComandosHaru();
  assert.ok(c.total >= 320 && c.total <= 365, `total ${c.total}`);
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
teste('time: Haru Corinthians, Sants Flamengo', () => {
  const prompt = montarPromptHaru({ papel: 'membro' });
  assert.match(prompt, /Seu time favorito é o Corinthians/);
  assert.match(prompt, /time da Sants é o Flamengo/);
  assert.match(respostaConhecida('qual é o seu time?', 'dono'), /Corinthians/);
  assert.match(respostaConhecida('qual o time da Sants?'), /Flamengo/);
  assert.match(respostaConhecida('qual o time da sua irmã?'), /Flamengo/);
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
  assert.match(fraseSemIA('subdona'), /mãe/i);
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
  assert.match(chuteForcaContraHaru(forca, 'h').texto, /mãe/);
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


// --- Auditoria: respeito a dono/subdona em todos os caminhos ---
teste('papel por id+lid+phoneNumber e donoLids com compatibilidade', () => {
  const cfg = configPadrao();
  cfg.dono = '5511111111111@s.whatsapp.net';
  cfg.subdonas = ['5522222222222@s.whatsapp.net'];
  const part = { id: '777@lid', lid: '777@lid', phoneNumber: cfg.dono };
  assert.equal(papelDe(cfg, part), 'dono');
  assert.equal(papelDe(cfg, '888@lid', { phoneNumber: cfg.subdonas[0] }), 'subdona');
  assert.deepEqual(candidatosIdentidade(part), ['777@lid', cfg.dono]);
  aprenderLid(cfg, 'dono', part);
  aprenderLid(cfg, 'dono', '999@lid');
  assert.deepEqual(cfg.donoLids, ['777@lid', '999@lid']);
  assert.equal(cfg.donoLid, '999@lid');
  assert.equal(papelDe(cfg, '777@lid'), 'dono');
  esquecerLids(cfg, ['777@lid']);
  assert.deepEqual(cfg.donoLids, ['999@lid']);
  assert.equal(papelDe(cfg, '777@lid'), 'membro');
  // config antiga só com donoLid migra pra lista
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'haru-lid-'));
  const caminho = path.join(dir, 'config.json');
  fs.writeFileSync(caminho, JSON.stringify({ dono: cfg.dono, donoLid: '555@lid' }));
  const lido = carregarConfig(caminho);
  assert.deepEqual(lido.donoLids, ['555@lid']);
  assert.equal(lido.donoLid, '555@lid');
  fs.rmSync(dir, { recursive: true, force: true });
});
teste('filtro de saída: mãe/mestre só papel certo, referência preservada', () => {
  assert.equal(filtrarSaida('Oi, mãe. Tô aqui.', 'membro'), 'Oi. Tô aqui.');
  assert.equal(filtrarSaida('Oi, mae. Tô aqui.', 'membro'), 'Oi. Tô aqui.');
  assert.equal(filtrarSaida('Oi, mãe. Tô aqui.', 'dono'), 'Oi, mestre. Tô aqui.');
  assert.equal(filtrarSaida('Oi, mestre. Tô aqui.', 'subdona'), 'Oi, mãe. Tô aqui.');
  assert.equal(filtrarSaida('Oi, mãe. Tô aqui.', 'subdona'), 'Oi, mãe. Tô aqui.');
  assert.equal(filtrarSaida('Minha mãe mandou seguir meu sonho.', 'membro'), 'Minha mãe mandou seguir meu sonho.');
  assert.equal(filtrarSaida('Só o mestre e a mãe mexem nisso.', 'membro'), 'Só o mestre e a mãe mexem nisso.');
  assert.equal(filtrarSaida('Não bloqueio mestre, mãe nem minha irmã.', 'membro'), 'Não bloqueio mestre, mãe nem minha irmã.');
  assert.equal(filtrarSaida('Sua vez, mae. Não erra.', 'membro'), 'Sua vez. Não erra.');
});
teste('filtro de saída: grosseria barrada p/ dono/subdona/desconhecido', () => {
  for (const frase of ['Fala logo, mestre', 'Não enche, mãe', 'Você é idiota, mestre', 'Paciência, mae', 'Cala a boca, mestre']) {
    assert.doesNotMatch(filtrarSaida(frase, 'dono'), /fala logo|não enche|idiota|paciência|cala a boca/i, frase);
    assert.doesNotMatch(filtrarSaida(frase, 'subdona'), /fala logo|não enche|idiota|paciência|cala a boca/i, frase);
    assert.doesNotMatch(filtrarSaida(frase, 'desconhecido'), /fala logo|não enche|idiota|paciência|cala a boca/i, frase);
  }
  assert.match(filtrarSaida('Fala logo', 'dono'), /mestre/);
  assert.match(filtrarSaida('Fala logo', 'subdona'), /mãe/);
  assert.equal(filtrarSaida('Fala logo', 'desconhecido'), 'Tá bom. Tô aqui.');
  assert.match(montarPromptHaru({ papel: 'desconhecido' }), /neutro e respeitoso/);
  assert.doesNotMatch(fraseSemIA('desconhecido'), /fala logo|não enche/i);
  assert.match(instrucaoVozHaru('dono'), /respeitoso/);
  assert.match(instrucaoVozHaru('subdona'), /respeitoso/);
  assert.match(instrucaoVozHaru('desconhecido'), /neutro e respeitoso/);
  assert.doesNotMatch(instrucaoVozHaru('dono'), /debochada e arrogante/);
});
teste('respostaConhecida mãe sem acento e histórico por pessoa', () => {
  assert.match(respostaConhecida('quem e sua mae'), /Neneca|Momor/);
  assert.match(respostaConhecida('qual é sua mãe'), /Neneca|Momor/);
  assert.notEqual(chaveHistoricoIA('g@g.us', 'a@s.whatsapp.net'), chaveHistoricoIA('g@g.us', 'b@s.whatsapp.net'));
});
teste('certidão nome fixo Haruki/Neneca antes do pushName', () => {
  assert.equal(resolverNomeCertidao({
    jid: '5511111111111@s.whatsapp.net', nomeFixo: 'Haruki',
    candidatos: ['Nome do Whats'], participantes: [{ id: '5511111111111@s.whatsapp.net', notify: 'Outro' }],
  }), 'Haruki');
  assert.equal(resolverNomeCertidao({
    jid: '5522222222222@s.whatsapp.net', nomeFixo: 'Neneca', candidatos: ['Momor do Whats'],
  }), 'Neneca');
});
teste('forca do grupo respeita quem respondeu', () => {
  const jogo = criarForca('haru', 'membro@s.whatsapp.net', 'membro');
  assert.match(chuteForcaContraHaru(jogo, 'h', 'subdona', 'sub@s.whatsapp.net').texto, /mãe/);
  assert.match(chuteForcaContraHaru(jogo, 'x', 'dono', 'dono@s.whatsapp.net').texto, /mestre/);
});
{
  // Integração: comando rápido em grupo com papel membro busca metadados,
  // resolve dono por phoneNumber do participante LID e aprende o LID.
  const enviados = [];
  const donoNumero = '5511111111111@s.whatsapp.net';
  CONFIG.dono = donoNumero; CONFIG.donoLid = null; CONFIG.donoLids = []; CONFIG.donoExtras = [];
  CONFIG.subdonas = ['5522222222222@s.whatsapp.net']; CONFIG.subdonasLid = [];
  CONFIG.botDesligado = false; CONFIG.aluguelObrigatorio = false;
  const sock = {
    groupMetadata: async () => ({
      subject: 'Teste',
      participants: [
        { id: '777@lid', lid: '777@lid', phoneNumber: donoNumero, admin: 'admin' },
        { id: '888@lid', lid: '888@lid', phoneNumber: '5522222222222@s.whatsapp.net' },
        { id: '999@lid', lid: '999@lid', phoneNumber: '5533333333333@s.whatsapp.net' },
      ],
    }),
    sendMessage: async (chatId, conteudo) => { enviados.push(conteudo); return {}; },
  };
  const msg = (participant, texto, mentionedJid = []) => ({
    key: { remoteJid: 'grupo@g.us', participant, id: `m${Math.random()}` },
    message: { extendedTextMessage: { text: texto, contextInfo: { mentionedJid } } },
    pushName: 'Nome Whats',
  });
  await processarMensagem(sock, msg('777@lid', '.ping'), 'bot@s.whatsapp.net', 'bot@lid');
  assert.match(enviados.at(-1).text, /mestre/, 'dono resolvido em comando rápido');
  assert.ok(CONFIG.donoLids.includes('777@lid'), 'LID aprendido após upgrade');
  // Alvo subdona por LID protegido em medidor/ação/cantada/morte/roleta/ship/casamento
  for (const comando of ['.gay @888', '.tapa @888', '.cantada @888', '.morte @888', '.roleta @888', '.ship @888 @999', '.casamento @888']) {
    enviados.length = 0;
    await processarMensagem(sock, msg('999@lid', comando, ['888@lid', '999@lid']), 'bot@s.whatsapp.net', 'bot@lid');
    assert.match(enviados.at(-1).text, /mestre|mãe|Respeito|respeito/, comando);
    assert.doesNotMatch(enviados.at(-1).text, /%|tapa|Wi-Fi|ano\(s\)|BANG|CASAMENTO VIRTUAL/, comando);
  }
  // .voz texto livre de membro não fala o texto
  enviados.length = 0;
  await processarMensagem(sock, msg('999@lid', '.voz fala logo idiota'), 'bot@s.whatsapp.net', 'bot@lid');
  assert.match(enviados.at(-1).text, /só pro mestre e pra mãe/);
  passou += 1;
  console.log('ok - integração grupo: metadados, alvo protegido e .voz');
}

teste('resumo agrupado por pessoa+tipo sem lista gigante', () => {
  const cfg = configPadrao();
  const grupo = garantirGrupo(cfg, 'g2@g.us');
  grupo.nome = 'New order';
  for (let i = 0; i < 13; i++) {
    registrarOcorrencia(grupo, { tipo: 'insulto', motivo: 'insulto/xingamento: "corno"', trecho: 'corno', numero: '5511999999999' });
  }
  const resumo = resumirGrupo(cfg.grupos, 'new order');
  assert.match(resumo, /\+5511999999999.*insulto 13x/);
  assert.equal((resumo.match(/5511999999999/g) || []).length, 1);
  assert.match(resumo, /RESUMO DO GRUPO/);
  const cfgLid = configPadrao();
  const grupoLid = garantirGrupo(cfgLid, 'g3@g.us');
  grupoLid.nome = 'New order';
  for (let i = 0; i < 3; i++) {
    registrarOcorrencia(grupoLid, { tipo: 'insulto', motivo: 'insulto: "corno"', trecho: 'corno', numero: '236799481901172' });
  }
  const resumoLid = resumirGrupo(cfgLid.grupos, 'new order');
  assert.doesNotMatch(resumoLid, /236799481901172/, 'sem LID gigante no resumo');
  assert.match(resumoLid, /pessoa sem número — insulto 3x/);
});
{
  // Cobertura: ping interno da Sants no PV -> pong, sem conversa.
  CONFIG.sants = '5544444444444@s.whatsapp.net'; CONFIG.santsLid = null; CONFIG.santsLids = [];
  const enviados = [];
  const sock = { sendMessage: async (chatId, conteudo) => { enviados.push({ chatId, ...conteudo }); return {}; } };
  await processarMensagem(sock, {
    key: { remoteJid: '5544444444444@s.whatsapp.net', id: 'ping1' },
    message: { conversation: '[SANTS-PING] 123' },
  }, 'bot@s.whatsapp.net', 'bot@lid');
  assert.equal(enviados.length, 1);
  assert.match(enviados[0].text, /^\[HARU-PONG\]/);
  passou += 1;
  console.log('ok - cobertura: ping da irmã recebe pong interno');
}
{
  // Checagem real: dono pergunta se a Sants tá online -> ping interno
  // de verdade, pong dela resolve e ele responde online (sem fingir).
  assert.equal(pedidoIrmaOnline('ver se a Sants tá online'), true);
  assert.equal(pedidoIrmaOnline('a Sants tá respondendo?'), true);
  assert.equal(pedidoIrmaOnline('bom dia'), false);
  assert.deepEqual(interpretarNaturalHaru('Haru, ver se a Sants tá online'), { comando: 'irmaonline', args: [] });
  CONFIG.dono = '5511111111111@s.whatsapp.net'; CONFIG.donoLid = null; CONFIG.donoLids = []; CONFIG.donoExtras = [];
  CONFIG.sants = '5544444444444@s.whatsapp.net'; CONFIG.santsLid = null; CONFIG.santsLids = [];
  CONFIG.botDesligado = false;
  const enviados = [];
  const sock = { sendMessage: async (chatId, conteudo) => { enviados.push({ chatId, ...conteudo }); return {}; } };
  const pedido = processarMensagem(sock, {
    key: { remoteJid: '5511111111111@s.whatsapp.net', id: 'online1' },
    message: { conversation: 'Ver se a Sants tá online' },
  }, 'bot@s.whatsapp.net', 'bot@lid');
  // Espera o ping sair pra irmã antes de mandar o pong.
  for (let i = 0; i < 50 && !enviados.some((e) => e.chatId === CONFIG.sants && /^\[HARU-PING\]/.test(e.text || '')); i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(enviados.some((e) => e.chatId === CONFIG.sants && /^\[HARU-PING\]/.test(e.text || '')), 'ping real pra irmã');
  await processarMensagem(sock, {
    key: { remoteJid: '5544444444444@s.whatsapp.net', id: 'pong1' },
    message: { conversation: '[SANTS-PONG] 123' },
  }, 'bot@s.whatsapp.net', 'bot@lid');
  await pedido;
  assert.ok(enviados.some((e) => /Sants tá online, mestre/.test(e.text || '')), 'respondeu online com resultado real');
  passou += 1;
  console.log('ok - checagem real: pergunta online dispara ping e responde com pong');
}


{
  // Trabalho conjunto: sync blacklist/advertências + chamar a irmã.
  CONFIG.sants = '5544444444444@s.whatsapp.net'; CONFIG.santsLid = null; CONFIG.santsLids = [];
  CONFIG.blacklistCompartilhada = []; CONFIG.advertenciasCompartilhadas = {};
  CONFIG.syncIrmaos = { blacklist: {}, adv: {}, ids: [] };
  const enviados = []; const removidos = [];
  const sock = {
    groupMetadata: async () => ({
      subject: 'Teste',
      participants: [
        { id: '777@lid', lid: '777@lid', phoneNumber: '5511111111111@s.whatsapp.net', admin: 'admin' },
        { id: '999@lid', lid: '999@lid', phoneNumber: '5533333333333@s.whatsapp.net' },
        { id: '5555555555555@s.whatsapp.net', phoneNumber: '5555555555555@s.whatsapp.net' },
      ],
    }),
    groupParticipantsUpdate: async (chatId, alvos, acao) => { removidos.push({ chatId, alvos, acao }); return {}; },
    sendMessage: async (chatId, conteudo) => { enviados.push({ chatId, ...conteudo }); return {}; },
  };
  const msgGrupo = (participant, texto, mentionedJid = []) => ({
    key: { remoteJid: 'grupo@g.us', participant, id: `m${Math.random()}` },
    message: { extendedTextMessage: { text: texto, contextInfo: { mentionedJid } } },
  });
  const msgSync = (texto) => ({
    key: { remoteJid: '5544444444444@s.whatsapp.net', id: `s${Math.random()}` },
    message: { conversation: texto },
  });
  // Advertência local manda sinal com número real pra irmã.
  await processarMensagem(sock, msgGrupo('777@lid', '.advertir @999', ['999@lid']), 'bot@s.whatsapp.net', 'bot@lid');
  assert.ok(enviados.some((e) => e.chatId === CONFIG.sants && /\[HARU-SYNC\] tipo=adv numero=5533333333333 .*total=1/.test(e.text || '')), 'sinal adv pra irmã');
  // Sync da irmã: adv total=2 soma (não duplica o mesmo id).
  const ts = Date.now() + 1000;
  await processarMensagem(sock, msgSync(`[SANTS-SYNC] tipo=adv numero=5533333333333 id=teste1 ts=${ts} total=2`), 'bot@s.whatsapp.net', 'bot@lid');
  assert.equal(CONFIG.advertenciasCompartilhadas['5533333333333'], 2);
  await processarMensagem(sock, msgSync(`[SANTS-SYNC] tipo=adv numero=5533333333333 id=teste1 ts=${ts} total=2`), 'bot@s.whatsapp.net', 'bot@lid');
  assert.equal(CONFIG.advertenciasCompartilhadas['5533333333333'], 2, 'mesmo evento não duplica');
  // Blacklist compartilhada aplica no grupo e expulsa quem tá dentro.
  await processarMensagem(sock, msgSync(`[SANTS-SYNC] tipo=blacklist-add numero=5555555555555 id=teste2 ts=${ts + 1}`), 'bot@s.whatsapp.net', 'bot@lid');
  assert.ok(CONFIG.blacklistCompartilhada.includes('5555555555555'));
  assert.ok(CONFIG.grupos['grupo@g.us'].blacklist.includes('5555555555555@s.whatsapp.net'));
  assert.ok(removidos.some((r) => r.alvos.includes('5555555555555@s.whatsapp.net')), 'expulso dos grupos conhecidos');
  // Dono nunca entra por sync.
  await processarMensagem(sock, msgSync(`[SANTS-SYNC] tipo=blacklist-add numero=5511111111111 id=teste3 ts=${ts + 2}`), 'bot@s.whatsapp.net', 'bot@lid');
  assert.ok(!CONFIG.blacklistCompartilhada.includes('5511111111111'), 'dono protegido no sync');
  // Pedido de música (só a Sants faz) chama a irmã marcando ela.
  enviados.length = 0;
  await processarMensagem(sock, msgGrupo('999@lid', 'Haru toca uma musica'), 'bot@s.whatsapp.net', 'bot@lid');
  const chamada = enviados.find((e) => /\[HARU-CHAMA\]/.test(e.text || ''));
  assert.ok(chamada, 'chamou a irmã');
  assert.ok(chamada.mentions.includes(CONFIG.sants), 'marcou a Sants');
  assert.doesNotMatch(chamada.text, /\bmãe\b|\bmestre\b/, 'membro nunca mãe/mestre');
  passou += 1;
  console.log('ok - trabalho conjunto: sync blacklist/adv, dedup, protegido e chamar irmã');
}

teste('tchau encerra conversa com irmã e cancela fila atrasada', () => {
  assert.equal(ehTchauConversa('Tchau, chato! Vai lá vigiar e não dorme no posto, hein.'), true);
  assert.equal(ehTchauConversa('Tchau.'), true);
  assert.equal(ehTchauConversa('Meu radar não falha nunca'), false);
  assert.equal(ehTchauConversa('não vou dar tchau'), false);
  assert.equal(timestampMensagemMs({ messageTimestamp: 1700000000 }), 1700000000000);
  const mapa = new Map();
  const chatId = 'poing@g.us';
  // Resposta agendada (espera 20-40s) captura a geração...
  const geracaoPendente = geracaoConversaIrma(mapa, chatId);
  assert.equal(conversaIrmaAtiva(mapa, chatId, geracaoPendente), true);
  // ...a irmã dá tchau: encerra, cancela a pendente e marca cooldown/corte.
  const corte = 1700000005000;
  const estado = encerrarConversaIrma(mapa, chatId, corte, corte);
  assert.equal(estado.encerrada, true);
  assert.ok(estado.cooldownAte > corte);
  assert.equal(conversaIrmaAtiva(mapa, chatId, geracaoPendente), false, 'fila atrasada cancelada');
  // Mensagem antiga (anterior ao tchau) e nova enquanto encerrada: ignora.
  assert.equal(deveIgnorarMensagemIrma(mapa, chatId, corte - 1000), true);
  assert.equal(deveIgnorarMensagemIrma(mapa, chatId, corte + 60000), true);
  // Só reabre quando dono/subdona libera; mensagem velha segue ignorada.
  reabrirConversaIrma(mapa, chatId);
  assert.equal(deveIgnorarMensagemIrma(mapa, chatId, corte + 60000), false);
  assert.equal(deveIgnorarMensagemIrma(mapa, chatId, corte - 1000), true, 'anterior ao tchau continua ignorada');
  assert.equal(conversaIrmaAtiva(mapa, chatId, geracaoPendente), false, 'geração antiga não revive');
});

{
  // Tchau solto da irmã no grupo encerra (um tchau curto só, o segundo
  // não dispara outro) e NÃO bloqueia o dono no mesmo grupo — mesmo
  // com IA do grupo desligada e dono chegando por LID sem alt.
  CONFIG.dono = '5511111111111@s.whatsapp.net'; CONFIG.donoLid = null; CONFIG.donoLids = []; CONFIG.donoExtras = [];
  CONFIG.sants = '5544444444444@s.whatsapp.net'; CONFIG.santsLid = null; CONFIG.santsLids = [];
  CONFIG.conversarIrma = true; CONFIG.botDesligado = false; CONFIG.aluguelObrigatorio = false;
  CONFIG.bloqueados = [];
  const grupoTchau = garantirGrupo(CONFIG, 'poing2@g.us');
  grupoTchau.ia = false; grupoTchau.soAdm = false; grupoTchau.vigia = false;
  grupoTchau.blacklist = []; grupoTchau.mutes = [];
  const enviados = [];
  const sock = {
    groupMetadata: async () => ({
      subject: 'Poing2',
      participants: [
        { id: '777@lid', lid: '777@lid', phoneNumber: '5511111111111@s.whatsapp.net', admin: 'admin' },
        { id: '5544444444444@s.whatsapp.net', phoneNumber: '5544444444444@s.whatsapp.net' },
        { id: 'bot@s.whatsapp.net', phoneNumber: 'bot@s.whatsapp.net', admin: 'admin' },
      ],
    }),
    sendMessage: async (chatId, conteudo) => { enviados.push({ chatId, ...conteudo }); return {}; },
  };
  const msgG = (participant, texto) => ({
    key: { remoteJid: 'poing2@g.us', participant, id: `t${Math.random()}` },
    message: { conversation: texto },
    messageTimestamp: Math.floor(Date.now() / 1000),
  });
  await processarMensagem(sock, msgG('5544444444444@s.whatsapp.net', 'Tchau.'), 'bot@s.whatsapp.net', 'bot@lid');
  assert.equal(enviados.length, 1, 'um tchau curto');
  assert.equal(enviados[0].text, 'Tchau.');
  await processarMensagem(sock, msgG('5544444444444@s.whatsapp.net', 'Tchau.'), 'bot@s.whatsapp.net', 'bot@lid');
  assert.equal(enviados.length, 1, 'segundo tchau não dispara outro');
  await processarMensagem(sock, msgG('777@lid', 'Haru cadê sua mãe'), 'bot@s.whatsapp.net', 'bot@lid');
  assert.match(enviados.at(-1).text, /Neneca|Momor/, 'dono respondido no grupo após tchau da irmã');
  assert.match(enviados.at(-1).text, /mestre/, 'dono reconhecido por LID no grupo');
  await processarMensagem(sock, msgG('777@lid', 'Haru'), 'bot@s.whatsapp.net', 'bot@lid');
  assert.match(enviados.at(-1).text, /Oi, mestre/, 'saudação do dono no grupo mesmo com IA desligada');
  passou += 1;
  console.log('ok - tchau solto encerra uma vez e dono continua falando no grupo');
}

teste('ficha, silêncio e relatório: helpers puros', () => {
  assert.equal(parseDuracaoSilencio('30min'), 30 * 60000);
  assert.equal(parseDuracaoSilencio('30'), 30 * 60000);
  assert.equal(parseDuracaoSilencio('1h'), 60 * 60000);
  assert.equal(parseDuracaoSilencio('2h30'), 150 * 60000);
  assert.equal(parseDuracaoSilencio('abc'), null);
  assert.equal(parseDuracaoSilencio('9999min'), 24 * 60 * 60000, 'teto 24h');
  assert.equal(silencioAtivo({ silencioAte: Date.now() + 60000 }), true);
  assert.equal(silencioAtivo({ silencioAte: Date.now() - 1 }), false);
  const ficha = montarFicha({
    mencaoAlvo: '@5533333333333', numero: '5533333333333', advertencias: 2,
    ocorrencias: [{ quando: Date.now(), tipo: 'insulto', motivo: 'insulto: "lixo"' }],
    mutado: true,
  });
  assert.match(ficha, /FICHA/);
  assert.match(ficha, /Advertências: 2\/3/);
  assert.match(ficha, /Mutado: sim/);
  assert.doesNotMatch(ficha, /\bmãe\b|\bmestre\b/, 'membro nunca mãe/mestre na ficha');
  // 11:00Z = 08:00 em São Paulo (UTC-3)
  assert.equal(deveEnviarRelatorio({ ativo: true, ultimoEnvio: '' }, Date.UTC(2026, 11, 10, 11, 0)), '2026-12-10');
  assert.equal(deveEnviarRelatorio({ ativo: true, ultimoEnvio: '' }, Date.UTC(2026, 11, 10, 10, 59)), null, 'antes das 8h não manda');
  assert.equal(deveEnviarRelatorio({ ativo: true, ultimoEnvio: '2026-12-10' }, Date.UTC(2026, 11, 10, 15, 0)), null, '1x/dia');
  assert.equal(deveEnviarRelatorio({ ativo: false, ultimoEnvio: '' }, Date.UTC(2026, 11, 10, 15, 0)), null, 'desligado não manda');
  assert.match(montarRelatorioNoite({}, Date.now(), 'mãe'), /RELATÓRIO DA NOITE/);
  assert.match(montarRelatorioNoite({}, Date.now(), 'mãe'), /Mãe, últimas 24h/);
  assert.match(montarRelatorioNoite({}, Date.now(), 'mestre'), /Noite quieta/);
  const rel = montarRelatorioNoite({
    'g@g.us': { nome: 'Poing', ocorrencias: [{ quando: Date.now(), tipo: 'spam', numero: '5533333333333' }] },
  }, Date.now(), 'mestre');
  assert.match(rel, /\*Poing\* — 1/);
  assert.match(rel, /↳ 1 spam/);
  assert.match(rel, /\+5533333333333 · 1x/);
  // LID antigo gravado como número nunca aparece: vira pessoa(s) sem número.
  const relLid = montarRelatorioNoite({
    'g@g.us': { nome: 'New order', ocorrencias: [
      ...Array.from({ length: 7 }, () => ({ quando: Date.now(), tipo: 'insulto', numero: '236799481901172' })),
      ...Array.from({ length: 4 }, () => ({ quando: Date.now(), tipo: 'insulto', numero: '52369106722830' })),
    ] },
  }, Date.now(), 'mestre');
  assert.doesNotMatch(relLid, /236799481901172|52369106722830/, 'sem LID gigante no relatório');
  assert.match(relLid, /2 pessoas sem número · 11x/);
  assert.ok(relLid.split('\n').every((l) => l.length <= 48), 'linhas curtas no relatório');
  // Nome conhecido aparece no lugar do número.
  const relNome = montarRelatorioNoite({
    'g@g.us': { nome: 'Poing', ocorrencias: [{ quando: Date.now(), tipo: 'insulto', numero: '236799481901172', nome: 'Fulano' }] },
  }, Date.now(), 'mestre');
  assert.match(relNome, /Fulano · 1x/);
  assert.doesNotMatch(relNome, /236799481901172/);
  // Ficha com alvo só-LID: sem @ gigante.
  const fichaLid = montarFicha({ mencaoAlvo: '@236799481901172', numero: '', ocorrencias: [] });
  assert.doesNotMatch(fichaLid, /236799481901172/, 'sem LID gigante na ficha');
  assert.match(fichaLid, /pessoa sem número/);
  assert.equal(comandoConhecido('ficha'), true);
  assert.equal(comandoConhecido('silencio'), true);
  assert.equal(comandoConhecido('relatorio'), true);
  assert.match(textoMenuAdm('.'), /\.ficha/);
  assert.match(textoMenuAdm('.'), /\.silencio/);
  assert.match(textoMenuAdm('.'), /\.relatorio/);
  assert.deepEqual(interpretarNaturalHaru('Haru, silêncio 30min'), { comando: 'silencio', args: ['30min'] });
});

{
  // Integração: ficha só admin/dono/sub, silêncio cala o grupo (menos
  // dono/sub e alerta interno), relatório agora/on/off.
  CONFIG.dono = '5511111111111@s.whatsapp.net'; CONFIG.donoLid = null; CONFIG.donoLids = []; CONFIG.donoExtras = [];
  CONFIG.subdonas = ['5522222222222@s.whatsapp.net']; CONFIG.subdonasLid = [];
  CONFIG.sants = '5544444444444@s.whatsapp.net'; CONFIG.santsLid = null; CONFIG.santsLids = [];
  CONFIG.conversarIrma = true; CONFIG.botDesligado = false; CONFIG.aluguelObrigatorio = false;
  CONFIG.bloqueados = []; CONFIG.relatorioNoite = { ativo: true, ultimoEnvio: '' };
  const grupoF = garantirGrupo(CONFIG, 'ficha@g.us', 'Ficha');
  grupoF.vigia = true; grupoF.soAdm = false; grupoF.ia = true; grupoF.silencioAte = 0;
  grupoF.advertencias = { '5533333333333@s.whatsapp.net': 2 };
  grupoF.ocorrencias = [{ quando: Date.now(), tipo: 'insulto', motivo: 'insulto: "lixo"', numero: '5533333333333', nome: '', trecho: 'lixo' }];
  grupoF.mutes = ['999@lid']; grupoF.blacklist = [];
  const enviados = [];
  const sock = {
    groupMetadata: async () => ({
      subject: 'Ficha',
      participants: [
        { id: '777@lid', lid: '777@lid', phoneNumber: '5511111111111@s.whatsapp.net', admin: 'admin' },
        { id: '888@lid', lid: '888@lid', phoneNumber: '5566666666666@s.whatsapp.net', admin: 'admin' },
        { id: '999@lid', lid: '999@lid', phoneNumber: '5533333333333@s.whatsapp.net' },
        { id: 'bot@s.whatsapp.net', phoneNumber: 'bot@s.whatsapp.net', admin: 'admin' },
      ],
    }),
    groupParticipantsUpdate: async () => ({}),
    sendMessage: async (chatId, conteudo) => { enviados.push({ chatId, ...conteudo }); return {}; },
  };
  const msgG = (participant, texto, mentionedJid = []) => ({
    key: { remoteJid: 'ficha@g.us', participant, id: `f${Math.random()}` },
    message: { extendedTextMessage: { text: texto, contextInfo: { mentionedJid } } },
  });
  // Membro comum não vê ficha.
  await processarMensagem(sock, msgG('999@lid', '.ficha @999', ['999@lid']), 'bot@s.whatsapp.net', 'bot@lid');
  assert.ok(!enviados.some((e) => /FICHA/.test(e.text || '')), 'membro sem ficha');
  // Admin vê: advertências, ocorrência, mute; sem mãe/mestre.
  enviados.length = 0;
  await processarMensagem(sock, msgG('888@lid', '.ficha @999', ['999@lid']), 'bot@s.whatsapp.net', 'bot@lid');
  const fichaMsg = enviados.find((e) => /FICHA/.test(e.text || ''));
  assert.ok(fichaMsg, 'admin recebe a ficha');
  assert.match(fichaMsg.text, /Advertências: 2\/3/);
  assert.match(fichaMsg.text, /Ocorrências \(7 dias\): 1/);
  assert.match(fichaMsg.text, /Mutado: sim/);
  assert.doesNotMatch(fichaMsg.text, /\bmãe\b|\bmestre\b/);
  // Silêncio: dono liga; membro não recebe resposta; dono sim;
  // alerta interno pra irmã continua saindo.
  enviados.length = 0;
  await processarMensagem(sock, msgG('777@lid', '.silencio 30min'), 'bot@s.whatsapp.net', 'bot@lid');
  assert.ok(enviados.some((e) => /Silêncio por 30min/.test(e.text || '')), 'dono liga o silêncio');
  enviados.length = 0;
  await processarMensagem(sock, msgG('888@lid', '.menu'), 'bot@s.whatsapp.net', 'bot@lid');
  assert.equal(enviados.length, 0, 'em silêncio não fala com membro/admin');
  await processarMensagem(sock, msgG('777@lid', 'Haru'), 'bot@s.whatsapp.net', 'bot@lid');
  assert.match(enviados.at(-1).text, /Oi, mestre/, 'dono continua sendo respondido');
  enviados.length = 0;
  await processarMensagem(sock, msgG('888@lid', 'seu lixo'), 'bot@s.whatsapp.net', 'bot@lid');
  assert.ok(enviados.some((e) => /\[HARU-ALERTA\]/.test(e.text || '')), 'alerta interno fura o silêncio');
  assert.ok(grupoF.ocorrencias.length >= 2, 'continua vigiando/registrando');
  await processarMensagem(sock, msgG('777@lid', '.silencio off'), 'bot@s.whatsapp.net', 'bot@lid');
  assert.ok(enviados.some((e) => /Silêncio desligado/.test(e.text || '')), 'dono desliga o silêncio');
  enviados.length = 0;
  await processarMensagem(sock, msgG('888@lid', '.menu'), 'bot@s.whatsapp.net', 'bot@lid');
  assert.ok(enviados.length >= 1, 'voltou a falar depois do off');
  // Relatório: agora no PV do dono, off/on alterna.
  enviados.length = 0;
  await processarMensagem(sock, {
    key: { remoteJid: '5511111111111@s.whatsapp.net', id: 'rel1' },
    message: { conversation: '.relatorio agora' },
  }, 'bot@s.whatsapp.net', 'bot@lid');
  assert.ok(enviados.some((e) => /RELATÓRIO DA NOITE/.test(e.text || '') && /Mestre, últimas 24h/.test(e.text || '')), 'relatório agora no PV');
  await processarMensagem(sock, {
    key: { remoteJid: '5522222222222@s.whatsapp.net', id: 'rel2' },
    message: { conversation: '.relatorio off' },
  }, 'bot@s.whatsapp.net', 'bot@lid');
  assert.equal(CONFIG.relatorioNoite.ativo, false);
  assert.ok(enviados.some((e) => /Relatório da noite desligado/.test(e.text || '')), 'mãe desliga sem grosseria');
  await processarMensagem(sock, {
    key: { remoteJid: '5511111111111@s.whatsapp.net', id: 'rel3' },
    message: { conversation: '.relatorio on' },
  }, 'bot@s.whatsapp.net', 'bot@lid');
  assert.equal(CONFIG.relatorioNoite.ativo, true);
  passou += 1;
  console.log('ok - ficha/silêncio/relatório integrados no grupo e PV');
}



console.log(`\n${passou} testes passaram.`);
