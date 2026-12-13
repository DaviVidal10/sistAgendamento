import { QueryTypes, Transaction } from 'sequelize';
import { ConfiguracaoClinica, Servico, sequelize } from '../models';
import {
  ConfiguracaoClinicaAttributes,
  MENSAGEM_FECHAMENTO_PADRAO,
} from '../models/ConfiguracaoClinica';

export const FUSO_CLINICA = process.env.TZ_CLINICA || 'America/Sao_Paulo';
export const ANTECEDENCIA_MINIMA_CLIENTE_MINUTOS = 120;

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

export function obterAgoraClinica(): {
  dataSQL: string;
  horaSQL: string;
  minutosDoDia: number;
} {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO_CLINICA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());

  const mapa: Record<string, string> = {};
  for (const parte of partes) {
    mapa[parte.type] = parte.value;
  }

  const horaRaw = mapa.hour === '24' ? '00' : mapa.hour || '00';
  const minutoRaw = mapa.minute || '00';
  const segundoRaw = mapa.second || '00';

  return {
    dataSQL: `${mapa.year}-${mapa.month}-${mapa.day}`,
    horaSQL: `${horaRaw}:${minutoRaw}:${segundoRaw}`,
    minutosDoDia: Number(horaRaw) * 60 + Number(minutoRaw),
  };
}

function dataParaIndiceDiaUTC(dataStr: string): number {
  const [ano, mes, dia] = dataStr.slice(0, 10).split('-').map(Number);
  return Math.floor(Date.UTC(ano, mes - 1, dia) / 86400000);
}

export function ehDataPassada(dataSQL: string): boolean {
  const agora = obterAgoraClinica();
  return String(dataSQL).slice(0, 10) < agora.dataSQL;
}

export function minutosAteInicioHorario(
  dataSQL: string,
  horaInicio: string
): number {
  const agora = obterAgoraClinica();
  const diffDias =
    dataParaIndiceDiaUTC(String(dataSQL)) - dataParaIndiceDiaUTC(agora.dataSQL);
  const inicioMin = horaParaMinutos(String(horaInicio).slice(0, 5));
  return diffDias * 1440 + (inicioMin - agora.minutosDoDia);
}

export function ehHorarioEncerrado(
  dataSQL: string,
  horaInicio: string
): boolean {
  return minutosAteInicioHorario(dataSQL, horaInicio) <= 0;
}

export function formatarAntecedenciaPTBR(minutos: number): string {
  if (minutos <= 0) return 'sem antecedência mínima';
  if (minutos % 60 === 0) {
    const horas = minutos / 60;
    return horas === 1 ? '1 hora' : `${horas} horas`;
  }
  return `${minutos} minutos`;
}

export function dentroDaAntecedenciaMinima(
  dataSQL: string,
  horaInicio: string,
  antecedenciaMinutos = ANTECEDENCIA_MINIMA_CLIENTE_MINUTOS
): boolean {
  if (antecedenciaMinutos <= 0) return false;
  return minutosAteInicioHorario(dataSQL, horaInicio) < antecedenciaMinutos;
}

export async function encerrarHorariosExpirados(
  tenantId: number,
  transaction?: Transaction
): Promise<{ horariosEncerrados: number; solicitacoesEncerradas: number }> {
  const agora = obterAgoraClinica();

  const solicitacoes = await sequelize.query<{ id: number }>(
    `UPDATE agendamentos a
     SET status = 'recusado',
         mensagem_admin = COALESCE(
           NULLIF(TRIM(a.mensagem_admin), ''),
           'Solicitação encerrada automaticamente por prazo expirado.'
         ),
         atualizado_em = NOW()
     FROM horarios_disponiveis h
     WHERE a.horario_id = h.id
       AND a.tenant_id = :tenantId
       AND h.tenant_id = :tenantId
       AND a.status = 'pendente'
       AND h.status = 'pendente'
       AND (
         h.data < :hoje::date
         OR (h.data = :hoje::date AND h.hora_inicio <= :horaAtual::time)
       )
     RETURNING a.id`,
    {
      replacements: {
        tenantId,
        hoje: agora.dataSQL,
        horaAtual: agora.horaSQL,
      },
      type: QueryTypes.SELECT,
      transaction,
    }
  );

  const horarios = await sequelize.query<{ id: number }>(
    `UPDATE horarios_disponiveis
     SET status = 'encerrado'
     WHERE tenant_id = :tenantId
       AND status IN ('livre', 'pendente')
       AND (
         data < :hoje::date
         OR (data = :hoje::date AND hora_inicio <= :horaAtual::time)
       )
     RETURNING id`,
    {
      replacements: {
        tenantId,
        hoje: agora.dataSQL,
        horaAtual: agora.horaSQL,
      },
      type: QueryTypes.SELECT,
      transaction,
    }
  );

  return {
    horariosEncerrados: horarios.length,
    solicitacoesEncerradas: solicitacoes.length,
  };
}

export async function validarServicoOpcional(
  servicoId: unknown,
  tenantId: number,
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
    where: { id: idNum, tenant_id: tenantId, ativo: true },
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
  tenantId: number,
  transaction?: Transaction
): Promise<ConfiguracaoClinicaAttributes> {
  const existente = await ConfiguracaoClinica.findOne({
    where: { tenant_id: tenantId },
    order: [['id', 'ASC']],
    transaction,
  });

  if (existente) {
    return existente.get({ plain: true });
  }

  const criada = await ConfiguracaoClinica.create(
    {
      tenant_id: tenantId,
      nome_clinica: 'Atendly',
      modelo_cobranca: 'mensal',
      momento_cobranca: 'pos_sessao',
      cobrar_falta: false,
      antecedencia_minima_minutos: ANTECEDENCIA_MINIMA_CLIENTE_MINUTOS,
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