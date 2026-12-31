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

// Devolve uma lista de { texto, foto? }: as mais baratas com foto, o resto em lista.
export function montarMensagens(estado, erros, config, quando) {
  const baratos = Object.values(estado).filter((i) => !i.ausenteDesde).sort((a, b) => a.preco - b.preco);
  const novos = agrupar(baratos.filter((i) => !i.avisado));
  const comFoto = novos.filter((i) => i.foto).slice(0, config.maximoFotosPorAviso);
  const lista = novos.filter((i) => !comFoto.includes(i));
  const mensagens = [];
  const abertura = `👟 <b>Tênis de corrida masculinos</b> · ${esc(quando)}`;
  const rodape = [`Ofertas ativas até ${reais(config.precoMaximo)}: ${baratos.length}`];
  if (erros.length) rodape.push(`⚠️ Consultas com falha: ${erros.length}`);
  if (!novos.length) {
    const blocos = [abertura, 'Nenhuma promoção nova nesta hora.'];
    if (baratos.length) blocos.push('Menor preço no momento:', linha(baratos[0]));
    return [{ texto: [...blocos, ...rodape].join('\n\n') }];
  }
  mensagens.push({ texto: [abertura, `🔥 <b>${novos.length} novidade(s) até ${reais(config.precoMaximo)}</b>`, ...rodape].join('\n\n') });
  for (const i of comFoto) mensagens.push({ foto: i.foto, texto: linha(i) });
  if (lista.length) {
    const blocos = ['📋 <b>Mais ofertas</b>', ...lista.slice(0, config.maximoNaLista).map(linha)];
    if (lista.length > config.maximoNaLista) blocos.push(`… e mais ${lista.length - config.maximoNaLista} na planilha.`);
    // O Telegram aceita até 4096 caracteres por mensagem.
    let atual = '';
    for (const b of blocos) {
      if (atual && atual.length + b.length > 3800) { mensagens.push({ texto: atual }); atual = ''; }
      atual += (atual ? '\n\n' : '') + b;
    }
    mensagens.push({ texto: atual });
  }
  return mensagens;
}

const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function chamar(token, metodo, corpo) {
  for (let tentativa = 1; ; tentativa++) {
    let r;
    try {
      r = await fetch(`https://api.telegram.org/bot${token}/${metodo}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...corpo, parse_mode: 'HTML' }),
        signal: AbortSignal.timeout(30000),
      });
    } catch { throw new Error('Telegram: falha de conexão'); } // não expõe a URL, que contém o token
    if (r.ok) return { ok: true };
    const erro = await r.json().catch(() => ({}));
    if (r.status === 429 && tentativa < 4) { await pausa(((erro.parameters?.retry_after ?? 5) + 1) * 1000); continue; }
    return { ok: false, status: r.status, descricao: erro.description || '' };
  }
}

export async function enviar(mensagens, token, chatId) {
  for (const { texto, foto } of mensagens) {
    let r = foto ? await chamar(token, 'sendPhoto', { chat_id: chatId, photo: foto, caption: texto }) : null;
    if (r && !r.ok) console.warn(`Foto recusada (${r.status} ${r.descricao}); enviando só o texto.`);
    if (!r?.ok) r = await chamar(token, 'sendMessage', { chat_id: chatId, text: texto, link_preview_options: { is_disabled: true } });
    if (!r.ok) throw new Error(`Telegram: HTTP ${r.status} ${r.descricao}`);
    await pausa(1100);
  }
}
