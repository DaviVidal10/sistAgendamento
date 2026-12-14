import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

export type StatusAgendamento = 'pendente' | 'aprovado' | 'recusado';
export type StatusConfirmacao = 'aguardando' | 'confirmado' | 'remarcar';
export type StatusPresenca = 'pendente' | 'concluida' | 'falta';
export type StatusPagamento = 'pendente' | 'pago' | 'isento';
export type FormaPagamento = 'pix' | 'dinheiro' | 'cartao' | 'transferencia' | 'outro';

export interface AgendamentoAttributes {
  id: number;
  tenant_id: number;
  horario_id: number;
  cliente_id: number;
  servico_id: number | null;
  status: StatusAgendamento;
  confirmacao_status: StatusConfirmacao;
  presenca_status: StatusPresenca;
  token_confirmacao: string | null;
  mensagem_admin: string | null;
  nota_privada: string | null;
  nota_atualizada_em: Date | null;
  valor_cobrado_centavos: number | null;
  pagamento_status: StatusPagamento;
  forma_pagamento: FormaPagamento | null;
  pago_em: Date | null;
  cobranca_enviada_em: Date | null;
  recorrente: boolean;
  atualizado_em: Date;
}

export type AgendamentoCreationAttributes = Optional<
  AgendamentoAttributes,
  | 'id'
  | 'tenant_id'
  | 'servico_id'
  | 'status'
  | 'confirmacao_status'
  | 'presenca_status'
  | 'token_confirmacao'
  | 'mensagem_admin'
  | 'nota_privada'
  | 'nota_atualizada_em'
  | 'valor_cobrado_centavos'
  | 'pagamento_status'
  | 'forma_pagamento'
  | 'pago_em'
  | 'cobranca_enviada_em'
  | 'recorrente'
  | 'atualizado_em'
>;

class Agendamento
  extends Model<AgendamentoAttributes, AgendamentoCreationAttributes>
  implements AgendamentoAttributes
{
  declare id: number;
  declare tenant_id: number;
  declare horario_id: number;
  declare cliente_id: number;
  declare servico_id: number | null;
  declare status: StatusAgendamento;
  declare confirmacao_status: StatusConfirmacao;
  declare presenca_status: StatusPresenca;
  declare token_confirmacao: string | null;
  declare mensagem_admin: string | null;
  declare nota_privada: string | null;
  declare nota_atualizada_em: Date | null;
  declare valor_cobrado_centavos: number | null;
  declare pagamento_status: StatusPagamento;
  declare forma_pagamento: FormaPagamento | null;
  declare pago_em: Date | null;
  declare cobranca_enviada_em: Date | null;
  declare recorrente: boolean;
  declare atualizado_em: Date;

  static associate(models: Record<string, any>): void {
    Agendamento.belongsTo(models.Tenant, {
      foreignKey: 'tenant_id',
      as: 'tenant',
    });
    Agendamento.belongsTo(models.HorarioDisponivel, {
      foreignKey: 'horario_id',
      as: 'horario',
    });
    Agendamento.belongsTo(models.Usuario, {
      foreignKey: 'cliente_id',
      as: 'cliente',
    });
    Agendamento.belongsTo(models.Servico, {
      foreignKey: 'servico_id',
      as: 'servico',
    });
  }
}

Agendamento.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    tenant_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    horario_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    cliente_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    servico_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'pendente',
    },
    confirmacao_status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'aguardando',
    },
    presenca_status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'pendente',
    },
    token_confirmacao: {
      type: DataTypes.UUID,
      allowNull: true,
      defaultValue: DataTypes.UUIDV4,
    },
    mensagem_admin: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    nota_privada: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    nota_atualizada_em: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    valor_cobrado_centavos: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    pagamento_status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'pendente',
    },
    forma_pagamento: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    pago_em: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    cobranca_enviada_em: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    recorrente: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    atualizado_em: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'agendamentos',
    modelName: 'Agendamento',
    timestamps: false,
  }
);

export default Agendamento;