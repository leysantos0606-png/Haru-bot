# Depois da Meia-Noite — v2.3.3

Aplicativo premium dark romance para casais adultos (18+) à distância.
**Roleta personalizável, jogos, chat e chamada em grupo — sala pra 2 pessoas ou 4 pessoas (2 casais)**.

## Android (APK)
1. Baixe `Depois-da-Meia-Noite-2.3.3.apk` e instale por cima da versão anterior.
2. Funciona em celular 32-bit (armeabi-v7a, ex. Redmi A3) e 64-bit: não tem código nativo.
3. Uma pessoa escolhe **2 pessoas** ou **4 pessoas (2 casais)**, toca em **Criar sala** e compartilha o convite/código.
4. As outras abrem o aplicativo, tocam em **Entrar na sala** e digitam o código. Cada uma pega um lugar livre da sala.

## iPhone (igual ao Android, do jeito do iPhone — PWA)
iPhone não instala APK. A versão iPhone é o mesmo aplicativo v2.3.3
(roleta, jogos, chat com fotos/áudios e chamada em grupo com efeitos de câmera), instalável na
Tela de Início pelo Safari:
1. Abra o link pronto no Safari do iPhone:
   https://rawcdn.githack.com/leysantos0606-png/Haru-bot/depois-da-meia-noite-app/depois-da-meia-noite/index.html
2. No iPhone, abra o link no **Safari** → **Compartilhar** →
   **Adicionar à Tela de Início** → **Adicionar**.
3. Abra pelo ícone **Meia-Noite** na Tela de Início (tela cheia, sem barra
   do Safari). Um cria a sala (2 ou 4 pessoas) e compartilha o código; os outros entram com ele.
4. Na primeira chamada/foto, o iPhone pede permissão de microfone, câmera
   e fotos: toque em **Permitir**. Se negar sem querer: Ajustes → Safari →
   Câmera/Microfone → Permitir, e reabra o app.
5. Android (APK) e iPhone (Tela de Início) entram na mesma sala pelo código,
   todos na v2.3.3.

## Como usa
- Sala privada para **2 pessoas ou 4 pessoas (2 casais)**, escolhida ao criar. Quem entra pega um lugar livre; sala cheia avisa. Sair do app por minutos não derruba a sala:
  no Android uma notificação discreta mantém a sala ativa; ao voltar, reconecta
  sozinho e retoma roleta e chat guardados. Use "sair" pra encerrar de vez.
- **Roleta:** vocês criam, editam, apagam e marcam quais textos vão nas fatias.
  Não existe conteúdo pronto: só dark romance, escrito por vocês.
  Qualquer pessoa pode girar; todo mundo vê a mesma roleta girando e o mesmo resultado.
  As fatias ficam salvas na sala e sincronizadas.
- **Jogos:** **pedra-papel-tesoura** com todo mundo da sala (escolha escondida até todos jogarem),
  **jogo da velha** (a 4, casal contra casal), **memória** (8 pares, turno de cada um, placar),
  **cara ou coroa** (a mesma moeda girando pra todo mundo, mesmo resultado) e
  **bombas** (cada lado esconde 3 bombas no próprio tabuleiro e clica nas casas do outro;
  quem clicar nas 3 bombas perde). Sincronizados, com placar salvo na sala.
- **Chat:** mensagens, **fotos da galeria ou da câmera** (com preview, legenda
  opcional e compressão automática) e **áudios de voz** (toque em 🎙 Áudio,
  grave até 2 minutos, ouça antes e envie), com confirmação de entrega e
  reenvio automático ao reconectar. Toque numa foto pra ver em tela cheia.
- **Chamada em grupo:** voz ou câmera com todo mundo da sala (2 ou 4),
  grade de vídeos, HD adaptativo, direto entre vocês, sem gravação.
  **Efeitos de câmera:** Normal, Suave, Rosa, Neon roxo, Preto e branco,
  Vintage, Corações e Brilho — o efeito vai no vídeo que os outros veem.
- Tudo sincroniza via PeerJS/WebRTC. Sem Firebase e sem servidor próprio.
- Todos precisam estar na v2.3.3 para entrar na mesma sala.

## Limites honestos
- A conexão usa a nuvem pública do PeerJS e TURN público. Em rede muito restrita
  ainda pode falhar; o app mostra o estado e tenta reconectar sozinho.
- No iPhone o sistema suspende o app em segundo plano: a sala fica guardada e
  reconecta ao voltar, mas a chamada pode cair enquanto estiver fora.
- Testado com clientes simulados (2 e 4 pessoas). Falta o teste real
  nos celulares, Wi-Fi × dados móveis, principalmente chamada com 4.
