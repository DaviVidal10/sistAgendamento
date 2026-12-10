'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import type { Servico } from '@/types';

function formatarMoedaBR(centavos?: number | null): string {
  const valor = Number(centavos || 0) / 100;
  if (valor <= 0) return 'Sem valor definido';
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function centavosParaInput(centavos?: number | null): string {
  if (!centavos) return '';
  return (Number(centavos) / 100).toFixed(2).replace('.', ',');
}

function inputParaCentavos(texto: string): number {
  const limpo = String(texto || '').trim();
  if (!limpo) return 0;
  const normalizado = limpo.includes(',')
    ? limpo.replace(/\./g, '').replace(',', '.')
    : limpo;
  const numero = Number(normalizado);
  if (Number.isNaN(numero) || numero < 0) return -1;
  return Math.round(numero * 100);
}

export function ServicosPage() {
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [toast, setToast] = useState<{ texto: string; tipo: 'ok' | 'erro' } | null>(null);

  const [modalAberto, setModalAberto] = useState(false);
  const [editandoServico, setEditandoServico] = useState<Servico | null>(null);
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [duracao, setDuracao] = useState<number | string>(50);
  const [valorTexto, setValorTexto] = useState('');
  const [salvando, setSalvando] = useState(false);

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

  async function carregarServicos(exibirLoading = false) {
    if (exibirLoading) setCarregando(true);
    try {
      const lista = await api<Servico[]>('/agenda/servicos');
      setServicos(lista);
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao carregar.', true);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregarServicos(true);
  }, []);

  const ativosCount = useMemo(() => servicos.filter((s) => s.ativo).length, [servicos]);
  const pausadosCount = useMemo(() => servicos.filter((s) => !s.ativo).length, [servicos]);

  function abrirCadastro() {
    setEditandoServico(null);
    setNome('');
    setDescricao('');
    setDuracao(50);
    setValorTexto('');
    setModalAberto(true);
  }

  function abrirEdicao(servico: Servico) {
    setEditandoServico(servico);
    setNome(servico.nome || '');
    setDescricao(servico.descricao || '');
    setDuracao(servico.duracao_minutos || 50);
    setValorTexto(centavosParaInput(servico.valor_centavos));
    setModalAberto(true);
  }

  function fecharModal() {
    if (!salvando) {
      setModalAberto(false);
      setEditandoServico(null);
    }
  }

  async function handleSalvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const valorCentavos = inputParaCentavos(valorTexto);
    if (valorCentavos < 0) {
      mostrarFeedback('Informe um valor válido em reais (ex: 180,00).', true);
      return;
    }

    setSalvando(true);
    try {
      const payload = {
        nome,
        descricao,
        duracao_minutos: Number(duracao),
        valor_centavos: valorCentavos,
      };

      if (editandoServico) {
        const res = await api<{ message?: string }>(`/agenda/servicos/${editandoServico.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        mostrarFeedback(res.message || 'Serviço atualizado.');
      } else {
        const res = await api<{ message?: string }>('/agenda/servicos', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        mostrarFeedback(res.message || 'Serviço cadastrado.');
      }

      setModalAberto(false);
      setEditandoServico(null);
      await carregarServicos();
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao salvar.', true);
    } finally {
      setSalvando(false);
    }
  }

  async function handleAlternarAtivo(servico: Servico) {
    setSalvando(true);
    try {
      const res = await api<{ message?: string }>(`/agenda/servicos/${servico.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ativo: !servico.ativo }),
      });
      mostrarFeedback(
        !servico.ativo ? 'Serviço ativado novamente.' : res.message || 'Serviço pausado.'
      );
      await carregarServicos();
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao atualizar.', true);
    } finally {
      setSalvando(false);
    }
  }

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

      <section className="top-action-bar">
        <div className="metrics-group">
          <div className="metric-pill">
            <span>Total de serviços</span>
            <strong>{servicos.length}</strong>
          </div>
          <div className="metric-pill">
            <span>Ativos</span>
            <strong>{ativosCount}</strong>
          </div>
          <div className="metric-pill">
            <span>Pausados</span>
            <strong>{pausadosCount}</strong>
          </div>
        </div>
        <div className="cta-group">
          <button type="button" className="btn-royal" onClick={abrirCadastro}>
            + Novo serviço
          </button>
        </div>
      </section>

      <section className="card-white">
        <div className="pacientes-toolbar">
          <div>
            <h3 className="section-title" style={{ marginBottom: '4px' }}>Tipos de atendimento</h3>
            <p className="section-subtitle" style={{ marginTop: 0, marginBottom: 0 }}>
              Defina duração e valor de cada serviço para usar na Agenda e na Área do Paciente.
            </p>
          </div>
        </div>

        {carregando ? (
          <div className="empty-state">Carregando serviços...</div>
        ) : servicos.length === 0 ? (
          <div className="empty-state">
            <p>Nenhum serviço cadastrado ainda.</p>
            <button type="button" className="btn-royal" style={{ marginTop: '12px' }} onClick={abrirCadastro}>
              + Cadastrar primeiro serviço
            </button>
          </div>
        ) : (
          <div className="pacientes-list">
            {servicos.map((s) => (
              <div key={s.id} className={`paciente-row ${!s.ativo ? 'servico-inativo' : ''}`}>
                <div className="paciente-main">
                  <div className="paciente-avatar">{s.nome.charAt(0).toUpperCase()}</div>
                  <div className="paciente-info">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <strong>{s.nome}</strong>
                      <span className={`badge-pill ${s.ativo ? 'badge-livre' : 'badge-recusado'}`}>
                        {s.ativo ? 'Ativo' : 'Pausado'}
                      </span>
                    </div>
                    {s.descricao && (
                      <div className="paciente-meta">
                        <span>{s.descricao}</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="paciente-stats">
                  <span className="tag-servico slot-hora">{s.duracao_minutos} min</span>
                  <strong className="servico-price slot-hora">{formatarMoedaBR(s.valor_centavos)}</strong>
                </div>
                <div className="slot-actions">
                  <button type="button" className="btn-neutro" onClick={() => abrirEdicao(s)}>
                    Editar
                  </button>
                  <button
                    type="button"
                    className={s.ativo ? 'btn-desmarcar-outline' : 'btn-confirmar-outline'}
                    disabled={salvando}
                    onClick={() => handleAlternarAtivo(s)}
                  >
                    {s.ativo ? 'Pausar' : 'Ativar'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {modalAberto && (
        <div className="modal-backdrop" onClick={fecharModal}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="section-title">{editandoServico ? 'Editar serviço' : 'Novo serviço'}</h3>
                <p className="section-subtitle">Configure o nome, a duração padrão e o valor da sessão.</p>
              </div>
              <button type="button" className="toast-close" onClick={fecharModal} aria-label="Fechar modal">
                ✕
              </button>
            </div>

            <form onSubmit={handleSalvar}>
              <label className="label-clean" htmlFor="srv-nome">Nome do serviço</label>
              <input
                id="srv-nome"
                className="input-clean"
                type="text"
                required
                placeholder="Ex: Sessão Individual de Psicoterapia"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
              />

              <label className="label-clean" htmlFor="srv-desc">Descrição (opcional)</label>
              <input
                id="srv-desc"
                className="input-clean"
                type="text"
                placeholder="Ex: Atendimento presencial ou online"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
              />

              <label className="label-clean">Duração padrão (minutos)</label>
              <div className="preset-chips" style={{ flexWrap: 'wrap' }}>
                {[30, 45, 50, 60, 90].map((min) => (
                  <button
                    type="button"
                    key={min}
                    className={`preset-chip ${Number(duracao) === min ? 'ativo' : ''}`}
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
                max="480"
                step="5"
                required
                value={duracao}
                onChange={(e) => setDuracao(e.target.value)}
              />

              <label className="label-clean" htmlFor="srv-valor">Valor em R$ (opcional)</label>
              <input
                id="srv-valor"
                className="input-clean"
                type="text"
                inputMode="decimal"
                placeholder="Ex: 180,00 (deixe vazio se não quiser exibir valor)"
                value={valorTexto}
                onChange={(e) => setValorTexto(e.target.value)}
              />

              <button className="btn-royal" type="submit" style={{ width: '100%', marginTop: '4px' }} disabled={salvando}>
                {salvando ? 'Salvando...' : editandoServico ? 'Salvar alterações' : 'Cadastrar serviço'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}