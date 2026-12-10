import { Transaction } from 'sequelize';
import { ConfiguracaoClinica, Servico } from '../models';
import {
  ConfiguracaoClinicaAttributes,
  MENSAGEM_FECHAMENTO_PADRAO,
} from '../models/ConfiguracaoClinica';

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const FORMAS_PAGAMENTO_VALIDAS = [
  'pix',
  'dinheiro',
  'cartao',
  'transferencia',
  'outro',
] as const;

export type FormaPagamentoValida = (typeof FORMAS_PAGAMENTO_VALIDAS)[number];

export function horaParaMinutos(horaStr: string): number {
  const [h, m] = horaStr.split(':').map(Number);
  return h * 60 + m;
}

export function minutosParaHora(totalMinutos: number): string {
  const h = String(Math.floor(totalMinutos / 60)).padStart(2, '0');
  const m = String(totalMinutos % 60).padStart(2, '0');
  return `${h}:${m}:00`;
}

export function criarDataLocal(dataStr: string): Date {
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  return new Date(ano, mes - 1, dia);
}

export function formatarDataSQL(dateObj: Date): string {
  const ano = dateObj.getFullYear();
  const mes = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dia = String(dateObj.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export async function validarServicoOpcional(
  servicoId: unknown,
  transaction?: Transaction
): Promise<
  | { valido: true; id: number | null; valor_centavos: number | null }
  | { valido: false; erro: string }
> {
  if (servicoId === undefined || servicoId === null || servicoId === '') {
    return { valido: true, id: null, valor_centavos: null };
  }

  const idNum = Number(servicoId);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    return { valido: false, erro: 'Serviço inválido.' };
  }

  const servico = await Servico.findOne({
    where: { id: idNum, ativo: true },
    transaction,
  });

  if (!servico) {
    return { valido: false, erro: 'Serviço não encontrado ou inativo.' };
  }

  return {
    valido: true,
    id: servico.id,
    valor_centavos: servico.valor_centavos ?? 0,
  };
}

export async function obterConfiguracoesClinica(
  transaction?: Transaction
): Promise<ConfiguracaoClinicaAttributes> {
  const existente = await ConfiguracaoClinica.findOne({
    order: [['id', 'ASC']],
    transaction,
  });

  if (existente) {
    return existente.get({ plain: true });
  }

  const criada = await ConfiguracaoClinica.create(
    {
      nome_clinica: 'sistAgendamento',
      modelo_cobranca: 'mensal',
      momento_cobranca: 'pos_sessao',
      cobrar_falta: false,
      mensagem_fechamento: MENSAGEM_FECHAMENTO_PADRAO,
    },
    { transaction }
  );

  return criada.get({ plain: true });
}

export interface ClassificacaoFinanceira {
  situacao:
    | 'pago'
    | 'isento'
    | 'sem_valor'
    | 'falta_nao_cobrada'
    | 'a_receber'
    | 'previsto';
  cobravel_agora: boolean;
  entra_no_previsto: boolean;
  sem_valor: boolean;
}

export function classificarLancamentoFinanceiro(
  item: {
    valor_cobrado_centavos?: number | null;
    pagamento_status?: string | null;
    presenca_status?: string | null;
  },
  config: Pick<
    ConfiguracaoClinicaAttributes,
    'cobrar_falta' | 'momento_cobranca'
  >
): ClassificacaoFinanceira {
  const valor = Number(item.valor_cobrado_centavos || 0);
  const statusPag = item.pagamento_status || 'pendente';
  const ehFalta = item.presenca_status === 'falta';
  const ehConcluida = item.presenca_status === 'concluida';

  if (statusPag === 'pago') {
    return {
      situacao: 'pago',
      cobravel_agora: false,
      entra_no_previsto: true,
      sem_valor: valor <= 0,
    };
  }

  if (statusPag === 'isento') {
    return {
      situacao: 'isento',
      cobravel_agora: false,
      entra_no_previsto: false,
      sem_valor: false,
    };
  }

  if (valor <= 0) {
    return {
      situacao: 'sem_valor',
      cobravel_agora: false,
      entra_no_previsto: false,
      sem_valor: true,
    };
  }

  if (ehFalta && !config.cobrar_falta) {
    return {
      situacao: 'falta_nao_cobrada',
      cobravel_agora: false,
      entra_no_previsto: false,
      sem_valor: false,
    };
  }

  const cobravelAgora =
    config.momento_cobranca === 'agendamento' ||
    ehConcluida ||
    (ehFalta && config.cobrar_falta);

  return {
    situacao: cobravelAgora ? 'a_receber' : 'previsto',
    cobravel_agora: cobravelAgora,
    entra_no_previsto: true,
    sem_valor: false,
  };
}