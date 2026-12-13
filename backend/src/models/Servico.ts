import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

export interface ServicoAttributes {
  id: number;
  tenant_id: number;
  nome: string;
  descricao: string | null;
  duracao_minutos: number;
  valor_centavos: number;
  ativo: boolean;
  criado_em: Date;
}

export type ServicoCreationAttributes = Optional<
  ServicoAttributes,
  'id' | 'tenant_id' | 'descricao' | 'valor_centavos' | 'ativo' | 'criado_em'
>;

class Servico
  extends Model<ServicoAttributes, ServicoCreationAttributes>
  implements ServicoAttributes
{
  declare id: number;
  declare tenant_id: number;
  declare nome: string;
  declare descricao: string | null;
  declare duracao_minutos: number;
  declare valor_centavos: number;
  declare ativo: boolean;
  declare criado_em: Date;

  static associate(models: Record<string, any>): void {
    Servico.belongsTo(models.Tenant, {
      foreignKey: 'tenant_id',
      as: 'tenant',
    });
    Servico.hasMany(models.Agendamento, {
      foreignKey: 'servico_id',
      as: 'agendamentos',
    });
  }
}

Servico.init(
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
    nome: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    descricao: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    duracao_minutos: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    valor_centavos: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    ativo: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    criado_em: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'servicos',
    modelName: 'Servico',
    timestamps: false,
  }
);

export default Servico;