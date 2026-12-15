import { Router } from 'express';
import SuperAdminController from '../controllers/SuperAdminController';
import {
  apenasSuperAdmin,
  verificarLogin,
} from '../middlewares/authMiddleware';

const router = Router();

router.use(verificarLogin, apenasSuperAdmin);

router.get('/resumo', (req, res) =>
  SuperAdminController.obterVisaoGeral(req, res)
);
router.get('/tenants', (req, res) =>
  SuperAdminController.listarTenants(req, res)
);
router.post('/tenants', (req, res) =>
  SuperAdminController.criarTenant(req, res)
);
router.patch('/tenants/:id/status', (req, res) =>
  SuperAdminController.alterarStatusTenant(req, res)
);
router.post('/tenants/:id/reset-senha-admin', (req, res) =>
  SuperAdminController.resetarSenhaAdminTenant(req, res)
);
router.get('/auditoria', (req, res) =>
  SuperAdminController.listarAuditoria(req, res)
);

export default router;
