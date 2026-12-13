import sequelize from '../config/database';
import Tenant from './Tenant';
import PerfilUsuario from './PerfilUsuario';
import Usuario from './Usuario';
import Servico from './Servico';
import HorarioDisponivel from './HorarioDisponivel';
import Agendamento from './Agendamento';
import ConfiguracaoClinica from './ConfiguracaoClinica';

const models = {
  Tenant,
  PerfilUsuario,
  Usuario,
  Servico,
  HorarioDisponivel,
  Agendamento,
  ConfiguracaoClinica,
};

Object.values(models).forEach((model) => {
  if (typeof model.associate === 'function') {
    model.associate(models);
  }
});

export {
  sequelize,
  Tenant,
  PerfilUsuario,
  Usuario,
  Servico,
  HorarioDisponivel,
  Agendamento,
  ConfiguracaoClinica,
};

export default models;
