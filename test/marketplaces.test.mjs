import test from 'node:test';
import assert from 'node:assert/strict';
import { lerAmazon, lerDafiti, lerBuscape, lerPelando, converterItem } from '../src/marketplaces.mjs';

const config = { marcas: { Nike: ['revolution'] }, excluirNome: 'infantil' };
test('Amazon: preço atual, preço riscado e parcela ignorada', () => {
  const [p] = lerAmazon('<div role="listitem" data-asin="B0FB9KL5JZ" data-component-type="s-search-result"><h2 class="x"><span>Nike</span></h2><h2><span>Tênis Revolution 8</span></h2><span class="a-price" data-a-size="xl"><span class="a-offscreen">R$ 1.219,90</span></span><span class="a-price a-text-price" data-a-strike="true" data-a-color="secondary"><span class="a-offscreen">R$ 1.329,99</span></span>');
  assert.equal(p.preco, 1219.9); assert.equal(p.original, 1329.99); assert.equal(p.nome, 'Tênis Revolution 8');
});
test('Dafiti: usa o preço promocional', () => {
  const [p] = lerDafiti('<div class="product-box" data-sku="A1"><a href="https://www.dafiti.com.br/T-1.html"></a><div class="product-box-brand"> <span>Nike</span><p class="product-box-title">Tênis Nike</p><span class="product-box-price-from">R$ 399,99</span><span class="product-box-price-to">R$ 299,99</span>');
  assert.deepEqual([p.id, p.marca, p.preco, p.original], ['A1', 'Nike', 299.99, 399.99]);
});
test('Buscapé: identifica a loja e ignora outras categorias', () => {
  const h = (categoryName) => ({ objectId: 'p1', name: 'Tênis', price: 200, url: '/t', categoryName, bestOffer: { merchantName: 'Magazine Luiza' } });
  const r = lerBuscape(`<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { initialReduxState: { hits: { hits: [h('Tênis'), h('TV')] } } } })}</script>`);
  assert.equal(r.length, 1); assert.equal(r[0].site, 'Magazine Luiza (via Buscapé)');
});
test('Pelando: só ofertas ativas e recentes', () => {
  const c = (inativa, idade) => `<h3 class="t"><a href="https://www.pelando.com.br/d/a" data-deal-id="1" data-inactive="${inativa}">Tênis Nike Revolution Masculino</a></h3><use href="#Clock"></use></svg></i>${idade}</div><span>| Vendido por </span><a href="/x">Mercado Livre</a><small>R$</small>1.189,50</span>`;
  const r = lerPelando(c('false', '2 dias') + c('true', '2 dias') + c('false', '8 dias') + c('false', '3 horas') + c('false', '2 meses'));
  assert.deepEqual(r.map((x) => x.valida), [true, false, false, true, false]);
  assert.equal(r[0].preco, 1189.5); assert.equal(r[0].site, 'Mercado Livre (via Pelando)');
  assert.ok(converterItem(r[0], 'Pelando', 'Nike', config)); assert.equal(converterItem(r[1], 'Pelando', 'Nike', config), null);
});
