'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { ehHorarioDisponivelParaAdmin } from '@/lib/agendaTempo';
import type {
  FinanceiroResponse,
  HorarioAgenda,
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
  const [financeiro, setFinanceiro] = useState<FinanceiroResponse | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

  const carregarPainel = useCallback(
    async (exibirLoading = false) => {
      if (exibirLoading) setCarregando(true);
      setErro('');
      try {
        const [listaHorarios, dadosFinanceiro] = await Promise.all([
          api<HorarioAgenda[]>('/agenda/horarios'),
          api<FinanceiroResponse>(`/agenda/financeiro?mes=${mesAtual}`),
        ]);

        setHorarios(listaHorarios);
        setFinanceiro(dadosFinanceiro);

        const qtdPendentes = listaHorarios.filter(
          (h) => h.status === 'pendente'
        ).length;
        onAtualizarPendentes?.(qtdPendentes);
      } catch (err) {
        setErro(
          err instanceof Error ? err.message : 'Erro ao carregar resumo do dia.'
        );
      } finally {
        setCarregando(false);
      }
    },
    [mesAtual, onAtualizarPendentes]
  );

  useEffect(() => {
    carregarPainel(true);
  }, [carregarPainel]);

  useEffect(() => {
    function atualizarAoVoltar() {
      if (document.visibilityState === 'visible') {
        carregarPainel(false);
      }
    }

    window.addEventListener('online', atualizarAoVoltar);
    window.addEventListener('focus', atualizarAoVoltar);
    document.addEventListener('visibilitychange', atualizarAoVoltar);
    return () => {
      window.removeEventListener('online', atualizarAoVoltar);
      window.removeEventListener('focus', atualizarAoVoltar);
      document.removeEventListener('visibilitychange', atualizarAoVoltar);
    };
  }, [carregarPainel]);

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

  const totalPendencias = pendentes.length + pedidosTroca.length;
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
        <div
          className="alerta-erro"
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <span>{erro}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="btn-neutro"
              disabled={carregando}
              onClick={() => carregarPainel(true)}
            >
              Tentar novamente
            </button>
            <button
              type="button"
              className="toast-close"
              onClick={() => setErro('')}
              aria-label="Fechar aviso"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* TOPO ENXUTO: SAUDAÇÃO + 1 AÇÃO PRINCIPAL */}
      <section className="home-top-strip">
        <div>
          <h2 className="home-greeting">
            {obterSaudacao()}, {primeiroNome}
          </h2>
          <p className="home-summary-line">
            {carregando
              ? 'Carregando resumo do seu dia...'
              : consultasHoje.length > 0
                ? `${consultasHoje.length} consulta(s) agendada(s) para hoje.`
                : `Nenhuma consulta marcada para hoje • ${horariosLivresFuturos} vaga(s) livre(s) na agenda.`}
          </p>
        </div>

        <button
          type="button"
          className="btn-royal"
          style={{ width: 'auto', margin: 0 }}
          onClick={() => onNavegar('agenda')}
        >
          Abrir Agenda
        </button>
      </section>

      {/* 3 INDICADORES ESSENCIAIS */}
      <section className="home-kpi-grid-3">
        <button
          type="button"
          className="finance-kpi-card previsto home-kpi-btn"
          onClick={() => onNavegar('agenda')}
        >
          <span className="finance-kpi-label">Consultas hoje</span>
          <strong className="finance-kpi-value">{consultasHoje.length}</strong>
          <span className="finance-kpi-sub">
            {consultasHoje.length > 0
              ? `${confirmadasHoje} confirmada(s) ›`
              : `${horariosLivresFuturos} vaga(s) livre(s) ›`}
          </span>
        </button>

        <button
          type="button"
          className={`finance-kpi-card home-kpi-btn ${
            totalPendencias > 0 ? 'pendente' : ''
          }`}
          onClick={() =>
            onNavegar(pendentes.length > 0 ? 'solicitacoes' : 'agenda')
          }
        >
          <span className="finance-kpi-label">Pendências</span>
          <strong className="finance-kpi-value">{totalPendencias}</strong>
          <span className="finance-kpi-sub">
            {totalPendencias > 0
              ? 'Solicitações ou trocas ›'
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
      </section>

      {/* CONTEÚDO PRINCIPAL EM 2 BLOCOS LIMPOS */}
      <section className="home-main-grid">
        <div className="card-white" style={{ marginBottom: 0 }}>
          <div className="home-card-header">
            <div className="home-card-header-text">
              <h3 className="section-title" style={{ marginBottom: '4px' }}>
                {exibindoHoje ? 'Atendimentos de hoje' : 'Próximas consultas'}
              </h3>
              <p className="section-subtitle" style={{ margin: 0 }}>
                {exibindoHoje
                  ? 'Sessões previstas para o dia de hoje.'
                  : 'Próximos horários já reservados na sua agenda.'}
              </p>
            </div>

            <button
              type="button"
              className="private-note-add-btn home-header-link"
              onClick={() => onNavegar('agenda')}
            >
              Ver agenda ›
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
                      {financeiro?.resumo?.qtd_pendentes} sessão(ões) em aberto
                      neste mês
                    </span>
                  </div>
                  <span>Fechar ›</span>
                </button>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
