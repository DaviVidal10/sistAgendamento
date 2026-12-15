'use client';

import { useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import {
  ANTECEDENCIA_MINIMA_CLIENTE_MINUTOS,
  ehHorarioDisponivelParaPaciente,
  formatarAntecedencia,
} from '@/lib/agendaTempo';
import type {
  AgendamentoCliente,
  ConfiguracaoPublicaAgenda,
  HorarioAgenda,
  Servico,
  StatusConfirmacao,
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

const CONFIRMACAO_INFO: Record<
  StatusConfirmacao,
  { label: string; classe: string }
> = {
  aguardando: { label: 'Aguardando confirmação', classe: 'conf-aguardando' },
  confirmado: { label: 'Presença confirmada', classe: 'conf-confirmado' },
  remarcar: { label: 'Remarcação solicitada', classe: 'conf-remarcar' },
};

function obterDataLocal(): string {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mes = String(hoje.getMonth() + 1).padStart(2, '0');
  const dia = String(hoje.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

function formatarDataCompleta(dataStr?: string): string {
  if (!dataStr) return '';
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  const data = new Date(ano, mes - 1, dia);
  const hoje = obterDataLocal();
  const prefixo = dataStr === hoje ? 'Hoje • ' : '';
  return `${prefixo}${DIAS_SEMANA[data.getDay()]}, ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${ano}`;
}

function formatarHora(hora?: string): string {
  return hora?.slice(0, 5) || '';
}

function formatarMoedaCurta(centavos?: number | null): string {
  const v = Number(centavos || 0) / 100;
  if (v <= 0) return '';
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarMoedaCheia(centavos?: number | null): string {
  return (Number(centavos || 0) / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function formatarDataCurtaIso(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

export function ClienteDashboard() {
  const hoje = obterDataLocal();

  const [horarios, setHorarios] = useState<HorarioAgenda[]>([]);
  const [meusAgendamentos, setMeusAgendamentos] = useState<AgendamentoCliente[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [antecedenciaMinima, setAntecedenciaMinima] = useState(
    ANTECEDENCIA_MINIMA_CLIENTE_MINUTOS
  );
  const [servicoSelecionadoId, setServicoSelecionadoId] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [enviandoId, setEnviandoId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ texto: string; tipo: 'ok' | 'erro' } | null>(null);

  const [dataSelecionada, setDataSelecionada] = useState(hoje);
  const [mesExibido, setMesExibido] = useState(() => {
    const agora = new Date();
    return new Date(agora.getFullYear(), agora.getMonth(), 1);
  });
  const [filtroHistorico, setFiltroHistorico] = useState<'proximos' | 'todos'>('proximos');

  function mostrarFeedback(texto: string, isErro = false) {
    setToast({
      texto: texto || (isErro ? 'Ocorreu um erro.' : 'Operação realizada.'),
      tipo: isErro ? 'erro' : 'ok',
    });
  }

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  async function carregarDados(exibirLoading = false) {
    if (exibirLoading) setCarregando(true);
    try {
      const [listaHorarios, listaMeus, listaServicos, regrasPublicas] =
        await Promise.all([
          api<HorarioAgenda[]>('/agenda/horarios'),
          api<AgendamentoCliente[]>('/agenda/meus-agendamentos'),
          api<Servico[]>('/agenda/servicos'),
          api<ConfiguracaoPublicaAgenda>('/agenda/configuracoes/publica').catch(
            () => null
          ),
        ]);
      setHorarios(listaHorarios);
      setMeusAgendamentos(listaMeus);
      setServicos(listaServicos);
      if (
        regrasPublicas &&
        typeof regrasPublicas.antecedencia_minima_minutos === 'number'
      ) {
        setAntecedenciaMinima(regrasPublicas.antecedencia_minima_minutos);
      }
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao carregar.', true);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregarDados(true);

    function handleAtualizarAoVoltar() {
      if (document.visibilityState === 'visible') {
        carregarDados(false);
      }
    }

    window.addEventListener('focus', handleAtualizarAoVoltar);
    document.addEventListener('visibilitychange', handleAtualizarAoVoltar);
    return () => {
      window.removeEventListener('focus', handleAtualizarAoVoltar);
      document.removeEventListener('visibilitychange', handleAtualizarAoVoltar);
    };
  }, []);

  const proximaSessao = useMemo(() => {
    return (
      meusAgendamentos.find(
        (ag) =>
          ag.data >= hoje &&
          ag.status_horario !== 'cancelado' &&
          (ag.status === 'aprovado' || ag.status === 'pendente') &&
          ag.presenca_status !== 'concluida' &&
          ag.presenca_status !== 'falta'
      ) || null
    );
  }, [meusAgendamentos, hoje]);

  const livresPorData = useMemo(() => {
    return horarios.reduce<Record<string, HorarioAgenda[]>>((acc, h) => {
      if (!ehHorarioDisponivelParaPaciente(h, antecedenciaMinima)) return acc;
      if (!acc[h.data]) acc[h.data] = [];
      acc[h.data].push(h);
      return acc;
    }, {});
  }, [horarios, antecedenciaMinima]);

  const horariosLivresDoDia = useMemo(() => {
    return (livresPorData[dataSelecionada] || [])
      .slice()
      .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
  }, [livresPorData, dataSelecionada]);

  const agendamentosFiltrados = useMemo(() => {
    if (filtroHistorico === 'proximos') {
      return meusAgendamentos
        .filter((ag) => ag.data >= hoje)
        .slice()
        .sort((a, b) => {
          const porData = a.data.localeCompare(b.data);
          if (porData !== 0) return porData;
          const porHora = a.hora_inicio.localeCompare(b.hora_inicio);
          if (porHora !== 0) return porHora;
          return b.id - a.id;
        });
    }
    return meusAgendamentos.slice().sort((a, b) => b.id - a.id);
  }, [meusAgendamentos, filtroHistorico, hoje]);

  const resumoFinanceiroMes = useMemo(() => {
    const mesAtualPrefixo = hoje.slice(0, 7);
    let pagoCentavos = 0;
    let qtdPagas = 0;
    let emAbertoCentavos = 0;
    let qtdEmAberto = 0;

    for (const ag of meusAgendamentos) {
      if (
        ag.status !== 'aprovado' ||
        ag.status_horario === 'cancelado' ||
        !ag.data.startsWith(mesAtualPrefixo)
      ) {
        continue;
      }

      const valor = Number(ag.valor_cobrado_centavos || 0);
      if (valor <= 0 || ag.pagamento_status === 'isento') continue;

      if (ag.pagamento_status === 'pago') {
        pagoCentavos += valor;
        qtdPagas++;
      } else if (ag.presenca_status !== 'falta') {
        emAbertoCentavos += valor;
        qtdEmAberto++;
      }
    }

    return {
      pagoCentavos,
      qtdPagas,
      emAbertoCentavos,
      qtdEmAberto,
      possuiValores: pagoCentavos > 0 || emAbertoCentavos > 0,
    };
  }, [meusAgendamentos, hoje]);

  function alterarMes(direcao: number) {
    setMesExibido(
      (atual) => new Date(atual.getFullYear(), atual.getMonth() + direcao, 1)
    );
  }

  const diasCalendario = useMemo(() => {
    const ano = mesExibido.getFullYear();
    const mes = mesExibido.getMonth();
    const primeiroDiaSemana = new Date(ano, mes, 1).getDay();
    const quantidadeDias = new Date(ano, mes + 1, 0).getDate();

    const dias: Array<{ dia: number; data: string; qtdLivres: number } | null> = [];
    for (let i = 0; i < primeiroDiaSemana; i++) dias.push(null);

    for (let dia = 1; dia <= quantidadeDias; dia++) {
      const data = `${ano}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
      dias.push({ dia, data, qtdLivres: (livresPorData[data] || []).length });
    }
    return dias;
  }, [mesExibido, livresPorData]);

  async function handleSolicitar(horarioId: number) {
    setEnviandoId(`sol-${horarioId}`);
    try {
      await api('/agenda/solicitar', {
        method: 'POST',
        body: JSON.stringify({
          horario_id: horarioId,
          servico_id: servicoSelecionadoId ? Number(servicoSelecionadoId) : null,
        }),
      });
      mostrarFeedback('Solicitação enviada! Aguarde a confirmação do profissional.');
      await carregarDados();
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao solicitar.', true);
      await carregarDados();
    } finally {
      setEnviandoId(null);
    }
  }

  async function handleAtualizarConfirmacao(
    agendamentoId: number,
    novoStatus: 'confirmado' | 'remarcar'
  ) {
    setEnviandoId(`conf-${agendamentoId}`);
    try {
      const res = await api<{ message?: string }>(
        `/agenda/agendamentos/${agendamentoId}/confirmacao`,
        {
          method: 'PATCH',
          body: JSON.stringify({ confirmacao_status: novoStatus }),
        }
      );
      mostrarFeedback(res.message || 'Resposta registrada.');
      await carregarDados();
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao atualizar.', true);
    } finally {
      setEnviandoId(null);
    }
  }

  const nomeMes = mesExibido.toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div>
      {toast && (
        <div className={`toast-flutuante ${toast.tipo === 'erro' ? 'toast-erro' : 'toast-ok'}`}>
          <span>{toast.texto}</span>
          <button onClick={() => setToast(null)} className="toast-close" aria-label="Fechar notificação">
            ✕
          </button>
        </div>
      )}

      {proximaSessao && (
        <section className="card-white next-session-card">
          <div className="next-session-header">
            <div>
              <span className="label-clean">Sua próxima sessão</span>
              <h2 className="next-session-title">{formatarDataCompleta(proximaSessao.data)}</h2>
              <p className="next-session-time slot-hora">
                {formatarHora(proximaSessao.hora_inicio)} às {formatarHora(proximaSessao.hora_fim)}
              </p>
            </div>

            <div className="confirm-badges">
              <span className={`badge-pill badge-${proximaSessao.status}`}>{proximaSessao.status}</span>
              {proximaSessao.status === 'aprovado' && (
                <span className={`conf-pill ${CONFIRMACAO_INFO[proximaSessao.confirmacao_status || 'aguardando'].classe}`}>
                  {CONFIRMACAO_INFO[proximaSessao.confirmacao_status || 'aguardando'].label}
                </span>
              )}
              {proximaSessao.recorrente && <span className="tag-recorrente">Recorrente</span>}
              {proximaSessao.servico_nome && (
                <span className="tag-servico">
                  {proximaSessao.servico_nome}
                  {(proximaSessao.servico_valor_centavos || 0) > 0
                    ? ` • ${formatarMoedaCurta(proximaSessao.servico_valor_centavos)}`
                    : ''}
                </span>
              )}
            </div>
          </div>

          {proximaSessao.mensagem_admin && (
            <p className="confirm-note" style={{ marginTop: '10px' }}>
              <strong>Orientação:</strong> {proximaSessao.mensagem_admin}
            </p>
          )}

          {proximaSessao.status === 'aprovado' && proximaSessao.status_horario === 'ocupado' && (
            <div className="next-session-actions">
              <button
                type="button"
                className="btn-aprovar"
                disabled={enviandoId === `conf-${proximaSessao.id}`}
                onClick={() => handleAtualizarConfirmacao(proximaSessao.id, 'confirmado')}
              >
                {proximaSessao.confirmacao_status === 'confirmado'
                  ? '✓ Presença confirmada'
                  : '✓ Confirmar presença'}
              </button>

              <button
                type="button"
                className="btn-desmarcar-outline"
                disabled={enviandoId === `conf-${proximaSessao.id}`}
                onClick={() => handleAtualizarConfirmacao(proximaSessao.id, 'remarcar')}
              >
                ↻ Preciso remarcar / trocar horário
              </button>
            </div>
          )}
        </section>
      )}

      <section className="grid-dashboard client-grid">
        <div className="card-white client-calendar-card">
          <div className="section-title">Escolher data</div>
          <p className="section-subtitle">
            {antecedenciaMinima > 0
              ? `Dias com ponto verde possuem horários livres (solicitações com pelo menos ${formatarAntecedencia(antecedenciaMinima)} de antecedência).`
              : 'Dias com ponto verde possuem horários livres para solicitação.'}
          </p>

          <div className="cal-month-bar">
            <button className="cal-nav-btn" onClick={() => alterarMes(-1)} aria-label="Mês anterior">
              ‹
            </button>
            <strong style={{ textTransform: 'capitalize' }}>{nomeMes}</strong>
            <button className="cal-nav-btn" onClick={() => alterarMes(1)} aria-label="Próximo mês">
              ›
            </button>
          </div>

          <div className="cal-weekdays">
            {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((dia) => (
              <span key={dia}>{dia}</span>
            ))}
          </div>

          <div className="cal-days-grid">
            {diasCalendario.map((item, idx) => {
              if (!item) return <div key={`vazio-${idx}`} />;
              const ehPassado = item.data < hoje;
              const temVaga = !ehPassado && item.qtdLivres > 0;
              const selecionado = item.data === dataSelecionada;
              const ehHoje = item.data === hoje;

              return (
                <button
                  type="button"
                  key={item.data}
                  disabled={ehPassado}
                  className={[
                    'cal-day',
                    ehPassado ? 'passado' : '',
                    temVaga ? 'tem-vaga' : '',
                    selecionado ? 'selecionado' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => !ehPassado && setDataSelecionada(item.data)}
                  title={
                    ehPassado
                      ? 'Data encerrada'
                      : `${item.qtdLivres} horário(s) livre(s)`
                  }
                >
                  <span>{item.dia}</span>
                  {ehHoje && <span style={{ fontSize: '9px', display: 'block' }}>Hoje</span>}
                </button>
              );
            })}
          </div>

          <div className="cal-legenda">
            <span className="legenda-item">
              <span className="dot-verde" />
              Horários disponíveis
            </span>
          </div>
        </div>

        <div className="client-right-col">
          <div className="card-white">
            <div className="agenda-toolbar">
              <div>
                <h3 className="section-title">Horários disponíveis</h3>
                <p className="section-subtitle">{formatarDataCompleta(dataSelecionada)}</p>
              </div>
            </div>

            {servicos.length > 0 && (
              <div style={{ marginBottom: '12px' }}>
                <label className="label-clean" htmlFor="cli-servico">
                  Tipo de atendimento (opcional)
                </label>
                <select
                  id="cli-servico"
                  className="select-clean"
                  style={{ marginBottom: '4px' }}
                  value={servicoSelecionadoId}
                  onChange={(e) => setServicoSelecionadoId(e.target.value)}
                >
                  <option value="">Atendimento padrão</option>
                  {servicos.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome} ({s.duracao_minutos} min
                      {s.valor_centavos > 0 ? ` • ${formatarMoedaCurta(s.valor_centavos)}` : ''})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {carregando ? (
              <div className="empty-state">Carregando horários...</div>
            ) : dataSelecionada < hoje ? (
              <div className="empty-state">
                Selecione a data de hoje ou um dia futuro para solicitar um horário.
              </div>
            ) : horariosLivresDoDia.length === 0 ? (
              <div className="empty-state">
                {dataSelecionada === hoje && antecedenciaMinima > 0
                  ? `Nenhum horário disponível para hoje (solicitações exigem pelo menos ${formatarAntecedencia(antecedenciaMinima)} de antecedência). Escolha outro dia com ponto verde.`
                  : 'Nenhum horário disponível nesta data. Escolha outro dia com ponto verde no calendário.'}
              </div>
            ) : (
              <div>
                {horariosLivresDoDia.map((h) => (
                  <div key={h.id} className="slot-bar slot-status-livre">
                    <div className="slot-info">
                      <span className="slot-hora">
                        {formatarHora(h.hora_inicio)} – {formatarHora(h.hora_fim)}
                      </span>
                      <span className="slot-vago">Disponível</span>
                    </div>
                    <div className="slot-actions">
                      <button
                        type="button"
                        className="btn-agendar"
                        disabled={enviandoId === `sol-${h.id}`}
                        onClick={() => handleSolicitar(h.id)}
                      >
                        {enviandoId === `sol-${h.id}` ? 'Solicitando...' : 'Solicitar horário'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {resumoFinanceiroMes.possuiValores && (
            <div className="card-white">
              <div className="agenda-toolbar" style={{ marginBottom: '12px' }}>
                <div>
                  <h3 className="section-title">Resumo financeiro do mês</h3>
                  <p className="section-subtitle">
                    Acompanhamento das suas sessões aprovadas neste mês (somente leitura).
                  </p>
                </div>
              </div>
              <div
                className="finance-kpi-grid"
                style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginBottom: 0 }}
              >
                <div className="finance-kpi-card recebido">
                  <span className="finance-kpi-label">Pago no mês</span>
                  <strong className="finance-kpi-value">
                    {formatarMoedaCheia(resumoFinanceiroMes.pagoCentavos)}
                  </strong>
                  <span className="finance-kpi-sub">
                    {resumoFinanceiroMes.qtdPagas} sessão(ões) quitada(s)
                  </span>
                </div>
                <div className="finance-kpi-card pendente">
                  <span className="finance-kpi-label">Em aberto no mês</span>
                  <strong className="finance-kpi-value">
                    {formatarMoedaCheia(resumoFinanceiroMes.emAbertoCentavos)}
                  </strong>
                  <span className="finance-kpi-sub">
                    {resumoFinanceiroMes.qtdEmAberto} sessão(ões) pendente(s)
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="card-white">
            <div className="agenda-toolbar">
              <div>
                <h3 className="section-title">Meus agendamentos</h3>
                <p className="section-subtitle">
                  Acompanhe suas solicitações, recusas e consultas confirmadas.
                </p>
              </div>
              <div className="filter-pills">
                <button
                  type="button"
                  className={`filter-pill ${filtroHistorico === 'proximos' ? 'ativo' : ''}`}
                  onClick={() => setFiltroHistorico('proximos')}
                >
                  Próximos
                </button>
                <button
                  type="button"
                  className={`filter-pill ${filtroHistorico === 'todos' ? 'ativo' : ''}`}
                  onClick={() => setFiltroHistorico('todos')}
                >
                  Todos ({meusAgendamentos.length})
                </button>
              </div>
            </div>

            {carregando ? (
              <div className="empty-state">Carregando seus agendamentos...</div>
            ) : agendamentosFiltrados.length === 0 ? (
              <div className="empty-state">
                {filtroHistorico === 'proximos'
                  ? 'Você não possui consultas futuras no momento.'
                  : 'Nenhum agendamento registrado ainda.'}
              </div>
            ) : (
              <div className="drawer-history-list">
                {agendamentosFiltrados.map((ag) => (
                  <div key={ag.id} className="history-item">
                    <div className="history-item-top">
                      <strong className="slot-hora">
                        {formatarDataCompleta(ag.data)} • {formatarHora(ag.hora_inicio)} –{' '}
                        {formatarHora(ag.hora_fim)}
                      </strong>
                      <div className="confirm-badges">
                        <span className={`badge-pill badge-${ag.status}`}>{ag.status}</span>
                        {ag.status === 'aprovado' &&
                          (ag.presenca_status === 'concluida' ? (
                            <span className="conf-pill presenca-concluida">✓ Concluída</span>
                          ) : ag.presenca_status === 'falta' ? (
                            <span className="conf-pill presenca-falta">✕ Falta</span>
                          ) : (
                            <span className={`conf-pill ${CONFIRMACAO_INFO[ag.confirmacao_status || 'aguardando'].classe}`}>
                              {CONFIRMACAO_INFO[ag.confirmacao_status || 'aguardando'].label}
                            </span>
                          ))}
                        {ag.recorrente && <span className="tag-recorrente">Recorrente</span>}
                        {ag.servico_nome && (
                          <span className="tag-servico">
                            {ag.servico_nome}
                            {(ag.servico_valor_centavos || 0) > 0
                              ? ` • ${formatarMoedaCurta(ag.servico_valor_centavos)}`
                              : ''}
                          </span>
                        )}
                        {ag.status === 'aprovado' &&
                          ag.status_horario !== 'cancelado' &&
                          (ag.pagamento_status === 'pago' ? (
                            <span className="pag-pill pag-pago">
                              ✓ Pago
                              {ag.pago_em ? ` • ${formatarDataCurtaIso(ag.pago_em)}` : ''}
                              {(ag.valor_cobrado_centavos || 0) > 0
                                ? ` • ${formatarMoedaCurta(ag.valor_cobrado_centavos)}`
                                : ''}
                            </span>
                          ) : ag.pagamento_status === 'isento' ? (
                            <span className="pag-pill pag-isento">Isento</span>
                          ) : (ag.valor_cobrado_centavos || 0) > 0 &&
                            ag.presenca_status !== 'falta' ? (
                            <span className="pag-pill pag-pendente">
                              Em aberto • {formatarMoedaCurta(ag.valor_cobrado_centavos)}
                            </span>
                          ) : null)}
                      </div>
                    </div>

                    {ag.status === 'recusado' ? (
                      <div className="history-refusal-note">
                        <strong>Motivo da recusa:</strong>{' '}
                        {ag.mensagem_admin || 'Solicitação recusada pelo profissional.'}
                      </div>
                    ) : (
                      ag.mensagem_admin && (
                        <div className="history-note">
                          <strong>Orientação:</strong> {ag.mensagem_admin}
                        </div>
                      )
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}