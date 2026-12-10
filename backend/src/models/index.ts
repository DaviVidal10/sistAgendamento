import sequelize from '../config/database';
import PerfilUsuario from './PerfilUsuario';
import Usuario from './Usuario';
import Servico from './Servico';
import HorarioDisponivel from './HorarioDisponivel';
import Agendamento from './Agendamento';
import ConfiguracaoClinica from './ConfiguracaoClinica';

const models = {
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
  PerfilUsuario,
  Usuario,
  Servico,
  HorarioDisponivel,
  Agendamento,
  ConfiguracaoClinica,
};

export default models;