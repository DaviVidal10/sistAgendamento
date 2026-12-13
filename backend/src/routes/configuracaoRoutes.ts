import { Router } from 'express';
import ConfiguracaoController from '../controllers/ConfiguracaoController';
import { apenasAdmin, verificarLogin } from '../middlewares/authMiddleware';

const router = Router();

router.get('/publica', verificarLogin, (req, res) =>
  ConfiguracaoController.obterPublica(req, res)
);

router.get('/', verificarLogin, apenasAdmin, (req, res) =>
  ConfiguracaoController.obter(req, res)
);
router.patch('/', verificarLogin, apenasAdmin, (req, res) =>
  ConfiguracaoController.atualizar(req, res)
);

export default router;
