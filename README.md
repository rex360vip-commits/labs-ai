# LABS AI

Estúdio mobile-first para criar roteiros, cenas/storyboards, prompts de imagem, legendas e hashtags para vídeos curtos.

## Aplicação web e IA

- `index.html`: interface principal.
- `app.js`: interação, geração/revisão pela API e registro do service worker.
- `api/generate.js` e `api/review.js`: funções serverless usadas na Vercel.
- `style.css`: visual responsivo.
- `manifest.webmanifest`: identidade e configuração de instalação.
- `service-worker.js`: cache dos arquivos estáticos do aplicativo.

A geração e a revisão dependem da configuração de ambiente da API na Vercel e de conexão com a internet. As chamadas `/api/*` não são armazenadas em cache.

## Instalar no Android

1. Abra o endereço de produção do LABS AI no Google Chrome usando HTTPS.
2. Aguarde o carregamento e use **Instalar app** quando o botão aparecer; também é possível abrir o menu do Chrome e escolher **Instalar aplicativo** ou **Adicionar à tela inicial**.
3. Depois da instalação, abra pelo ícone LABS AI.

O convite de instalação depende dos critérios do navegador e da disponibilidade do recurso no dispositivo. A primeira instalação precisa de internet; a geração e a revisão continuam precisando de internet.

## APK e Google Play

Esta configuração prepara a versão PWA instalável. Ela ainda não é um APK assinado nem uma publicação na Play Store. Para distribuir um APK/AAB, será necessário empacotar a PWA (por exemplo, como Trusted Web Activity), gerar/guardar uma chave de assinatura e testar o pacote em Android. A publicação na Play Store exige também uma conta de desenvolvedor e aprovação do Google.

## Desenvolvimento

O frontend é servido como site estático pela Vercel e as rotas `/api/*` são funções serverless. Não publique chaves de API no frontend ou neste repositório; mantenha-as em variáveis de ambiente privadas da Vercel.
