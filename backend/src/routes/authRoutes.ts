import { Router } from 'express';
import AuthController from '../controllers/AuthController';
import { verificarLogin } from '../middlewares/authMiddleware';

const router = Router();

router.post('/cadastro', (req, res) => AuthController.cadastro(req, res));
router.post('/login', (req, res) => AuthController.login(req, res));
router.get('/me', verificarLogin, (req, res) => AuthController.me(req, res));
router.patch('/me', verificarLogin, (req, res) =>
  AuthController.atualizarMe(req, res)
);
router.get('/espaco/:slug', (req, res) =>
  AuthController.obterEspacoPublico(req, res)
);

export default router;