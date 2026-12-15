import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import AuthController from '../controllers/AuthController';
import { verificarLogin } from '../middlewares/authMiddleware';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message:
      'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.',
  },
});

router.post('/cadastro', authLimiter, (req, res) =>
  AuthController.cadastro(req, res)
);
router.post('/login', authLimiter, (req, res) =>
  AuthController.login(req, res)
);
router.get('/me', verificarLogin, (req, res) => AuthController.me(req, res));
router.patch('/me', verificarLogin, (req, res) =>
  AuthController.atualizarMe(req, res)
);
router.get('/espaco/:slug', (req, res) =>
  AuthController.obterEspacoPublico(req, res)
);

export default router;