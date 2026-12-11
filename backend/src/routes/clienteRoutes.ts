import { Router } from 'express';
import ClienteController from '../controllers/ClienteController';
import { apenasAdmin, verificarLogin } from '../middlewares/authMiddleware';

const router = Router();

router.use(verificarLogin, apenasAdmin);

router.get('/', (req, res) => ClienteController.listar(req, res));
router.post('/', (req, res) => ClienteController.criar(req, res));
router.patch('/:id', (req, res) => ClienteController.atualizar(req, res));
router.patch('/:id/status', (req, res) => ClienteController.alterarStatus(req, res));
router.delete('/:id', (req, res) => ClienteController.excluir(req, res));
router.get('/:id/agendamentos', (req, res) =>
  ClienteController.listarAgendamentos(req, res)
);

export default router;