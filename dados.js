/**
 * Dados puros das brincadeiras do Haru-Bot (irmão rebelde da Sants).
 * Tema vermelho/preto, sem RPG e sem Gold. Nada aqui conecta no WhatsApp:
 * são só listas e funções puras para os handlers usarem.
 *
 * MEDIDORES/ACOES/RANKS adaptados seletivamente dos da Sants
 * (sants-github/menus.js), sem ações +18 explícitas.
 */

// ---------------------------------------------------------------------------
// Medidores: comando -> rótulo (o handler monta "Medidor <rótulo>: @x — N%").
// ---------------------------------------------------------------------------
export const MEDIDORES = {
  // Aparência
  gay: 'gay', gostoso: 'de gostosura', feio: 'de feiura', lindo: 'de beleza',
  charmoso: 'de charme', playboy: 'de ostentação', forte: 'de força',
  fraco: 'de fraqueza', bombado: 'de hipertrofia', magrelo: 'de leveza',
  fortao: 'de monstro',
  // Inteligência
  inteligente: 'de inteligência', burro: 'de burrice', nerd: 'intelectual',
  otaku: 'weeb', malandro: 'de malandragem', esperto: 'de esperteza',
  bobo: 'de bobeira', otario: 'de inocência', psicopata: 'sombrio',
  visionario: 'de visão de futuro', criativo: 'de imaginação',
  estudioso: 'acadêmico', pratico: 'de pragmatismo', realista: 'de objetividade',
  sonhador: 'de visão poética',
  // Amor
  fiel: 'de lealdade', infiel: 'de traição', corno: 'de chifre',
  gado: 'de gadice', pegador: 'de magnetismo', talarico: 'de talaricagem',
  romantico: 'romântico', carinhoso: 'de carinho', ciumento: 'de ciúme',
  // Humor
  engracado: 'de humor', comedia: 'de comédia', zueira: 'de zoeira pesada',
  brincalhao: 'de zoeira', brabo: 'de brabeza', chorao: 'de sensibilidade',
  chato: 'de chatice', fofoqueiro: 'de fofoca', bebado: 'alcoólico',
  // Poder
  rei: 'de realeza', chefe: 'de autoridade', presidente: 'de presidência',
  patrao: 'patronal', poderoso: 'de poder', vencedor: 'de mentalidade',
  lider: 'de liderança', mito: 'lendário', padrao: 'de padrão',
  rico: 'de riqueza', pobre: 'de pobreza', popular: 'de carisma',
  senhor: 'de sabedoria',
  // Personalidade
  calmo: 'de zen', nervoso: 'de ansiedade', simpatico: 'de simpatia',
  misterioso: 'de mistério', corajoso: 'de coragem', covarde: 'de covardia',
  desumilde: 'de ego', humilde: 'de humildade', macho: 'alfa',
  otimista: 'de otimismo', pessimista: 'de pessimismo', confiante: 'de confiança',
  inseguro: 'de hesitação', maduro: 'de maturidade', infantil: 'infantil',
  serio: 'de seriedade', independente: 'de liberdade', solitario: 'de solidão',
  extrovertido: 'social', introvertido: 'de paz interior',
  // Estilo de vida
  trabalhador: 'workaholic', preguicoso: 'de preguiça', dorminhoco: 'de sono',
  comilao: 'de apetite', atleta: 'atlético', sedentario: 'sedentário',
  saudavel: 'de saúde', doente: 'de imunidade', economico: 'de pão-durismo',
  gastador: 'de gastança', organizado: 'de organização', bagunceiro: 'de bagunça',
  responsavel: 'de compromisso', irresponsavel: 'de improviso',
  programador: 'de código', gamer: 'gamer',
  // Ideologia
  bolsonarista: 'bolsonarista', petista: 'petista', comunista: 'comunista',
  lulista: 'lulista', religioso: 'de fé', ateu: 'racionalista',
  supersticioso: 'de superstição', cetico: 'de ceticismo',
  // Comportamento duvidoso
  ladrao: 'de ladrão', safado: 'de safadeza', sortudo: 'de sorte',
  azarado: 'de azar', bandido: 'de ficha suja', cachorro: 'de lealdade',
  vagabundo: 'de vida mansa', pilantra: 'de pilantragem', lesbica: 'lésbico',
};

// Ações com membros: comando -> verbo (o handler monta "@a <verbo> @b").
export const ACOES = {
  tapa: 'deu um tapa em', tomate: 'jogou um tomate em',
  carinho: 'deu um carinho em', aplaudir: 'aplaudiu',
  cafune: 'fez um cafuné em', chutar: 'deu um chute em',
  acenar: 'acenou para', dancar: 'dançou com', morder: 'deu uma mordida em',
  atirar: 'deu um tiro em', beliscar: 'deu um beliscão em',
  abracar: 'deu um abraço em', matar: 'matou', comer: 'comeu',
  beijo: 'deu um beijo em',
  esfregar: 'esfregou o corpo, sem tirar a roupa, em', soco: 'deu um soco em',
  piscada: 'deu uma piscada para', cutucar: 'deu uma cutucada em',
  rasteira: 'deu uma rasteira em', puxarorelha: 'puxou a orelha de',
  ovo: 'jogou um ovo em', voadora: 'deu uma voadora em',
  louca: 'apontou pro tanque e já tá esfregando prato:', varrer: 'entregou a vassoura pra',
  cozinhar: 'mandou cozinhar pra turma:', banho: 'mandou tomar banho:',
  dormir: 'mandou dormir:', estudar: 'mandou estudar:', jantar: 'chamou pra jantar',
  chicotear: 'chicoteou', lutar: 'lutou com', ejetar: 'ejetou',
  capa: 'deu um tiro na cabeça de',
};

// Rankings Top 5: comando -> rótulo (sem Gold, sem RPG).
export const RANKS = {
  rankgay: 'Gays', rankcorno: 'Cornos', rankbelo: 'Bonitos',
  ranknerd: 'Nerds', rankgostosa: 'Gostosas', rankotario: 'Otários',
  rankfeio: 'Feios', rankrico: 'Milionários',
};

// ---------------------------------------------------------------------------
// Textos das brincadeiras (tom do Haru: rebelde, direto, sem enrolação).
// ---------------------------------------------------------------------------
export const PIADAS = [
  'Por que o livro de matemática estava triste? Porque tinha muitos problemas.',
  'O que o zero disse para o oito? Belo cinto!',
  'Por que a galinha atravessou a rua? Para chegar do outro lado. Sim, só isso.',
  'Qual é o cúmulo da paciência? Esperar a água ferver olhando para a panela.',
  'Por que o programador confunde Halloween com Natal? Porque OCT 31 == DEC 25.',
  'Qual é o animal mais antigo? A zebra, porque é em preto e branco.',
  'Por que o celular foi ao terapeuta? Porque tinha muitos problemas de conexão.',
  'O que o pato disse para a pata? Vem quá!',
  'Por que o esqueleto não brigou com ninguém? Porque não tinha estômago para isso.',
  'O que um bit disse para o outro? Nos encontramos no barramento!',
  'Qual é o cúmulo do azar? Ser atropelado pelo carro do Google Maps.',
  'O que a fechadura disse para a chave? Você me completa.',
  'Por que o tomate foi ao banco? Para tirar o extrato.',
  'Qual é o contrário de volátil? Vem cá, sobrinho!',
  'O que o oceano disse para a praia? Nada, só acenou.',
  'Por que a vassoura chegou atrasada? Porque perdeu o ônibus... e foi varrendo.',
  'Qual é o animal que não vale mais nada? O javali.',
  'O que o café disse para o açúcar? Sem você eu fico amargo.',
  'Por que o relógio foi ao médico? Porque estava com tique-taque nervoso.',
  'Qual é o cúmulo da força? Dobrar a esquina.',
  'O que a impressora disse para a folha? Tô imprimindo por você.',
  'Por que o fantasma não mente? Porque é transparente.',
  'Qual é a fruta que anda de trem? O kiwi... não, é a mexerica na estação. Tá, essa foi ruim.',
  'O que o semáforo disse para o carro? Não olha pra mim, tô mudando de cor de vergonha.',
];

export const CANTADAS = [
  'Você é Wi-Fi? Porque eu senti uma conexão forte aqui.',
  'Se beleza fosse crime, você pegava prisão perpétua.',
  'Você acredita em amor à primeira vista ou passo de novo?',
  'Seu nome é Google? Porque você tem tudo que eu procuro.',
  'Você é um mapa? Porque me perdi no seu olhar.',
  'Se eu fosse um gato, passava as sete vidas do seu lado.',
  'Você é estrela? Porque meu mundo gira em torno de você.',
  'Posso te seguir? Minha mãe mandou seguir meu sonho.',
  'Você é teclado? Porque é meu tipo.',
  'Se beijo fosse mensagem, eu te mandava um textão.',
  'Você não é pescoço, mas mexeu com minha cabeça.',
  'Me empresta um beijo? Prometo que devolvo.',
  'Você é o motivo do meu sorriso bobo no meio do nada.',
  'Se a gente fosse par de meia, eu nunca ia querer me perder na lavanderia.',
];

export const FRASES_VIDENTE = [
  'As cartas dizem: sim. E eu nem precisei embaralhar direito.',
  'Vejo um futuro próximo... e nele você está pagando um lanche pra alguém.',
  'Os espíritos sussurram: talvez. Eles também estão em dúvida.',
  'Resposta das trevas: não. Nem insiste.',
  'Minha bola de cristal embaçou de vergonha com essa pergunta.',
  'Sim, mas só se você parar de procrastinar. Ou seja: complicado.',
  'O destino diz que sim, mas cobra caro depois.',
  'Vejo sorte no amor e azar no Wi-Fi.',
  'As estrelas alinharam... pra dizer que não.',
  'Perguntei pro além e ele respondeu: com certeza.',
  'Isso aí só o tempo responde. E ele tá de folga hoje.',
  'Vejo uma reviravolta vindo. Segura firme.',
];

export const EU_NUNCA = [
  'Eu nunca dormi no meio de uma conversa.',
  'Eu nunca mandei mensagem pra pessoa errada.',
  'Eu nunca fingi que estava ocupado pra não responder.',
  'Eu nunca comi um lanche inteiro escondido.',
  'Eu nunca caí em público e fingi que nada aconteceu.',
  'Eu nunca esqueci o aniversário de um amigo.',
  'Eu nunca falei sozinho achando que estava sozinho de verdade.',
  'Eu nunca assisti a mesma série três vezes.',
  'Eu nunca ri na hora errada.',
  'Eu nunca deixei o celular cair na minha cara deitado.',
  'Eu nunca inventei uma desculpa pra faltar a um compromisso.',
  'Eu nunca dancei sozinho no quarto.',
  'Eu nunca li a mensagem e esqueci de responder por dias.',
  'Eu nunca falei "só mais um episódio" e virei a noite.',
];

// Palavras da forca: sem acento, minúsculas.
export const PALAVRAS_FORCA = [
  'banana', 'computador', 'elefante', 'guitarra', 'janela', 'montanha',
  'oceano', 'pirata', 'queijo', 'relampago', 'sorvete', 'tigre',
  'universo', 'vampiro', 'xadrez', 'zebra', 'abacaxi', 'bicicleta',
  'cachorro', 'dinossauro', 'espelho', 'fogao', 'girassol', 'helicoptero',
  'ilha', 'jacare', 'lagarto', 'morango', 'navio', 'ovelha',
  'pinguim', 'quadro', 'raposa', 'sombra', 'tartaruga', 'urso',
  'violao', 'abobora', 'borboleta', 'castelo', 'dragao', 'escola',
  'floresta', 'gato', 'hospital', 'igreja', 'livro', 'mochila',
];

// Palavras do anagrama: sem acento, minúsculas.
export const PALAVRAS_ANAGRAMA = [
  'amor', 'casa', 'livro', 'mesa', 'porta', 'vento', 'praia', 'noite',
  'festa', 'musica', 'tempo', 'terra', 'fogo', 'agua', 'lua', 'sol',
  'estrela', 'cidade', 'campo', 'rio', 'mar', 'ceu', 'flor', 'arvore',
  'pedra', 'ouro', 'prata', 'cobre', 'ferro', 'vidro', 'papel', 'tinta',
  'chave', 'ponte', 'torre', 'reino',
];

// Quiz: resposta é o índice (0–3) da opção certa em opcoes.
export const PERGUNTAS_QUIZ = [
  { pergunta: 'Qual é a capital do Brasil?', opcoes: ['São Paulo', 'Brasília', 'Rio de Janeiro', 'Salvador'], resposta: 1 },
  { pergunta: 'Qual planeta é conhecido como planeta vermelho?', opcoes: ['Vênus', 'Júpiter', 'Marte', 'Saturno'], resposta: 2 },
  { pergunta: 'Quanto é 7 × 8?', opcoes: ['54', '56', '63', '48'], resposta: 1 },
  { pergunta: 'Qual é a fórmula química da água?', opcoes: ['CO2', 'O2', 'H2O', 'NaCl'], resposta: 2 },
  { pergunta: 'Qual é o maior oceano da Terra?', opcoes: ['Atlântico', 'Índico', 'Ártico', 'Pacífico'], resposta: 3 },
  { pergunta: 'Quem escreveu "Dom Casmurro"?', opcoes: ['Machado de Assis', 'José de Alencar', 'Clarice Lispector', 'Jorge Amado'], resposta: 0 },
  { pergunta: 'Quantos lados tem um hexágono?', opcoes: ['5', '6', '7', '8'], resposta: 1 },
  { pergunta: 'Qual é a moeda do Japão?', opcoes: ['Won', 'Yuan', 'Iene', 'Ringgit'], resposta: 2 },
  { pergunta: 'Qual é o maior animal terrestre?', opcoes: ['Girafa', 'Hipopótamo', 'Rinoceronte', 'Elefante africano'], resposta: 3 },
  { pergunta: 'A velocidade da luz é de aproximadamente...', opcoes: ['300 mil km/s', '150 mil km/s', '30 mil km/s', '1 milhão de km/s'], resposta: 0 },
  { pergunta: 'Quem foi o primeiro presidente do Brasil?', opcoes: ['Getúlio Vargas', 'Deodoro da Fonseca', 'Floriano Peixoto', 'Prudente de Morais'], resposta: 1 },
  { pergunta: 'Em qual continente fica o Egito?', opcoes: ['Ásia', 'Europa', 'África', 'Oceania'], resposta: 2 },
  { pergunta: 'Qual gás as plantas absorvem da atmosfera?', opcoes: ['Oxigênio', 'Nitrogênio', 'Hidrogênio', 'Dióxido de carbono'], resposta: 3 },
  { pergunta: 'Quantos minutos há em 2 horas e meia?', opcoes: ['150', '120', '140', '180'], resposta: 0 },
  { pergunta: 'Qual é a língua oficial de Moçambique?', opcoes: ['Espanhol', 'Português', 'Francês', 'Inglês'], resposta: 1 },
  { pergunta: 'Qual é o símbolo químico do ouro?', opcoes: ['Ag', 'Fe', 'Au', 'Pb'], resposta: 2 },
  { pergunta: 'Qual é o maior rio da América do Sul?', opcoes: ['Paraná', 'São Francisco', 'Orinoco', 'Amazonas'], resposta: 3 },
  { pergunta: 'Quantos jogadores de cada time entram em campo no futebol?', opcoes: ['11', '10', '9', '12'], resposta: 0 },
  { pergunta: 'Misturando azul com amarelo, que cor surge?', opcoes: ['Roxo', 'Verde', 'Laranja', 'Marrom'], resposta: 1 },
  { pergunta: 'Qual é o osso mais longo do corpo humano?', opcoes: ['Tíbia', 'Úmero', 'Fêmur', 'Rádio'], resposta: 2 },
  { pergunta: 'Qual é a capital da França?', opcoes: ['Londres', 'Madri', 'Roma', 'Paris'], resposta: 3 },
  { pergunta: 'Quantas cores tem o arco-íris, na divisão tradicional?', opcoes: ['7', '6', '8', '5'], resposta: 0 },
  { pergunta: 'Qual metal é líquido à temperatura ambiente?', opcoes: ['Chumbo', 'Mercúrio', 'Estanho', 'Zinco'], resposta: 1 },
  { pergunta: 'Em que ano os portugueses chegaram ao Brasil?', opcoes: ['1492', '1500', '1520', '1530'], resposta: 1 },
];

// ---------------------------------------------------------------------------
// Funções puras.
// ---------------------------------------------------------------------------

/** Frase do ship conforme a porcentagem (0–100). */
export function fraseShip(pct) {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  if (p >= 90) return '🔴⚫ Casal perfeito. Até eu, que vigio tudo, aprovo.';
  if (p >= 70) return '🔥 Química forte. Isso aí tem futuro.';
  if (p >= 50) return '👀 Tem potencial... mas tô de olho.';
  if (p >= 30) return '🤨 Fraquinho. Vai precisar de milagre.';
  if (p >= 10) return '💀 Quase nada. Melhor nem forçar.';
  return '⚫ Zero química. Nem as trevas salvam esse ship.';
}

/**
 * Embaralha os caracteres de um texto (Fisher–Yates).
 * `aleatorio` é injetável (padrão Math.random) para teste determinístico.
 * Tenta não devolver o texto idêntico quando há letras diferentes.
 */
export function embaralhar(texto, aleatorio = Math.random) {
  const original = String(texto ?? '');
  const letras = [...original];
  if (letras.length < 2) return original;
  const sortear = typeof aleatorio === 'function' ? aleatorio : Math.random;
  let resultado = original;
  for (let tentativa = 0; tentativa < 10 && resultado === original; tentativa++) {
    const copia = [...letras];
    for (let i = copia.length - 1; i > 0; i--) {
      const r = Number(sortear());
      const j = Math.floor((Number.isFinite(r) ? Math.abs(r) % 1 : 0) * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    resultado = copia.join('');
  }
  if (resultado === original && new Set(letras).size > 1) {
    // Aleatório teimoso: gira até mudar (ex.: "ab" -> "ba").
    for (let k = 1; k < letras.length; k++) {
      const girado = letras.slice(k).concat(letras.slice(0, k)).join('');
      if (girado !== original) return girado;
    }
  }
  return resultado;
}

const LINHAS_VELHA = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // linhas
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // colunas
  [0, 4, 8], [2, 4, 6], // diagonais
];

/** Vencedor do jogo da velha: 'X', 'O' ou null (sem vencedor/empate). */
export function vencedorVelha(casas) {
  if (!Array.isArray(casas) || casas.length !== 9) return null;
  for (const [a, b, c] of LINHAS_VELHA) {
    if (casas[a] && casas[a] === casas[b] && casas[a] === casas[c]) return casas[a];
  }
  return null;
}

/**
 * Melhor jogada do Haru ('O') por minimax: ele não perde.
 * Retorna o índice (0–8) da casa, ou null se o jogo já acabou/sem casa livre.
 * Prefere vencer rápido e, se for perder, adiar a derrota.
 */
export function melhorJogadaVelha(casas) {
  if (!Array.isArray(casas) || casas.length !== 9) return null;
  if (vencedorVelha(casas)) return null;
  const tabuleiro = casas.map((c) => (c === 'X' || c === 'O' ? c : null));
  if (!tabuleiro.includes(null)) return null;

  function minimax(vezDoHaru, profundidade) {
    const vencedor = vencedorVelha(tabuleiro);
    if (vencedor === 'O') return 10 - profundidade;
    if (vencedor === 'X') return profundidade - 10;
    if (!tabuleiro.includes(null)) return 0;
    let melhor = vezDoHaru ? -Infinity : Infinity;
    for (let i = 0; i < 9; i++) {
      if (tabuleiro[i]) continue;
      tabuleiro[i] = vezDoHaru ? 'O' : 'X';
      const pontos = minimax(!vezDoHaru, profundidade + 1);
      tabuleiro[i] = null;
      melhor = vezDoHaru ? Math.max(melhor, pontos) : Math.min(melhor, pontos);
    }
    return melhor;
  }

  let melhorIndice = null;
  let melhorPontos = -Infinity;
  for (let i = 0; i < 9; i++) {
    if (tabuleiro[i]) continue;
    tabuleiro[i] = 'O';
    const pontos = minimax(false, 0);
    tabuleiro[i] = null;
    if (pontos > melhorPontos) {
      melhorPontos = pontos;
      melhorIndice = i;
    }
  }
  return melhorIndice;
}

/**
 * Máscara da forca: letras já chutadas aparecem, o resto vira "_",
 * separados por espaço. Ex.: mascaraForca('casa', ['c', 'a']) -> "c a _ a".
 * Aceita letrasChutadas como array, string ou Set; ignora caixa e acento.
 */
export function mascaraForca(palavra, letrasChutadas) {
  const normalizar = (s) =>
    String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const chutadas = new Set(
    [...(letrasChutadas ?? [])].map((letra) => normalizar(letra)).filter(Boolean),
  );
  return [...String(palavra ?? '')]
    .map((letra) => (letra === ' ' ? ' ' : chutadas.has(normalizar(letra)) ? letra : '_'))
    .join(' ');
}
