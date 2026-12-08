import { useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';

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
];

const CONFIRMACAO_INFO = {
  aguardando: { label: 'Aguardando conf.', classe: 'conf-aguardando' },
  confirmado: { label: 'Confirmado', classe: 'conf-confirmado' },
  remarcar: { label: 'Pediu troca', classe: 'conf-remarcar' },
};

const TEMPLATES_RECUSA = [
  'Horário indisponível no momento.',
  'Imprevisto na agenda. Por favor, escolha outro horário.',
  'Necessário reagendar para outro dia.',
  'Horário reservado para acompanhamento recorrente.',
];

function montarLinkConfirmacaoWhatsApp(horario) {
  if (!horario?.cliente_telefone) return null;
  const digitos = String(horario.cliente_telefone).replace(/\D/g, '');
  if (digitos.length < 10) return null;

  const numero =
    digitos.length === 10 || digitos.length === 11 ? `55${digitos}` : digitos;

  const urlConfirmacao = horario.token_confirmacao
    ? `${window.location.origin}/confirmar/${horario.token_confirmacao}`
    : '';

  const textoBase = `Olá ${horario.cliente_nome}, tudo bem? Passando para confirmar sua consulta em ${formatarDataCompleta(horario.data)} às ${formatarHora(horario.hora_inicio)}.`;
  const texto = urlConfirmacao
    ? `${textoBase} Confirme presença ou solicite troca em 1 clique aqui: ${urlConfirmacao}`
    : textoBase;

  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

function formatarDataSQL(data) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');

  return `${ano}-${mes}-${dia}`;
}

function obterDataLocal() {
  return formatarDataSQL(new Date());
}

function somarDias(dataStr, dias) {
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  return formatarDataSQL(new Date(ano, mes - 1, dia + dias));
}

function obterInicioSemana(dataStr) {
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  const data = new Date(ano, mes - 1, dia);
  const diaSemana = data.getDay();
  const diff = diaSemana === 0 ? -6 : 1 - diaSemana;

  return formatarDataSQL(new Date(ano, mes - 1, dia + diff));
}

function formatarDataCurta(dataStr) {
  if (!dataStr) return '';
  const [, mes, dia] = dataStr.split('-');
  return `${dia}/${mes}`;
}

function formatarDataCompleta(dataStr) {
  if (!dataStr) return '';

  const [ano, mes, dia] = dataStr.split('-').map(Number);
  const data = new Date(ano, mes - 1, dia);
  const hoje = obterDataLocal();

  const prefixo = dataStr === hoje ? 'Hoje • ' : '';

  return `${prefixo}${DIAS_SEMANA[data.getDay()]}, ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${ano}`;
}

function calcularQtdBlocos(inicio, fim, duracaoMin) {
  if (!inicio || !fim || !duracaoMin || duracaoMin <= 0) {
    return 0;
  }

  const [h1, m1] = inicio.split(':').map(Number);
  const [h2, m2] = fim.split(':').map(Number);

  const minutosInicio = h1 * 60 + m1;
  const minutosFim = h2 * 60 + m2;
  const diferenca = minutosFim - minutosInicio;

  return diferenca > 0 ? Math.floor(diferenca / duracaoMin) : 0;
}

function calcularInfoRecorrencia(
  dataStr,
  intervaloDias = 7,
  qtdSessoes = null
) {
  if (!dataStr) return null;

  const [ano, mes, dia] = dataStr.split('-').map(Number);
  const dataInicio = new Date(Date.UTC(ano, mes - 1, dia));
  const diaSemana = DIAS_SEMANA[new Date(ano, mes - 1, dia).getDay()];

  if (qtdSessoes && qtdSessoes > 0) {
    const ultimaDataStr = somarDias(dataStr, (qtdSessoes - 1) * intervaloDias);
    const [uAno, uMes, uDia] = ultimaDataStr.split('-');

    return {
      diaSemana,
      sessoes: qtdSessoes,
      ultimaDataBR: `${uDia}/${uMes}/${uAno}`,
      ateFimDoAno: false,
    };
  }

  const fimAno = new Date(Date.UTC(ano, 11, 31));
  if (dataInicio > fimAno) return null;

  const diferencaDias = Math.floor(
    (fimAno.getTime() - dataInicio.getTime()) / 86400000
  );
  const sessoes = Math.floor(diferencaDias / intervaloDias) + 1;
  const ultimaDataStr = somarDias(dataStr, (sessoes - 1) * intervaloDias);
  const [uAno, uMes, uDia] = ultimaDataStr.split('-');

  return {
    diaSemana,
    sessoes,
    ultimaDataBR: `${uDia}/${uMes}/${uAno}`,
    ateFimDoAno: true,
  };
}

function obterStatusOcupado(status) {
  return ['pendente', 'ocupado', 'aprovado'].includes(status);
}

function formatarHora(hora) {
  return hora?.slice(0, 5) || '';
}

export function AdminDashboard() {
  const hoje = obterDataLocal();

  const [horarios, setHorarios] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);

  const [toast, setToast] = useState(null);
  const [modalAtivo, setModalAtivo] = useState(null);

  // Calendário
  const [dataSelecionada, setDataSelecionada] = useState(hoje);
  const [mesExibido, setMesExibido] = useState(() => {
    const agora = new Date();
    return new Date(agora.getFullYear(), agora.getMonth(), 1);
  });

  // Filtro e modo de visualização da agenda
  const [filtroStatus, setFiltroStatus] = useState('todos');
  const [modoVisualizacao, setModoVisualizacao] = useState('dia');

  // Formulário de disponibilidade (dia único ou grade semanal)
  const [modoLiberar, setModoLiberar] = useState('unico');
  const [dataFaixa, setDataFaixa] = useState(hoje);
  const [inicioFaixa, setInicioFaixa] = useState('08:00');
  const [fimFaixa, setFimFaixa] = useState('12:00');
  const [duracao, setDuracao] = useState(60);
  const [diasGrade, setDiasGrade] = useState([1, 2, 3, 4, 5]);
  const [semanasGrade, setSemanasGrade] = useState(4);

  // Formulário de recorrência
  const [clienteId, setClienteId] = useState('');
  const [dataRecorrencia, setDataRecorrencia] = useState(hoje);
  const [inicioRecorrencia, setInicioRecorrencia] = useState('09:00');
  const [fimRecorrencia, setFimRecorrencia] = useState('10:00');
  const [intervaloRecorrencia, setIntervaloRecorrencia] = useState(7);
  const [qtdSessoesRecorrencia, setQtdSessoesRecorrencia] = useState(null);
  const [msgRecorrencia, setMsgRecorrencia] = useState('');

  // Formulário de reserva avulsa (encaixe)
  const [horarioParaReservar, setHorarioParaReservar] = useState(null);
  const [clienteReservaId, setClienteReservaId] = useState('');
  const [msgReserva, setMsgReserva] = useState('');

  // Solicitações
  const [mensagensResposta, setMensagensResposta] = useState({});
  const [solicitacaoParaRecusar, setSolicitacaoParaRecusar] = useState(null);
  const [motivoRecusa, setMotivoRecusa] = useState('');

  // Edição e cancelamento
  const [editandoId, setEditandoId] = useState(null);
  const [editData, setEditData] = useState('');
  const [editInicio, setEditInicio] = useState('');
  const [editFim, setEditFim] = useState('');
  const [confirmandoExclusaoId, setConfirmandoExclusaoId] = useState(null);
  const [confirmandoDesmarcarId, setConfirmandoDesmarcarId] = useState(null);

  const qtdBlocosPreview = calcularQtdBlocos(
    inicioFaixa,
    fimFaixa,
    Number(duracao)
  );

  const previewGrade = useMemo(() => {
    if (!dataFaixa || diasGrade.length === 0 || qtdBlocosPreview === 0) {
      return null;
    }

    const totalDias = semanasGrade * 7;
    let diasSelecionados = 0;
    let ultimaData = dataFaixa;

    for (let i = 0; i < totalDias; i++) {
      const dataStr = somarDias(dataFaixa, i);
      const [ano, mes, dia] = dataStr.split('-').map(Number);
      const diaSem = new Date(ano, mes - 1, dia).getDay();
      if (diasGrade.includes(diaSem)) {
        diasSelecionados++;
        ultimaData = dataStr;
      }
    }

    const [uAno, uMes, uDia] = ultimaData.split('-');
    return {
      diasSelecionados,
      totalBlocos: diasSelecionados * qtdBlocosPreview,
      ultimaDataBR: `${uDia}/${uMes}/${uAno}`,
    };
  }, [dataFaixa, diasGrade, semanasGrade, qtdBlocosPreview]);

  function alternarDiaGrade(diaIndice) {
    setDiasGrade((atual) =>
      atual.includes(diaIndice)
        ? atual.filter((d) => d !== diaIndice)
        : [...atual, diaIndice].sort((a, b) => a - b)
    );
  }

  const infoRecorrencia = calcularInfoRecorrencia(
    dataRecorrencia,
    intervaloRecorrencia,
    qtdSessoesRecorrencia
  );

  function mostrarFeedback(texto, isErro = false) {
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
    if (exibirCarregamento) {
      setCarregando(true);
    }

    try {
      const [listaHorarios, listaClientes] = await Promise.all([
        api('/agenda/horarios'),
        api('/agenda/clientes'),
      ]);

      setHorarios(listaHorarios);
      setClientes(listaClientes);

      if (listaClientes.length > 0 && !clienteId) {
        setClienteId(String(listaClientes[0].id));
      }
    } catch (err) {
      mostrarFeedback(err.message, true);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregarDados(true);
    // A carga inicial deve ocorrer apenas uma vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Indicadores do painel
  const pendentes = useMemo(
    () => horarios.filter((h) => h.status === 'pendente'),
    [horarios]
  );

  const consultasHoje = useMemo(
    () =>
      horarios.filter(
        (h) =>
          h.data === hoje &&
          (h.status === 'ocupado' || h.status === 'aprovado')
      ).length,
    [horarios, hoje]
  );

  const horariosLivres = useMemo(
    () =>
      horarios.filter((h) => h.data >= hoje && h.status === 'livre').length,
    [horarios, hoje]
  );

  // Horários do dia selecionado
  const horariosDoDia = useMemo(() => {
    return horarios
      .filter((h) => {
        if (h.data !== dataSelecionada) return false;

        if (filtroStatus === 'livre') {
          return h.status === 'livre';
        }

        if (filtroStatus === 'ocupado') {
          return obterStatusOcupado(h.status);
        }

        return true;
      })
      .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
  }, [horarios, dataSelecionada, filtroStatus]);

  // Informações utilizadas para marcar os dias no calendário
  const horariosPorData = useMemo(() => {
    return horarios.reduce((acumulador, horario) => {
      if (!acumulador[horario.data]) {
        acumulador[horario.data] = [];
      }

      acumulador[horario.data].push(horario);

      return acumulador;
    }, {});
  }, [horarios]);

  // Navegação do calendário
  function alterarMes(direcao) {
    setMesExibido((atual) => {
      return new Date(
        atual.getFullYear(),
        atual.getMonth() + direcao,
        1
      );
    });
  }

  function selecionarDia(data) {
    setDataSelecionada(data);
    setFiltroStatus('todos');
  }

  function abrirDiaNaAgenda(data) {
    const [ano, mes] = data.split('-').map(Number);
    setDataSelecionada(data);
    setMesExibido(new Date(ano, mes - 1, 1));
    setModoVisualizacao('dia');
  }

  function alterarSemana(deslocamento) {
    const novaData = somarDias(dataSelecionada, deslocamento * 7);
    const [ano, mes] = novaData.split('-').map(Number);
    setDataSelecionada(novaData);
    setMesExibido(new Date(ano, mes - 1, 1));
  }

  function irParaHoje() {
    const [ano, mes] = hoje.split('-').map(Number);
    setDataSelecionada(hoje);
    setMesExibido(new Date(ano, mes - 1, 1));
  }

  const inicioSemana = useMemo(
    () => obterInicioSemana(dataSelecionada),
    [dataSelecionada]
  );

  const diasDaSemana = useMemo(() => {
    return Array.from({ length: 7 }, (_, indice) => {
      const data = somarDias(inicioSemana, indice);
      const [ano, mes, diaNum] = data.split('-').map(Number);
      const diaSemanaIdx = new Date(ano, mes - 1, diaNum).getDay();
      const todosDoDia = (horariosPorData[data] || [])
        .slice()
        .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));

      const filtrados = todosDoDia.filter((h) => {
        if (filtroStatus === 'livre') return h.status === 'livre';
        if (filtroStatus === 'ocupado') return obterStatusOcupado(h.status);
        return true;
      });

      return {
        data,
        diaCurto: DIAS_SEMANA_CURTOS[diaSemanaIdx],
        dataCurta: formatarDataCurta(data),
        ehHoje: data === hoje,
        selecionado: data === dataSelecionada,
        horarios: filtrados,
        todosDoDia,
      };
    });
  }, [inicioSemana, horariosPorData, filtroStatus, hoje, dataSelecionada]);

  const resumoSemana = useMemo(() => {
    let livres = 0;
    let ocupados = 0;
    let pendentesSemana = 0;

    diasDaSemana.forEach((dia) => {
      dia.todosDoDia.forEach((h) => {
        if (h.status === 'livre') livres++;
        else if (h.status === 'pendente') pendentesSemana++;
        else if (h.status === 'ocupado' || h.status === 'aprovado') ocupados++;
      });
    });

    return { livres, ocupados, pendentes: pendentesSemana };
  }, [diasDaSemana]);

  const diasCalendario = useMemo(() => {
    const ano = mesExibido.getFullYear();
    const mes = mesExibido.getMonth();

    const primeiroDiaSemana = new Date(ano, mes, 1).getDay();
    const quantidadeDias = new Date(ano, mes + 1, 0).getDate();

    const dias = [];

    for (let i = 0; i < primeiroDiaSemana; i++) {
      dias.push(null);
    }

    for (let dia = 1; dia <= quantidadeDias; dia++) {
      const data = `${ano}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;

      dias.push({
        dia,
        data,
        horarios: horariosPorData[data] || [],
      });
    }

    return dias;
  }, [mesExibido, horariosPorData]);

  // Liberar horários (dia único ou grade semanal)
  async function handleLiberarFaixa(e) {
    e.preventDefault();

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
          ? await api('/agenda/disponibilidade-lote', {
              method: 'POST',
              body: JSON.stringify({
                data_inicio: dataFaixa,
                dias_semana: diasGrade,
                semanas: semanasGrade,
                hora_inicio: inicioFaixa,
                hora_fim: fimFaixa,
                duracao_minutos: Number(duracao),
              }),
            })
          : await api('/agenda/disponibilidade', {
              method: 'POST',
              body: JSON.stringify({
                data: dataFaixa,
                hora_inicio: inicioFaixa,
                hora_fim: fimFaixa,
                duracao_minutos: Number(duracao),
              }),
            });

      mostrarFeedback(res.mensagem || 'Horários liberados com sucesso.');

      selecionarDia(dataFaixa);

      const [ano, mes] = dataFaixa.split('-').map(Number);
      setMesExibido(new Date(ano, mes - 1, 1));

      setModalAtivo(null);

      await carregarDados();
    } catch (err) {
      mostrarFeedback(err.message, true);
    } finally {
      setEnviando(false);
    }
  }

  // Criar reserva semanal
  async function handleCriarRecorrencia(e) {
    e.preventDefault();

    if (!clienteId || !dataRecorrencia || !infoRecorrencia) {
      mostrarFeedback('Verifique os dados da reserva semanal.', true);
      return;
    }

    if (fimRecorrencia <= inicioRecorrencia) {
      mostrarFeedback('O horário final deve ser maior que o inicial.', true);
      return;
    }

    setEnviando(true);

    try {
      const res = await api('/agenda/recorrencia', {
        method: 'POST',
        body: JSON.stringify({
          cliente_id: Number(clienteId),
          data_inicio: dataRecorrencia,
          hora_inicio: inicioRecorrencia,
          hora_fim: fimRecorrencia,
          intervalo_dias: intervaloRecorrencia,
          quantidade_sessoes: qtdSessoesRecorrencia,
          mensagem_admin: msgRecorrencia,
        }),
      });

      mostrarFeedback(res.mensagem || 'Reserva recorrente criada com sucesso.');

      selecionarDia(dataRecorrencia);

      const [ano, mes] = dataRecorrencia.split('-').map(Number);
      setMesExibido(new Date(ano, mes - 1, 1));

      setMsgRecorrencia('');
      setModalAtivo(null);

      await carregarDados();
    } catch (err) {
      mostrarFeedback(err.message, true);
    } finally {
      setEnviando(false);
    }
  }

  // Reservar horário avulso para um paciente
  async function handleReservarHorario(e) {
    e.preventDefault();

    if (!horarioParaReservar || !clienteReservaId) {
      mostrarFeedback('Selecione um paciente para concluir a reserva.', true);
      return;
    }

    setEnviando(true);

    try {
      const res = await api('/agenda/reservar', {
        method: 'POST',
        body: JSON.stringify({
          horario_id: horarioParaReservar.id,
          cliente_id: Number(clienteReservaId),
          mensagem_admin: msgReserva,
        }),
      });

      mostrarFeedback(res.mensagem || 'Horário reservado com sucesso.');

      setHorarioParaReservar(null);
      setMsgReserva('');
      setModalAtivo(null);

      await carregarDados();
    } catch (err) {
      mostrarFeedback(err.message, true);
    } finally {
      setEnviando(false);
    }
  }

  // Aprovar ou recusar solicitação
  async function handleResponder(
    agendamentoId,
    decisao,
    mensagemPersonalizada = null
  ) {
    setEnviando(true);

    try {
      const mensagem_admin =
        mensagemPersonalizada !== null
          ? mensagemPersonalizada
          : mensagensResposta[agendamentoId] || '';

      const res = await api(
        `/agenda/agendamentos/${agendamentoId}/responder`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            decisao,
            mensagem_admin,
          }),
        }
      );

      mostrarFeedback(res.mensagem || 'Solicitação atualizada.');

      setMensagensResposta((atual) => {
        const novas = { ...atual };
        delete novas[agendamentoId];
        return novas;
      });

      if (decisao === 'recusado') {
        setSolicitacaoParaRecusar(null);
        setMotivoRecusa('');
        setModalAtivo(null);
      }

      await carregarDados();
    } catch (err) {
      mostrarFeedback(err.message, true);
    } finally {
      setEnviando(false);
    }
  }

  async function handleConfirmarRecusa(e) {
    e.preventDefault();
    if (!solicitacaoParaRecusar) return;

    await handleResponder(
      solicitacaoParaRecusar.agendamento_id,
      'recusado',
      motivoRecusa
    );
  }

  // Salvar edição de horário
  async function handleSalvarEdicao(horarioId) {
    if (!editData || !editInicio || !editFim || editFim <= editInicio) {
      mostrarFeedback('Verifique a data e os horários informados.', true);
      return;
    }

    setEnviando(true);

    try {
      await api(`/agenda/horarios/${horarioId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          nova_data: editData,
          nova_hora_inicio: editInicio,
          nova_hora_fim: editFim,
        }),
      });

      setEditandoId(null);
      setConfirmandoExclusaoId(null);

      mostrarFeedback('Ocorrência atualizada com sucesso.');

      if (editData !== dataSelecionada) {
        selecionarDia(editData);

        const [ano, mes] = editData.split('-').map(Number);
        setMesExibido(new Date(ano, mes - 1, 1));
      }

      await carregarDados();
    } catch (err) {
      mostrarFeedback(err.message, true);
    } finally {
      setEnviando(false);
    }
  }

  // Cancelar ocorrência individual
  async function handleCancelarHorario(horarioId) {
    setEnviando(true);

    try {
      await api(`/agenda/horarios/${horarioId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          cancelar: true,
        }),
      });

      setConfirmandoExclusaoId(null);

      mostrarFeedback('Horário removido da agenda.');

      await carregarDados();
    } catch (err) {
      mostrarFeedback(err.message, true);
    } finally {
      setEnviando(false);
    }
  }

  // Desmarcar consulta mantendo a vaga livre na agenda
  async function handleDesmarcarHorario(horarioId) {
    setEnviando(true);

    try {
      const res = await api(`/agenda/horarios/${horarioId}/desmarcar`, {
        method: 'PATCH',
      });

      setConfirmandoDesmarcarId(null);

      mostrarFeedback(
        res.mensagem || 'Consulta desmarcada e vaga liberada.'
      );

      await carregarDados();
    } catch (err) {
      mostrarFeedback(err.message, true);
    } finally {
      setEnviando(false);
    }
  }

  // Encerrar série recorrente a partir de uma data ("esta e próximas")
  async function handleEncerrarRecorrencia(grupoId, aPartirDe) {
    setEnviando(true);

    try {
      const res = await api(`/agenda/recorrencia/${grupoId}/encerrar`, {
        method: 'PATCH',
        body: JSON.stringify({
          a_partir_de: aPartirDe,
          liberar_vagas: true,
        }),
      });

      setConfirmandoDesmarcarId(null);

      mostrarFeedback(
        res.mensagem || 'Série recorrente encerrada e vagas liberadas.'
      );

      await carregarDados();
    } catch (err) {
      mostrarFeedback(err.message, true);
    } finally {
      setEnviando(false);
    }
  }

  // Alternar confirmação de presença pelo admin (ex.: paciente confirmou no WhatsApp)
  async function handleAlternarConfirmacao(horario) {
    if (!horario.agendamento_id) return;

    const proximoStatus =
      horario.confirmacao_status === 'confirmado' ? 'aguardando' : 'confirmado';

    setEnviando(true);
    try {
      const res = await api(
        `/agenda/agendamentos/${horario.agendamento_id}/confirmacao`,
        {
          method: 'PATCH',
          body: JSON.stringify({ confirmacao_status: proximoStatus }),
        }
      );

      mostrarFeedback(res.mensagem || 'Status de confirmação atualizado.');
      await carregarDados();
    } catch (err) {
      mostrarFeedback(err.message, true);
    } finally {
      setEnviando(false);
    }
  }

  async function handleCopiarLinkConfirmacao(token) {
    if (!token) return;
    const url = `${window.location.origin}/confirmar/${token}`;

    try {
      await navigator.clipboard.writeText(url);
      mostrarFeedback('Link de confirmação copiado!');
    } catch {
      mostrarFeedback(`Link: ${url}`);
    }
  }

  function abrirEdicao(horario) {
    setEditandoId(horario.id);
    setEditData(horario.data);
    setEditInicio(formatarHora(horario.hora_inicio));
    setEditFim(formatarHora(horario.hora_fim));
    setConfirmandoExclusaoId(null);
    setConfirmandoDesmarcarId(null);
  }

  function abrirModalLiberar(data = dataSelecionada) {
    setDataFaixa(data >= hoje ? data : hoje);
    setModalAtivo('liberar');
  }

  function abrirModalRecorrencia(data = dataSelecionada) {
    setDataRecorrencia(data >= hoje ? data : hoje);
    setModalAtivo('recorrencia');
  }

  function abrirModalReserva(horario) {
    setHorarioParaReservar(horario);
    setClienteReservaId(
      clienteId || (clientes.length > 0 ? String(clientes[0].id) : '')
    );
    setMsgReserva('');
    setEditandoId(null);
    setConfirmandoExclusaoId(null);
    setConfirmandoDesmarcarId(null);
    setModalAtivo('reservar');
  }

  function abrirModalRecusa(item) {
    setSolicitacaoParaRecusar(item);
    setMotivoRecusa(mensagensResposta[item.agendamento_id] || '');
    setModalAtivo('recusar');
  }

  function fecharModal() {
    if (!enviando) {
      setModalAtivo(null);
      setHorarioParaReservar(null);
      setSolicitacaoParaRecusar(null);
    }
  }

  const nomeMes = mesExibido.toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div>
      {/* TOAST */}
      {toast && (
        <div
          className={`toast-flutuante ${
            toast.tipo === 'erro' ? 'toast-erro' : 'toast-ok'
          }`}
        >
          <span>{toast.texto}</span>

          <button
            onClick={() => setToast(null)}
            className="toast-close"
            aria-label="Fechar notificação"
          >
            ✕
          </button>
        </div>
      )}

      {/* INDICADORES E AÇÕES */}
      <section className="top-action-bar">
        <div className="metrics-group">
          <div className="metric-pill alerta">
            <span>Aguardando aprovação</span>
            <strong>{pendentes.length}</strong>
          </div>

          <div className="metric-pill">
            <span>Consultas hoje</span>
            <strong>{consultasHoje}</strong>
          </div>

          <div className="metric-pill">
            <span>Horários livres</span>
            <strong>{horariosLivres}</strong>
          </div>
        </div>

        <div className="cta-group">
          <div
            className="view-switch"
            role="tablist"
            aria-label="Modo de visualização da agenda"
          >
            <button
              type="button"
              role="tab"
              aria-selected={modoVisualizacao === 'dia'}
              className={`view-switch-btn ${
                modoVisualizacao === 'dia' ? 'ativo' : ''
              }`}
              onClick={() => setModoVisualizacao('dia')}
            >
              Dia
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={modoVisualizacao === 'semana'}
              className={`view-switch-btn ${
                modoVisualizacao === 'semana' ? 'ativo' : ''
              }`}
              onClick={() => setModoVisualizacao('semana')}
            >
              Semana
            </button>
          </div>

          <button
            className="btn-outline-royal"
            onClick={() => abrirModalRecorrencia()}
          >
            ↻ Recorrência
          </button>

          <button
            className="btn-royal"
            style={{ width: 'auto', margin: 0 }}
            onClick={() => abrirModalLiberar()}
          >
            + Liberar horários
          </button>
        </div>
      </section>

      {/* SOLICITAÇÕES PENDENTES */}
      {pendentes.length > 0 && (
        <section className="card-white" style={{ marginBottom: '20px' }}>
          <div className="pending-header">
            <div>
              <h3 className="section-title">
                Solicitações pendentes ({pendentes.length})
              </h3>

              <p className="section-subtitle">
                Analise os pedidos e aprove ou recuse cada solicitação.
              </p>
            </div>
          </div>

          {pendentes.map((item) => (
            <div className="pending-box" key={item.agendamento_id}>
              <div className="pending-header">
                <strong>{item.cliente_nome}</strong>

                <span className="pending-time">
                  {formatarDataCompleta(item.data)} •{' '}
                  {formatarHora(item.hora_inicio)} às{' '}
                  {formatarHora(item.hora_fim)}
                </span>
              </div>

              <input
                className="input-clean"
                type="text"
                placeholder="Orientação opcional para o paciente..."
                value={mensagensResposta[item.agendamento_id] || ''}
                onChange={(e) =>
                  setMensagensResposta((atual) => ({
                    ...atual,
                    [item.agendamento_id]: e.target.value,
                  }))
                }
              />

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  className="btn-aprovar"
                  disabled={enviando}
                  onClick={() =>
                    handleResponder(item.agendamento_id, 'aprovado')
                  }
                >
                  ✓ Aprovar
                </button>

                <button
                  className="btn-recusar"
                  disabled={enviando}
                  onClick={() => abrirModalRecusa(item)}
                >
                  ✕ Recusar
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* CALENDÁRIO E AGENDA (DIA OU SEMANA) */}
      {modoVisualizacao === 'semana' ? (
        <section className="card-white">
          <div className="week-toolbar">
            <div>
              <h3 className="section-title" style={{ marginBottom: '4px' }}>
                Agenda da semana
              </h3>
              <p
                className="section-subtitle"
                style={{ marginTop: 0, marginBottom: 0 }}
              >
                {formatarDataCurta(diasDaSemana[0]?.data)} a{' '}
                {formatarDataCurta(diasDaSemana[6]?.data)}/{inicioSemana.slice(0, 4)}
                {' • '}
                {resumoSemana.ocupados} ocupado(s), {resumoSemana.pendentes}{' '}
                pendente(s) e {resumoSemana.livres} livre(s)
              </p>
            </div>

            <div className="week-controls">
              <div className="week-nav-group">
                <button
                  type="button"
                  className="btn-neutro"
                  onClick={() => alterarSemana(-1)}
                >
                  ‹ Anterior
                </button>
                <button
                  type="button"
                  className="btn-neutro"
                  onClick={irParaHoje}
                >
                  Hoje
                </button>
                <button
                  type="button"
                  className="btn-neutro"
                  onClick={() => alterarSemana(1)}
                >
                  Próxima ›
                </button>
              </div>

              <div className="filter-pills">
                {FILTROS.map((filtro) => (
                  <button
                    key={filtro.id}
                    className={`filter-pill ${
                      filtroStatus === filtro.id ? 'ativo' : ''
                    }`}
                    onClick={() => setFiltroStatus(filtro.id)}
                  >
                    {filtro.label}
                  </button>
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
                    className={`week-col ${dia.ehHoje ? 'hoje' : ''}`}
                  >
                    <div className="week-col-header">
                      <button
                        type="button"
                        className="week-col-title-btn"
                        onClick={() => abrirDiaNaAgenda(dia.data)}
                        title="Abrir detalhes deste dia"
                      >
                        <span className="week-col-day">{dia.diaCurto}</span>
                        <strong className="week-col-date">
                          {dia.dataCurta}
                        </strong>
                        {dia.ehHoje && (
                          <span className="week-today-badge">Hoje</span>
                        )}
                      </button>

                      {dia.data >= hoje && (
                        <button
                          type="button"
                          className="week-add-btn"
                          onClick={() => abrirModalLiberar(dia.data)}
                          title={`Adicionar horários em ${dia.dataCurta}`}
                          aria-label={`Adicionar horários em ${dia.dataCurta}`}
                        >
                          +
                        </button>
                      )}
                    </div>

                    <div className="week-col-body">
                      {dia.horarios.length === 0 ? (
                        <div className="week-empty">Sem horários</div>
                      ) : (
                        dia.horarios.map((h) => {
                          const confInfo =
                            h.status === 'ocupado' && h.agendamento_id
                              ? CONFIRMACAO_INFO[h.confirmacao_status || 'aguardando']
                              : null;
                          const linkWhats =
                            h.status === 'ocupado'
                              ? montarLinkConfirmacaoWhatsApp(h)
                              : null;

                          return (
                            <div
                              key={h.id}
                              className={`week-slot slot-status-${h.status}`}
                            >
                              <div className="week-slot-top">
                                <span className="slot-hora">
                                  {formatarHora(h.hora_inicio)} –{' '}
                                  {formatarHora(h.hora_fim)}
                                </span>
                                {h.recorrente && (
                                  <span className="tag-recorrente">Rec.</span>
                                )}
                              </div>

                              <div className="week-slot-body">
                                {h.cliente_nome ? (
                                  <span className="slot-paciente">
                                    {h.cliente_nome}
                                  </span>
                                ) : (
                                  <span className="slot-vago">Disponível</span>
                                )}
                              </div>

                              {confInfo && (
                                <div className="week-slot-conf">
                                  <span
                                    className={`conf-pill ${confInfo.classe}`}
                                  >
                                    {confInfo.label}
                                  </span>
                                </div>
                              )}

                              <div className="week-slot-footer">
                                <span className={`badge-pill badge-${h.status}`}>
                                  {h.status}
                                </span>

                                <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                                  {linkWhats && (
                                    <a
                                      className="week-slot-action whats"
                                      href={linkWhats}
                                      target="_blank"
                                      rel="noreferrer"
                                      title="Enviar confirmação via WhatsApp"
                                    >
                                      WhatsApp
                                    </a>
                                  )}

                                  {h.status === 'livre' ? (
                                    <button
                                      type="button"
                                      className="week-slot-action primary"
                                      onClick={() => abrirModalReserva(h)}
                                    >
                                      Agendar
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      className="week-slot-action"
                                      onClick={() => abrirDiaNaAgenda(dia.data)}
                                    >
                                      Gerenciar
                                    </button>
                                  )}
                                </div>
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
      <section className="grid-dashboard">
        {/* CALENDÁRIO */}
        <div className="card-white">
          <div className="section-title">Calendário</div>

          <p className="section-subtitle">
            Selecione um dia para consultar os horários disponíveis e ocupados.
          </p>

          <div className="cal-month-bar">
            <button
              className="cal-nav-btn"
              onClick={() => alterarMes(-1)}
              aria-label="Mês anterior"
            >
              ‹
            </button>

            <strong style={{ textTransform: 'capitalize' }}>
              {nomeMes}
            </strong>

            <button
              className="cal-nav-btn"
              onClick={() => alterarMes(1)}
              aria-label="Próximo mês"
            >
              ›
            </button>
          </div>

          <div className="cal-weekdays">
            {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((dia) => (
              <span key={dia}>{dia}</span>
            ))}
          </div>

          <div className="cal-days-grid">
            {diasCalendario.map((item, indice) => {
              if (!item) {
                return <div key={`vazio-${indice}`} />;
              }

              const temVaga = item.horarios.some(
                (h) => h.status === 'livre'
              );

              const temOcupado = item.horarios.some((h) =>
                obterStatusOcupado(h.status)
              );

              const selecionado = item.data === dataSelecionada;
              const ehHoje = item.data === hoje;

              return (
                <button
                  key={item.data}
                  className={[
                    'cal-day',
                    temVaga ? 'tem-vaga' : '',
                    temOcupado ? 'tem-ocupado' : '',
                    selecionado ? 'selecionado' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => selecionarDia(item.data)}
                  title={`${item.horarios.length} horário(s)`}
                >
                  <span>{item.dia}</span>

                  {ehHoje && (
                    <span
                      style={{
                        fontSize: '9px',
                        display: 'block',
                      }}
                    >
                      Hoje
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="cal-legenda">
            <span className="legenda-item">
              <span className="dot-verde" />
              Horários livres
            </span>

            <span className="legenda-item">
              <span className="dot-azul" />
              Horários ocupados
            </span>
          </div>
        </div>

        {/* AGENDA DO DIA */}
        <div className="card-white">
          <div className="agenda-toolbar">
            <div>
              <h3 className="section-title">
                Agenda do dia
              </h3>

              <p className="section-subtitle">
                {formatarDataCompleta(dataSelecionada)}
              </p>
            </div>

            <button
              className="btn-outline-royal"
              onClick={() => abrirModalLiberar()}
            >
              + Adicionar horários
            </button>
          </div>

          <div className="filter-pills">
            {FILTROS.map((filtro) => (
              <button
                key={filtro.id}
                className={`filter-pill ${
                  filtroStatus === filtro.id ? 'ativo' : ''
                }`}
                onClick={() => setFiltroStatus(filtro.id)}
              >
                {filtro.label}
              </button>
            ))}
          </div>

          {carregando ? (
            <div className="empty-state">Carregando agenda...</div>
          ) : horariosDoDia.length === 0 ? (
            <div className="empty-state">
              <p>
                Nenhum horário encontrado para esta data e filtro.
              </p>

              <button
                className="btn-royal"
                style={{ width: 'auto', marginTop: '12px' }}
                onClick={() => abrirModalLiberar()}
              >
                + Liberar horários neste dia
              </button>
            </div>
          ) : (
            <div style={{ marginTop: '16px' }}>
              {horariosDoDia.map((h) => (
                <div
                  key={h.id}
                  className={`slot-bar slot-status-${h.status}`}
                >
                  {editandoId === h.id ? (
                    <div className="slot-edit-row">
                      <input
                        className="input-clean"
                        type="date"
                        value={editData}
                        onChange={(e) => setEditData(e.target.value)}
                      />

                      <input
                        className="input-clean"
                        type="time"
                        value={editInicio}
                        onChange={(e) => setEditInicio(e.target.value)}
                      />

                      <input
                        className="input-clean"
                        type="time"
                        value={editFim}
                        onChange={(e) => setEditFim(e.target.value)}
                      />

                      <button
                        className="btn-aprovar"
                        disabled={enviando}
                        onClick={() => handleSalvarEdicao(h.id)}
                      >
                        Salvar
                      </button>

                      <button
                        className="btn-neutro"
                        onClick={() => setEditandoId(null)}
                      >
                        Voltar
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="slot-info">
                        <span className="slot-hora">
                          {formatarHora(h.hora_inicio)} –{' '}
                          {formatarHora(h.hora_fim)}
                        </span>

                        {h.cliente_nome ? (
                          <span className="slot-paciente">
                            {h.cliente_nome}
                          </span>
                        ) : (
                          <span className="slot-vago">
                            Horário disponível
                          </span>
                        )}

                        {h.recorrente && (
                          <span className="tag-recorrente">Recorrente</span>
                        )}

                        {h.status === 'ocupado' && h.agendamento_id && (
                          <span
                            className={`conf-pill ${
                              CONFIRMACAO_INFO[
                                h.confirmacao_status || 'aguardando'
                              ].classe
                            }`}
                          >
                            {
                              CONFIRMACAO_INFO[
                                h.confirmacao_status || 'aguardando'
                              ].label
                            }
                          </span>
                        )}
                      </div>

                      <div className="slot-actions">
                        <span className={`badge-pill badge-${h.status}`}>
                          {h.status}
                        </span>

                        {h.status === 'ocupado' && h.agendamento_id && (
                          <>
                            <button
                              type="button"
                              className={
                                h.confirmacao_status === 'confirmado'
                                  ? 'btn-confirmado-ativo'
                                  : 'btn-confirmar-outline'
                              }
                              disabled={enviando}
                              onClick={() => handleAlternarConfirmacao(h)}
                              title={
                                h.confirmacao_status === 'confirmado'
                                  ? 'Clique para voltar para aguardando confirmação'
                                  : 'Marcar presença como confirmada'
                              }
                            >
                              {h.confirmacao_status === 'confirmado'
                                ? '✓ Confirmado'
                                : '✓ Confirmar'}
                            </button>

                            {montarLinkConfirmacaoWhatsApp(h) ? (
                              <a
                                className="btn-whatsapp"
                                href={montarLinkConfirmacaoWhatsApp(h)}
                                target="_blank"
                                rel="noreferrer"
                                title="Enviar link de confirmação no WhatsApp"
                              >
                                WhatsApp
                              </a>
                            ) : (
                              h.token_confirmacao && (
                                <button
                                  type="button"
                                  className="btn-neutro"
                                  onClick={() =>
                                    handleCopiarLinkConfirmacao(
                                      h.token_confirmacao
                                    )
                                  }
                                  title="Copiar link de confirmação em 1 clique"
                                >
                                  Copiar link
                                </button>
                              )
                            )}
                          </>
                        )}

                        {h.status === 'livre' && (
                          <button
                            className="btn-agendar"
                            onClick={() => abrirModalReserva(h)}
                          >
                            Agendar
                          </button>
                        )}

                        {obterStatusOcupado(h.status) &&
                          (confirmandoDesmarcarId === h.id ? (
                            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                              <button
                                className="btn-desmarcar"
                                disabled={enviando}
                                onClick={() => handleDesmarcarHorario(h.id)}
                              >
                                {h.grupo_recorrencia_id
                                  ? 'Só esta'
                                  : 'Liberar vaga?'}
                              </button>

                              {h.grupo_recorrencia_id && (
                                <button
                                  className="btn-recusar"
                                  disabled={enviando}
                                  onClick={() =>
                                    handleEncerrarRecorrencia(
                                      h.grupo_recorrencia_id,
                                      h.data
                                    )
                                  }
                                >
                                  Esta e próximas
                                </button>
                              )}

                              <button
                                className="btn-neutro"
                                onClick={() =>
                                  setConfirmandoDesmarcarId(null)
                                }
                              >
                                ✕
                              </button>
                            </div>
                          ) : (
                            <button
                              className="btn-desmarcar-outline"
                              onClick={() => {
                                setConfirmandoDesmarcarId(h.id);
                                setConfirmandoExclusaoId(null);
                                setEditandoId(null);
                              }}
                            >
                              Desmarcar
                            </button>
                          ))}

                        <button
                          className="btn-neutro"
                          onClick={() => abrirEdicao(h)}
                        >
                          Editar
                        </button>

                        {confirmandoExclusaoId === h.id ? (
                          <div style={{ display: 'flex', gap: '4px' }}>
                            <button
                              className="btn-recusar"
                              disabled={enviando}
                              onClick={() => handleCancelarHorario(h.id)}
                            >
                              Confirmar?
                            </button>

                            <button
                              className="btn-neutro"
                              onClick={() =>
                                setConfirmandoExclusaoId(null)
                              }
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <button
                            className="btn-recusar-outline"
                            onClick={() => {
                              setConfirmandoExclusaoId(h.id);
                              setConfirmandoDesmarcarId(null);
                              setEditandoId(null);
                            }}
                          >
                            Excluir
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      )}

      {/* MODAL: LIBERAR HORÁRIOS */}
      {modalAtivo === 'liberar' && (
        <div className="modal-backdrop" onClick={fecharModal}>
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h3 className="section-title">Liberar horários</h3>
                <p className="section-subtitle">
                  Defina uma faixa de atendimento.
                </p>
              </div>

              <button
                className="toast-close"
                onClick={fecharModal}
                aria-label="Fechar modal"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleLiberarFaixa}>
              <div
                className="preset-chips"
                style={{ marginTop: 0, marginBottom: '14px' }}
              >
                <button
                  type="button"
                  className={`preset-chip ${
                    modoLiberar === 'unico' ? 'ativo' : ''
                  }`}
                  onClick={() => setModoLiberar('unico')}
                >
                  Dia único
                </button>

                <button
                  type="button"
                  className={`preset-chip ${
                    modoLiberar === 'grade' ? 'ativo' : ''
                  }`}
                  onClick={() => setModoLiberar('grade')}
                >
                  Grade semanal
                </button>
              </div>

              {modoLiberar === 'grade' && (
                <>
                  <label className="label-clean">Dias da semana</label>
                  <div
                    className="preset-chips"
                    style={{ flexWrap: 'wrap', marginBottom: '12px' }}
                  >
                    {[
                      { id: 1, label: 'Seg' },
                      { id: 2, label: 'Ter' },
                      { id: 3, label: 'Qua' },
                      { id: 4, label: 'Qui' },
                      { id: 5, label: 'Sex' },
                      { id: 6, label: 'Sáb' },
                      { id: 0, label: 'Dom' },
                    ].map((dia) => (
                      <button
                        type="button"
                        key={dia.id}
                        className={`preset-chip ${
                          diasGrade.includes(dia.id) ? 'ativo' : ''
                        }`}
                        onClick={() => alternarDiaGrade(dia.id)}
                      >
                        {dia.label}
                      </button>
                    ))}
                  </div>

                  <label className="label-clean">Período da grade</label>
                  <div
                    className="preset-chips"
                    style={{ flexWrap: 'wrap', marginBottom: '12px' }}
                  >
                    {[1, 2, 4, 8].map((qtd) => (
                      <button
                        type="button"
                        key={qtd}
                        className={`preset-chip ${
                          semanasGrade === qtd ? 'ativo' : ''
                        }`}
                        onClick={() => setSemanasGrade(qtd)}
                      >
                        {qtd} {qtd === 1 ? 'semana' : 'semanas'}
                      </button>
                    ))}
                  </div>
                </>
              )}

              <label className="label-clean">
                {modoLiberar === 'grade'
                  ? 'A partir da data'
                  : 'Data do atendimento'}
              </label>

              <input
                className="input-clean"
                type="date"
                required
                min={hoje}
                value={dataFaixa}
                onChange={(e) => setDataFaixa(e.target.value)}
              />

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '12px',
                }}
              >
                <div>
                  <label className="label-clean">Início</label>

                  <input
                    className="input-clean"
                    type="time"
                    required
                    value={inicioFaixa}
                    onChange={(e) => setInicioFaixa(e.target.value)}
                  />
                </div>

                <div>
                  <label className="label-clean">Fim</label>

                  <input
                    className="input-clean"
                    type="time"
                    required
                    value={fimFaixa}
                    onChange={(e) => setFimFaixa(e.target.value)}
                  />
                </div>
              </div>

              <label className="label-clean">
                Duração de cada consulta
              </label>

              <div className="preset-chips">
                {[30, 45, 50, 60].map((min) => (
                  <button
                    type="button"
                    key={min}
                    className={`preset-chip ${
                      Number(duracao) === min ? 'ativo' : ''
                    }`}
                    onClick={() => setDuracao(min)}
                  >
                    {min} min
                  </button>
                ))}
              </div>

              <input
                className="input-clean"
                type="number"
                min="10"
                step="5"
                required
                value={duracao}
                onChange={(e) => setDuracao(e.target.value)}
              />

              <div className="preview-box">
                {qtdBlocosPreview === 0 ? (
                  <span style={{ color: '#991b1b' }}>
                    O horário final deve ser maior que o inicial.
                  </span>
                ) : modoLiberar === 'grade' ? (
                  previewGrade ? (
                    <span>
                      Serão gerados até{' '}
                      <strong>{previewGrade.totalBlocos} horários</strong> (
                      {qtdBlocosPreview}/dia em{' '}
                      <strong>{previewGrade.diasSelecionados} dia(s)</strong>)
                      de <strong>{duracao} min</strong> até{' '}
                      <strong>{previewGrade.ultimaDataBR}</strong>.
                    </span>
                  ) : (
                    <span style={{ color: '#991b1b' }}>
                      Selecione pelo menos um dia da semana.
                    </span>
                  )
                ) : (
                  <span>
                    Serão gerados <strong>{qtdBlocosPreview} horários</strong>{' '}
                    de <strong>{duracao} minutos</strong>
                    {dataFaixa
                      ? ` em ${formatarDataCompleta(dataFaixa)}`
                      : ''}
                    .
                  </span>
                )}
              </div>

              <button
                className="btn-royal"
                type="submit"
                style={{ width: '100%' }}
                disabled={
                  enviando ||
                  qtdBlocosPreview === 0 ||
                  (modoLiberar === 'grade' && !previewGrade)
                }
              >
                {enviando
                  ? 'Liberando horários...'
                  : modoLiberar === 'grade'
                    ? `Gerar grade (${previewGrade?.totalBlocos || 0} horários)`
                    : `Gerar ${qtdBlocosPreview} horários`}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RESERVA RECORRENTE */}
      {modalAtivo === 'recorrencia' && (
        <div className="modal-backdrop" onClick={fecharModal}>
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h3 className="section-title">Reserva recorrente</h3>
                <p className="section-subtitle">
                  Agende sessões semanais ou quinzenais respeitando conflitos.
                </p>
              </div>

              <button
                className="toast-close"
                onClick={fecharModal}
                aria-label="Fechar modal"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCriarRecorrencia}>
              <label className="label-clean">Paciente</label>

              <select
                className="select-clean"
                required
                value={clienteId}
                onChange={(e) => setClienteId(e.target.value)}
              >
                {clientes.length === 0 && (
                  <option value="">Nenhum paciente cadastrado</option>
                )}

                {clientes.map((cliente) => (
                  <option key={cliente.id} value={cliente.id}>
                    {cliente.nome} ({cliente.email})
                  </option>
                ))}
              </select>

              <label className="label-clean">Frequência</label>

              <div className="preset-chips" style={{ marginBottom: '12px' }}>
                <button
                  type="button"
                  className={`preset-chip ${
                    intervaloRecorrencia === 7 ? 'ativo' : ''
                  }`}
                  onClick={() => setIntervaloRecorrencia(7)}
                >
                  Semanal (7 dias)
                </button>

                <button
                  type="button"
                  className={`preset-chip ${
                    intervaloRecorrencia === 14 ? 'ativo' : ''
                  }`}
                  onClick={() => setIntervaloRecorrencia(14)}
                >
                  Quinzenal (14 dias)
                </button>
              </div>

              <label className="label-clean">Duração da série</label>

              <div
                className="preset-chips"
                style={{ marginBottom: '12px', flexWrap: 'wrap' }}
              >
                {[
                  { valor: 4, label: '4 sessões' },
                  { valor: 8, label: '8 sessões' },
                  { valor: 12, label: '12 sessões' },
                  { valor: null, label: 'Até 31/12' },
                ].map((opcao) => (
                  <button
                    type="button"
                    key={opcao.label}
                    className={`preset-chip ${
                      qtdSessoesRecorrencia === opcao.valor ? 'ativo' : ''
                    }`}
                    onClick={() => setQtdSessoesRecorrencia(opcao.valor)}
                  >
                    {opcao.label}
                  </button>
                ))}
              </div>

              <label className="label-clean">
                Data da primeira sessão
              </label>

              <input
                className="input-clean"
                type="date"
                required
                min={hoje}
                value={dataRecorrencia}
                onChange={(e) => setDataRecorrencia(e.target.value)}
              />

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '12px',
                }}
              >
                <div>
                  <label className="label-clean">Início</label>

                  <input
                    className="input-clean"
                    type="time"
                    required
                    value={inicioRecorrencia}
                    onChange={(e) =>
                      setInicioRecorrencia(e.target.value)
                    }
                  />
                </div>

                <div>
                  <label className="label-clean">Fim</label>

                  <input
                    className="input-clean"
                    type="time"
                    required
                    value={fimRecorrencia}
                    onChange={(e) => setFimRecorrencia(e.target.value)}
                  />
                </div>
              </div>

              <label className="label-clean">
                Observação para o paciente (opcional)
              </label>

              <input
                className="input-clean"
                type="text"
                placeholder="Ex: Sessão de acompanhamento"
                value={msgRecorrencia}
                onChange={(e) => setMsgRecorrencia(e.target.value)}
              />

              {infoRecorrencia && (
                <div className="preview-box">
                  Serão criadas{' '}
                  <strong>{infoRecorrencia.sessoes} sessão(ões)</strong>{' '}
                  ({intervaloRecorrencia === 14 ? 'a cada 14 dias' : 'semanais'},{' '}
                  <strong>{infoRecorrencia.diaSemana}</strong>) até{' '}
                  <strong>{infoRecorrencia.ultimaDataBR}</strong>.
                </div>
              )}

              <button
                className="btn-royal"
                type="submit"
                style={{ width: '100%' }}
                disabled={
                  enviando ||
                  clientes.length === 0 ||
                  !infoRecorrencia ||
                  fimRecorrencia <= inicioRecorrencia
                }
              >
                {enviando
                  ? 'Criando reserva...'
                  : 'Confirmar reserva recorrente'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: AGENDAR HORÁRIO AVULSO */}
      {modalAtivo === 'reservar' && horarioParaReservar && (
        <div className="modal-backdrop" onClick={fecharModal}>
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h3 className="section-title">Agendar consulta</h3>
                <p className="section-subtitle">
                  Reserve este horário diretamente para um paciente.
                </p>
              </div>

              <button
                className="toast-close"
                onClick={fecharModal}
                aria-label="Fechar modal"
              >
                ✕
              </button>
            </div>

            <div className="preview-box">
              <strong>{formatarDataCompleta(horarioParaReservar.data)}</strong>
              {' • '}
              <span className="slot-hora">
                {formatarHora(horarioParaReservar.hora_inicio)} às{' '}
                {formatarHora(horarioParaReservar.hora_fim)}
              </span>
            </div>

            <form onSubmit={handleReservarHorario}>
              <label className="label-clean">Paciente</label>

              <select
                className="select-clean"
                required
                value={clienteReservaId}
                onChange={(e) => setClienteReservaId(e.target.value)}
              >
                {clientes.length === 0 && (
                  <option value="">Nenhum paciente cadastrado</option>
                )}

                {clientes.map((cliente) => (
                  <option key={cliente.id} value={cliente.id}>
                    {cliente.nome} ({cliente.email})
                  </option>
                ))}
              </select>

              <label className="label-clean">
                Observação para o paciente (opcional)
              </label>

              <input
                className="input-clean"
                type="text"
                placeholder="Ex: Primeira avaliação ou retorno"
                value={msgReserva}
                onChange={(e) => setMsgReserva(e.target.value)}
              />

              <button
                className="btn-royal"
                type="submit"
                style={{ width: '100%' }}
                disabled={
                  enviando || clientes.length === 0 || !clienteReservaId
                }
              >
                {enviando ? 'Agendando...' : 'Confirmar agendamento'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECUSAR SOLICITAÇÃO COM JUSTIFICATIVA */}
      {modalAtivo === 'recusar' && solicitacaoParaRecusar && (
        <div className="modal-backdrop" onClick={fecharModal}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="section-title">Recusar solicitação</h3>
                <p className="section-subtitle">
                  Informe o motivo ao paciente ou escolha uma resposta rápida.
                </p>
              </div>

              <button
                type="button"
                className="toast-close"
                onClick={fecharModal}
                aria-label="Fechar modal"
              >
                ✕
              </button>
            </div>

            <div className="preview-box">
              <strong>{solicitacaoParaRecusar.cliente_nome}</strong>
              {' • '}
              {formatarDataCompleta(solicitacaoParaRecusar.data)} •{' '}
              <span className="slot-hora">
                {formatarHora(solicitacaoParaRecusar.hora_inicio)} às{' '}
                {formatarHora(solicitacaoParaRecusar.hora_fim)}
              </span>
            </div>

            <form onSubmit={handleConfirmarRecusa}>
              <label className="label-clean">Respostas rápidas</label>

              <div className="template-chips">
                {TEMPLATES_RECUSA.map((texto) => (
                  <button
                    type="button"
                    key={texto}
                    className={`preset-chip ${
                      motivoRecusa.trim() === texto ? 'ativo' : ''
                    }`}
                    onClick={() => setMotivoRecusa(texto)}
                  >
                    {texto}
                  </button>
                ))}
              </div>

              <label className="label-clean" htmlFor="motivo-recusa-txt">
                Justificativa para o paciente
              </label>

              <textarea
                id="motivo-recusa-txt"
                className="textarea-clean"
                rows={3}
                placeholder="Digite o motivo da recusa ou clique em uma resposta rápida acima..."
                value={motivoRecusa}
                onChange={(e) => setMotivoRecusa(e.target.value)}
              />

              <div className="modal-actions-row">
                <button
                  type="button"
                  className="btn-neutro"
                  disabled={enviando}
                  onClick={fecharModal}
                >
                  Cancelar
                </button>

                <button
                  className="btn-recusar"
                  type="submit"
                  style={{ flex: 1, padding: '11px 16px', fontSize: '0.88rem' }}
                  disabled={enviando}
                >
                  {enviando ? 'Recusando...' : 'Confirmar recusa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}