import { Router } from 'express';
import HorarioController from '../controllers/HorarioController';
import { apenasAdmin, verificarLogin } from '../middlewares/authMiddleware';

const router = Router();

router.get('/horarios', verificarLogin, (req, res) =>
  HorarioController.listar(req, res)
);
router.post('/disponibilidade', verificarLogin, apenasAdmin, (req, res) =>
  HorarioController.criarDisponibilidade(req, res)
);
router.post('/disponibilidade-lote', verificarLogin, apenasAdmin, (req, res) =>
  HorarioController.criarDisponibilidadeLote(req, res)
);
router.post('/reservar', verificarLogin, apenasAdmin, (req, res) =>
  HorarioController.reservar(req, res)
);
router.post('/recorrencia', verificarLogin, apenasAdmin, (req, res) =>
  HorarioController.criarRecorrencia(req, res)
);
router.patch(
  '/recorrencia/:grupoId/encerrar',
  verificarLogin,
  apenasAdmin,
  (req, res) => HorarioController.encerrarRecorrencia(req, res)
);
router.patch('/horarios/:id/desmarcar', verificarLogin, apenasAdmin, (req, res) =>
  HorarioController.desmarcar(req, res)
);
router.patch('/horarios/:id', verificarLogin, apenasAdmin, (req, res) =>
  HorarioController.atualizarOuCancelar(req, res)
);

export default router;