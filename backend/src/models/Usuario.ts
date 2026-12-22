import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import type PerfilUsuario from './PerfilUsuario';
import type Tenant from './Tenant';

export interface UsuarioAttributes {
  id: number;
  tenant_id: number;
  nome: string;
  email: string;
  senha_hash: string;
  tipo: 'superadmin' | 'admin' | 'cliente';
  perfil_usuario_id: number | null;
  ativo: boolean;
  telefone: string | null;
  valor_sessao_padrao_centavos: number | null;
  google_sub: string | null;
  precisa_trocar_senha: boolean;
  criado_em: Date;
}

export type UsuarioCreationAttributes = Optional<
  UsuarioAttributes,
  'id' | 'tenant_id' | 'perfil_usuario_id' | 'ativo' | 'telefone' | 'valor_sessao_padrao_centavos' | 'google_sub' | 'precisa_trocar_senha' | 'criado_em'
>;

class Usuario
  extends Model<UsuarioAttributes, UsuarioCreationAttributes>
  implements UsuarioAttributes
{
  declare id: number;
  declare tenant_id: number;
  declare nome: string;
  declare email: string;
  declare senha_hash: string;
  declare tipo: 'superadmin' | 'admin' | 'cliente';
  declare perfil_usuario_id: number | null;
  declare ativo: boolean;
  declare telefone: string | null;
  declare valor_sessao_padrao_centavos: number | null;
  declare google_sub: string | null;
  declare precisa_trocar_senha: boolean;
  declare criado_em: Date;

  declare perfilUsuario?: PerfilUsuario;
  declare tenant?: Tenant;

  static associate(models: Record<string, any>): void {
    Usuario.belongsTo(models.Tenant, {
      foreignKey: 'tenant_id',
      as: 'tenant',
    });
    Usuario.belongsTo(models.PerfilUsuario, {
      foreignKey: 'perfil_usuario_id',
      as: 'perfilUsuario',
    });
    Usuario.hasMany(models.Agendamento, {
      foreignKey: 'cliente_id',
      as: 'agendamentos',
    });
  }
}

Usuario.init(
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
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    senha_hash: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    tipo: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'cliente',
    },
    perfil_usuario_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    ativo: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    telefone: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    valor_sessao_padrao_centavos: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    google_sub: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    precisa_trocar_senha: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    criado_em: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'usuarios',
    modelName: 'Usuario',
    timestamps: false,
  }
);

export default Usuario;