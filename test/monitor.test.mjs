import test from 'node:test';
import assert from 'node:assert/strict';
import { ehTenisDeCorrida, ehMasculino, converter } from '../src/lojas.mjs';
import { atualizarEstado } from '../src/estado.mjs';
import { montarMensagens, enviar } from '../src/telegram.mjs';

const cfg = { precoMaximo: 300, maximoFotosPorAviso: 10, maximoNaLista: 30, quedaMinimaParaAvisar: 2, horasParaEsquecer: 72 };
const item = (preco, o = {}) => ({ chave: 'L|1', site: 'L', marca: 'Nike', produto: 'Tênis <X>', preco, precoOriginal: 500, desconto: Math.round((1 - preco / 500) * 100), link: 'https://x/p', ...o });
const res = (itens, erros = []) => [{ site: 'L', itens, erros }];

test('reconhece tênis de corrida e descarta o resto', () => {
  const t = (productName, categories = []) => ehTenisDeCorrida({ productName, categories, brand: 'Nike' }, ['revolution'], 'infantil');
  assert.ok(t('Tênis Nike Revolution 8'));
  assert.ok(t('Tênis Y', ['/Masculino/Calçados/Corrida/']));
  assert.ok(!t('Tênis Nike Revolution Infantil'));
  assert.ok(!t('Tênis Nike Court'));
  assert.ok(!t('Regata de Corrida'));
});
test('usa o menor preço disponível em estoque', () => {
  const o = (Price, AvailableQuantity) => ({ sellers: [{ commertialOffer: { Price, ListPrice: 400, AvailableQuantity } }] });
  const p = { productId: '1', productName: 'Tênis', linkText: 'a', items: [o(100, 0), o(250, 1), o(200, 2)] };
  assert.equal(converter(p, { site: 'L', host: 'h' }, 'Nike').preco, 200);
});
test('R$ 300,00 entra na planilha e R$ 300,01 não', () => {
  assert.equal(atualizarEstado({}, res([item(300)]), cfg).paraPlanilha.length, 1);
  const caro = atualizarEstado({}, res([item(300.01)]), cfg);
  assert.equal(caro.paraPlanilha.length, 0);
  assert.deepEqual(caro.estado, {});
});
test('não repete preço igual, mas registra mudança', () => {
  const antes = { 'L|1': { ...item(200), avisado: true } };
  assert.equal(atualizarEstado(antes, res([item(200)]), cfg).paraPlanilha.length, 0);
  const caiu = atualizarEstado(antes, res([item(150)]), cfg);
  assert.equal(caiu.paraPlanilha.length, 1);
  assert.equal(caiu.estado['L|1'].avisado, false);
  assert.equal(atualizarEstado(antes, res([item(250)]), cfg).estado['L|1'].avisado, true);
});
test('some e volta com o mesmo preço: não repete; depois de 72 h, repete', () => {
  const antes = { 'L|1': { ...item(200), avisado: true } };
  const h = 3600e3;
  const sumiu = atualizarEstado(antes, res([]), cfg, h).estado;
  const voltou = atualizarEstado(sumiu, res([item(200)]), cfg, 5 * h);
  assert.equal(voltou.paraPlanilha.length, 0);
  assert.equal(voltou.estado['L|1'].avisado, true);
  assert.equal(voltou.estado['L|1'].ausenteDesde, undefined);
  assert.ok(!atualizarEstado(sumiu, res([]), cfg, 74 * h).estado['L|1']);
  assert.ok(atualizarEstado(sumiu, res([], ['erro']), cfg, 74 * h).estado['L|1']);
  assert.equal(atualizarEstado(antes, res([item(199.5)]), cfg).estado['L|1'].avisado, true);
});
test('mensagens: escapam HTML, limitam fotos e respeitam o tamanho', () => {
  const e = Object.fromEntries(Array.from({ length: 200 }, (_, n) => [n, { ...item(200, { produto: `Tênis <X> ${n}`, foto: 'https://x/f.jpg' }), avisado: false }]));
  const m = montarMensagens(e, [], cfg, 'agora');
  assert.equal(m.filter((x) => x.foto).length, 10);
  assert.ok(m.every((x) => x.texto.length <= (x.foto ? 1024 : 4096)));
  const tudo = m.map((x) => x.texto).join('');
  assert.ok(tudo.includes('Tênis &lt;X&gt; 0') && tudo.includes('e mais 160'));
});
test('agrupa cores do mesmo tênis', () => {
  const m = montarMensagens({ a: item(200), b: item(200) }, [], cfg, 'agora').map((x) => x.texto).join('');
  assert.equal(m.split('<a ').length, 2);
  assert.ok(m.includes('2 opções'));
});
test('foto recusada vira mensagem de texto', async (t) => {
  const metodos = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    metodos.push(url.split('/').at(-1));
    const ok = !url.endsWith('sendPhoto');
    return { ok, status: ok ? 200 : 400, json: async () => ({ description: 'x' }) };
  });
  await enviar([{ foto: 'https://x/f.jpg', texto: 'oi' }], 'T', '1');
  assert.deepEqual(metodos, ['sendPhoto', 'sendMessage']);
});
test('só masculino e unissex', () => {
  assert.ok(ehMasculino('Tênis X Masculino'));
  assert.ok(ehMasculino('Tênis X tenis-x-unissex-preto'));
  assert.ok(ehMasculino('Tênis X', '/Masculino/Calçados/'));
  assert.ok(!ehMasculino('Tênis X tenis-x-feminino-rosa', '/Masculino/Calçados/'));
  assert.ok(!ehMasculino('Tênis X', '/Feminino/Calçados/'));
  assert.ok(!ehMasculino('Tênis X'));
});
