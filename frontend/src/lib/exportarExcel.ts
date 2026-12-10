import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';

export function exportarParaExcel<T extends Record<string, unknown>>(
  dados: T[],
  nomeAba: string,
  nomeArquivo: string
): void {
  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.json_to_sheet(dados);
  XLSX.utils.book_append_sheet(workbook, worksheet, nomeAba.slice(0, 31));
  const excelBuffer = XLSX.write(workbook, {
    bookType: 'xlsx',
    type: 'array',
  });
  const blob = new Blob([excelBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(blob, nomeArquivo.endsWith('.xlsx') ? nomeArquivo : `${nomeArquivo}.xlsx`);
}