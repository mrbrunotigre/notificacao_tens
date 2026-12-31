// Consulta os catálogos públicos das lojas (plataforma VTEX).
const POR_PAGINA = 50;
const MAX_PAGINAS = 20;
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

async function buscarPagina(host, termo, de, filtro) {
  const url = `https://${host}/api/catalog_system/pub/products/search/${encodeURIComponent(termo)}`
    + `?_from=${de}&_to=${de + POR_PAGINA - 1}${filtro ? `&fq=${encodeURIComponent(filtro)}` : ''}`;
  for (let tentativa = 1; ; tentativa++) {
    try {
      const r = await fetch(url, {
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; price-monitor/1.0)', accept: 'application/json' },
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const total = Number((r.headers.get('resources') || '').split('/')[1]) || 0;
      return { total, produtos: await r.json() };
    } catch (e) {
      if (tentativa >= 2) throw new Error(`${host} "${termo}": ${e.message}`);
      await pausa(2000);
    }
  }
}

async function buscar(host, termo, filtro) {
  const todos = [];
  for (let p = 0; p < MAX_PAGINAS; p++) {
    const { total, produtos } = await buscarPagina(host, termo, p * POR_PAGINA, filtro);
    todos.push(...produtos);
    if (!produtos.length || (p + 1) * POR_PAGINA >= total) break;
    await pausa(300);
  }
  return todos;
}

export function melhorOferta(produto) {
  return (produto.items || [])
    .flatMap((i) => (i.sellers || []).map((s) => s.commertialOffer))
    .filter((o) => o && o.AvailableQuantity > 0 && o.Price > 0)
    .sort((a, b) => a.Price - b.Price)[0] || null;
}

export function ehTenisDeCorrida(produto, modelos, excluir) {
  const nome = produto.productName || '';
  const categorias = (produto.categories || []).join(' ');
  if (!/t[êe]nis/i.test(nome)) return false;
  if (new RegExp(excluir, 'i').test(nome) || /infantil/i.test(`${categorias} ${produto.brand}`)) return false;
  return /corrida|running/i.test(`${nome} ${categorias}`)
    || modelos.some((m) => new RegExp(`\\b${m}\\b`, 'i').test(nome));
}

// Só aceita o que a loja indica como masculino ou unissex. O nome e o link valem mais
// que a categoria; sem nenhuma indicação de gênero, o produto fica de fora.
export function ehMasculino(nomeELink, ficha = '') {
  for (const t of [nomeELink, ficha]) {
    if (/masculin|unisex|unissex|\bmasc\b|\bhome(m|ns)\b/i.test(t)) return true;
    if (/feminin|\bfem\b|mulher/i.test(t)) return false;
  }
  return false;
}

export function converter(produto, loja, marca) {
  const oferta = melhorOferta(produto);
  if (!oferta) return null;
  const original = Math.max(oferta.ListPrice || 0, oferta.Price);
  return {
    chave: `${loja.site}|${produto.productId}`,
    site: loja.site,
    marca,
    produto: produto.productName.trim(),
    preco: oferta.Price,
    precoOriginal: original,
    desconto: Math.round((1 - oferta.Price / original) * 100),
    link: `https://${loja.host}/${produto.linkText}/p`,
    foto: produto.items[0]?.images?.[0]?.imageUrl,
  };
}

async function consultarLoja(loja, config) {
  const consultas = loja.marca
    ? [{ marca: loja.marca, termo: 'tenis corrida', filtro: `P:[0 TO ${config.precoMaximo}]` }]
    : Object.entries(config.marcas).flatMap(([marca, modelos]) =>
      modelos.map((m) => ({ marca, termo: `${marca} ${m}`.toLowerCase() })));
  const achados = new Map();
  const erros = [];
  const consultar = async ({ marca, termo, filtro }) => {
    try {
      for (const p of await buscar(loja.host, termo, filtro)) {
        if (!(p.brand || '').toLowerCase().includes(marca.toLowerCase())) continue;
        if (!ehTenisDeCorrida(p, config.marcas[marca], config.excluirNome)) continue;
        const ficha = [p.categories, p['Gênero'], p['Gêneros']].flat().join(' ');
        if (!ehMasculino(`${p.productName} ${p.linkText}`, ficha)) continue;
        const item = converter(p, loja, marca);
        if (item) achados.set(item.chave, item);
      }
    } catch (e) { erros.push(e.message); }
    await pausa(300);
  };
  // Duas consultas por vez em cada loja: mais rápido, sem sobrecarregar.
  await Promise.all([0, 1].map(async () => {
    while (consultas.length) await consultar(consultas.shift());
  }));
  return { site: loja.site, itens: [...achados.values()], erros };
}

// Lojas em paralelo; dentro de cada loja, no máximo duas consultas por vez.
export const consultarTodas = (config) =>
  Promise.all([...config.lojasOficiais, ...config.lojasMultimarcas].map((l) => consultarLoja(l, config)));
