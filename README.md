# Monitor de tênis de corrida

Quando executado manualmente (Actions → Monitor de tênis → Run workflow), procura promoções de até R$ 300,00 em tênis de corrida masculinos (inclui unissex) Olympikus, Fila, Adidas, Mizuno e Nike e avisa no Telegram.

- **Avisos:** as 10 novidades mais baratas chegam com foto; as demais, em lista (ajuste em `config.json`).
- **Histórico:** `dados/historico.xlsx` recebe uma linha quando um tênis de até R$ 300,00 aparece, muda de preço ou volta depois de 3 dias fora.
- **Marketplaces:** Amazon e Dafiti direto; Magalu e outras lojas pelo Buscapé.
- **Pelando (ofertas do Mercado Livre):** desativado em `fontesDesativadas`, porque bloqueia os servidores do GitHub. Funciona em um PC comum.
- **Lojas:** Olympikus, Mizuno, Artwalk, Authentic Feet e Clóvis Calçados.
- **Ajustes:** preço máximo, modelos e lojas ficam em `config.json`.
- **Secrets necessários:** `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID`, em Settings → Secrets and variables → Actions.

Para testar sem enviar mensagens (PowerShell): `$env:SIMULAR=1; npm start`
