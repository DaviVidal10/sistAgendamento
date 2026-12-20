import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import AgendamentoController from '../controllers/AgendamentoController';
import FinanceiroController from '../controllers/FinanceiroController';
import { apenasAdmin, verificarLogin } from '../middlewares/authMiddleware';

const router = Router();

const publicConfirmLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Muitas tentativas em pouco tempo. Aguarde alguns instantes.',
  },
});

// Rotas públicas de confirmação por token UUID
router.get('/confirmar/:token', publicConfirmLimiter, (req, res) =>
  AgendamentoController.consultarConfirmacaoPublica(req, res)
);
router.patch('/confirmar/:token', publicConfirmLimiter, (req, res) =>
  AgendamentoController.responderConfirmacaoPublica(req, res)
);

// Rotas autenticadas (paciente ou admin)
router.post('/solicitar', verificarLogin, (req, res) =>
  AgendamentoController.solicitar(req, res)
);
router.get('/meus-agendamentos', verificarLogin, (req, res) =>
  AgendamentoController.meusAgendamentos(req, res)
);
router.patch('/agendamentos/:id/confirmacao', verificarLogin, (req, res) =>
  AgendamentoController.atualizarConfirmacao(req, res)
);

// Rotas administrativas
router.patch(
  '/agendamentos/:id/presenca',
  verificarLogin,
  apenasAdmin,
  (req, res) => AgendamentoController.atualizarPresenca(req, res)
);
router.patch(
  '/agendamentos/:id/nota',
  verificarLogin,
  apenasAdmin,
  (req, res) => AgendamentoController.salvarNota(req, res)
);
router.patch(
  '/agendamentos/:id/pagamento',
  verificarLogin,
  apenasAdmin,
  (req, res) => FinanceiroController.atualizarPagamento(req, res)
);
router.patch(
  '/agendamentos/:id/responder',
  verificarLogin,
  apenasAdmin,
  (req, res) => AgendamentoController.responderSolicitacao(req, res)
);
router.patch(
  '/agendamentos/:id/motivo-recusa',
  verificarLogin,
  apenasAdmin,
  (req, res) => AgendamentoController.atualizarMotivoRecusa(req, res)
);
router.patch(
  '/agendamentos/:id/remarcar',
  verificarLogin,
  apenasAdmin,
  (req, res) => AgendamentoController.remarcarSessao(req, res)
);

export default router;