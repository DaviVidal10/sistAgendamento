'use client';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ehHorarioPassadoLocal, obterDataLocal } from '@/lib/agendaTempo';
import type { FormaPagamento, HorarioAgenda, StatusPagamento } from '@/types';

const CONFIRMACAO_INFO = {
  aguardando: { label: 'Aguardando conf.', classe: 'conf-aguardando' },
  confirmado: { label: 'Confirmado', classe: 'conf-confirmado' },
  remarcar: { label: 'Pediu troca', classe: 'conf-remarcar' },
};

const PRESENCA_INFO = {
  concluida: { label: '✓ Concluída', classe: 'presenca-concluida' },
  falta: { label: '✕ Falta', classe: 'presenca-falta' },
};

const FORMAS_PAGAMENTO: Array<{ id: FormaPagamento; label: string }> = [
  { id: 'pix', label: 'Pix' },
  { id: 'cartao', label: 'Cartão' },
  { id: 'outro', label: 'Outro' },
];

const FORMA_LABELS: Record<string, string> = {
  pix: 'Pix',
  cartao: 'Cartão',
  outro: 'Outro',
};

function formatarHora(hora?: string): string {
  return hora?.slice(0, 5) || '';
}

function formatarMoedaCurta(centavos?: number | null): string {
  const valor = Number(centavos || 0) / 100;
  if (valor <= 0) return '';
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarMoedaCheia(centavos?: number | null): string {
  return (Number(centavos || 0) / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function parseValorParaCentavos(texto: string): number {
  const limpo = String(texto || '').trim().replace(/\s/g, '').replace('R$', '');
  if (!limpo) return 0;
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
  const num = Number(normalizado);
  if (!Number.isFinite(num) || num < 0) return -1;
  return Math.round(num * 100);
}

function formatarTimestampCurto(isoStr?: string | null): string {
  if (!isoStr) return '';
  const data = new Date(isoStr);
  if (Number.isNaN(data.getTime())) return '';
  return data.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface SessaoDrawerProps {
  horario: HorarioAgenda | null;
  horariosLivresFuturos?: HorarioAgenda[];
  enviando: boolean;
  formatarDataCompleta: (d?: string) => string;
  montarLinkConfirmacaoWhatsApp: (h: HorarioAgenda) => string | null;
  onFechar: () => void;
  onAbrirReserva: (h: HorarioAgenda) => void;
  onAbrirSolicitacoes?: () => void;
  onAlternarConfirmacao: (h: HorarioAgenda) => void;
  onCopiarLink: (token?: string | null) => void;
  onRegistrarPresenca: (h: HorarioAgenda, status: 'concluida' | 'falta') => void;
  onAtualizarPagamento: (
    agendamentoId: number,
    payload: {
      pagamento_status?: StatusPagamento;
      forma_pagamento?: FormaPagamento | null;
      valor_cobrado_centavos?: number;
    }
  ) => Promise<boolean>;
  onSalvarNota: (agendamentoId: number, nota: string) => Promise<void>;
  onSalvarEdicao: (
    horarioId: number,
    payload: { data: string; hora_inicio: string; hora_fim: string }
  ) => Promise<boolean>;
  onRemarcarSessao?: (
    agendamentoId: number,
    novoHorarioId: number
  ) => Promise<boolean>;
  onDesmarcar: (horarioId: number) => Promise<boolean>;
  onEncerrarRecorrencia: (grupoId: string, aPartirDe: string) => Promise<boolean>;
  onExcluirHorario: (horarioId: number) => Promise<boolean>;
}

export function SessaoDrawer({
  horario,
  horariosLivresFuturos = [],
  enviando,
  formatarDataCompleta,
  montarLinkConfirmacaoWhatsApp,
  onFechar,
  onAbrirReserva,
  onAbrirSolicitacoes,
  onAlternarConfirmacao,
  onCopiarLink,
  onRegistrarPresenca,
  onAtualizarPagamento,
  onSalvarNota,
  onSalvarEdicao,
  onRemarcarSessao,
  onDesmarcar,
  onEncerrarRecorrencia,
  onExcluirHorario,
}: SessaoDrawerProps) {
  const [editando, setEditando] = useState(false);
  const [remarcando, setRemarcando] = useState(false);
  const [novoHorarioIdRemarcar, setNovoHorarioIdRemarcar] = useState('');
  const [editData, setEditData] = useState('');
  const [editInicio, setEditInicio] = useState('');
  const [editFim, setEditFim] = useState('');
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>(
    horario?.forma_pagamento || 'pix'
  );
  const [editandoValor, setEditandoValor] = useState(false);
  const [valorInput, setValorInput] = useState(
    (Number(horario?.valor_cobrado_centavos || 0) / 100).toFixed(2).replace('.', ',')
  );
  const [notaTexto, setNotaTexto] = useState(horario?.nota_privada || '');
  const [confirmandoDesmarcar, setConfirmandoDesmarcar] = useState(false);
  const [confirmandoExcluir, setConfirmandoExcluir] = useState(false);
  const [fechando, setFechando] = useState(false);
  const timerFecharRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fecharComAnimacao = useCallback(() => {
    if (enviando || fechando) return;
    setFechando(true);
    timerFecharRef.current = setTimeout(() => {
      onFechar();
    }, 200);
  }, [enviando, fechando, onFechar]);

  useEffect(() => {
    return () => {
      if (timerFecharRef.current) clearTimeout(timerFecharRef.current);
    };
  }, []);

  useEffect(() => {
    if (!horario) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') fecharComAnimacao();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [horario, fecharComAnimacao]);

  if (!horario) return null;

  const hoje = obterDataLocal();
  const ocupado = ['pendente', 'ocupado', 'aprovado'].includes(horario.status);
  const temAgendamento = horario.status === 'ocupado' && Boolean(horario.agendamento_id);
  const horarioEncerrado =
    horario.status === 'encerrado' ||
    (horario.status === 'livre' &&
      ehHorarioPassadoLocal(horario.data, horario.hora_inicio));
  const presencaInfo =
    temAgendamento && horario.presenca_status && horario.presenca_status !== 'pendente'
      ? PRESENCA_INFO[horario.presenca_status]
      : null;
  const confInfo =
    temAgendamento && !presencaInfo
      ? CONFIRMACAO_INFO[horario.confirmacao_status || 'aguardando']
      : null;
  const linkWhats =
    temAgendamento && !presencaInfo ? montarLinkConfirmacaoWhatsApp(horario) : null;

  function iniciarEdicao() {
    if (!horario) return;
    setEditData(horario.data);
    setEditInicio(formatarHora(horario.hora_inicio));
    setEditFim(formatarHora(horario.hora_fim));
    setEditando(true);
    setConfirmandoDesmarcar(false);
    setConfirmandoExcluir(false);
  }

  async function handleSubmitEdicao(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!horario) return;
    const ok = await onSalvarEdicao(horario.id, {
      data: editData,
      hora_inicio: editInicio,
      hora_fim: editFim,
    });
    if (ok) setEditando(false);
  }

  async function handleConfirmarDesmarcarUnico() {
    if (!horario) return;
    const ok = await onDesmarcar(horario.id);
    if (ok) setConfirmandoDesmarcar(false);
  }

  async function handleConfirmarEncerrarSerie() {
    if (!horario?.grupo_recorrencia_id) return;
    const ok = await onEncerrarRecorrencia(horario.grupo_recorrencia_id, horario.data);
    if (ok) setConfirmandoDesmarcar(false);
  }

  async function handleConfirmarExclusao() {
    if (!horario) return;
    const ok = await onExcluirHorario(horario.id);
    if (ok) fecharComAnimacao();
  }

  const notaOriginal = horario.nota_privada || '';
  const notaAlterada = notaTexto.trim() !== notaOriginal.trim();

  async function handleSubmitNota(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!horario?.agendamento_id) return;
    await onSalvarNota(horario.agendamento_id, notaTexto);
  }

  async function handleSalvarValor(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!horario?.agendamento_id) return;
    const centavos = parseValorParaCentavos(valorInput);
    if (centavos < 0) return;
    const ok = await onAtualizarPagamento(horario.agendamento_id, {
      valor_cobrado_centavos: centavos,
    });
    if (ok) setEditandoValor(false);
  }

  async function handleAlternarPagamento(novoStatus: StatusPagamento) {
    if (!horario?.agendamento_id) return;
    await onAtualizarPagamento(horario.agendamento_id, {
      pagamento_status: novoStatus,
      forma_pagamento: novoStatus === 'pago' ? formaPagamento : null,
    });
  }

  return (
    <div className={`drawer-backdrop ${fechando ? 'fechando' : ''}`} onClick={fecharComAnimacao}>
      <aside className="drawer-panel" aria-label="Detalhes do horário" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <span className="label-clean">Detalhes do horário</span>
            <h3 className="section-title" style={{ marginTop: '4px', marginBottom: '4px' }}>
              {horario.cliente_nome ||
                (horarioEncerrado ? 'Horário encerrado' : 'Horário disponível')}
            </h3>
            <p className="section-subtitle" style={{ margin: 0 }}>
              {formatarDataCompleta(horario.data)} •{' '}
              <span className="slot-hora">
                {formatarHora(horario.hora_inicio)} – {formatarHora(horario.hora_fim)}
              </span>
            </p>
          </div>
          <button type="button" className="toast-close" onClick={fecharComAnimacao} aria-label="Fechar detalhes">✕</button>
        </div>

        <div className="drawer-summary-card">
          <div className="drawer-badges-row">
            <span className={`badge-pill badge-${horario.status}`}>{horario.status}</span>
            {presencaInfo && <span className={`conf-pill ${presencaInfo.classe}`}>{presencaInfo.label}</span>}
            {confInfo && <span className={`conf-pill ${confInfo.classe}`}>{confInfo.label}</span>}
            {horario.recorrente && <span className="tag-recorrente">↻ Recorrente</span>}
            {horario.servico_nome && (
              <span className="tag-servico">
                {horario.servico_nome}
                {(horario.servico_valor_centavos || 0) > 0 ? ` • ${formatarMoedaCurta(horario.servico_valor_centavos)}` : ''}
              </span>
            )}
          </div>
          {horario.cliente_telefone && (
            <p className="drawer-meta-line"><strong>Telefone:</strong> {horario.cliente_telefone}</p>
          )}
          {horario.mensagem_admin && (
            <p className="drawer-meta-line"><strong>Observação:</strong> {horario.mensagem_admin}</p>
          )}
        </div>

        {horario.status === 'livre' && !horarioEncerrado && (
          <div className="drawer-section">
            <span className="drawer-section-title">Reserva rápida</span>
            <p className="drawer-helper">Esta vaga está disponível na agenda. Você pode reservá-la diretamente para um paciente.</p>
            <button type="button" className="btn-royal" style={{ width: '100%' }} onClick={() => onAbrirReserva(horario)}>
              + Agendar paciente neste horário
            </button>
          </div>
        )}

        {horarioEncerrado && !temAgendamento && (
          <div className="drawer-section">
            <span className="drawer-section-title">Agenda encerrada</span>
            <p className="drawer-helper">
              Este horário já passou e foi encerrado automaticamente. Novos agendamentos não são permitidos em datas ou períodos encerrados.
            </p>
          </div>
        )}

        {horario.status === 'pendente' && (
          <div className="drawer-section">
            <span className="drawer-section-title">Solicitação pendente</span>
            <p className="drawer-helper">
              Este horário foi solicitado por <strong>{horario.cliente_nome}</strong> e aguarda aprovação ou recusa.
            </p>
            <button type="button" className="btn-royal" style={{ width: '100%' }} onClick={() => { onFechar(); onAbrirSolicitacoes?.(); }}>
              Revisar em Solicitações ›
            </button>
          </div>
        )}

        {temAgendamento && (
          <>
            {!presencaInfo && (
              <div className="drawer-section">
                <span className="drawer-section-title">Confirmação e contato</span>
                <div className="drawer-action-stack">
                  <button
                    type="button"
                    className={`drawer-action-primary ${horario.confirmacao_status === 'confirmado' ? 'btn-confirmado-ativo' : 'btn-confirmar-outline'}`}
                    disabled={enviando}
                    onClick={() => onAlternarConfirmacao(horario)}
                  >
                    {horario.confirmacao_status === 'confirmado' ? '✓ Presença confirmada' : '✓ Marcar como confirmado'}
                  </button>
                  {(linkWhats || horario.token_confirmacao) && (
                    <div className="drawer-secondary-grid">
                      {linkWhats && <a className="btn-whatsapp" href={linkWhats} target="_blank" rel="noreferrer">WhatsApp</a>}
                      {horario.token_confirmacao && (
                        <button type="button" className="btn-neutro" onClick={() => onCopiarLink(horario.token_confirmacao)}>Copiar link</button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="drawer-section">
              <span className="drawer-section-title">Comparecimento</span>
              <p className="drawer-helper">Registre o desfecho após o atendimento (clique novamente para desfazer).</p>
              <div className="drawer-presence-grid">
                <button type="button" className={horario.presenca_status === 'concluida' ? 'btn-concluir-ativo' : 'btn-neutro'} disabled={enviando} onClick={() => onRegistrarPresenca(horario, 'concluida')}>
                  {horario.presenca_status === 'concluida' ? '✓ Concluída' : 'Marcar concluída'}
                </button>
                <button type="button" className={horario.presenca_status === 'falta' ? 'btn-falta-ativo' : 'btn-neutro'} disabled={enviando} onClick={() => onRegistrarPresenca(horario, 'falta')}>
                  {horario.presenca_status === 'falta' ? '✕ Falta registrada' : 'Registrar falta'}
                </button>
              </div>
            </div>

            <div className="drawer-section">
              <div className="drawer-section-header">
                <span className="drawer-section-title">Pagamento</span>
                <span className={`pag-pill pag-${horario.pagamento_status || 'pendente'}`}>
                  {horario.pagamento_status === 'pago'
                    ? `✓ Pago${horario.forma_pagamento ? ` • ${FORMA_LABELS[horario.forma_pagamento] || horario.forma_pagamento}` : ''}`
                    : horario.pagamento_status === 'isento' ? 'Isento' : 'Pendente'}
                </span>
              </div>

              <div className="drawer-payment-summary">
                <div>
                  <span className="private-note-time">Valor da sessão</span>
                  <strong className="drawer-payment-value slot-hora">
                    {horario.pagamento_status === 'isento' ? 'Isento' : formatarMoedaCheia(horario.valor_cobrado_centavos)}
                  </strong>
                </div>
                {!editandoValor && (
                  <button type="button" className="btn-neutro" onClick={() => {
                    setValorInput((Number(horario.valor_cobrado_centavos || 0) / 100).toFixed(2).replace('.', ','));
                    setEditandoValor(true);
                  }}>
                    Alterar valor
                  </button>
                )}
              </div>

              {editandoValor && (
                <form onSubmit={handleSalvarValor} className="drawer-inline-value-form">
                  <input className="input-clean" style={{ margin: 0, flex: 1 }} type="text" inputMode="decimal" aria-label="Valor da sessão em reais" placeholder="85,00" value={valorInput} onChange={(e) => setValorInput(e.target.value)} />
                  <button type="submit" className="btn-aprovar" disabled={enviando}>Salvar</button>
                  <button type="button" className="btn-neutro" onClick={() => setEditandoValor(false)}>✕</button>
                </form>
              )}

              {horario.pagamento_status !== 'pago' && (
                <div className="preset-chips" style={{ flexWrap: 'wrap', margin: 0 }}>
                  {FORMAS_PAGAMENTO.map((forma) => (
                    <button type="button" key={forma.id} className={`preset-chip ${formaPagamento === forma.id ? 'ativo' : ''}`} onClick={() => setFormaPagamento(forma.id)}>{forma.label}</button>
                  ))}
                </div>
              )}

              <div className="drawer-presence-grid">
                <button type="button" className={horario.pagamento_status === 'pago' ? 'btn-neutro' : 'btn-aprovar'} disabled={enviando} onClick={() => handleAlternarPagamento(horario.pagamento_status === 'pago' ? 'pendente' : 'pago')}>
                  {horario.pagamento_status === 'pago' ? 'Voltar p/ pendente' : `✓ Marcar pago (${FORMA_LABELS[formaPagamento] || formaPagamento})`}
                </button>
                <button type="button" className={horario.pagamento_status === 'isento' ? 'btn-confirmado-ativo' : 'btn-neutro'} disabled={enviando} onClick={() => handleAlternarPagamento(horario.pagamento_status === 'isento' ? 'pendente' : 'isento')}>
                  {horario.pagamento_status === 'isento' ? 'Remover isenção' : 'Marcar isento'}
                </button>
              </div>
            </div>

            <div className="drawer-section">
              <div className="drawer-section-header">
                <label className="drawer-section-title" htmlFor="drawer-nota-privada">Evolução / Anotações</label>
                <span className="private-badge" title="Visível apenas para o profissional">Privado</span>
              </div>
              {horario.ultima_nota_privada && (
                <div className="private-note-box" style={{ marginBottom: '10px' }}>
                  <div className="private-note-header">
                    <span className="private-badge">Contexto da sessão anterior</span>
                    {horario.ultima_nota_data && (
                      <span className="private-note-time">
                        {horario.ultima_nota_data.split('-').reverse().join('/')}
                        {horario.ultima_nota_hora ? ` • ${formatarHora(horario.ultima_nota_hora)}` : ''}
                      </span>
                    )}
                  </div>
                  <p className="private-note-text">{horario.ultima_nota_privada}</p>
                </div>
              )}
              <form onSubmit={handleSubmitNota}>
                <textarea id="drawer-nota-privada" name="notaPrivada" className="textarea-clean" style={{ marginBottom: '8px' }} rows={4} maxLength={5000} placeholder="Registre observações clínicas ou evolução da sessão (nunca exibido ao paciente)..." value={notaTexto} onChange={(e) => setNotaTexto(e.target.value)} />
                <div className="drawer-note-footer">
                  <span className="private-note-time">
                    {horario.nota_atualizada_em ? `Salva em ${formatarTimestampCurto(horario.nota_atualizada_em)}` : 'Apenas você vê esta anotação'}
                  </span>
                  <button type="submit" className="btn-royal" style={{ padding: '8px 14px', fontSize: '0.82rem', borderRadius: '10px' }} disabled={enviando || !notaAlterada}>
                    {enviando ? 'Salvando...' : 'Salvar anotação'}
                  </button>
                </div>
              </form>
            </div>
          </>
        )}

        {!horarioEncerrado && (
          <div className="drawer-section">
            <div className="drawer-section-header">
              <span className="drawer-section-title">Reagendar / editar horário</span>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {temAgendamento && !presencaInfo && onRemarcarSessao && !remarcando && (
                  <button
                    type="button"
                    className="btn-outline-royal"
                    style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                    onClick={() => {
                      setEditando(false);
                      setRemarcando(true);
                      const vagas = horariosLivresFuturos.filter((v) => v.id !== horario.id);
                      setNovoHorarioIdRemarcar(vagas[0] ? String(vagas[0].id) : '');
                    }}
                  >
                    ↻ Mover p/ vaga livre
                  </button>
                )}
                {!editando && (
                  <button
                    type="button"
                    className="btn-neutro"
                    onClick={() => {
                      setRemarcando(false);
                      iniciarEdicao();
                    }}
                  >
                    Alterar data/hora
                  </button>
                )}
              </div>
            </div>
            {remarcando && temAgendamento && horario.agendamento_id && onRemarcarSessao && (
              <form
                className="drawer-edit-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!novoHorarioIdRemarcar) return;
                  const ok = await onRemarcarSessao(
                    horario.agendamento_id!,
                    Number(novoHorarioIdRemarcar)
                  );
                  if (ok) setRemarcando(false);
                }}
              >
                {horariosLivresFuturos.filter((v) => v.id !== horario.id).length === 0 ? (
                  <p className="drawer-helper">
                    Nenhum outro horário livre futuro disponível na agenda. Libere uma vaga antes ou use &quot;Alterar data/hora&quot;.
                  </p>
                ) : (
                  <>
                    <label className="label-clean" htmlFor="drawer-remarcar-vaga">
                      Escolha a nova vaga livre
                    </label>
                    <select
                      id="drawer-remarcar-vaga"
                      className="select-clean"
                      required
                      value={novoHorarioIdRemarcar}
                      onChange={(e) => setNovoHorarioIdRemarcar(e.target.value)}
                    >
                      {horariosLivresFuturos
                        .filter((v) => v.id !== horario.id)
                        .map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.data.split('-').reverse().join('/')} • {formatarHora(v.hora_inicio)} – {formatarHora(v.hora_fim)}
                          </option>
                        ))}
                    </select>
                  </>
                )}
                <div className="drawer-presence-grid">
                  <button
                    type="button"
                    className="btn-neutro"
                    disabled={enviando}
                    onClick={() => setRemarcando(false)}
                  >
                    Cancelar
                  </button>
                  {horariosLivresFuturos.filter((v) => v.id !== horario.id).length > 0 && (
                    <button
                      type="submit"
                      className="btn-aprovar"
                      disabled={enviando || !novoHorarioIdRemarcar}
                    >
                      {enviando ? 'Remarcando...' : 'Confirmar remarcação'}
                    </button>
                  )}
                </div>
              </form>
            )}
            {editando && (
              <form onSubmit={handleSubmitEdicao} className="drawer-edit-form">
                <div>
                  <label className="label-clean" htmlFor="drawer-edit-data">Data</label>
                  <input id="drawer-edit-data" className="input-clean" type="date" required min={hoje} value={editData} onChange={(e) => setEditData(e.target.value)} />
                </div>
                <div className="drawer-time-grid">
                  <div>
                    <label className="label-clean" htmlFor="drawer-edit-inicio">Início</label>
                    <input id="drawer-edit-inicio" className="input-clean" type="time" required value={editInicio} onChange={(e) => setEditInicio(e.target.value)} />
                  </div>
                  <div>
                    <label className="label-clean" htmlFor="drawer-edit-fim">Fim</label>
                    <input id="drawer-edit-fim" className="input-clean" type="time" required value={editFim} onChange={(e) => setEditFim(e.target.value)} />
                  </div>
                </div>
                <div className="drawer-presence-grid">
                  <button type="button" className="btn-neutro" disabled={enviando} onClick={() => setEditando(false)}>Cancelar</button>
                  <button type="submit" className="btn-aprovar" disabled={enviando}>{enviando ? 'Salvando...' : 'Salvar alteração'}</button>
                </div>
              </form>
            )}
          </div>
        )}

        <div className="drawer-danger-zone">
          <span className="drawer-section-title">Gerenciar vaga</span>
          {confirmandoDesmarcar ? (
            <div className="drawer-confirm-box">
              <p className="drawer-helper" style={{ marginBottom: '8px' }}>
                {horario.grupo_recorrencia_id
                  ? 'Deseja liberar apenas esta sessão ou encerrar esta e todas as próximas da série?'
                  : 'Desmarcar esta consulta e deixar a vaga livre novamente?'}
              </p>
              <div className="drawer-quick-actions">
                <button type="button" className="btn-desmarcar" disabled={enviando} onClick={handleConfirmarDesmarcarUnico}>
                  {horario.grupo_recorrencia_id ? 'Só esta sessão' : 'Liberar vaga'}
                </button>
                {horario.grupo_recorrencia_id && (
                  <button type="button" className="btn-recusar" disabled={enviando} onClick={handleConfirmarEncerrarSerie}>Esta e próximas</button>
                )}
                <button type="button" className="btn-neutro" disabled={enviando} onClick={() => setConfirmandoDesmarcar(false)}>Cancelar</button>
              </div>
            </div>
          ) : confirmandoExcluir ? (
            <div className="drawer-confirm-box">
              <p className="drawer-helper" style={{ marginBottom: '8px' }}>Este horário será removido da agenda. Deseja confirmar?</p>
              <div className="drawer-quick-actions">
                <button type="button" className="btn-recusar" disabled={enviando} onClick={handleConfirmarExclusao}>Confirmar exclusão</button>
                <button type="button" className="btn-neutro" disabled={enviando} onClick={() => setConfirmandoExcluir(false)}>Cancelar</button>
              </div>
            </div>
          ) : (
            <div className="drawer-danger-grid">
              {ocupado && (
                <button type="button" className="btn-desmarcar-outline" onClick={() => { setConfirmandoDesmarcar(true); setConfirmandoExcluir(false); setEditando(false); }}>
                  Desmarcar
                </button>
              )}
              <button type="button" className="btn-recusar-outline" onClick={() => { setConfirmandoExcluir(true); setConfirmandoDesmarcar(false); setEditando(false); }}>
                Excluir horário
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}