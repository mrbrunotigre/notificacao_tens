import ExcelJS from 'exceljs';
import { existsSync } from 'node:fs';

const COLUNAS = [
  ['Data', 12], ['Horário', 10], ['Site', 18], ['Valor', 13], ['Marca', 12],
  ['Produto', 48], ['Preço original', 15], ['Desconto', 11], ['Link', 70],
];

export async function acrescentar(caminho, itens, data, horario) {
  const wb = new ExcelJS.Workbook();
  if (existsSync(caminho)) await wb.xlsx.readFile(caminho);
  let ws = wb.getWorksheet('Histórico');
  if (!ws) {
    ws = wb.addWorksheet('Histórico', { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.addRow(COLUNAS.map(([t]) => t)).font = { bold: true };
    COLUNAS.forEach(([, w], i) => { ws.getColumn(i + 1).width = w; });
  }
  const [d, m, a] = data.split('/').map(Number);
  for (const i of itens) {
    const l = ws.addRow([new Date(Date.UTC(a, m - 1, d)), horario, i.site, i.preco, i.marca, i.produto,
      i.precoOriginal, i.desconto / 100, { text: i.link, hyperlink: i.link }]);
    l.getCell(1).numFmt = 'dd/mm/yyyy';
    l.getCell(4).numFmt = l.getCell(7).numFmt = '"R$" #,##0.00';
    l.getCell(8).numFmt = '0%';
  }
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: ws.rowCount, column: COLUNAS.length } };
  await wb.xlsx.writeFile(caminho);
}
