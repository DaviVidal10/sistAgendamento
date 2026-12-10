import { Router } from 'express';
import ConfiguracaoController from '../controllers/ConfiguracaoController';
import { apenasAdmin, verificarLogin } from '../middlewares/authMiddleware';

const router = Router();

router.use(verificarLogin, apenasAdmin);

router.get('/', (req, res) => ConfiguracaoController.obter(req, res));
router.patch('/', (req, res) => ConfiguracaoController.atualizar(req, res));

export default router;