# Canal de atualização da Haruki Store

A loja (com.haruki.store) confere `update.json` ao abrir. Se `versionCode`
for maior que o instalado, ela oferece baixar e instalar por ela mesma:
download em segundo plano, SHA-256 conferido com o manifesto, pacote e
assinatura validados antes de abrir o instalador.

O APK vai em base64 (`Haruki-Store.apk.b64`) porque o canal de publicação
só aceita arquivos de texto; a loja decodifica no aparelho.

## Publicar versão nova
1. Build da loja com versionCode maior (build.sh em haruki-store-apk).
2. Regerar `Haruki-Store.apk.b64` e `update.json` (versão, code, sha256, notes).
3. Push dos dois arquivos nesta branch (`haruki-store`), sem mexer na main do Haru.
