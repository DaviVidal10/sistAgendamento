'use strict';

const bcrypt = require('bcryptjs');

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      INSERT INTO perfis_usuario (nome, descricao, ativo)
      VALUES
        ('admin', 'Administrador / Profissional da clínica', TRUE),
        ('cliente', 'Paciente / Cliente do sistema', TRUE)
      ON CONFLICT (nome) DO NOTHING;
    `);

    const [perfis] = await queryInterface.sequelize.query(
      `SELECT id, nome FROM perfis_usuario WHERE nome IN ('admin', 'cliente')`
    );
    const perfilAdmin = perfis.find((p) => p.nome === 'admin');

    const senhaHash = await bcrypt.hash('admin123', 10);

    await queryInterface.sequelize.query(
      `INSERT INTO usuarios (nome, email, senha_hash, tipo, perfil_usuario_id, ativo)
       VALUES (:nome, :email, :senha_hash, 'admin', :perfil_usuario_id, TRUE)
       ON CONFLICT (email) DO NOTHING`,
      {
        replacements: {
          nome: 'Administrador',
          email: 'admin@clinica.com',
          senha_hash: senhaHash,
          perfil_usuario_id: perfilAdmin ? perfilAdmin.id : null,
        },
      }
    );

    await queryInterface.sequelize.query(`
      INSERT INTO configuracoes_clinica (
        nome_clinica,
        modelo_cobranca,
        momento_cobranca,
        cobrar_falta
      )
      SELECT
        'sistAgendamento',
        'mensal',
        'pos_sessao',
        FALSE
      WHERE NOT EXISTS (SELECT 1 FROM configuracoes_clinica);
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `DELETE FROM usuarios WHERE email = 'admin@clinica.com'`
    );
  },
};