import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { consultarTodas } from './lojas.mjs';
import { consultarMarketplaces } from './marketplaces.mjs';
import { atualizarEstado } from './estado.mjs';
import { acrescentar } from './planilha.mjs';
import { montarMensagens, enviar } from './telegram.mjs';

const PASTA = process.env.PASTA_DADOS || 'dados';
const ESTADO = `${PASTA}/estado.json`;
const config = JSON.parse(await readFile('config.json', 'utf8'));
const anterior = await readFile(ESTADO, 'utf8').then(JSON.parse, (e) => {
  if (e.code === 'ENOENT') return {};
  throw e;
});

const resultados = (await Promise.all([consultarTodas(config), consultarMarketplaces(config)])).flat();
const erros = resultados.flatMap((r) => r.erros);
for (const r of resultados) console.log(`${r.site}: ${r.itens.length} tênis, ${r.erros.length} falha(s)`);
erros.forEach((e) => console.warn('Falha:', e));

const fuso = { timeZone: 'America/Sao_Paulo' };
const agora = new Date();
const data = agora.toLocaleDateString('pt-BR', fuso);
const horario = agora.toLocaleTimeString('pt-BR', { ...fuso, hour: '2-digit', minute: '2-digit' });

const { estado, paraPlanilha } = atualizarEstado(anterior, resultados, config);
const salvar = () => writeFile(ESTADO, JSON.stringify(estado, null, 1) + '\n');
await mkdir(PASTA, { recursive: true });
if (paraPlanilha.length) await acrescentar(`${PASTA}/historico.xlsx`, paraPlanilha, data, horario);
await salvar();
console.log(`Novas linhas na planilha: ${paraPlanilha.length}`);

const mensagens = montarMensagens(estado, erros, config, `${data} ${horario}`);
if (process.env.SIMULAR) {
  console.log(mensagens.map((m) => (m.foto ? `[foto ${m.foto}]\n` : '') + m.texto).join('\n-----\n'));
} else {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat } = process.env;
  if (!token || !chat) throw new Error('Configure os secrets TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID.');
  await enviar(mensagens, token, chat);
}
for (const i of Object.values(estado)) if (!i.ausenteDesde) i.avisado = true;
await salvar();
if (resultados.every((r) => r.erros.length && !r.itens.length)) throw new Error('Nenhuma loja respondeu.');
