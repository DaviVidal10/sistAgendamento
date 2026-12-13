import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

export type TipoTenant = 'autonomo' | 'clinica';

export interface TenantAttributes {
  id: number;
  nome: string;
  slug: string;
  tipo: TipoTenant;
  ativo: boolean;
  criado_em: Date;
  atualizado_em: Date;
}

export type TenantCreationAttributes = Optional<
  TenantAttributes,
  'id' | 'tipo' | 'ativo' | 'criado_em' | 'atualizado_em'
>;

class Tenant
  extends Model<TenantAttributes, TenantCreationAttributes>
  implements TenantAttributes
{
  declare id: number;
  declare nome: string;
  declare slug: string;
  declare tipo: TipoTenant;
  declare ativo: boolean;
  declare criado_em: Date;
  declare atualizado_em: Date;

  static associate(models: Record<string, any>): void {
    Tenant.hasMany(models.Usuario, {
      foreignKey: 'tenant_id',
      as: 'usuarios',
    });
    Tenant.hasMany(models.Servico, {
      foreignKey: 'tenant_id',
      as: 'servicos',
    });
    Tenant.hasMany(models.HorarioDisponivel, {
      foreignKey: 'tenant_id',
      as: 'horarios',
    });
    Tenant.hasMany(models.Agendamento, {
      foreignKey: 'tenant_id',
      as: 'agendamentos',
    });
    Tenant.hasOne(models.ConfiguracaoClinica, {
      foreignKey: 'tenant_id',
      as: 'configuracao',
    });
  }
}

Tenant.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    nome: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    slug: {
      type: DataTypes.STRING(80),
      allowNull: false,
      unique: true,
    },
    tipo: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'autonomo',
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
    atualizado_em: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'tenants',
    modelName: 'Tenant',
    timestamps: false,
  }
);

export default Tenant;
