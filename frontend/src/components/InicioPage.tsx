'use client';

import { useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { ehHorarioDisponivelParaAdmin } from '@/lib/agendaTempo';
import type {
  FinanceiroResponse,
  HorarioAgenda,
  PacienteResumo,
  SecaoAdmin,
  Usuario,
} from '@/types';

const CONFIRMACAO_INFO = {
  aguardando: { label: 'Aguardando conf.', classe: 'conf-aguardando' },
  confirmado: { label: 'Confirmado', classe: 'conf-confirmado' },
  remarcar: { label: 'Pediu troca', classe: 'conf-remarcar' },
};

const PRESENCA_INFO = {
  concluida: { label: '✓ Concluída', classe: 'presenca-concluida' },
  falta: { label: '✕ Falta', classe: 'presenca-falta' },
};

function obterDataLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function obterMesAtual(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function obterSaudacao(): string {
  const hora = new Date().getHours();
  if (hora < 12) return 'Bom dia';
  if (hora < 18) return 'Boa tarde';
  return 'Boa noite';
}

function formatarDataCurta(dataStr: string): string {
  if (!dataStr) return '';
  const [, mes, dia] = dataStr.split('-');
  return `${dia}/${mes}`;
}

function formatarHora(hora?: string): string {
  return hora?.slice(0, 5) || '';
}

function formatarMoeda(centavos?: number): string {
  return (Number(centavos || 0) / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function montarLinkConfirmacaoWhatsApp(horario: HorarioAgenda): string | null {
  if (!horario.cliente_telefone) return null;
  const digitos = String(horario.cliente_telefone).replace(/\D/g, '');
  if (digitos.length < 10) return null;
  const numero =
    digitos.length === 10 || digitos.length === 11 ? `55${digitos}` : digitos;

  const urlConfirmacao = horario.token_confirmacao
    ? `${window.location.origin}/confirmar/${horario.token_confirmacao}`
    : '';

  const textoBase = `Olá ${horario.cliente_nome || ''}, tudo bem? Passando para confirmar sua consulta em ${formatarDataCurta(horario.data)} às ${formatarHora(horario.hora_inicio)}.`;
  const texto = urlConfirmacao
    ? `${textoBase} Confirme presença ou solicite troca em 1 clique aqui: ${urlConfirmacao}`
    : textoBase;

  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

interface InicioPageProps {
  usuario: Usuario;
  onNavegar: (secao: SecaoAdmin) => void;
  onAtualizarPendentes?: (qtd: number) => void;
}

export function InicioPage({
  usuario,
  onNavegar,
  onAtualizarPendentes,
}: InicioPageProps) {
  const hoje = obterDataLocal();
  const mesAtual = obterMesAtual();

  const [horarios, setHorarios] = useState<HorarioAgenda[]>([]);
  const [pacientes, setPacientes] = useState<PacienteResumo[]>([]);
  const [financeiro, setFinanceiro] = useState<FinanceiroResponse | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

  async function carregarPainel(exibirLoading = false) {
    if (exibirLoading) setCarregando(true);
    setErro('');
    try {
      const [listaHorarios, listaPacientes, dadosFinanceiro] = await Promise.all([
        api<HorarioAgenda[]>('/agenda/horarios'),
        api<PacienteResumo[]>('/agenda/clientes'),
        api<FinanceiroResponse>(`/agenda/financeiro?mes=${mesAtual}`),
      ]);

      setHorarios(listaHorarios);
      setPacientes(listaPacientes);
      setFinanceiro(dadosFinanceiro);

      const qtdPendentes = listaHorarios.filter(
        (h) => h.status === 'pendente'
      ).length;
      onAtualizarPendentes?.(qtdPendentes);
    } catch (err) {
      setErro(
        err instanceof Error ? err.message : 'Erro ao carregar visão geral.'
      );
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregarPainel(true);
    // Carga inicial única do dashboard executivo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pendentes = useMemo(
    () => horarios.filter((h) => h.status === 'pendente'),
    [horarios]
  );

  const consultasHoje = useMemo(
    () =>
      horarios
        .filter((h) => h.data === hoje && h.status === 'ocupado')
        .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio)),
    [horarios, hoje]
  );

  const proximasConsultas = useMemo(
    () =>
      horarios
        .filter((h) => h.data > hoje && h.status === 'ocupado')
        .sort((a, b) => {
          const cmp = a.data.localeCompare(b.data);
          return cmp !== 0 ? cmp : a.hora_inicio.localeCompare(b.hora_inicio);
        })
        .slice(0, 6),
    [horarios, hoje]
  );

  const confirmadasHoje = useMemo(
    () =>
      consultasHoje.filter(
        (h) =>
          h.confirmacao_status === 'confirmado' ||
          h.presenca_status === 'concluida'
      ).length,
    [consultasHoje]
  );

  const pedidosTroca = useMemo(
    () =>
      horarios.filter(
        (h) =>
          h.data >= hoje &&
          h.status === 'ocupado' &&
          h.confirmacao_status === 'remarcar' &&
          h.presenca_status === 'pendente'
      ),
    [horarios, hoje]
  );

  const horariosLivresFuturos = useMemo(
    () => horarios.filter((h) => ehHorarioDisponivelParaAdmin(h)).length,
    [horarios]
  );

  const metricasPresencaMes = useMemo(() => {
    const doMes = horarios.filter(
      (h) => h.data.startsWith(mesAtual) && h.status === 'ocupado'
    );
    const concluidas = doMes.filter(
      (h) => h.presenca_status === 'concluida'
    ).length;
    const faltas = doMes.filter((h) => h.presenca_status === 'falta').length;
    const finalizadas = concluidas + faltas;
    const taxa =
      finalizadas > 0 ? Math.round((concluidas / finalizadas) * 100) : null;
    return { concluidas, faltas, taxa };
  }, [horarios, mesAtual]);

  const percentualRecebido = useMemo(() => {
    const previsto = financeiro?.resumo?.previsto_centavos || 0;
    const recebido = financeiro?.resumo?.recebido_centavos || 0;
    if (previsto <= 0) return 0;
    return Math.min(100, Math.round((recebido / previsto) * 100));
  }, [financeiro]);

  const primeiroNome = usuario.nome.split(' ')[0] || usuario.nome;
  const listaExibida =
    consultasHoje.length > 0 ? consultasHoje : proximasConsultas;
  const exibindoHoje = consultasHoje.length > 0;
  const temAlertas =
    pendentes.length > 0 ||
    pedidosTroca.length > 0 ||
    (financeiro?.resumo?.qtd_pendentes || 0) > 0;

  return (
    <div>
      {erro && (
        <div className="alerta-erro" role="alert">
          {erro}
        </div>
      )}

      {/* SAUDAÇÃO + ATALHOS RÁPIDOS */}
      <section className="home-hero-bar">
        <div>
          <h2 className="home-greeting">
            {obterSaudacao()}, {primeiroNome}
          </h2>
          <p className="home-summary-line">
            {carregando
              ? 'Atualizando os indicadores da sua rotina...'
              : consultasHoje.length > 0
                ? `Você tem ${consultasHoje.length} consulta(s) agendada(s) para hoje e ${pendentes.length} solicitação(ões) pendente(s).`
                : `Nenhuma consulta marcada para hoje • ${horariosLivresFuturos} horário(s) livre(s) na agenda.`}
          </p>
        </div>

        <div className="cta-group home-hero-actions">
          <button
            type="button"
            className="btn-neutro"
            disabled={carregando}
            onClick={() => carregarPainel(true)}
          >
            ↻ Atualizar
          </button>
          <button
            type="button"
            className="btn-outline-royal"
            onClick={() => onNavegar('financeiro')}
          >
            Fechamento do mês
          </button>
          <button
            type="button"
            className="btn-royal"
            style={{ width: 'auto', margin: 0 }}
            onClick={() => onNavegar('agenda')}
          >
            Abrir Agenda
          </button>
        </div>
      </section>

      {/* 4 KPIS EXECUTIVOS CLICÁVEIS */}
      <section className="finance-kpi-grid">
        <button
          type="button"
          className="finance-kpi-card previsto home-kpi-btn"
          onClick={() => onNavegar('agenda')}
        >
          <span className="finance-kpi-label">Consultas hoje</span>
          <strong className="finance-kpi-value">{consultasHoje.length}</strong>
          <span className="finance-kpi-sub">
            {consultasHoje.length > 0
              ? `${confirmadasHoje} confirmada(s) • Ver Agenda ›`
              : `${horariosLivresFuturos} vaga(s) livre(s) ›`}
          </span>
        </button>

        <button
          type="button"
          className={`finance-kpi-card home-kpi-btn ${
            pendentes.length > 0 ? 'pendente' : ''
          }`}
          onClick={() => onNavegar('solicitacoes')}
        >
          <span className="finance-kpi-label">Solicitações</span>
          <strong className="finance-kpi-value">{pendentes.length}</strong>
          <span className="finance-kpi-sub">
            {pendentes.length > 0
              ? 'Aguardando aprovação ›'
              : 'Nenhuma pendência ›'}
          </span>
        </button>

        <button
          type="button"
          className="finance-kpi-card recebido home-kpi-btn"
          onClick={() => onNavegar('financeiro')}
        >
          <span className="finance-kpi-label">Recebido no mês</span>
          <strong className="finance-kpi-value">
            {formatarMoeda(financeiro?.resumo?.recebido_centavos)}
          </strong>
          <span className="finance-kpi-sub">
            Previsto: {formatarMoeda(financeiro?.resumo?.previsto_centavos)} ›
          </span>
        </button>

        <button
          type="button"
          className="finance-kpi-card home-kpi-btn"
          onClick={() => onNavegar('pacientes')}
        >
          <span className="finance-kpi-label">Comparecimento (mês)</span>
          <strong className="finance-kpi-value">
            {metricasPresencaMes.taxa !== null
              ? `${metricasPresencaMes.taxa}%`
              : '—'}
          </strong>
          <span className="finance-kpi-sub">
            {metricasPresencaMes.concluidas} concluída(s) •{' '}
            {metricasPresencaMes.faltas} falta(s)
          </span>
        </button>
      </section>

      {/* CONTEÚDO PRINCIPAL EM 2 COLUNAS */}
      <section className="home-main-grid">
        {/* COLUNA ESQUERDA: AGENDA DE HOJE / PRÓXIMAS */}
        <div className="card-white" style={{ marginBottom: 0 }}>
          <div className="home-card-header">
            <div className="home-card-header-text">
              <h3 className="section-title" style={{ marginBottom: '4px' }}>
                {exibindoHoje ? 'Agenda de hoje' : 'Próximas consultas'}
              </h3>
              <p className="section-subtitle" style={{ margin: 0 }}>
                {exibindoHoje
                  ? 'Acompanhe as sessões previstas para o dia de hoje.'
                  : 'Nenhuma consulta hoje — exibindo os próximos horários reservados.'}
              </p>
            </div>

            <button
              type="button"
              className="private-note-add-btn home-header-link"
              onClick={() => onNavegar('agenda')}
            >
              Ver agenda completa ›
            </button>
          </div>

          {carregando ? (
            <div className="empty-state">Carregando sessões...</div>
          ) : listaExibida.length === 0 ? (
            <div className="empty-state">
              <p>Nenhuma consulta futura agendada ainda.</p>
              <button
                type="button"
                className="btn-royal"
                style={{ width: 'auto', marginTop: '12px' }}
                onClick={() => onNavegar('agenda')}
              >
                Ir para a Agenda
              </button>
            </div>
          ) : (
            <div className="home-session-list">
              {listaExibida.map((h) => {
                const presenca =
                  h.presenca_status && h.presenca_status !== 'pendente'
                    ? PRESENCA_INFO[h.presenca_status]
                    : null;
                const conf = !presenca
                  ? CONFIRMACAO_INFO[h.confirmacao_status || 'aguardando']
                  : null;
                const estado = presenca || conf;
                const linkWhats =
                  !presenca && h.confirmacao_status !== 'confirmado'
                    ? montarLinkConfirmacaoWhatsApp(h)
                    : null;

                return (
                  <div key={h.id} className="home-session-row">
                    <div className="home-session-main">
                      <div className="slot-main-top">
                        <span className="slot-hora">
                          {!exibindoHoje && `${formatarDataCurta(h.data)} • `}
                          {formatarHora(h.hora_inicio)} –{' '}
                          {formatarHora(h.hora_fim)}
                        </span>
                        <strong className="slot-paciente">
                          {h.cliente_nome || 'Paciente'}
                        </strong>
                        {h.recorrente && (
                          <span className="tag-recorrente">↻</span>
                        )}
                      </div>
                      {h.servico_nome && (
                        <span className="slot-meta-sub">{h.servico_nome}</span>
                      )}
                    </div>

                    <div className="slot-actions">
                      {estado && (
                        <span className={`conf-pill ${estado.classe}`}>
                          {estado.label}
                        </span>
                      )}
                      {linkWhats && (
                        <a
                          className="btn-whatsapp"
                          href={linkWhats}
                          target="_blank"
                          rel="noreferrer"
                          title="Enviar confirmação no WhatsApp"
                        >
                          WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* COLUNA DIREITA: ATENÇÃO IMEDIATA + PULSO DO MÊS */}
        <div className="home-side-col">
          <div className="card-white" style={{ marginBottom: 0 }}>
            <h3 className="section-title" style={{ marginBottom: '12px' }}>
              Atenção imediata
            </h3>

            {carregando ? (
              <div className="empty-state" style={{ padding: '16px' }}>
                Verificando pendências...
              </div>
            ) : !temAlertas ? (
              <div className="home-all-good">
                <strong>Tudo em dia!</strong>
                <span>
                  Sem solicitações pendentes, pedidos de troca ou cobranças em
                  aberto agora.
                </span>
              </div>
            ) : (
              <div className="home-alerts-list">
                {pendentes.length > 0 && (
                  <button
                    type="button"
                    className="home-alert-item alerta"
                    onClick={() => onNavegar('solicitacoes')}
                  >
                    <div>
                      <strong>
                        {pendentes.length} solicitação(ões) pendente(s)
                      </strong>
                      <span>Aguardando aprovação ou recusa</span>
                    </div>
                    <span>Revisar ›</span>
                  </button>
                )}

                {pedidosTroca.length > 0 && (
                  <button
                    type="button"
                    className="home-alert-item perigo"
                    onClick={() => onNavegar('agenda')}
                  >
                    <div>
                      <strong>
                        {pedidosTroca.length} pedido(s) de remarcação
                      </strong>
                      <span>
                        Paciente sinalizou que precisa trocar o horário
                      </span>
                    </div>
                    <span>Agenda ›</span>
                  </button>
                )}

                {(financeiro?.resumo?.qtd_pendentes || 0) > 0 && (
                  <button
                    type="button"
                    className="home-alert-item"
                    onClick={() => onNavegar('financeiro')}
                  >
                    <div>
                      <strong>
                        {formatarMoeda(financeiro?.resumo?.pendente_centavos)} a
                        receber
                      </strong>
                      <span>
                        {financeiro?.resumo?.qtd_pendentes} sessão(ões) em
                        aberto neste mês
                      </span>
                    </div>
                    <span>Fechar ›</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="card-white" style={{ marginBottom: 0 }}>
            <div className="agenda-toolbar" style={{ marginBottom: '12px' }}>
              <h3 className="section-title" style={{ marginBottom: 0 }}>
                Pulso do mês
              </h3>
              <button
                type="button"
                className="private-note-add-btn"
                onClick={() => onNavegar('financeiro')}
              >
                Detalhes ›
              </button>
            </div>

            <div className="home-progress-header">
              <span>Recebimento mensal</span>
              <strong className="slot-hora">{percentualRecebido}%</strong>
            </div>

            <div className="home-progress-track" aria-hidden="true">
              <div
                className="home-progress-fill"
                style={{ width: `${percentualRecebido}%` }}
              />
            </div>

            <div className="home-mini-stats">
              <div className="home-mini-stat">
                <span>Pacientes ativos</span>
                <strong className="slot-hora">{pacientes.length}</strong>
              </div>
              <div className="home-mini-stat">
                <span>Vagas livres</span>
                <strong className="slot-hora">{horariosLivresFuturos}</strong>
              </div>
              <div className="home-mini-stat">
                <span>Sessões no mês</span>
                <strong className="slot-hora">
                  {financeiro?.resumo?.total_sessoes || 0}
                </strong>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
