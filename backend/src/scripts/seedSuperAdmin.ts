import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { PerfilUsuario, sequelize, Tenant, Usuario } from '../models';

dotenv.config();

async function seedSuperAdmin(): Promise<void> {
  const emailBruto = (process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase();
  const senhaBruta = (process.env.SUPERADMIN_SENHA || '').trim();
  const nome = (process.env.SUPERADMIN_NOME || 'Administrador Atendly').trim();

  if (!emailBruto || !senhaBruta) {
    console.error(
      'Defina SUPERADMIN_EMAIL e SUPERADMIN_SENHA no arquivo .env (ou variáveis de ambiente) antes de executar este script.'
    );
    process.exit(1);
  }

  if (senhaBruta.length < 8) {
    console.error('SUPERADMIN_SENHA deve ter pelo menos 8 caracteres.');
    process.exit(1);
  }

  try {
    await sequelize.authenticate();

    const [perfilSuper] = await PerfilUsuario.findOrCreate({
      where: { nome: 'superadmin' },
      defaults: {
        nome: 'superadmin',
        descricao: 'Administrador global da plataforma Atendly',
        ativo: true,
      },
    });

    const tenantBase =
      (await Tenant.findOne({ where: { slug: 'padrao' } })) ||
      (await Tenant.findOne({ order: [['id', 'ASC']] }));

    if (!tenantBase) {
      console.error('Nenhum tenant base encontrado. Execute as migrations antes.');
      process.exit(1);
    }

    const senhaHash = await bcrypt.hash(senhaBruta, 10);

    const existente = await Usuario.findOne({
      where: { email: emailBruto, tenant_id: tenantBase.id },
    });

    if (existente) {
      await existente.update({
        nome,
        senha_hash: senhaHash,
        tipo: 'superadmin',
        perfil_usuario_id: perfilSuper.id,
        ativo: true,
      });
      console.log(`Superadmin atualizado com sucesso: ${emailBruto} (ID ${existente.id})`);
    } else {
      const criado = await Usuario.create({
        tenant_id: tenantBase.id,
        nome,
        email: emailBruto,
        senha_hash: senhaHash,
        tipo: 'superadmin',
        perfil_usuario_id: perfilSuper.id,
        ativo: true,
      });
      console.log(`Superadmin criado com sucesso: ${emailBruto} (ID ${criado.id})`);
    }
  } catch (error) {
    console.error('Erro ao criar/atualizar superadmin:', error);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
}

void seedSuperAdmin();
