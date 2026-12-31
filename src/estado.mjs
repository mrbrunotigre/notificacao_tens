// Decide o que é novidade em relação à consulta anterior.
export function atualizarEstado(anterior, resultados, config) {
  const estado = {};
  const paraPlanilha = [];
  const falhas = new Set(resultados.filter((r) => r.erros.length).map((r) => r.site));
  // Se a loja falhou, mantém o que já se sabia, para não repetir avisos depois.
  for (const [k, v] of Object.entries(anterior)) if (falhas.has(k.split('|')[0])) estado[k] = v;
  for (const item of resultados.flatMap((r) => r.itens)) {
    const barato = item.preco <= config.precoMaximo;
    if (!barato && item.desconto < config.descontoMinimoOutras) { delete estado[item.chave]; continue; }
    const antes = anterior[item.chave];
    const mudou = !antes || antes.preco !== item.preco;
    if (barato && mudou) paraPlanilha.push(item);
    // Preço que subiu vai para a planilha, mas não gera aviso.
    const avisado = antes ? (item.preco < antes.preco ? false : antes.avisado) : false;
    const { chave, ...dados } = item;
    estado[chave] = { ...dados, avisado };
  }
  return { estado, paraPlanilha };
}
