import { Router } from 'express';
import ServicoController from '../controllers/ServicoController';
import { apenasAdmin, verificarLogin } from '../middlewares/authMiddleware';

const router = Router();

router.get('/', verificarLogin, (req, res) =>
  ServicoController.listar(req, res)
);
router.post('/', verificarLogin, apenasAdmin, (req, res) =>
  ServicoController.criar(req, res)
);
router.patch('/:id', verificarLogin, apenasAdmin, (req, res) =>
  ServicoController.atualizar(req, res)
);

export default router;