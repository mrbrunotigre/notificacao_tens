# Monitor de tênis de corrida

De hora em hora, procura promoções de tênis de corrida Olympikus, Fila, Adidas, Mizuno e Nike e avisa no Telegram.

- **Histórico:** `dados/historico.xlsx` recebe uma linha quando um tênis de até R$ 300,00 aparece, muda de preço ou volta depois de 3 dias fora.
- **Marketplaces:** Amazon e Dafiti direto; Magalu e outras lojas pelo Buscapé.
- **Pelando (ofertas do Mercado Livre):** desativado em `fontesDesativadas`, porque bloqueia os servidores do GitHub. Funciona em um PC comum.
- **Lojas:** Olympikus, Mizuno, Artwalk, Authentic Feet e Clóvis Calçados.
- **Ajustes:** preço máximo, modelos e lojas ficam em `config.json`.
- **Secrets necessários:** `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID`, em Settings → Secrets and variables → Actions.

Para testar sem enviar mensagens (PowerShell): `$env:SIMULAR=1; npm start`
