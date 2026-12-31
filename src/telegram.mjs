const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const reais = (v) => `R$ ${v.toFixed(2).replace('.', ',')}`;

const linha = (i) => `• <a href="${esc(i.link)}">${esc(i.produto)}</a>\n   <b>${reais(i.preco)}</b>`
  + `${i.desconto > 0 ? ` (de ${reais(i.precoOriginal)}, -${i.desconto}%)` : ''} · ${esc(i.site)}${i.opcoes > 1 ? ` · ${i.opcoes} opções` : ''}`;

// Cores do mesmo tênis, na mesma loja e pelo mesmo preço, viram uma linha só.
function agrupar(itens) {
  const grupos = new Map();
  for (const i of itens) {
    const nome = i.produto.replace(/(\d{6,})\s+\d{2}$/, '$1'); // "código + tamanho" no fim do nome
    const k = [i.site, nome, i.preco].join('|');
    if (grupos.has(k)) grupos.get(k).opcoes++;
    else grupos.set(k, { ...i, opcoes: 1 });
  }
  return [...grupos.values()];
}

export function montarMensagens(estado, erros, config, quando) {
  const todos = Object.values(estado).filter((i) => !i.ausenteDesde);
  const porPreco = (a, b) => a.preco - b.preco;
  const baratos = todos.filter((i) => i.preco <= config.precoMaximo).sort(porPreco);
  const novos = agrupar(baratos.filter((i) => !i.avisado));
  const outras = agrupar(todos.filter((i) => i.preco > config.precoMaximo && !i.avisado)
    .sort((a, b) => b.desconto - a.desconto)).slice(0, config.maximoOutrasPorAviso);
  const blocos = [`👟 <b>Tênis de corrida</b> · ${esc(quando)}`];
  if (novos.length) blocos.push(`🔥 <b>Novidades até ${reais(config.precoMaximo)}</b>`, ...novos.slice(0, config.maximoNovidadesPorAviso).map(linha));
  const resto = novos.length - config.maximoNovidadesPorAviso;
  if (resto > 0) blocos.push(`… e mais ${resto} na planilha.`);
  if (outras.length) blocos.push('🏷️ <b>Outras promoções</b>', ...outras.map(linha));
  if (!novos.length && !outras.length) {
    blocos.push('Nenhuma promoção nova nesta hora.');
    if (baratos.length) blocos.push('Menor preço no momento:', linha(baratos[0]));
  }
  blocos.push(`Ofertas ativas até ${reais(config.precoMaximo)}: ${baratos.length}`);
  if (erros.length) blocos.push(`⚠️ Consultas com falha: ${erros.length}`);
  // O Telegram aceita até 4096 caracteres por mensagem.
  const mensagens = [''];
  for (const b of blocos) {
    if (mensagens.at(-1).length + b.length > 3800) mensagens.push('');
    mensagens[mensagens.length - 1] += (mensagens.at(-1) ? '\n\n' : '') + b;
  }
  return mensagens;
}

export async function enviar(mensagens, token, chatId) {
  for (const text of mensagens) {
    let r;
    try {
      r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }),
        signal: AbortSignal.timeout(20000),
      });
    } catch { throw new Error('Telegram: falha de conexão'); } // não expõe a URL, que contém o token
    if (!r.ok) throw new Error(`Telegram: HTTP ${r.status} ${(await r.json().catch(() => ({}))).description || ''}`);
    await new Promise((ok) => setTimeout(ok, 1100));
  }
}
