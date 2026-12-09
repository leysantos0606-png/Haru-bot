<div align="center">

<img src="IMG-20261209-WA0652.jpg" width="420" alt="Haru-Bot">

# 🔴 Haru-Bot ⚫

### O irmão vigilante da Sants

**Vigilância de grupo · personalidade própria · voz · proteções · jogos · figurinhas**

</div>

---

## 👁️ Destaques

- 👁️ **Vigilância de grupo** — registra acontecimentos e resume o que rolou pelo nome do grupo
- 🚨 **Insulto e racismo** — ocorrência com número da pessoa e motivo
- 🥊 **Separação de briga** — avisa primeiro e só intervém depois, diferenciando briga de brincadeira
- 🛡️ **Proteções de grupo** — anti-link, anti-spam, anti-palavrão, anti-roubo e muito mais
- 🔴 **Personalidade própria** — mistura do Andarilho com o Xiao: sarcasmo afiado e provocador com dever silencioso de guardião; respeitoso com o dono e a subdona
- 🎙️ **Voz** — transcreve áudio e responde em áudio
- 👻 **Irmão da Sants** — conversa, trabalha e joga com ela somente com permissão do dono ou da subdona
- 🎮 **Jogos contra o Haru** — velha, jokenpô, forca e adivinhar número
- 🎨 **Figurinhas e brincadeiras** — medidores, ações, rankings e certidão de casamento virtual
- 👑 **Dono e subdona** — reconhecidos pelo número
- 🏠 **Aluguel manual por dias** para grupos

Prefixo padrão: `.`

> O Haru tem cerca de metade dos comandos da Sants, focado nos comandos importantes. Sem RPG, sem Gold e sem downloads.

## 🔑 Ativação

O Haru só funciona em instalação nova com a **Key de ativação** no arquivo `.env`:

```env
HARU_KEY=sua-key
```

## 📲 Contato

WhatsApp: **+55 31 91014-1168**

---

## Rodar no Termux (Android)

Por enquanto o Haru fica no Termux, sem host. Requisitos: **Node.js 20 ou mais novo** e **ffmpeg** (usado em figurinhas, áudio e na certidão de casamento). O `sharp` é opcional e **não** precisa instalar no celular — a instalação leve abaixo pula ele.

1. Instale as dependências do Termux:

```sh
pkg update
pkg install nodejs ffmpeg unzip nano
node -v
ffmpeg -version
```

2. Libere o armazenamento e extraia o zip (exemplo com o arquivo em Downloads):

```sh
termux-setup-storage
mkdir -p ~/haru-bot
unzip ~/storage/downloads/haru-bot.zip -d ~/haru-bot
cd ~/haru-bot
```

3. Coloque a Key de ativação no `.env`, instale só as dependências leves do bot e inicie:

```sh
cp -n .env.example .env
nano .env
npm install --omit=optional
npm start
```

No `.env`, preencha `HARU_KEY=` com a Key recebida do dono. Instalação nova sem a Key não liga; quem já tem `config.json` com dono configurado não é afetado.

O `npm start` mostra o **QR Code** no Termux. No WhatsApp do número do Haru, abra **Aparelhos conectados → Conectar um aparelho** e escaneie. Deixe o Termux aberto enquanto ele estiver rodando; se quiser, rode `termux-wake-lock` antes do `npm start` para o Android não dormir o processo.

Alternativa sem QR, com código de pareamento:

```sh
node index.js --codigo 55DDDNUMERO
```

Primeira vez: no privado com ele, o dono manda `.setdono`. Depois `.addsubdona <número>`, `.setsants <número>` e, quando quiser, `.conversarirma on`.

IA/áudio são opcionais: sem chave, os comandos básicos funcionam. Para configurar, copie o exemplo e edite só no celular:

```sh
cp -n .env.example .env
nano .env
```

### Atualizar sem perder a sessão

Extraia o zip novo por cima da mesma pasta. O zip **não** traz `auth/`, `config.json` nem `.env`, então eles continuam no celular:

```sh
cd ~/haru-bot
unzip -o ~/storage/downloads/haru-bot.zip -d ~/haru-bot
npm install --omit=optional
npm start
```

Não apague `auth/` para atualizar. Só apague se for parear outro número do zero.

---

<div align="center">

🔴 *Haru-Bot — quem vigia não dorme* 👁️

</div>
