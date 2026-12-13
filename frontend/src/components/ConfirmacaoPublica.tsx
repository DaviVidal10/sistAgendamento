'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import type { SessaoConfirmacaoPublica, StatusConfirmacao } from '@/types';

const DIAS_SEMANA = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

const CONFIRMACAO_TEXTOS: Record<
  StatusConfirmacao,
  { label: string; classe: string }
> = {
  aguardando: { label: 'Aguardando confirmação', classe: 'conf-aguardando' },
  confirmado: { label: 'Presença confirmada', classe: 'conf-confirmado' },
  remarcar: { label: 'Remarcação solicitada', classe: 'conf-remarcar' },
};

function formatarDataExtenso(dataStr?: string): string {
  if (!dataStr) return '';
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  const data = new Date(ano, mes - 1, dia);
  return `${DIAS_SEMANA[data.getDay()]}, ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${ano}`;
}

function formatarHora(hora?: string): string {
  return hora?.slice(0, 5) || '';
}

export function ConfirmacaoPublica({ token }: { token: string }) {
  const [sessao, setSessao] = useState<SessaoConfirmacaoPublica | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    let ativo = true;

    async function carregarSessao() {
      setCarregando(true);
      setErro('');

      try {
        const dados = await api<SessaoConfirmacaoPublica>(
          `/agenda/confirmar/${token}`
        );
        if (ativo) setSessao(dados);
      } catch (err) {
        if (ativo) {
          setErro(
            err instanceof Error
              ? err.message
              : 'Não foi possível localizar esta consulta.'
          );
        }
      } finally {
        if (ativo) setCarregando(false);
      }
    }

    carregarSessao();
    return () => {
      ativo = false;
    };
  }, [token]);

  async function handleResponder(acao: 'confirmado' | 'remarcar') {
    setEnviando(true);
    setErro('');
    setFeedback('');

    try {
      const res = await api<{
        message?: string;
        agendamento: { confirmacao_status: StatusConfirmacao };
      }>(`/agenda/confirmar/${token}`, {
        method: 'PATCH',
        body: JSON.stringify({ acao }),
      });

      setSessao((atual) =>
        atual
          ? {
              ...atual,
              confirmacao_status: res.agendamento.confirmacao_status,
            }
          : atual
      );
      setFeedback(res.message || 'Resposta registrada com sucesso!');
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : 'Erro ao registrar sua resposta.'
      );
    } finally {
      setEnviando(false);
    }
  }

  const sessaoAtiva =
    sessao &&
    sessao.status_agendamento === 'aprovado' &&
    sessao.status_horario === 'ocupado';

  const confInfo = sessao
    ? CONFIRMACAO_TEXTOS[sessao.confirmacao_status || 'aguardando']
    : null;

  return (
    <div className="auth-wrapper">
      <div className="auth-card" style={{ maxWidth: '460px' }}>
        <div className="auth-brand">
          <div className="shell-logo-mark" aria-hidden="true">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
            </svg>
          </div>
          <div>
            <h1>{sessao?.espaco_nome || 'sistAgendamento'}</h1>
            <span>Confirmação de Consulta</span>
          </div>
        </div>

        {carregando ? (
          <div className="empty-state">Carregando dados da consulta...</div>
        ) : erro && !sessao ? (
          <div>
            <div className="alerta-erro" role="alert">
              {erro}
            </div>
            <Link
              href="/"
              className="btn-outline-royal"
              style={{
                display: 'inline-block',
                textAlign: 'center',
                width: '100%',
                textDecoration: 'none',
              }}
            >
              Ir para a tela de acesso
            </Link>
          </div>
        ) : (
          sessao && (
            <div>
              <div className="auth-heading">
                <h2>Olá, {sessao.paciente_nome}!</h2>
                <p>
                  Confira os detalhes da sua consulta e confirme sua presença.
                </p>
              </div>

              {erro && (
                <div className="alerta-erro" role="alert">
                  {erro}
                </div>
              )}

              {feedback && (
                <div className="alerta-ok" role="status">
                  {feedback}
                </div>
              )}

              <div className="confirm-summary-box">
                <div className="confirm-summary-row">
                  <span className="label-clean">Data e horário</span>
                  <strong>{formatarDataExtenso(sessao.data)}</strong>
                  <span className="slot-hora confirm-time">
                    {formatarHora(sessao.hora_inicio)} às{' '}
                    {formatarHora(sessao.hora_fim)}
                  </span>
                </div>

                <div className="confirm-badges">
                  {confInfo && (
                    <span className={`conf-pill ${confInfo.classe}`}>
                      {confInfo.label}
                    </span>
                  )}
                  {sessao.recorrente && (
                    <span className="tag-recorrente">Sessão recorrente</span>
                  )}
                  {sessao.servico_nome && (
                    <span className="tag-servico">
                      {sessao.servico_nome}
                      {(sessao.servico_valor_centavos || 0) > 0
                        ? ` • ${(Number(sessao.servico_valor_centavos) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`
                        : ''}
                    </span>
                  )}
                </div>

                {sessao.mensagem_admin && (
                  <p className="confirm-note">
                    <strong>Orientação:</strong> {sessao.mensagem_admin}
                  </p>
                )}
              </div>

              {sessaoAtiva ? (
                <div className="confirm-card-actions">
                  <button
                    type="button"
                    className="btn-aprovar confirm-btn-lg"
                    disabled={enviando}
                    onClick={() => handleResponder('confirmado')}
                  >
                    {enviando
                      ? 'Salvando...'
                      : sessao.confirmacao_status === 'confirmado'
                        ? '✓ Presença confirmada'
                        : '✓ Confirmar presença'}
                  </button>

                  <button
                    type="button"
                    className="btn-desmarcar-outline confirm-btn-lg"
                    disabled={enviando}
                    onClick={() => handleResponder('remarcar')}
                  >
                    ↻ Preciso remarcar / trocar horário
                  </button>
                </div>
              ) : (
                <div className="alerta-aviso" role="status">
                  Esta consulta não está mais ativa na agenda.
                </div>
              )}

              <div className="auth-footer">
                <Link
                  href="/"
                  className="auth-toggle-btn"
                  style={{ textDecoration: 'none' }}
                >
                  Acessar minha Área do Paciente
                </Link>
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}