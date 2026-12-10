import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import type PerfilUsuario from './PerfilUsuario';

export interface UsuarioAttributes {
  id: number;
  nome: string;
  email: string;
  senha_hash: string;
  tipo: 'admin' | 'cliente';
  perfil_usuario_id: number | null;
  ativo: boolean;
  telefone: string | null;
  criado_em: Date;
}

export type UsuarioCreationAttributes = Optional<
  UsuarioAttributes,
  'id' | 'perfil_usuario_id' | 'ativo' | 'telefone' | 'criado_em'
>;

class Usuario
  extends Model<UsuarioAttributes, UsuarioCreationAttributes>
  implements UsuarioAttributes
{
  declare id: number;
  declare nome: string;
  declare email: string;
  declare senha_hash: string;
  declare tipo: 'admin' | 'cliente';
  declare perfil_usuario_id: number | null;
  declare ativo: boolean;
  declare telefone: string | null;
  declare criado_em: Date;

  declare perfilUsuario?: PerfilUsuario;

  static associate(models: Record<string, any>): void {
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
    nome: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(150),
      allowNull: false,
      unique: true,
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