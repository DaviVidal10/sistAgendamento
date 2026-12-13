'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import {
  MENSAGEM_FECHAMENTO_PADRAO,
  montarMensagemFechamento,
} from '@/lib/fechamento';
import type { ConfiguracaoClinica, TipoTenant } from '@/types';

const VARIAVEIS_TEMPLATE = [
  { token: '{paciente}', label: 'Paciente' },
  { token: '{mes}', label: 'Mês' },
  { token: '{qtd}', label: 'Qtd. sessões' },
  { token: '{datas}', label: 'Datas' },
  { token: '{total}', label: 'Total' },
  { token: '{pix}', label: 'Chave Pix' },
];

interface ConfiguracoesPageProps {
  onIdentidadeAtualizada?: (novoNome: string, novoTipo: TipoTenant) => void;
}

export function ConfiguracoesPage({
  onIdentidadeAtualizada,
}: ConfiguracoesPageProps = {}) {
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [toast, setToast] = useState<{ texto: string; tipo: 'ok' | 'erro' } | null>(null);

  const [nomeClinica, setNomeClinica] = useState('sistAgendamento');
  const [tenantTipo, setTenantTipo] = useState<TipoTenant>('autonomo');
  const [tenantSlug, setTenantSlug] = useState('padrao');
  const [modeloCobranca, setModeloCobranca] = useState<'mensal' | 'por_sessao'>('mensal');
  const [momentoCobranca, setMomentoCobranca] = useState<'pos_sessao' | 'agendamento'>('pos_sessao');
  const [cobrarFalta, setCobrarFalta] = useState(false);
  const [chavePix, setChavePix] = useState('');
  const [mensagemFechamento, setMensagemFechamento] = useState(MENSAGEM_FECHAMENTO_PADRAO);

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

  async function carregarConfiguracoes() {
    setCarregando(true);
    try {
      const cfg = await api<ConfiguracaoClinica>('/agenda/configuracoes');
      setNomeClinica(cfg.nome_clinica || 'sistAgendamento');
      setTenantTipo(cfg.tenant_tipo || 'autonomo');
      setTenantSlug(cfg.tenant_slug || 'padrao');
      setModeloCobranca(cfg.modelo_cobranca || 'mensal');
      setMomentoCobranca(cfg.momento_cobranca || 'pos_sessao');
      setCobrarFalta(Boolean(cfg.cobrar_falta));
      setChavePix(cfg.chave_pix || '');
      setMensagemFechamento(cfg.mensagem_fechamento || MENSAGEM_FECHAMENTO_PADRAO);
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao carregar.', true);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregarConfiguracoes();
  }, []);

  const previaMensagem = useMemo(() => {
    return montarMensagemFechamento(mensagemFechamento, {
      paciente: 'Davi Vidal',
      mes: 'dezembro de 2026',
      qtd: 4,
      datas: '03/12, 10/12, 17/12 e 24/12',
      total: 'R$ 340,00',
      chavePix: chavePix.trim(),
    });
  }, [mensagemFechamento, chavePix]);

  const linkPublicoAgenda =
    typeof window !== 'undefined'
      ? `${window.location.origin}/agenda/${tenantSlug}`
      : `/agenda/${tenantSlug}`;

  async function handleCopiarLinkAgenda() {
    try {
      await navigator.clipboard.writeText(linkPublicoAgenda);
      mostrarFeedback('Link da agenda copiado para a área de transferência.');
    } catch {
      mostrarFeedback('Não foi possível copiar o link automaticamente.', true);
    }
  }

  function inserirVariavel(token: string) {
    setMensagemFechamento((atual) =>
      atual.endsWith(' ') || atual.length === 0 ? `${atual}${token}` : `${atual} ${token}`
    );
  }

  async function handleSalvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!nomeClinica.trim()) {
      mostrarFeedback('Informe o nome do profissional ou clínica.', true);
      return;
    }

    setSalvando(true);
    try {
      const res = await api<{
        message?: string;
        configuracoes?: ConfiguracaoClinica;
      }>('/agenda/configuracoes', {
        method: 'PATCH',
        body: JSON.stringify({
          nome_clinica: nomeClinica.trim(),
          tenant_tipo: tenantTipo,
          modelo_cobranca: modeloCobranca,
          momento_cobranca: momentoCobranca,
          cobrar_falta: cobrarFalta,
          chave_pix: chavePix.trim() || null,
          mensagem_fechamento: mensagemFechamento.trim() || MENSAGEM_FECHAMENTO_PADRAO,
        }),
      });
      onIdentidadeAtualizada?.(nomeClinica.trim(), tenantTipo);
      mostrarFeedback(res.message || 'Configurações salvas com sucesso.');
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao salvar.', true);
    } finally {
      setSalvando(false);
    }
  }

  if (carregando) {
    return (
      <section className="card-white">
        <div className="empty-state">Carregando configurações...</div>
      </section>
    );
  }

  return (
    <form onSubmit={handleSalvar}>
      {toast && (
        <div className={`toast-flutuante ${toast.tipo === 'erro' ? 'toast-erro' : 'toast-ok'}`}>
          <span>{toast.texto}</span>
          <button type="button" onClick={() => setToast(null)} className="toast-close" aria-label="Fechar notificação">
            ✕
          </button>
        </div>
      )}

      <section className="card-white">
        <div className="agenda-toolbar" style={{ marginBottom: '14px' }}>
          <div>
            <h3 className="section-title">Identidade e acesso</h3>
            <p className="section-subtitle">
              Personalize como seu nome aparece no painel, nas mensagens e no link enviado aos pacientes (nenhum dado bancário é conectado).
            </p>
          </div>
        </div>

        <div className="config-grid-2">
          <div>
            <label className="label-clean" htmlFor="cfg-nome">
              Nome do profissional ou clínica
            </label>
            <input
              id="cfg-nome"
              name="nomeClinica"
              className="input-clean"
              type="text"
              required
              placeholder="Ex: Psicóloga Eliane Arruda ou Clínica Vida"
              value={nomeClinica}
              onChange={(e) => setNomeClinica(e.target.value)}
            />
          </div>

          <div>
            <label className="label-clean" htmlFor="cfg-pix">
              Chave Pix informativa (opcional)
            </label>
            <input
              id="cfg-pix"
              name="chavePix"
              className="input-clean"
              type="text"
              placeholder="Ex: contato@exemplo.com (entra na msg de WhatsApp)"
              value={chavePix}
              onChange={(e) => setChavePix(e.target.value)}
            />
          </div>
        </div>

        <div className="config-rule-list" style={{ marginTop: '6px' }}>
          <div className="config-rule-item">
            <div className="config-rule-info">
              <strong>Perfil de atuação</strong>
              <p>Adapta a linguagem do painel para atendimento individual independente ou operação de clínica.</p>
            </div>
            <div className="preset-chips" style={{ margin: 0, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`preset-chip ${tenantTipo === 'autonomo' ? 'ativo' : ''}`}
                onClick={() => setTenantTipo('autonomo')}
              >
                Profissional autônomo
              </button>
              <button
                type="button"
                className={`preset-chip ${tenantTipo === 'clinica' ? 'ativo' : ''}`}
                onClick={() => setTenantTipo('clinica')}
              >
                Clínica / Equipe
              </button>
            </div>
          </div>

          <div className="config-rule-item">
            <div className="config-rule-info">
              <strong>Link direto da sua agenda</strong>
              <p style={{ wordBreak: 'break-all' }}>{linkPublicoAgenda}</p>
            </div>
            <button
              type="button"
              className="btn-neutro"
              onClick={handleCopiarLinkAgenda}
            >
              Copiar link
            </button>
          </div>
        </div>
      </section>

      <section className="card-white">
        <div className="agenda-toolbar" style={{ marginBottom: '14px' }}>
          <div>
            <h3 className="section-title">Regras financeiras da agenda</h3>
            <p className="section-subtitle">
              Adapte o comportamento do Financeiro à sua rotina de atendimento.
            </p>
          </div>
        </div>

        <div className="config-rule-list">
          <div className="config-rule-item">
            <div className="config-rule-info">
              <strong>Modelo de cobrança padrão</strong>
              <p>Define qual visão abre primeiro no Financeiro (você ainda pode alternar entre ambas quando quiser).</p>
            </div>
            <div className="preset-chips" style={{ margin: 0, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`preset-chip ${modeloCobranca === 'mensal' ? 'ativo' : ''}`}
                onClick={() => setModeloCobranca('mensal')}
              >
                Fechamento mensal (por paciente)
              </button>
              <button
                type="button"
                className={`preset-chip ${modeloCobranca === 'por_sessao' ? 'ativo' : ''}`}
                onClick={() => setModeloCobranca('por_sessao')}
              >
                Avulso (por sessão)
              </button>
            </div>
          </div>

          <div className="config-rule-item">
            <div className="config-rule-info">
              <strong>Quando a consulta entra em &ldquo;A receber&rdquo;?</strong>
              <p>Consultas futuras entram em <em>Previsto</em>. Escolha se viram cobrança pendente só após concluídas ou logo ao agendar.</p>
            </div>
            <div className="preset-chips" style={{ margin: 0, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`preset-chip ${momentoCobranca === 'pos_sessao' ? 'ativo' : ''}`}
                onClick={() => setMomentoCobranca('pos_sessao')}
              >
                Após sessão concluída
              </button>
              <button
                type="button"
                className={`preset-chip ${momentoCobranca === 'agendamento' ? 'ativo' : ''}`}
                onClick={() => setMomentoCobranca('agendamento')}
              >
                Logo ao agendar
              </button>
            </div>
          </div>

          <div className="config-rule-item">
            <div className="config-rule-info">
              <strong>Cobrar faltas no fechamento?</strong>
              <p>Se ativado, sessões marcadas como <em>Falta</em> continuam somando no fechamento mensal do paciente.</p>
            </div>
            <div className="preset-chips" style={{ margin: 0 }}>
              <button
                type="button"
                className={`preset-chip ${!cobrarFalta ? 'ativo' : ''}`}
                onClick={() => setCobrarFalta(false)}
              >
                Não cobrar falta
              </button>
              <button
                type="button"
                className={`preset-chip ${cobrarFalta ? 'ativo' : ''}`}
                onClick={() => setCobrarFalta(true)}
              >
                Sim, cobrar falta
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="card-white">
        <div className="agenda-toolbar" style={{ marginBottom: '12px' }}>
          <div>
            <h3 className="section-title">Mensagem de fechamento mensal (WhatsApp)</h3>
            <p className="section-subtitle">
              Personalize o texto enviado ao clicar em &ldquo;Enviar fechamento&rdquo; no Financeiro.
            </p>
          </div>
          <button type="button" className="btn-neutro" onClick={() => setMensagemFechamento(MENSAGEM_FECHAMENTO_PADRAO)}>
            Restaurar padrão
          </button>
        </div>

        <label className="label-clean" htmlFor="cfg-msg">Modelo de texto</label>
        <div className="preset-chips" style={{ flexWrap: 'wrap', marginBottom: '8px' }}>
          {VARIAVEIS_TEMPLATE.map((v) => (
            <button
              type="button"
              key={v.token}
              className="preset-chip"
              onClick={() => inserirVariavel(v.token)}
              title={`Inserir ${v.token}`}
            >
              + {v.label} ({v.token})
            </button>
          ))}
        </div>

        <textarea
          id="cfg-msg"
          name="mensagemFechamento"
          className="textarea-clean"
          rows={3}
          value={mensagemFechamento}
          onChange={(e) => setMensagemFechamento(e.target.value)}
        />

        <div className="whatsapp-preview-box">
          <span className="label-clean" style={{ color: '#047857' }}>Prévia no WhatsApp</span>
          <p>{previaMensagem}</p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
          <button type="submit" className="btn-royal" disabled={salvando}>
            {salvando ? 'Salvando...' : 'Salvar configurações'}
          </button>
        </div>
      </section>
    </form>
  );
}
