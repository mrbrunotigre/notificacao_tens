// Lê páginas públicas de marketplaces e comparadores. Se um site bloquear, a falha é
// registrada e as outras fontes continuam; não há tentativa de contornar bloqueios.
import { ehMasculino, ehTenisDeCorrida } from './lojas.mjs';

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const q = encodeURIComponent;
const numero = (s) => Number(String(s).replace(/[^\d,]/g, '').replace(',', '.')) || 0;
const texto = (s = '') => s.replace(/<[^>]+>/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

export function lerAmazon(html) {
  return html.split(/(?=<div[^>]*data-asin="[A-Z0-9]{10}"[^>]*data-component-type="s-search-result")/).filter((c) => /^<div[^>]*data-asin/.test(c)).map((c) => {
    const titulos = [...c.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => texto(m[1]));
    const preco = c.match(/<span class="a-price"[^>]*>\s*<span class="a-offscreen">([^<]+)/)?.[1];
    const original = c.match(/data-a-strike="true"[^>]*>\s*<span class="a-offscreen">([^<]+)/)?.[1];
    const id = c.match(/data-asin="([^"]+)"/)[1];
    // Às vezes o primeiro título é só a marca.
    const nome = titulos.at(-1) || '';
    return { id, nome, marca: titulos.length > 1 ? titulos[0] : '', preco: numero(preco), original: numero(original), link: `https://www.amazon.com.br/dp/${id}`, site: 'Amazon',
      foto: c.match(/<img[^>]*s-image[^>]*/)?.[0].match(/src="([^"]+)/)?.[1].replace('_UL320_', '_UL600_') };
  });
}

export function lerDafiti(html) {
  return html.split('<div class="product-box"').slice(1).map((c) => ({
    id: c.match(/data-sku="([^"]+)"/)?.[1],
    nome: texto(c.match(/product-box-title">([\s\S]*?)<\/p>/)?.[1]),
    marca: texto(c.match(/product-box-brand">\s*<span>([^<]*)/)?.[1]),
    preco: numero(c.match(/product-box-price-to">([^<]+)/)?.[1] || c.match(/product-box-price-from">([^<]+)/)?.[1]),
    original: numero(c.match(/product-box-price-from">([^<]+)/)?.[1]),
    ficha: texto(c.match(/product-box-category-name">([^<]*)/)?.[1]),
    link: c.match(/href="(https:\/\/www\.dafiti\.com\.br\/[^"]+\.html)/)?.[1],
    foto: c.match(/data-product-picture="([^"]+)/)?.[1].replace('215x312', '600x870'),
    site: 'Dafiti',
  }));
}

export function lerBuscape(html) {
  const json = html.match(/__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script/)?.[1];
  const itens = json ? JSON.parse(json).props?.initialReduxState?.hits?.hits || [] : [];
  return itens.filter((p) => p.categoryName === 'Tênis' && p.bestOffer?.merchantName).map((p) => ({
    id: p.objectId, nome: p.name, preco: p.price, original: 0, loja: p.bestOffer.merchantName,
    link: `https://www.buscape.com.br${p.url}`, foto: p.image, site: `${p.bestOffer.merchantName} (via Buscapé)`,
  }));
}

export function lerPelando(html) {
  const titulo = /<h3[^>]*><a href="(https:\/\/www\.pelando\.com\.br\/d\/[^"]+)" data-deal-id="([^"]+)" data-inactive="(\w+)">([^<]+)/;
  return html.split(/(?=<h3[^>]*><a href="https:\/\/www\.pelando\.com\.br\/d\/)/).filter((c) => c.startsWith('<h3')).map((c) => {
    const [, link, id, inativa, nome] = c.match(titulo) || [];
    const idade = texto(c.match(/#Clock"><\/use><\/svg><\/i>([^<]*)/)?.[1]);
    const dias = Number(idade.match(/(\d+)\s*dias?/)?.[1]);
    const recente = /segundo|minuto|\bmin\b|hora|agora|\d\s*h\b/i.test(idade) || dias <= 7;
    const loja = texto(c.match(/Vendido por <\/span><a[^>]*>([^<]*)/)?.[1]);
    return {
      id, link, nome: texto(nome), preco: numero(c.match(/<small>R\$<\/small>([\d.,]+)/)?.[1]), original: 0,
      site: `${loja || 'Loja não informada'} (via Pelando)`, valida: inativa === 'false' && recente,
    };
  });
}

const FONTES = [
  { nome: 'Amazon', ler: lerAmazon, urls: (m, max) => [1, 2, 3].map((p) => `https://www.amazon.com.br/s?k=${q(`tenis corrida masculino ${m}`)}&high-price=${max}&page=${p}`) },
  { nome: 'Dafiti', ler: lerDafiti, urls: (m, max) => ['masculino', 'unissex'].map((g) => `https://www.dafiti.com.br/catalog/?q=${q(`tenis corrida ${g} ${m}`.replace(/ +/g, ' '))}&price=0-${max}`) },
  { nome: 'Buscapé', ler: lerBuscape, urls: (m) => [1, 2, 3].map((p) => `https://www.buscape.com.br/tenis/${m}?page=${p}`) },
  { nome: 'Pelando', ler: lerPelando, urls: (m) => [`https://www.pelando.com.br/busca/tenis-${m}`] },
];

async function baixar(url) {
  for (let tentativa = 1; ; tentativa++) {
    try {
      const r = await fetch(url, {
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; price-monitor/1.0)', 'accept-language': 'pt-BR' },
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) {
      if (tentativa >= 2) throw e;
      await pausa(3000);
    }
  }
}

export function converterItem(bruto, fonte, marca, config) {
  const { id, nome, preco, link, site, foto } = bruto;
  if (!id || !nome || !link || !(preco > 0) || bruto.valida === false) return null;
  if (!`${bruto.marca || ''} ${nome}`.toLowerCase().includes(marca.toLowerCase())) return null;
  if (!ehTenisDeCorrida({ productName: nome }, config.marcas[marca], config.excluirNome)) return null;
  if (!ehMasculino(`${nome} ${link}`, bruto.ficha)) return null;
  const precoOriginal = Math.max(bruto.original || 0, preco);
  return { chave: `${fonte}|${id}`, site, marca, produto: nome, preco, precoOriginal, desconto: Math.round((1 - preco / precoOriginal) * 100), link, foto };
}

async function consultarFonte(fonte, config) {
  const achados = new Map(); const erros = []; let lidos = 0;
  for (const marca of Object.keys(config.marcas)) {
    for (const url of fonte.urls(marca.toLowerCase(), config.precoMaximo)) {
      try {
        const brutos = fonte.ler(await baixar(url));
        lidos += brutos.length;
        for (const b of brutos) {
          const item = converterItem(b, fonte.nome, marca, config);
          if (item) achados.set(item.chave, item);
        }
      } catch (e) { erros.push(`${fonte.nome} (${marca}): ${e.message}`); }
      await pausa(500);
    }
  }
  if (!lidos && !erros.length) erros.push(`${fonte.nome}: nenhum produto lido (bloqueio ou mudança na página)`);
  return { site: fonte.nome, itens: [...achados.values()], erros };
}

export async function consultarMarketplaces(config) {
  const ativas = FONTES.filter((f) => !config.fontesDesativadas?.includes(f.nome));
  const r = await Promise.all(ativas.map((f) => consultarFonte(f, config)));
  // Evita repetir, pelo Buscapé, o que já foi lido direto na Amazon.
  const amazon = r.find((f) => f.site === 'Amazon');
  const buscape = r.find((f) => f.site === 'Buscapé');
  if (amazon?.itens.length && buscape) buscape.itens = buscape.itens.filter((i) => !i.site.startsWith('Amazon'));
  return r;
}
