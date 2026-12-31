// Decide o que é novidade em relação à consulta anterior.
const HORA = 3600e3;

export function atualizarEstado(anterior, resultados, config, agora = Date.now()) {
  const estado = {};
  const paraPlanilha = [];
  const falhas = new Set(resultados.filter((r) => r.erros.length).map((r) => r.site));
  // Buscas variam de uma hora para outra: quem some fica guardado por um tempo,
  // para não ser anotado e avisado de novo se voltar com o mesmo preço.
  for (const [k, v] of Object.entries(anterior)) {
    if (falhas.has(k.split('|')[0])) { estado[k] = v; continue; }
    const ausenteDesde = v.ausenteDesde ?? agora;
    if (agora - ausenteDesde < config.horasParaEsquecer * HORA) estado[k] = { ...v, ausenteDesde };
  }
  for (const item of resultados.flatMap((r) => r.itens)) {
    const antes = estado[item.chave];
    delete estado[item.chave];
    const barato = item.preco <= config.precoMaximo;
    if (!barato && item.desconto < config.descontoMinimoOutras) continue;
    if (barato && antes?.preco !== item.preco) paraPlanilha.push(item);
    // Só avisa de novo se o preço cair de verdade; centavos e aumentos ficam só na planilha.
    const caiu = antes && item.preco <= antes.preco * (1 - config.quedaMinimaParaAvisar / 100);
    const { chave, ...dados } = item;
    estado[chave] = { ...dados, avisado: caiu ? false : antes?.avisado ?? false };
  }
  return { estado, paraPlanilha };
}
