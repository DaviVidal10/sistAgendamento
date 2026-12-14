import { Router } from 'express';
import FinanceiroController from '../controllers/FinanceiroController';
import { apenasAdmin, verificarLogin } from '../middlewares/authMiddleware';

const router = Router();

router.use(verificarLogin, apenasAdmin);

router.get('/', (req, res) => FinanceiroController.obterResumoMensal(req, res));
router.get('/exportar', (req, res) =>
  FinanceiroController.exportarExcel(req, res)
);
router.patch('/paciente/:clienteId/pagar-mes', (req, res) =>
  FinanceiroController.quitarMesPaciente(req, res)
);
router.patch('/paciente/:clienteId/cobranca-enviada', (req, res) =>
  FinanceiroController.marcarCobrancaEnviadaMes(req, res)
);

export default router;