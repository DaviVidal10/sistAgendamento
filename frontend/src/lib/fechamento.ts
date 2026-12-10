export const MENSAGEM_FECHAMENTO_PADRAO =
  'Olá {paciente}, tudo bem? Segue o fechamento de {mes} referente às {qtd} sessão(ões) nos dias {datas}. Valor total: {total}.{pix}';

export interface ParamsFechamento {
  paciente: string;
  mes: string;
  qtd: number;
  datas: string;
  total: string;
  chavePix?: string;
}

export function montarMensagemFechamento(
  template: string | null | undefined,
  { paciente, mes, qtd, datas, total, chavePix }: ParamsFechamento
): string {
  const base = (template || MENSAGEM_FECHAMENTO_PADRAO).trim();
  const blocoPix = chavePix ? ` Chave Pix: ${chavePix}` : '';

  return base
    .replaceAll('{paciente}', paciente)
    .replaceAll('{mes}', mes)
    .replaceAll('{qtd}', String(qtd))
    .replaceAll('{datas}', datas)
    .replaceAll('{total}', total)
    .replaceAll('{pix}', blocoPix)
    .replace(/\s+/g, ' ')
    .trim();
}