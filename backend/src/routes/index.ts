import { Router } from 'express';
import authRoutes from './authRoutes';
import clienteRoutes from './clienteRoutes';
import servicoRoutes from './servicoRoutes';
import horarioRoutes from './horarioRoutes';
import agendamentoRoutes from './agendamentoRoutes';
import financeiroRoutes from './financeiroRoutes';
import configuracaoRoutes from './configuracaoRoutes';
import superAdminRoutes from './superAdminRoutes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/superadmin', superAdminRoutes);

const agendaRouter = Router();
agendaRouter.use('/clientes', clienteRoutes);
agendaRouter.use('/servicos', servicoRoutes);
agendaRouter.use('/financeiro', financeiroRoutes);
agendaRouter.use('/configuracoes', configuracaoRoutes);
agendaRouter.use('/', horarioRoutes);
agendaRouter.use('/', agendamentoRoutes);

router.use('/agenda', agendaRouter);

export default router;