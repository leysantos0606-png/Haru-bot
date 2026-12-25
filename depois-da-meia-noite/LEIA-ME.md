# Depois da Meia-Noite — v2.2.0

Aplicativo premium dark romance para casais adultos (18+) à distância.
**Roleta personalizável, jogos a dois, chat e chamada**.

## Android (APK)
1. Baixe `Depois-da-Meia-Noite-2.2.0.apk` e instale por cima da versão anterior.
2. Funciona em celular 32-bit (armeabi-v7a, ex. Redmi A3) e 64-bit: não tem código nativo.
3. Uma pessoa toca em **Criar sala** e usa **compartilhar convite** ou **copiar código**.
4. A outra abre o aplicativo, toca em **Entrar na sala** e digita o código recebido.

## iPhone (igual ao Android, do jeito do iPhone — PWA)
iPhone não instala APK. A versão iPhone é o mesmo aplicativo v2.2.0
(roleta personalizável, jogos a dois, chat com fotos/áudios e chamada HD), instalável na
Tela de Início pelo Safari:
1. Publique o conteúdo deste zip num host HTTPS gratuito (Netlify Drop:
   app.netlify.com/drop e arraste a pasta descompactada; ou GitHub Pages;
   ou Vercel/Cloudflare Pages).
2. No iPhone, abra o link no **Safari** → **Compartilhar** →
   **Adicionar à Tela de Início** → **Adicionar**.
3. Abra pelo ícone **Meia-Noite** na Tela de Início (tela cheia, sem barra
   do Safari). Um cria a sala e compartilha o código; o outro entra com ele.
4. Na primeira chamada/foto, o iPhone pede permissão de microfone, câmera
   e fotos: toque em **Permitir**. Se negar sem querer: Ajustes → Safari →
   Câmera/Microfone → Permitir, e reabra o app.
5. Android (APK) e iPhone (Tela de Início) entram na mesma sala pelo código,
   os dois na v2.2.0.

## Como usa
- Sala privada só para 2 pessoas. Sair do app por minutos não derruba a sala:
  no Android uma notificação discreta mantém a sala ativa; ao voltar, reconecta
  sozinho e retoma roleta e chat guardados. Use "sair" pra encerrar de vez.
- **Roleta:** vocês criam, editam, apagam e marcam quais textos vão nas fatias.
  Não existe conteúdo pronto: só dark romance, escrito por vocês.
  Qualquer um pode girar; os dois veem a mesma roleta girando e o mesmo resultado.
  As fatias ficam salvas na sala e sincronizadas.
- **Jogos:** **pedra-papel-tesoura** (escolha escondida até os dois jogarem)
  e **jogo da velha**, sincronizados entre os dois, com placar salvo na sala.
- **Chat:** mensagens, **fotos da galeria ou da câmera** (com preview, legenda
  opcional e compressão automática) e **áudios de voz** (toque em 🎙 Áudio,
  grave até 2 minutos, ouça antes e envie), com confirmação de entrega e
  reenvio automático ao reconectar. Toque numa foto pra ver em tela cheia.
- **Chamada:** voz ou câmera em HD adaptativo (bitrate/resolução conforme a
  rede, cancelamento de eco e ruído), direto entre os dois, sem gravação.
  Se a conexão cair, quem ligou re-liga sozinho e o par atende direto.
- Tudo sincroniza via PeerJS/WebRTC. Sem Firebase e sem servidor próprio.
- Os dois precisam estar na v2.2.0 para entrar na mesma sala.

## Limites honestos
- A conexão usa a nuvem pública do PeerJS e TURN público. Em rede muito restrita
  ainda pode falhar; o app mostra o estado e tenta reconectar sozinho.
- No iPhone o sistema suspende o app em segundo plano: a sala fica guardada e
  reconecta ao voltar, mas a chamada pode cair enquanto estiver fora.
- Testado com dois clientes simulados. Falta o teste real nos dois celulares,
  Wi-Fi × dados móveis.
