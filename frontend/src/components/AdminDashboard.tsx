'use client';

import { useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import {
  ehHorarioDisponivelParaAdmin,
  ehHorarioPassadoLocal,
} from '@/lib/agendaTempo';
import { CalendarioMensal } from '@/components/agenda/CalendarioMensal';
import {
  AgendaModais,
  LiberarFaixaPayload,
  RecorrenciaPayload,
  ReservaPayload,
} from '@/components/agenda/AgendaModais';
import { SessaoDrawer } from '@/components/agenda/SessaoDrawer';
import type {
  FormaPagamento,
  HorarioAgenda,
  PacienteResumo,
  Servico,
  StatusPagamento,
} from '@/types';

const DIAS_SEMANA = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

const DIAS_SEMANA_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const FILTROS = [
  { id: 'todos', label: 'Todos' },
  { id: 'livre', label: 'Livres' },
  { id: 'ocupado', label: 'Ocupados' },
] as const;

const CONFIRMACAO_INFO = {
  aguardando: { label: 'Aguardando conf.', classe: 'conf-aguardando' },
  confirmado: { label: 'Confirmado', classe: 'conf-confirmado' },
  remarcar: { label: 'Pediu troca', classe: 'conf-remarcar' },
};

const PRESENCA_INFO = {
  concluida: { label: '✓ Concluída', classe: 'presenca-concluida' },
  falta: { label: '✕ Falta', classe: 'presenca-falta' },
};

function formatarDataSQL(data: Date): string {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

function obterDataLocal(): string {
  return formatarDataSQL(new Date());
}

function somarDias(dataStr: string, dias: number): string {
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  return formatarDataSQL(new Date(ano, mes - 1, dia + dias));
}

function obterInicioSemana(dataStr: string): string {
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  const data = new Date(ano, mes - 1, dia);
  const diaSemana = data.getDay();
  const diff = diaSemana === 0 ? -6 : 1 - diaSemana;
  return formatarDataSQL(new Date(ano, mes - 1, dia + diff));
}

function formatarDataCurta(dataStr?: string): string {
  if (!dataStr) return '';
  const [, mes, dia] = dataStr.split('-');
  return `${dia}/${mes}`;
}

function formatarDataCompleta(dataStr?: string): string {
  if (!dataStr) return '';
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  const data = new Date(ano, mes - 1, dia);
  const hoje = obterDataLocal();
  const prefixo = dataStr === hoje ? 'Hoje • ' : '';
  return `${prefixo}${DIAS_SEMANA[data.getDay()]}, ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${ano}`;
}

function obterStatusOcupado(status: string): boolean {
  return ['pendente', 'ocupado', 'aprovado'].includes(status);
}

function formatarHora(hora?: string): string {
  return hora?.slice(0, 5) || '';
}

function formatarMoedaCurta(centavos?: number | null): string {
  const valor = Number(centavos || 0) / 100;
  if (valor <= 0) return '';
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function montarLinkConfirmacaoWhatsApp(horario: HorarioAgenda): string | null {
  if (!horario?.cliente_telefone) return null;
  const digitos = String(horario.cliente_telefone).replace(/\D/g, '');
  if (digitos.length < 10) return null;
  const numero = digitos.length === 10 || digitos.length === 11 ? `55${digitos}` : digitos;
  const urlConfirmacao =
    horario.token_confirmacao && typeof window !== 'undefined'
      ? `${window.location.origin}/confirmar/${horario.token_confirmacao}`
      : '';
  const textoBase = `Olá ${horario.cliente_nome}, tudo bem? Passando para confirmar sua consulta em ${formatarDataCompleta(horario.data)} às ${formatarHora(horario.hora_inicio)}.`;
  const texto = urlConfirmacao
    ? `${textoBase} Confirme presença ou solicite troca em 1 clique aqui: ${urlConfirmacao}`
    : textoBase;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

interface AdminDashboardProps {
  onAtualizarPendentes?: (count: number) => void;
  onAbrirSolicitacoes?: () => void;
}

export function AdminDashboard({
  onAtualizarPendentes,
  onAbrirSolicitacoes,
}: AdminDashboardProps = {}) {
  const hoje = obterDataLocal();

  const [horarios, setHorarios] = useState<HorarioAgenda[]>([]);
  const [clientes, setClientes] = useState<PacienteResumo[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [toast, setToast] = useState<{ texto: string; tipo: 'ok' | 'erro' } | null>(null);

  const [dataSelecionada, setDataSelecionada] = useState(hoje);
  const [mesExibido, setMesExibido] = useState(() => {
    const agora = new Date();
    return new Date(agora.getFullYear(), agora.getMonth(), 1);
  });
  const [filtroStatus, setFiltroStatus] = useState<'todos' | 'livre' | 'ocupado'>('todos');
  const [modoVisualizacao, setModoVisualizacao] = useState<'dia' | 'semana'>('dia');

  const [modalAtivo, setModalAtivo] = useState<'liberar' | 'recorrencia' | 'reservar' | null>(null);
  const [dataModalInicial, setDataModalInicial] = useState(hoje);
  const [horarioParaReservar, setHorarioParaReservar] = useState<HorarioAgenda | null>(null);
  const [horarioDrawerId, setHorarioDrawerId] = useState<number | null>(null);

  const horarioDrawer = useMemo(
    () => horarios.find((h) => h.id === horarioDrawerId) || null,
    [horarios, horarioDrawerId]
  );

  function mostrarFeedback(texto: string, isErro = false) {
    setToast({
      texto: texto || (isErro ? 'Ocorreu um erro.' : 'Operação realizada.'),
      tipo: isErro ? 'erro' : 'ok',
    });
  }

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  async function carregarDados(exibirCarregamento = false) {
    if (exibirCarregamento) setCarregando(true);
    try {
      const [listaHorarios, listaClientes, listaServicos] = await Promise.all([
        api<HorarioAgenda[]>('/agenda/horarios'),
        api<PacienteResumo[]>('/agenda/clientes'),
        api<Servico[]>('/agenda/servicos'),
      ]);
      setHorarios(listaHorarios);
      setClientes(listaClientes);
      setServicos(listaServicos.filter((s) => s.ativo));
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao carregar.', true);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregarDados(true);
  }, []);

  const pendentes = useMemo(() => horarios.filter((h) => h.status === 'pendente'), [horarios]);

  useEffect(() => {
    onAtualizarPendentes?.(pendentes.length);
  }, [pendentes.length, onAtualizarPendentes]);

  const consultasHoje = useMemo(
    () => horarios.filter((h) => h.data === hoje && h.status === 'ocupado').length,
    [horarios, hoje]
  );

  const horariosLivres = useMemo(
    () => horarios.filter((h) => ehHorarioDisponivelParaAdmin(h)).length,
    [horarios]
  );

  const horariosPorData = useMemo(() => {
    return horarios.reduce<Record<string, HorarioAgenda[]>>((acc, horario) => {
      if (!acc[horario.data]) acc[horario.data] = [];
      acc[horario.data].push(horario);
      return acc;
    }, {});
  }, [horarios]);

  const dataSelecionadaPassada = dataSelecionada < hoje;

  const encerradosDoDia = useMemo(() => {
    return (horariosPorData[dataSelecionada] || []).filter(
      (h) =>
        h.status === 'encerrado' ||
        (h.status === 'livre' && ehHorarioPassadoLocal(h.data, h.hora_inicio))
    ).length;
  }, [horariosPorData, dataSelecionada]);

  const horariosDoDia = useMemo(() => {
    return (horariosPorData[dataSelecionada] || [])
      .filter((h) => {
        const encerrado =
          h.status === 'encerrado' ||
          (h.status === 'livre' &&
            ehHorarioPassadoLocal(h.data, h.hora_inicio));
        if (encerrado) return false;
        if (filtroStatus === 'livre') return ehHorarioDisponivelParaAdmin(h);
        if (filtroStatus === 'ocupado') return obterStatusOcupado(h.status);
        return true;
      })
      .slice()
      .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
  }, [horariosPorData, dataSelecionada, filtroStatus]);

  const inicioSemana = useMemo(() => obterInicioSemana(dataSelecionada), [dataSelecionada]);

  const diasDaSemana = useMemo(() => {
    return Array.from({ length: 7 }, (_, indice) => {
      const data = somarDias(inicioSemana, indice);
      const [ano, mes, diaNum] = data.split('-').map(Number);
      const diaSemanaIdx = new Date(ano, mes - 1, diaNum).getDay();
      const todosDoDia = (horariosPorData[data] || [])
        .slice()
        .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
      const filtrados = todosDoDia.filter((h) => {
        const encerrado =
          h.status === 'encerrado' ||
          (h.status === 'livre' &&
            ehHorarioPassadoLocal(h.data, h.hora_inicio));
        if (encerrado) return false;
        if (filtroStatus === 'livre') return ehHorarioDisponivelParaAdmin(h);
        if (filtroStatus === 'ocupado') return obterStatusOcupado(h.status);
        return true;
      });
      return {
        data,
        diaCurto: DIAS_SEMANA_CURTOS[diaSemanaIdx],
        dataCurta: formatarDataCurta(data),
        ehHoje: data === hoje,
        ehPassado: data < hoje,
        horarios: filtrados,
        todosDoDia,
      };
    });
  }, [inicioSemana, horariosPorData, filtroStatus, hoje]);

  const resumoSemana = useMemo(() => {
    let livres = 0;
    let ocupados = 0;
    let pendentesSemana = 0;
    diasDaSemana.forEach((dia) => {
      dia.todosDoDia.forEach((h) => {
        if (ehHorarioDisponivelParaAdmin(h)) livres++;
        else if (h.status === 'pendente') pendentesSemana++;
        else if (h.status === 'ocupado') ocupados++;
      });
    });
    return { livres, ocupados, pendentes: pendentesSemana };
  }, [diasDaSemana]);

  function alterarMes(direcao: number) {
    setMesExibido((atual) => new Date(atual.getFullYear(), atual.getMonth() + direcao, 1));
  }

  function focarData(data: string, novoFiltro: 'todos' | 'livre' | 'ocupado' | null = null) {
    const [ano, mes] = data.split('-').map(Number);
    setDataSelecionada(data);
    setMesExibido(new Date(ano, mes - 1, 1));
    if (novoFiltro) setFiltroStatus(novoFiltro);
  }

  function selecionarDia(data: string) {
    setDataSelecionada(data);
    setFiltroStatus('todos');
  }

  function abrirDiaNaAgenda(data: string) {
    focarData(data);
    setModoVisualizacao('dia');
  }

  function alterarSemana(deslocamento: number) {
    focarData(somarDias(dataSelecionada, deslocamento * 7));
  }

  function irParaHoje() {
    focarData(hoje);
  }

  function atalhoConsultasHoje() {
    focarData(hoje, 'ocupado');
    setModoVisualizacao('dia');
  }

  function atalhoHorariosLivres() {
    if (dataSelecionada < hoje) focarData(hoje, 'livre');
    else setFiltroStatus('livre');
  }

  function abrirModalLiberar(data = dataSelecionada) {
    setDataModalInicial(data >= hoje ? data : hoje);
    setHorarioParaReservar(null);
    setModalAtivo('liberar');
  }

  function abrirModalRecorrencia(data = dataSelecionada) {
    setDataModalInicial(data >= hoje ? data : hoje);
    setHorarioParaReservar(null);
    setModalAtivo('recorrencia');
  }

  function abrirModalReserva(horario: HorarioAgenda) {
    setHorarioDrawerId(null);
    setHorarioParaReservar(horario);
    setModalAtivo('reservar');
  }

  function fecharModal() {
    if (!enviando) {
      setModalAtivo(null);
      setHorarioParaReservar(null);
    }
  }

  async function handleLiberarFaixa({
    modoLiberar,
    dataFaixa,
    inicioFaixa,
    fimFaixa,
    duracao,
    diasGrade,
    semanasGrade,
    qtdBlocosPreview,
  }: LiberarFaixaPayload) {
    if (!dataFaixa || qtdBlocosPreview === 0) {
      mostrarFeedback('Verifique a data e os horários informados.', true);
      return;
    }
    if (modoLiberar === 'grade' && diasGrade.length === 0) {
      mostrarFeedback('Selecione pelo menos um dia da semana.', true);
      return;
    }

    setEnviando(true);
    try {
      const res =
        modoLiberar === 'grade'
          ? await api<{ message?: string }>('/agenda/disponibilidade-lote', {
              method: 'POST',
              body: JSON.stringify({
                data_inicio: dataFaixa,
                dias_semana: diasGrade,
                semanas: semanasGrade,
                hora_inicio: inicioFaixa,
                hora_fim: fimFaixa,
                duracao_minutos: duracao,
              }),
            })
          : await api<{ message?: string }>('/agenda/disponibilidade', {
              method: 'POST',
              body: JSON.stringify({
                data: dataFaixa,
                hora_inicio: inicioFaixa,
                hora_fim: fimFaixa,
                duracao_minutos: duracao,
              }),
            });

      mostrarFeedback(res.message || 'Horários liberados com sucesso.');
      focarData(dataFaixa, 'todos');
      setModalAtivo(null);
      await carregarDados();
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao liberar.', true);
    } finally {
      setEnviando(false);
    }
  }

  async function handleCriarRecorrencia(payload: RecorrenciaPayload) {
    if (!payload.cliente_id || !payload.data_inicio || !payload.valido) {
      mostrarFeedback('Verifique os dados da reserva recorrente.', true);
      return;
    }
    if (payload.hora_fim <= payload.hora_inicio) {
      mostrarFeedback('O horário final deve ser maior que o inicial.', true);
      return;
    }
    setEnviando(true);
    try {
      const res = await api<{ message?: string }>('/agenda/recorrencia', {
        method: 'POST',
        body: JSON.stringify({
          cliente_id: payload.cliente_id,
          servico_id: payload.servico_id,
          data_inicio: payload.data_inicio,
          hora_inicio: payload.hora_inicio,
          hora_fim: payload.hora_fim,
          intervalo_dias: payload.intervalo_dias,
          quantidade_sessoes: payload.quantidade_sessoes,
          mensagem_admin: payload.mensagem_admin,
        }),
      });
      mostrarFeedback(res.message || 'Reserva recorrente criada com sucesso.');
      focarData(payload.data_inicio, 'todos');
      setModalAtivo(null);
      await carregarDados();
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao criar.', true);
    } finally {
      setEnviando(false);
    }
  }

  async function handleReservarHorario(payload: ReservaPayload) {
    if (!payload.horario_id || !payload.cliente_id) {
      mostrarFeedback('Selecione um paciente para concluir a reserva.', true);
      return;
    }
    setEnviando(true);
    try {
      const res = await api<{ message?: string }>('/agenda/reservar', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      mostrarFeedback(res.message || 'Horário reservado com sucesso.');
      setHorarioParaReservar(null);
      setModalAtivo(null);
      await carregarDados();
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao reservar.', true);
    } finally {
      setEnviando(false);
    }
  }

  async function handleSalvarEdicao(
    horarioId: number,
    { data, hora_inicio, hora_fim }: { data: string; hora_inicio: string; hora_fim: string }
  ): Promise<boolean> {
    if (!data || !hora_inicio || !hora_fim || hora_fim <= hora_inicio) {
      mostrarFeedback('Verifique a data e os horários informados.', true);
      return false;
    }
    setEnviando(true);
    try {
      await api(`/agenda/horarios/${horarioId}`, {
        method: 'PATCH',
        body: JSON.stringify({ nova_data: data, nova_hora_inicio: hora_inicio, nova_hora_fim: hora_fim }),
      });
      mostrarFeedback('Ocorrência atualizada com sucesso.');
      if (data !== dataSelecionada) focarData(data, 'todos');
      await carregarDados();
      return true;
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao atualizar.', true);
      return false;
    } finally {
      setEnviando(false);
    }
  }

  async function handleRemarcarSessao(
    agendamentoId: number,
    novoHorarioId: number
  ): Promise<boolean> {
    setEnviando(true);
    try {
      const res = await api<{
        message?: string;
        novo_horario?: { id: number; data: string };
      }>(`/agenda/agendamentos/${agendamentoId}/remarcar`, {
        method: 'PATCH',
        body: JSON.stringify({ novo_horario_id: novoHorarioId }),
      });
      mostrarFeedback(res.message || 'Sessão remarcada com sucesso.');
      if (res.novo_horario?.data && res.novo_horario.data !== dataSelecionada) {
        focarData(res.novo_horario.data, 'todos');
      }
      setHorarioDrawerId(novoHorarioId);
      await carregarDados();
      return true;
    } catch (err) {
      mostrarFeedback(
        err instanceof Error ? err.message : 'Erro ao remarcar sessão.',
        true
      );
      return false;
    } finally {
      setEnviando(false);
    }
  }

  async function handleCancelarHorario(horarioId: number): Promise<boolean> {
    setEnviando(true);
    try {
      await api(`/agenda/horarios/${horarioId}`, {
        method: 'PATCH',
        body: JSON.stringify({ cancelar: true }),
      });
      mostrarFeedback('Horário removido da agenda.');
      await carregarDados();
      return true;
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao excluir.', true);
      return false;
    } finally {
      setEnviando(false);
    }
  }

  async function handleDesmarcarHorario(horarioId: number): Promise<boolean> {
    setEnviando(true);
    try {
      const res = await api<{ message?: string }>(`/agenda/horarios/${horarioId}/desmarcar`, { method: 'PATCH' });
      mostrarFeedback(res.message || 'Consulta desmarcada e vaga liberada.');
      await carregarDados();
      return true;
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao desmarcar.', true);
      return false;
    } finally {
      setEnviando(false);
    }
  }

  async function handleEncerrarRecorrencia(grupoId: string, aPartirDe: string): Promise<boolean> {
    setEnviando(true);
    try {
      const res = await api<{ message?: string }>(`/agenda/recorrencia/${grupoId}/encerrar`, {
        method: 'PATCH',
        body: JSON.stringify({ a_partir_de: aPartirDe, liberar_vagas: true }),
      });
      mostrarFeedback(res.message || 'Série recorrente encerrada e vagas liberadas.');
      await carregarDados();
      return true;
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao encerrar.', true);
      return false;
    } finally {
      setEnviando(false);
    }
  }

  async function handleAlternarConfirmacao(horario: HorarioAgenda) {
    if (!horario.agendamento_id) return;
    const proximoStatus = horario.confirmacao_status === 'confirmado' ? 'aguardando' : 'confirmado';
    setEnviando(true);
    try {
      const res = await api<{ message?: string }>(`/agenda/agendamentos/${horario.agendamento_id}/confirmacao`, {
        method: 'PATCH',
        body: JSON.stringify({ confirmacao_status: proximoStatus }),
      });
      mostrarFeedback(res.message || 'Status de confirmação atualizado.');
      await carregarDados();
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao atualizar.', true);
    } finally {
      setEnviando(false);
    }
  }

  async function handleCopiarLinkConfirmacao(token?: string | null) {
    if (!token) return;
    const url = `${window.location.origin}/confirmar/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      mostrarFeedback('Link de confirmação copiado!');
    } catch {
      mostrarFeedback(`Link: ${url}`);
    }
  }

  async function handleRegistrarPresenca(horario: HorarioAgenda, statusAlvo: 'concluida' | 'falta') {
    if (!horario.agendamento_id) return;
    const proximoStatus = horario.presenca_status === statusAlvo ? 'pendente' : statusAlvo;
    setEnviando(true);
    try {
      const res = await api<{ message?: string }>(`/agenda/agendamentos/${horario.agendamento_id}/presenca`, {
        method: 'PATCH',
        body: JSON.stringify({ presenca_status: proximoStatus }),
      });
      mostrarFeedback(res.message || 'Comparecimento atualizado.');
      await carregarDados();
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao registrar.', true);
    } finally {
      setEnviando(false);
    }
  }

  async function handleSalvarNota(agendamentoId: number, notaPrivada: string) {
    if (!agendamentoId) return;
    setEnviando(true);
    try {
      const res = await api<{ message?: string }>(`/agenda/agendamentos/${agendamentoId}/nota`, {
        method: 'PATCH',
        body: JSON.stringify({ nota_privada: notaPrivada }),
      });
      mostrarFeedback(res.message || 'Anotação privada salva.');
      await carregarDados();
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao salvar.', true);
    } finally {
      setEnviando(false);
    }
  }

  async function handleAtualizarPagamento(
    agendamentoId: number,
    payload: {
      pagamento_status?: StatusPagamento;
      forma_pagamento?: FormaPagamento | null;
      valor_cobrado_centavos?: number;
    }
  ): Promise<boolean> {
    if (!agendamentoId) return false;
    setEnviando(true);
    try {
      const res = await api<{ message?: string }>(`/agenda/agendamentos/${agendamentoId}/pagamento`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      mostrarFeedback(res.message || 'Pagamento atualizado.');
      await carregarDados();
      return true;
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao atualizar.', true);
      return false;
    } finally {
      setEnviando(false);
    }
  }
  const horariosLivresFuturos = useMemo(() => {
    return horarios
      .filter(
        (h) =>
          h.status === 'livre' &&
          !ehHorarioPassadoLocal(h.data, h.hora_inicio)
      )
      .slice()
      .sort((a, b) => {
        const d = a.data.localeCompare(b.data);
        return d !== 0 ? d : a.hora_inicio.localeCompare(b.hora_inicio);
      });
  }, [horarios]);

  const filtroHojeAtivo =
    modoVisualizacao === 'dia' &&
    dataSelecionada === hoje &&
    filtroStatus === 'ocupado';

  return (
    <div>
      {toast && (
        <div className={`toast-flutuante ${toast.tipo === 'erro' ? 'toast-erro' : 'toast-ok'}`}>
          <span>{toast.texto}</span>
          <button type="button" onClick={() => setToast(null)} className="toast-close" aria-label="Fechar notificação">✕</button>
        </div>
      )}

      <section className="top-action-bar">
        <div className="metrics-group">
          <button type="button" className={`metric-pill metric-pill-btn ${pendentes.length > 0 ? 'alerta' : ''}`} onClick={() => onAbrirSolicitacoes?.()} title="Abrir fila de solicitações pendentes">
            <span>Aguardando aprovação</span>
            <strong>{pendentes.length}</strong>
            {pendentes.length > 0 && <span className="metric-pill-cta">Revisar ›</span>}
          </button>

          <button type="button" className={`metric-pill metric-pill-btn ${filtroHojeAtivo ? 'ativo' : ''}`} onClick={atalhoConsultasHoje} title="Ir para as consultas ocupadas de hoje">
            <span>Consultas hoje</span>
            <strong>{consultasHoje}</strong>
          </button>

          <button type="button" className={`metric-pill metric-pill-btn ${filtroStatus === 'livre' ? 'ativo' : ''}`} onClick={atalhoHorariosLivres} title="Filtrar horários livres">
            <span>Horários livres</span>
            <strong>{horariosLivres}</strong>
          </button>
        </div>

        <div className="cta-group">
          <div className="view-switch" role="tablist" aria-label="Modo de visualização da agenda">
            <button type="button" role="tab" aria-selected={modoVisualizacao === 'dia'} className={`view-switch-btn ${modoVisualizacao === 'dia' ? 'ativo' : ''}`} onClick={() => setModoVisualizacao('dia')}>Dia</button>
            <button type="button" role="tab" aria-selected={modoVisualizacao === 'semana'} className={`view-switch-btn ${modoVisualizacao === 'semana' ? 'ativo' : ''}`} onClick={() => setModoVisualizacao('semana')}>Semana</button>
          </div>
          <button type="button" className="btn-outline-royal" onClick={() => abrirModalRecorrencia()}>↻ Recorrência</button>
          <button type="button" className="btn-royal" style={{ width: 'auto', margin: 0 }} onClick={() => abrirModalLiberar()}>+ Liberar horários</button>
        </div>
      </section>

      {modoVisualizacao === 'semana' ? (
        <section className="card-white view-enter" key="modo-semana">
          <div className="week-toolbar">
            <div>
              <h3 className="section-title" style={{ marginBottom: '4px' }}>Agenda da semana</h3>
              <p className="section-subtitle" style={{ marginTop: 0, marginBottom: 0 }}>
                {formatarDataCurta(diasDaSemana[0]?.data)} a {formatarDataCurta(diasDaSemana[6]?.data)}/{inicioSemana.slice(0, 4)}
                {' • '}{resumoSemana.ocupados} ocupado(s), {resumoSemana.pendentes} pendente(s) e {resumoSemana.livres} livre(s)
              </p>
            </div>
            <div className="week-controls">
              <div className="week-nav-group">
                <button type="button" className="btn-neutro" onClick={() => alterarSemana(-1)}>‹ Anterior</button>
                <button type="button" className="btn-neutro" onClick={irParaHoje}>Hoje</button>
                <button type="button" className="btn-neutro" onClick={() => alterarSemana(1)}>Próxima ›</button>
              </div>
              <div className="filter-pills">
                {FILTROS.map((filtro) => (
                  <button type="button" key={filtro.id} className={`filter-pill ${filtroStatus === filtro.id ? 'ativo' : ''}`} onClick={() => setFiltroStatus(filtro.id)}>{filtro.label}</button>
                ))}
              </div>
            </div>
          </div>

          {carregando ? (
            <div className="empty-state">Carregando semana...</div>
          ) : (
            <div className="week-grid-wrap">
              <div className="week-grid">
                {diasDaSemana.map((dia) => (
                  <div
                    key={dia.data}
                    className={`week-col ${dia.ehHoje ? 'hoje' : ''} ${dia.ehPassado ? 'passado' : ''}`}
                  >
                    <div className="week-col-header">
                      <button type="button" className="week-col-title-btn" onClick={() => abrirDiaNaAgenda(dia.data)} title="Abrir detalhes deste dia">
                        <span className="week-col-day">{dia.diaCurto}</span>
                        <strong className="week-col-date">{dia.dataCurta}</strong>
                        {dia.ehHoje && <span className="week-today-badge">Hoje</span>}
                      </button>
                      {!dia.ehPassado && (
                        <button type="button" className="week-add-btn" onClick={() => abrirModalLiberar(dia.data)} title={`Liberar horários em ${dia.dataCurta}`} aria-label={`Liberar horários em ${dia.dataCurta}`}>+</button>
                      )}
                    </div>

                    <div className="week-col-body">
                      {dia.horarios.length === 0 ? (
                        <div className="week-empty">
                          {dia.ehPassado ? 'Agenda encerrada' : 'Sem horários'}
                        </div>
                      ) : (
                        dia.horarios.map((h) => {
                          const presencaInfo = h.status === 'ocupado' && h.agendamento_id && h.presenca_status && h.presenca_status !== 'pendente'
                            ? PRESENCA_INFO[h.presenca_status]
                            : null;
                          const confInfo = h.status === 'ocupado' && h.agendamento_id && !presencaInfo
                            ? CONFIRMACAO_INFO[h.confirmacao_status || 'aguardando']
                            : null;
                          const estadoPrincipal = presencaInfo || confInfo;
                          return (
                            <div
                              key={h.id}
                              role="button"
                              tabIndex={0}
                              className={`week-slot week-slot-clickable slot-status-${h.status}`}
                              onClick={() => setHorarioDrawerId(h.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setHorarioDrawerId(h.id);
                                }
                              }}
                              title="Clique para abrir detalhes e ações"
                            >
                              <div className="week-slot-top">
                                <span className="slot-hora">{formatarHora(h.hora_inicio)} – {formatarHora(h.hora_fim)}</span>
                                {h.recorrente && <span className="tag-recorrente" title="Sessão recorrente">↻</span>}
                              </div>
                              <div className="week-slot-body">
                                {h.cliente_nome ? <span className="slot-paciente">{h.cliente_nome}</span> : <span className="slot-vago">Disponível</span>}
                              </div>
                              {h.servico_nome && <div className="week-slot-service">{h.servico_nome}</div>}
                              <div className="week-slot-footer">
                                {h.status === 'livre' ? (
                                  <>
                                    <span className="badge-pill badge-livre">livre</span>
                                    <button type="button" className="week-slot-action primary" onClick={(e) => { e.stopPropagation(); abrirModalReserva(h); }}>Agendar</button>
                                  </>
                                ) : h.status === 'pendente' ? (
                                  <>
                                    <span className="badge-pill badge-pendente">pendente</span>
                                    <button type="button" className="week-slot-action primary" onClick={(e) => { e.stopPropagation(); onAbrirSolicitacoes?.(); }}>Revisar ›</button>
                                  </>
                                ) : (
                                  <>
                                    {estadoPrincipal ? (
                                      <span className={`conf-pill ${estadoPrincipal.classe}`}>{estadoPrincipal.label}</span>
                                    ) : (
                                      <span className={`badge-pill badge-${h.status}`}>{h.status}</span>
                                    )}
                                    <span className="week-slot-chevron" aria-hidden="true">›</span>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="grid-dashboard view-enter" key="modo-dia">
          <CalendarioMensal
            mesExibido={mesExibido}
            dataSelecionada={dataSelecionada}
            hoje={hoje}
            horariosPorData={horariosPorData}
            onAlterarMes={alterarMes}
            onSelecionarDia={selecionarDia}
            onIrParaHoje={irParaHoje}
          />

          <div className="card-white">
            <div className="agenda-toolbar">
              <div>
                <h3 className="section-title">Agenda do dia</h3>
                <p className="section-subtitle">{formatarDataCompleta(dataSelecionada)}</p>
              </div>
              <div className="filter-pills">
                {FILTROS.map((filtro) => (
                  <button type="button" key={filtro.id} className={`filter-pill ${filtroStatus === filtro.id ? 'ativo' : ''}`} onClick={() => setFiltroStatus(filtro.id)}>{filtro.label}</button>
                ))}
              </div>
            </div>

            {!carregando && (dataSelecionadaPassada || encerradosDoDia > 0) && (
              <div className="agenda-closed-banner">
                {dataSelecionadaPassada ? (
                  <>
                    <strong>Agenda encerrada</strong> — datas passadas não aceitam novos agendamentos
                    {horariosDoDia.length > 0
                      ? ' (exibindo atendimentos registrados para histórico, presença e pagamento).'
                      : '.'}
                    {encerradosDoDia > 0 &&
                      ` ${encerradosDoDia} vaga(s) não preenchida(s) encerrada(s) automaticamente.`}
                  </>
                ) : (
                  <>
                    {encerradosDoDia} horário(s) anterior(es) de hoje já passaram e foram encerrados automaticamente.
                  </>
                )}
              </div>
            )}

            {carregando ? (
              <div className="empty-state">Carregando agenda...</div>
            ) : horariosDoDia.length === 0 ? (
              <div className="empty-state">
                {dataSelecionadaPassada ? (
                  <p>
                    Agenda encerrada — nenhum atendimento foi registrado neste dia.
                  </p>
                ) : (
                  <>
                    <p>Nenhum horário encontrado para esta data e filtro.</p>
                    <button
                      type="button"
                      className="btn-royal"
                      style={{ width: 'auto', marginTop: '12px' }}
                      onClick={() => abrirModalLiberar()}
                    >
                      + Liberar horários neste dia
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div>
                {horariosDoDia.map((h) => {
                  const presencaInfo = h.status === 'ocupado' && h.agendamento_id && h.presenca_status && h.presenca_status !== 'pendente'
                    ? PRESENCA_INFO[h.presenca_status]
                    : null;
                  const confInfo = h.status === 'ocupado' && h.agendamento_id && !presencaInfo
                    ? CONFIRMACAO_INFO[h.confirmacao_status || 'aguardando']
                    : null;
                  const estadoPrincipal = presencaInfo || confInfo;
                  return (
                    <div
                      key={h.id}
                      role="button"
                      tabIndex={0}
                      className={`slot-bar slot-bar-clickable slot-status-${h.status}`}
                      onClick={() => setHorarioDrawerId(h.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setHorarioDrawerId(h.id);
                        }
                      }}
                      title="Clique para abrir detalhes e gerenciar este horário"
                    >
                      <div className="slot-main">
                        <div className="slot-main-top">
                          <span className="slot-hora">{formatarHora(h.hora_inicio)} – {formatarHora(h.hora_fim)}</span>
                          {h.cliente_nome ? <span className="slot-paciente">{h.cliente_nome}</span> : <span className="slot-vago">Horário disponível</span>}
                          {h.recorrente && <span className="tag-recorrente" title="Sessão recorrente">↻ Recorrente</span>}
                        </div>
                        {h.servico_nome && (
                          <span className="slot-meta-sub">
                            {h.servico_nome}{(h.servico_valor_centavos || 0) > 0 ? ` • ${formatarMoedaCurta(h.servico_valor_centavos)}` : ''}
                          </span>
                        )}
                      </div>
                      <div className="slot-actions">
                        {h.status === 'livre' ? (
                          <>
                            <button type="button" className="btn-agendar" onClick={(e) => { e.stopPropagation(); abrirModalReserva(h); }}>Agendar</button>
                            <span className="slot-chevron" aria-hidden="true">›</span>
                          </>
                        ) : h.status === 'pendente' ? (
                          <>
                            <span className="badge-pill badge-pendente">Pendente</span>
                            <button type="button" className="btn-neutro" onClick={(e) => { e.stopPropagation(); onAbrirSolicitacoes?.(); }}>Revisar ›</button>
                          </>
                        ) : (
                          <>
                            {estadoPrincipal ? (
                              <span className={`conf-pill ${estadoPrincipal.classe}`}>{estadoPrincipal.label}</span>
                            ) : (
                              <span className={`badge-pill badge-${h.status}`}>{h.status}</span>
                            )}
                            <span className="slot-chevron" aria-hidden="true">Detalhes ›</span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {modalAtivo && (
        <AgendaModais
          key={`${modalAtivo}-${dataModalInicial}-${horarioParaReservar?.id || ''}`}
          modalAtivo={modalAtivo}
          dataInicial={dataModalInicial}
          horarioParaReservar={horarioParaReservar}
          hoje={hoje}
          clientes={clientes}
          servicos={servicos}
          enviando={enviando}
          somarDias={somarDias}
          formatarDataCompleta={formatarDataCompleta}
          formatarHora={formatarHora}
          formatarMoedaCurta={formatarMoedaCurta}
          onFechar={fecharModal}
          onLiberarFaixa={handleLiberarFaixa}
          onCriarRecorrencia={handleCriarRecorrencia}
          onReservarHorario={handleReservarHorario}
        />
      )}

      {horarioDrawer && (
        <SessaoDrawer
          key={horarioDrawer.id}
          horario={horarioDrawer}
          horariosLivresFuturos={horariosLivresFuturos}
          enviando={enviando}
          formatarDataCompleta={formatarDataCompleta}
          montarLinkConfirmacaoWhatsApp={montarLinkConfirmacaoWhatsApp}
          onFechar={() => setHorarioDrawerId(null)}
          onAbrirReserva={abrirModalReserva}
          onAbrirSolicitacoes={onAbrirSolicitacoes}
          onAlternarConfirmacao={handleAlternarConfirmacao}
          onCopiarLink={handleCopiarLinkConfirmacao}
          onRegistrarPresenca={handleRegistrarPresenca}
          onAtualizarPagamento={handleAtualizarPagamento}
          onSalvarNota={handleSalvarNota}
          onSalvarEdicao={handleSalvarEdicao}
          onRemarcarSessao={handleRemarcarSessao}
          onDesmarcar={handleDesmarcarHorario}
          onEncerrarRecorrencia={handleEncerrarRecorrencia}
          onExcluirHorario={handleCancelarHorario}
        />
      )}
    </div>
  );
}