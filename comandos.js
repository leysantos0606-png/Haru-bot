/**
 * Registro de comandos principais do Haru (nome -> handler -> menu).
 * A contagem sai destas listas + medidores/ações/rankings de dados.js,
 * mesma lógica da Sants. Sem RPG, sem Gold, sem downloads.
 */
import { MEDIDORES, ACOES, RANKS } from './dados.js';
import { normalizarTexto } from './core.js';

// [nome, handler, categoria]
const REGISTRO = [
  // Geral / dono
  ['menu', 'menu', 'geral'], ['menuadm', 'menuadm', 'geral'],
  ['menudono', 'menudono', 'geral'], ['menubrincadeiras', 'menubrincadeiras', 'geral'],
  ['menufig', 'menufig', 'geral'], ['menufigurinhas', 'menufig', 'geral'],
  ['menuutilidades', 'menuutilidades', 'geral'], ['menualuguel', 'menualuguel', 'geral'], ['menuaniversario', 'menuaniversario', 'geral'],
  ['ping', 'ping', 'geral'], ['meupapel', 'meupapel', 'geral'], ['dono', 'dono', 'geral'],
  ['status', 'status', 'geral'], ['humor', 'status', 'geral'],
  ['quantoscomandos', 'quantoscomandos', 'geral'], ['novidades', 'novidades', 'geral'],
  ['prefixo', 'prefixo', 'geral'], ['setprefix', 'setprefix', 'geral'], ['multiprefix', 'multiprefix', 'geral'],
  ['atualizar', 'atualizar', 'geral'], ['update', 'atualizar', 'geral'],
  ['reiniciar', 'reiniciar', 'geral'], ['restart', 'reiniciar', 'geral'],
  ['diagnostico', 'diagnostico', 'geral'], ['voz', 'voz', 'geral'],
  ['ia', 'ia', 'geral'], ['botoff', 'botoff', 'geral'], ['desligar', 'botoff', 'geral'],
  ['boton', 'boton', 'geral'], ['ligar', 'boton', 'geral'], ['statusbot', 'statusbot', 'geral'],
  ['visualizar', 'visualizar', 'geral'],
  ['setdono', 'setdono', 'geral'], ['adddono', 'adddono', 'geral'],
  ['deldono', 'deldono', 'geral'], ['addsubdona', 'addsubdona', 'geral'],
  ['delsubdona', 'delsubdona', 'geral'], ['subdonas', 'subdonas', 'geral'],
  // Vigilância
  ['vigia', 'vigia', 'vigia'], ['regras', 'regras', 'vigia'],
  ['ocorrencias', 'ocorrencias', 'vigia'], ['resumo', 'resumo', 'vigia'],
  ['conversarirma', 'conversarirma', 'vigia'], ['setsants', 'setsants', 'vigia'], ['irmaonline', 'irmaonline', 'vigia'],
  ['bloquear', 'bloquear', 'vigia'], ['desbloquear', 'desbloquear', 'vigia'],
  ['listabloqueados', 'listabloqueados', 'vigia'], ['soadm', 'soadm', 'vigia'],
  ['mural', 'mural', 'vigia'], ['desafiarirma', 'desafiarirma', 'vigia'],
  ['ficha', 'ficha', 'vigia'], ['silencio', 'silencio', 'vigia'], ['relatorio', 'relatorio', 'vigia'],
  ['jogosirma', 'jogosirma', 'vigia'],
  // Adm / grupo
  ['kick', 'kick', 'adm'], ['ban', 'kick', 'adm'], ['remover', 'kick', 'adm'],
  ['promover', 'promover', 'adm'], ['promote', 'promover', 'adm'],
  ['rebaixar', 'rebaixar', 'adm'], ['demote', 'rebaixar', 'adm'],
  ['mute', 'mute', 'adm'], ['mutar', 'mute', 'adm'],
  ['unmute', 'unmute', 'adm'], ['desmutar', 'unmute', 'adm'],
  ['advertir', 'advertir', 'adm'], ['adverter', 'advertir', 'adm'],
  ['advertencias', 'advertencias', 'adm'], ['limparadv', 'limparadv', 'adm'],
  ['blacklist', 'blacklist', 'adm'], ['unblacklist', 'unblacklist', 'adm'],
  ['todos', 'todos', 'adm'], ['hidetag', 'hidetag', 'adm'],
  ['fechargp', 'fechargp', 'adm'], ['soadmadicionar', 'soadmadicionar', 'adm'], ['fechar', 'fechargp', 'adm'],
  ['abrirgp', 'abrirgp', 'adm'], ['abrir', 'abrirgp', 'adm'],
  ['tempo-pg', 'tempo-pg', 'adm'], ['setnome', 'setnome', 'adm'],
  ['setdesc', 'setdesc', 'adm'], ['link', 'link', 'adm'],
  ['revogarlink', 'revogarlink', 'adm'], ['membros', 'membros', 'adm'], ['adms', 'adms', 'adm'], ['admins', 'adms', 'adm'],
  ['infogrupo', 'infogrupo', 'adm'], ['delete', 'delete', 'adm'], ['apagar', 'delete', 'adm'],
  ['seradm', 'seradm', 'adm'], ['sermembro', 'sermembro', 'adm'], ['welcome', 'welcome', 'adm'], ['despedida', 'despedida', 'adm'], ['apresentar', 'apresentar', 'adm'],
  // Proteções anti-*
  ['antilink', 'protecao', 'protecoes'], ['antilink2', 'protecao', 'protecoes'],
  ['antilinkgp', 'protecao', 'protecoes'], ['antispam', 'protecao', 'protecoes'],
  ['antipalavrao', 'protecao', 'protecoes'], ['antitrava', 'protecao', 'protecoes'], ['antifake', 'protecao', 'protecoes'],
  ['antidelete', 'protecao', 'protecoes'], ['antivideo', 'protecao', 'protecoes'],
  ['antiimg', 'protecao', 'protecoes'], ['antiaudio', 'protecao', 'protecoes'],
  ['antidoc', 'protecao', 'protecoes'], ['antictt', 'protecao', 'protecoes'],
  ['antisticker', 'protecao', 'protecoes'], ['anticatalogo', 'protecao', 'protecoes'],
  ['antiloc', 'protecao', 'protecoes'], ['antistatus', 'protecao', 'protecoes'],
  ['antipay', 'protecao', 'protecoes'], ['antifantasma', 'protecao', 'protecoes'],
  ['antiroubo', 'protecao', 'protecoes'], ['protecoes', 'protecoes', 'protecoes'],
  ['limite', 'limite', 'protecoes'],
  // Aluguel
  ['aluguel', 'aluguel', 'aluguel'], ['aluguelmodo', 'aluguelmodo', 'aluguel'],
  ['alugar', 'alugar', 'aluguel'], ['renovar', 'renovar', 'aluguel'],
  ['cancelaraluguel', 'cancelaraluguel', 'aluguel'], ['grupolivre', 'grupolivre', 'aluguel'],
  ['aluguelvitalicio', 'grupolivre', 'aluguel'], ['listaaluguel', 'listaaluguel', 'aluguel'],
  // Utilidades
  ['calculadora', 'calculadora', 'utilidades'], ['traduzir', 'traduzir', 'utilidades'], ['clima', 'clima', 'utilidades'],
  ['cep', 'cep', 'utilidades'], ['ddd', 'ddd', 'utilidades'],
  ['hora', 'hora', 'utilidades'], ['data', 'data', 'utilidades'], ['cotacao', 'cotacao', 'utilidades'],
  ['wiki', 'wiki', 'utilidades'],
  ['anime', 'anime', 'utilidades'],
  ['futebol', 'futebol', 'utilidades'], ['conselhobiblico', 'conselhobiblico', 'utilidades'],
  ['frase', 'frase', 'utilidades'], ['piada', 'piada', 'utilidades'],
  ['curiosidade', 'curiosidade', 'utilidades'], ['sorteio', 'sorteio', 'utilidades'],
  ['escolher', 'escolher', 'utilidades'], ['dado', 'dado', 'utilidades'],
  ['caraoucoroa', 'caraoucoroa', 'utilidades'], ['chance', 'chance', 'utilidades'],
  ['bola', 'bola', 'utilidades'], ['vidente', 'vidente', 'utilidades'],
  ['cantada', 'cantada', 'utilidades'], ['eununca', 'eununca', 'utilidades'],
  ['morte', 'morte', 'utilidades'], ['detector', 'detector', 'utilidades'],
  ['ausentar', 'ausentar', 'utilidades'], ['voltar', 'voltar', 'utilidades'],
  ['meuaniversario', 'meuaniversario', 'utilidades'], ['aniversarios', 'aniversarios', 'utilidades'],
  ['reg-aniversario', 'meuaniversario', 'utilidades'], ['excluiraniversario', 'excluiraniversario', 'utilidades'],
  ['meuniver', 'meuniver', 'utilidades'], ['listaniversarios', 'aniversarios', 'utilidades'],
  // Figurinhas
  ['figurinha', 'figurinha', 'figurinhas'], ['sticker', 'figurinha', 'figurinhas'],
  ['fig', 'fig', 'figurinhas'], ['take', 'take', 'figurinhas'],
  ['togif', 'togif', 'figurinhas'],
  ['addsticker', 'addsticker', 'figurinhas'], ['figs', 'figs', 'figurinhas'],
  ['delfig', 'delfig', 'figurinhas'], ['figauto', 'figauto', 'figurinhas'],
  ['figanime', 'figtema', 'figurinhas'], ['figcoreana', 'figtema', 'figurinhas'],
  ['figcoreanas', 'figtema', 'figurinhas'], ['figtriste', 'figtema', 'figurinhas'],
  ['figraiva', 'figtema', 'figurinhas'], ['figfeliz', 'figtema', 'figurinhas'],
  ['figamor', 'figtema', 'figurinhas'], ['figmeme', 'figtema', 'figurinhas'],
  ['figkawaii', 'figtema', 'figurinhas'], ['figdark', 'figtema', 'figurinhas'],
  ['figvermelha', 'figtema', 'figurinhas'], ['figdanca', 'figtema', 'figurinhas'],
  ['figsono', 'figtema', 'figurinhas'], ['figrisada', 'figtema', 'figurinhas'],
  // Brincadeiras / jogos
  ['ship', 'ship', 'brincadeiras'], ['casamento', 'casamento', 'brincadeiras'],
  ['certidaocasamento', 'casamento', 'brincadeiras'],
  ['forca', 'forca', 'brincadeiras'], ['chute', 'chute', 'brincadeiras'],
  ['velha', 'velha', 'brincadeiras'], ['jogada', 'jogada', 'brincadeiras'],
  ['resetvelha', 'resetvelha', 'brincadeiras'], ['jokenpo', 'jokenpo', 'brincadeiras'],
  ['adivinhar', 'adivinhar', 'brincadeiras'],
  ['adivinharnumero', 'adivinhar', 'brincadeiras'], ['anagrama', 'anagrama', 'brincadeiras'],
  ['cacapalavras', 'cacapalavras', 'brincadeiras'], ['memoria', 'memoria', 'brincadeiras'], ['quiz', 'quiz', 'brincadeiras'],
  ['rankativo', 'rankativo', 'brincadeiras'], ['rankinativo', 'rankinativo', 'brincadeiras'],
  ['rankjkp', 'rankjkp', 'brincadeiras'], ['rankforca', 'rankforca', 'brincadeiras'],
  ['rankvelha', 'rankvelha', 'brincadeiras'], ['verdade', 'verdade', 'brincadeiras'],
  ['desafio', 'desafio', 'brincadeiras'], ['adedonha', 'adedonha', 'brincadeiras'],
  ['stop', 'stop', 'brincadeiras'], ['roleta', 'roleta', 'brincadeiras'],
  ['numero', 'numero', 'brincadeiras'], ['sorte', 'sorte', 'brincadeiras'],
];

export const COMANDOS_PRINCIPAIS = Object.fromEntries(
  REGISTRO.map(([nome, handler, categoria]) => [nome, { handler, categoria }]),
);

export const TEMAS_FIG = {
  figanime: 'hug', figcoreana: 'blush', figcoreanas: 'blush',
  figtriste: 'cry', figraiva: 'pout', figfeliz: 'happy',
  figamor: 'kiss', figmeme: 'smug', figkawaii: 'wink',
  figdark: 'stare', figvermelha: 'angry', figdanca: 'dance',
  figsono: 'sleep', figrisada: 'laugh',
};

export const CATEGORIAS_GIF_ACAO = {
  tapa: 'slap', tomate: 'yeet', carinho: 'cuddle', aplaudir: 'happy',
  cafune: 'pat', chutar: 'kick', acenar: 'wave', dancar: 'dance',
  morder: 'bite', atirar: 'shoot', beliscar: 'poke', abracar: 'hug',
  matar: 'punch', comer: 'nom', beijo: 'kiss', esfregar: 'cuddle',
  soco: 'punch', piscada: 'wink', cutucar: 'poke', rasteira: 'kick',
  puxarorelha: 'poke', ovo: 'yeet', voadora: 'kick', louca: 'bored',
  varrer: 'bored', cozinhar: 'nom', banho: 'blush', dormir: 'sleep',
  estudar: 'think', jantar: 'nom', chicotear: 'slap', lutar: 'punch',
  ejetar: 'yeet', capa: 'shoot',
};

export function contarComandosHaru() {
  const principais = Object.keys(COMANDOS_PRINCIPAIS).length;
  const medidores = Object.keys(MEDIDORES).length;
  const acoes = Object.keys(ACOES).length;
  const ranks = Object.keys(RANKS).length;
  return { principais, medidores, acoes, ranks, total: principais + medidores + acoes + ranks };
}

export function comandosDaCategoria(categoria) {
  return REGISTRO.filter(([, , c]) => c === categoria).map(([nome]) => nome);
}

/** Normaliza nome digitado: sem acento, colado e singular onde faz sentido. */
export function normalizarComando(bruto = '') {
  let nome = normalizarTexto(bruto).replace(/\s+/g, '');
  const apelidosColados = {
    menufigurinha: 'menufigurinhas', menubrincadeira: 'menubrincadeiras',
    menuutilidade: 'menuutilidades', ocorrencia: 'ocorrencias',
    aniversario: 'aniversarios', listaniversario: 'aniversarios',
    protecao: 'protecoes', figurinhas: 'figurinha',
  };
  if (apelidosColados[nome]) nome = apelidosColados[nome];
  return nome;
}

export function comandoConhecido(nome) {
  return Boolean(COMANDOS_PRINCIPAIS[nome] || MEDIDORES[nome] || ACOES[nome] || RANKS[nome]);
}

export function sugerirComando(errado) {
  const nomes = [
    ...Object.keys(COMANDOS_PRINCIPAIS), ...Object.keys(MEDIDORES),
    ...Object.keys(ACOES), ...Object.keys(RANKS),
  ];
  const dist = (a, b) => {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
    }
    return d[a.length][b.length];
  };
  let melhor = null;
  let menor = 99;
  for (const n of nomes) {
    const dd = dist(errado, n);
    if (dd < menor) { menor = dd; melhor = n; }
  }
  return menor <= Math.max(1, Math.floor(errado.length / 3)) ? melhor : null;
}
