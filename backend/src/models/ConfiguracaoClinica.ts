import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

export type ModeloCobranca = 'mensal' | 'por_sessao';
export type MomentoCobranca = 'pos_sessao' | 'agendamento';

export const MENSAGEM_FECHAMENTO_PADRAO =
  'Olá {paciente}, tudo bem? Segue o fechamento de {mes} referente às {qtd} sessão(ões) nos dias {datas}. Valor total: {total}.{pix}';

export interface ConfiguracaoClinicaAttributes {
  id: number;
  tenant_id: number;
  nome_clinica: string;
  modelo_cobranca: ModeloCobranca;
  momento_cobranca: MomentoCobranca;
  cobrar_falta: boolean;
  antecedencia_minima_minutos: number;
  chave_pix: string | null;
  mensagem_fechamento: string;
  atualizado_em: Date;
}

export type ConfiguracaoClinicaCreationAttributes = Optional<
  ConfiguracaoClinicaAttributes,
  | 'id'
  | 'tenant_id'
  | 'nome_clinica'
  | 'modelo_cobranca'
  | 'momento_cobranca'
  | 'cobrar_falta'
  | 'antecedencia_minima_minutos'
  | 'chave_pix'
  | 'mensagem_fechamento'
  | 'atualizado_em'
>;

class ConfiguracaoClinica
  extends Model<
    ConfiguracaoClinicaAttributes,
    ConfiguracaoClinicaCreationAttributes
  >
  implements ConfiguracaoClinicaAttributes
{
  declare id: number;
  declare tenant_id: number;
  declare nome_clinica: string;
  declare modelo_cobranca: ModeloCobranca;
  declare momento_cobranca: MomentoCobranca;
  declare cobrar_falta: boolean;
  declare antecedencia_minima_minutos: number;
  declare chave_pix: string | null;
  declare mensagem_fechamento: string;
  declare atualizado_em: Date;

  static associate(models: Record<string, any>): void {
    ConfiguracaoClinica.belongsTo(models.Tenant, {
      foreignKey: 'tenant_id',
      as: 'tenant',
    });
  }
}

ConfiguracaoClinica.init(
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
      unique: true,
    },
    nome_clinica: {
      type: DataTypes.STRING(150),
      allowNull: false,
      defaultValue: 'Atendly',
    },
    modelo_cobranca: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'mensal',
    },
    momento_cobranca: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'pos_sessao',
    },
    cobrar_falta: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    antecedencia_minima_minutos: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 120,
    },
    chave_pix: {
      type: DataTypes.STRING(180),
      allowNull: true,
    },
    mensagem_fechamento: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: MENSAGEM_FECHAMENTO_PADRAO,
    },
    atualizado_em: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'configuracoes_clinica',
    modelName: 'ConfiguracaoClinica',
    timestamps: false,
  }
);

export default ConfiguracaoClinica;