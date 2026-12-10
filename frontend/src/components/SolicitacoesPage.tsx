'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import type { HorarioAgenda } from '@/types';

const DIAS_SEMANA = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

const TEMPLATES_RECUSA = [
  'Horário indisponível no momento.',
  'Imprevisto na agenda. Por favor, escolha outro horário.',
  'Necessário reagendar para outro dia.',
  'Horário reservado para acompanhamento recorrente.',
];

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
  const valor = Number(centavos || 0) / 100;
  if (valor <= 0) return '';
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function montarLinkWhatsApp(telefone?: string | null): string | null {
  if (!telefone) return null;
  const digitos = String(telefone).replace(/\D/g, '');
  if (digitos.length < 10) return null;
  const numero =
    digitos.length === 10 || digitos.length === 11 ? `55${digitos}` : digitos;
  return `https://wa.me/${numero}`;
}

interface SolicitacoesPageProps {
  onAtualizarPendentes?: (count: number) => void;
  onIrParaAgenda?: () => void;
}

export function SolicitacoesPage({
  onAtualizarPendentes,
  onIrParaAgenda,
}: SolicitacoesPageProps) {
  const hoje = obterDataLocal();

  const [pendentes, setPendentes] = useState<HorarioAgenda[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [toast, setToast] = useState<{ texto: string; tipo: 'ok' | 'erro' } | null>(null);

  const [mensagensResposta, setMensagensResposta] = useState<Record<number, string>>({});
  const [solicitacaoParaRecusar, setSolicitacaoParaRecusar] = useState<HorarioAgenda | null>(null);
  const [motivoRecusa, setMotivoRecusa] = useState('');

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

  async function carregarPendentes(exibirCarregamento = false) {
    if (exibirCarregamento) setCarregando(true);
    try {
      const lista = await api<HorarioAgenda[]>('/agenda/horarios');
      const filtrados = lista
        .filter((h) => h.status === 'pendente')
        .sort((a, b) => {
          const cmpData = a.data.localeCompare(b.data);
          if (cmpData !== 0) return cmpData;
          return a.hora_inicio.localeCompare(b.hora_inicio);
        });

      setPendentes(filtrados);
      onAtualizarPendentes?.(filtrados.length);
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao carregar.', true);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregarPendentes(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pendentesHoje = useMemo(
    () => pendentes.filter((item) => item.data === hoje).length,
    [pendentes, hoje]
  );

  async function handleResponder(
    agendamentoId: number | null,
    decisao: 'aprovado' | 'recusado',
    mensagemPersonalizada: string | null = null
  ) {
    if (!agendamentoId) return;
    setEnviando(true);
    try {
      const mensagem_admin =
        mensagemPersonalizada !== null
          ? mensagemPersonalizada
          : mensagensResposta[agendamentoId] || '';

      const res = await api<{ message?: string }>(
        `/agenda/agendamentos/${agendamentoId}/responder`,
        {
          method: 'PATCH',
          body: JSON.stringify({ decisao, mensagem_admin }),
        }
      );

      mostrarFeedback(res.message || 'Solicitação atualizada.');

      setMensagensResposta((atual) => {
        const novas = { ...atual };
        delete novas[agendamentoId];
        return novas;
      });

      if (decisao === 'recusado') {
        setSolicitacaoParaRecusar(null);
        setMotivoRecusa('');
      }

      await carregarPendentes();
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao responder.', true);
    } finally {
      setEnviando(false);
    }
  }

  function abrirModalRecusa(item: HorarioAgenda) {
    setSolicitacaoParaRecusar(item);
    setMotivoRecusa(
      item.agendamento_id ? mensagensResposta[item.agendamento_id] || '' : ''
    );
  }

  function fecharModalRecusa() {
    if (!enviando) {
      setSolicitacaoParaRecusar(null);
      setMotivoRecusa('');
    }
  }

  async function handleConfirmarRecusa(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!solicitacaoParaRecusar) return;
    await handleResponder(
      solicitacaoParaRecusar.agendamento_id,
      'recusado',
      motivoRecusa
    );
  }

  return (
    <div>
      {toast && (
        <div className={`toast-flutuante ${toast.tipo === 'erro' ? 'toast-erro' : 'toast-ok'}`}>
          <span>{toast.texto}</span>
          <button type="button" onClick={() => setToast(null)} className="toast-close" aria-label="Fechar notificação">
            ✕
          </button>
        </div>
      )}

      <section className="top-action-bar">
        <div className="metrics-group">
          <div className={`metric-pill ${pendentes.length > 0 ? 'alerta' : ''}`}>
            <span>Aguardando análise</span>
            <strong>{pendentes.length}</strong>
          </div>
          <div className="metric-pill">
            <span>Para hoje</span>
            <strong>{pendentesHoje}</strong>
          </div>
        </div>

        <div className="cta-group">
          <button
            type="button"
            className="btn-neutro"
            disabled={carregando || enviando}
            onClick={() => carregarPendentes(true)}
          >
            ↻ Atualizar
          </button>

          {onIrParaAgenda && (
            <button type="button" className="btn-outline-royal" onClick={onIrParaAgenda}>
              Ver Agenda
            </button>
          )}
        </div>
      </section>

      <section className="card-white">
        <div className="agenda-toolbar">
          <div>
            <h3 className="section-title">Pedidos pendentes</h3>
            <p className="section-subtitle">
              Aprove rapidamente ou recuse informando uma justificativa ao paciente.
            </p>
          </div>
        </div>

        {carregando ? (
          <div className="empty-state">Carregando solicitações...</div>
        ) : pendentes.length === 0 ? (
          <div className="empty-state">
            <p>Nenhuma solicitação pendente no momento. Tudo em dia!</p>
            {onIrParaAgenda && (
              <button
                type="button"
                className="btn-royal"
                style={{ width: 'auto', marginTop: '12px' }}
                onClick={onIrParaAgenda}
              >
                Voltar para a Agenda
              </button>
            )}
          </div>
        ) : (
          <div className="pending-list">
            {pendentes.map((item) => {
              const linkWhats = montarLinkWhatsApp(item.cliente_telefone);
              const agId = item.agendamento_id || item.id;

              return (
                <article className="pending-card" key={agId}>
                  <div className="pending-card-top">
                    <div className="pending-card-identity">
                      <strong>{item.cliente_nome}</strong>
                      <div className="pending-card-meta">
                        <span className="pending-time slot-hora">
                          {formatarDataCompleta(item.data)} • {formatarHora(item.hora_inicio)} às{' '}
                          {formatarHora(item.hora_fim)}
                        </span>

                        {item.servico_nome && (
                          <span className="tag-servico">
                            {item.servico_nome}
                            {(item.servico_valor_centavos || 0) > 0
                              ? ` • ${formatarMoedaCurta(item.servico_valor_centavos)}`
                              : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pending-card-badges">
                      <span className="badge-pill badge-pendente">Pendente</span>
                      {linkWhats && (
                        <a
                          className="btn-whatsapp"
                          href={linkWhats}
                          target="_blank"
                          rel="noreferrer"
                          title="Conversar com paciente no WhatsApp"
                        >
                          WhatsApp
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="pending-card-body">
                    <input
                      className="input-clean"
                      style={{ marginBottom: 0 }}
                      type="text"
                      placeholder="Orientação opcional para o paciente (enviada ao aprovar)..."
                      value={mensagensResposta[agId] || ''}
                      onChange={(e) =>
                        setMensagensResposta((atual) => ({
                          ...atual,
                          [agId]: e.target.value,
                        }))
                      }
                    />

                    <div className="pending-card-actions">
                      <button
                        type="button"
                        className="btn-aprovar"
                        disabled={enviando}
                        onClick={() => handleResponder(item.agendamento_id, 'aprovado')}
                      >
                        ✓ Aprovar
                      </button>

                      <button
                        type="button"
                        className="btn-recusar"
                        disabled={enviando}
                        onClick={() => abrirModalRecusa(item)}
                      >
                        ✕ Recusar
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {solicitacaoParaRecusar && (
        <div className="modal-backdrop" onClick={fecharModalRecusa}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="section-title">Recusar solicitação</h3>
                <p className="section-subtitle">
                  Informe o motivo ao paciente ou escolha uma resposta rápida.
                </p>
              </div>
              <button type="button" className="toast-close" onClick={fecharModalRecusa} aria-label="Fechar modal">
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
                    className={`preset-chip ${motivoRecusa.trim() === texto ? 'ativo' : ''}`}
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
                <button type="button" className="btn-neutro" disabled={enviando} onClick={fecharModalRecusa}>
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