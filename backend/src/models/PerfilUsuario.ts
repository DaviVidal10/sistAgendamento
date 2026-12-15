import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

export interface PerfilUsuarioAttributes {
  id: number;
  nome: 'superadmin' | 'admin' | 'cliente';
  descricao: string | null;
  ativo: boolean;
  criado_em: Date;
}

export type PerfilUsuarioCreationAttributes = Optional<
  PerfilUsuarioAttributes,
  'id' | 'descricao' | 'ativo' | 'criado_em'
>;

class PerfilUsuario
  extends Model<PerfilUsuarioAttributes, PerfilUsuarioCreationAttributes>
  implements PerfilUsuarioAttributes
{
  declare id: number;
  declare nome: 'superadmin' | 'admin' | 'cliente';
  declare descricao: string | null;
  declare ativo: boolean;
  declare criado_em: Date;

  static associate(models: Record<string, any>): void {
    PerfilUsuario.hasMany(models.Usuario, {
      foreignKey: 'perfil_usuario_id',
      as: 'usuarios',
    });
  }
}

PerfilUsuario.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    nome: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
    },
    descricao: {
      type: DataTypes.STRING(255),
      allowNull: true,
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
    tableName: 'perfis_usuario',
    modelName: 'PerfilUsuario',
    timestamps: false,
  }
);

export default PerfilUsuario;