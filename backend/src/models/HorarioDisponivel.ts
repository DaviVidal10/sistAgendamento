import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

export type StatusHorario =
  | 'livre'
  | 'pendente'
  | 'ocupado'
  | 'cancelado'
  | 'encerrado';

export interface HorarioDisponivelAttributes {
  id: number;
  tenant_id: number;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  status: StatusHorario;
  grupo_recorrencia_id: string | null;
  criado_em: Date;
}

export type HorarioDisponivelCreationAttributes = Optional<
  HorarioDisponivelAttributes,
  'id' | 'tenant_id' | 'status' | 'grupo_recorrencia_id' | 'criado_em'
>;

class HorarioDisponivel
  extends Model<HorarioDisponivelAttributes, HorarioDisponivelCreationAttributes>
  implements HorarioDisponivelAttributes
{
  declare id: number;
  declare tenant_id: number;
  declare data: string;
  declare hora_inicio: string;
  declare hora_fim: string;
  declare status: StatusHorario;
  declare grupo_recorrencia_id: string | null;
  declare criado_em: Date;

  static associate(models: Record<string, any>): void {
    HorarioDisponivel.belongsTo(models.Tenant, {
      foreignKey: 'tenant_id',
      as: 'tenant',
    });
    HorarioDisponivel.hasMany(models.Agendamento, {
      foreignKey: 'horario_id',
      as: 'agendamentos',
    });
  }
}

HorarioDisponivel.init(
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
    data: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    hora_inicio: {
      type: DataTypes.TIME,
      allowNull: false,
    },
    hora_fim: {
      type: DataTypes.TIME,
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'livre',
    },
    grupo_recorrencia_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    criado_em: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'horarios_disponiveis',
    modelName: 'HorarioDisponivel',
    timestamps: false,
  }
);

export default HorarioDisponivel;