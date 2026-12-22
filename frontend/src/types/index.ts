export type TipoUsuario = 'superadmin' | 'admin' | 'cliente';
export type TipoTenant = 'autonomo' | 'clinica';
export type StatusHorario =
  | 'livre'
  | 'pendente'
  | 'ocupado'
  | 'cancelado'
  | 'encerrado';
export type StatusAgendamento = 'pendente' | 'aprovado' | 'recusado';
export type StatusConfirmacao = 'aguardando' | 'confirmado' | 'remarcar';
export type StatusPresenca = 'pendente' | 'concluida' | 'falta';
export type StatusPagamento = 'pendente' | 'pago' | 'isento';
export type FormaPagamento = 'pix' | 'cartao' | 'outro';
export type SituacaoFinanceira =
  | 'pago'
  | 'isento'
  | 'sem_valor'
  | 'falta_nao_cobrada'
  | 'a_receber'
  | 'previsto';
export type SecaoAdmin =
  | 'inicio'
  | 'agenda'
  | 'solicitacoes'
  | 'pacientes'
  | 'servicos'
  | 'financeiro'
  | 'configuracoes';

export interface Usuario {
  id: number;
  tenant_id?: number;
  tenant_slug?: string;
  tenant_nome?: string;
  tenant_tipo?: TipoTenant;
  nome: string;
  email: string;
  tipo: TipoUsuario;
  perfil?: string;
  perfil_usuario_id?: number | null;
  telefone?: string | null;
  precisa_trocar_senha?: boolean;
}

export interface EspacoPublico {
  slug: string;
  nome: string;
  tipo: TipoTenant;
}

export interface PacienteResumo {
  id: number;
  nome: string;
  email: string;
  telefone: string | null;
  valor_sessao_padrao_centavos?: number | null;
  ativo?: boolean;
  possui_historico_protegido?: boolean;
  criado_em?: string;
  total_agendamentos: number;
  total_concluidas: number;
  total_faltas: number;
  proxima_consulta: string | null;
}

export interface Servico {
  id: number;
  nome: string;
  descricao: string | null;
  duracao_minutos: number;
  valor_centavos: number;
  ativo: boolean;
  criado_em?: string;
}

export interface HorarioAgenda {
  id: number;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  status: StatusHorario;
  grupo_recorrencia_id?: string | null;
  agendamento_id: number | null;
  servico_id: number | null;
  servico_nome: string | null;
  servico_valor_centavos: number | null;
  status_agendamento: StatusAgendamento | null;
  confirmacao_status: StatusConfirmacao | null;
  presenca_status: StatusPresenca | null;
  token_confirmacao?: string | null;
  mensagem_admin: string | null;
  nota_privada?: string | null;
  nota_atualizada_em?: string | null;
  valor_cobrado_centavos?: number;
  pagamento_status?: StatusPagamento | null;
  forma_pagamento?: FormaPagamento | null;
  pago_em?: string | null;
  recorrente: boolean | null;
  cliente_id: number | null;
  cliente_nome: string | null;
  cliente_telefone?: string | null;
  ultima_nota_privada?: string | null;
  ultima_nota_data?: string | null;
  ultima_nota_hora?: string | null;
}

export interface AgendamentoCliente {
  id: number;
  horario_id: number;
  servico_id: number | null;
  servico_nome: string | null;
  servico_valor_centavos: number | null;
  status: StatusAgendamento;
  status_agendamento?: StatusAgendamento;
  confirmacao_status: StatusConfirmacao | null;
  presenca_status: StatusPresenca | null;
  token_confirmacao?: string | null;
  mensagem_admin: string | null;
  nota_privada?: string | null;
  nota_atualizada_em?: string | null;
  valor_cobrado_centavos?: number;
  pagamento_status?: StatusPagamento | null;
  forma_pagamento?: FormaPagamento | null;
  pago_em?: string | null;
  recorrente: boolean;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  status_horario: StatusHorario;
}

export interface SessaoConfirmacaoPublica {
  id: number;
  servico_id: number | null;
  servico_nome: string | null;
  servico_valor_centavos: number | null;
  status_agendamento: StatusAgendamento;
  confirmacao_status: StatusConfirmacao;
  presenca_status: StatusPresenca;
  mensagem_admin: string | null;
  recorrente: boolean;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  status_horario: StatusHorario;
  paciente_nome: string;
  espaco_nome?: string;
}

export interface ConfiguracaoClinica {
  id: number;
  tenant_id?: number;
  tenant_slug?: string;
  tenant_tipo?: TipoTenant;
  nome_clinica: string;
  modelo_cobranca: 'mensal' | 'por_sessao';
  momento_cobranca: 'pos_sessao' | 'agendamento';
  cobrar_falta: boolean;
  antecedencia_minima_minutos?: number;
  chave_pix: string | null;
  mensagem_fechamento: string;
  atualizado_em?: string;
}

export interface ConfiguracaoPublicaAgenda {
  nome_clinica: string;
  antecedencia_minima_minutos: number;
  tenant_slug: string;
  tenant_tipo: TipoTenant;
}

export interface FinanceiroLancamento {
  agendamento_id: number;
  horario_id: number;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  presenca_status: StatusPresenca;
  pagamento_status: StatusPagamento;
  forma_pagamento: FormaPagamento | null;
  pago_em: string | null;
  cobranca_enviada_em?: string | null;
  recorrente: boolean;
  valor_cobrado_centavos: number;
  servico_id: number | null;
  servico_nome: string | null;
  cliente_id: number;
  cliente_nome: string;
  cliente_telefone: string | null;
  situacao_financeira: SituacaoFinanceira;
  cobravel_agora: boolean;
  sem_valor: boolean;
}

export interface FinanceiroPacienteGrupo {
  cliente_id: number;
  cliente_nome: string;
  cliente_telefone: string | null;
  sessoes: Array<{
    agendamento_id: number;
    data: string;
    data_curta: string;
    hora_inicio: string;
    servico_nome: string | null;
    presenca_status: StatusPresenca;
    pagamento_status: StatusPagamento;
    forma_pagamento: FormaPagamento | null;
    pago_em?: string | null;
    cobranca_enviada_em?: string | null;
    valor_cobrado_centavos: number;
    situacao_financeira: SituacaoFinanceira;
  }>;
  datas_cobraveis: string[];
  datas_todas: string[];
  qtd_sessoes_mes: number;
  qtd_concluidas: number;
  qtd_faltas: number;
  qtd_pagas: number;
  qtd_a_receber: number;
  qtd_previstas: number;
  total_recebido_centavos: number;
  total_a_receber_centavos: number;
  total_previsto_centavos: number;
  agendamentos_a_receber_ids: number[];
  agendamentos_pendentes_mes_ids: number[];
  ultima_confirmacao_pagamento_em?: string | null;
  cobranca_enviada_em?: string | null;
  status_mes: 'aberto' | 'parcial' | 'previsto' | 'sem_valor' | 'quitado';
}

export interface FinanceiroResumo {
  recebido_centavos: number;
  pendente_centavos: number;
  previsto_centavos: number;
  ticket_medio_centavos: number;
  total_sessoes: number;
  qtd_pagas: number;
  qtd_pendentes: number;
  qtd_previstas: number;
  qtd_isentas: number;
  qtd_sem_valor: number;
  por_forma: Record<FormaPagamento, number>;
}

export interface FinanceiroResponse {
  mes: string;
  configuracoes: ConfiguracaoClinica;
  resumo: FinanceiroResumo;
  por_paciente: FinanceiroPacienteGrupo[];
  lancamentos: FinanceiroLancamento[];
}

export interface SuperAdminResumo {
  total_tenants: number;
  tenants_ativos: number;
  tenants_suspensos: number;
  total_admins: number;
  total_pacientes: number;
  agendamentos_mes: number;
  banco_online: boolean;
  atualizado_em: string;
}

export interface SuperAdminTenantItem {
  id: number;
  nome: string;
  slug: string;
  tipo: TipoTenant;
  ativo: boolean;
  criado_em: string;
  admin_id: number | null;
  admin_nome: string | null;
  admin_email: string | null;
  total_pacientes: number;
  total_agendamentos_mes: number;
}

export interface LogAuditoriaItem {
  id: number;
  acao: string;
  entidade: string;
  entidade_id: number | null;
  detalhes: Record<string, unknown> | null;
  ip: string | null;
  criado_em: string;
  ator_nome: string | null;
  ator_email: string | null;
  tenant_nome: string | null;
  tenant_slug: string | null;
}