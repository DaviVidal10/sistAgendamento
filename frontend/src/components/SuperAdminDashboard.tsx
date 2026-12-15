'use client';

import { FormEvent, useEffect, useState } from 'react';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import { BrandLogo } from '@/components/BrandLogo';
import { MeuPerfilModal } from '@/components/MeuPerfilModal';
import { useTema } from '@/components/ThemeRegistry';
import { api } from '@/lib/api';
import type {
  LogAuditoriaItem,
  SuperAdminResumo,
  SuperAdminTenantItem,
  TipoTenant,
  Usuario,
} from '@/types';

interface SuperAdminDashboardProps {
  usuario: Usuario;
  onSair: () => void;
  onPerfilAtualizado?: (usuarioAtualizado: Usuario) => void;
}

const ACAO_LABELS: Record<string, string> = {
  criar_tenant: 'Novo espaço criado',
  ativar_tenant: 'Espaço reativado',
  suspender_tenant: 'Espaço suspenso',
  reset_senha_admin: 'Senha do admin redefinida',
};

function sanitizarSlug(valor: string): string {
  return valor
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-');
}

function formatarDataHoraBR(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SuperAdminDashboard({
  usuario,
  onSair,
  onPerfilAtualizado,
}: SuperAdminDashboardProps) {
  const { modo, alternarTema } = useTema();
  const [abaAtiva, setAbaAtiva] = useState<'espacos' | 'auditoria'>('espacos');
  const [resumo, setResumo] = useState<SuperAdminResumo | null>(null);
  const [tenants, setTenants] = useState<SuperAdminTenantItem[]>([]);
  const [logs, setLogs] = useState<LogAuditoriaItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [processandoId, setProcessandoId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ texto: string; tipo: 'ok' | 'erro' } | null>(null);
  const [perfilAberto, setPerfilAberto] = useState(false);

  const [modalNovoAberto, setModalNovoAberto] = useState(false);
  const [salvandoNovo, setSalvandoNovo] = useState(false);
  const [nomeEspaco, setNomeEspaco] = useState('');
  const [slugEspaco, setSlugEspaco] = useState('');
  const [slugEditadoManualmente, setSlugEditadoManualmente] = useState(false);
  const [tipoEspaco, setTipoEspaco] = useState<TipoTenant>('autonomo');
  const [adminNome, setAdminNome] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminSenha, setAdminSenha] = useState('');

  const [credenciaisExibidas, setCredenciaisExibidas] = useState<{
    titulo: string;
    tenantNome: string;
    slug: string;
    email: string;
    senha: string;
  } | null>(null);

  const origemSite =
    typeof window !== 'undefined' ? window.location.origin : '';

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
      const [resumoData, tenantsData, logsData] = await Promise.all([
        api<SuperAdminResumo>('/superadmin/resumo'),
        api<SuperAdminTenantItem[]>('/superadmin/tenants'),
        api<LogAuditoriaItem[]>('/superadmin/auditoria'),
      ]);
      setResumo(resumoData);
      setTenants(tenantsData);
      setLogs(logsData);
    } catch (err) {
      mostrarFeedback(
        err instanceof Error ? err.message : 'Erro ao carregar dados.',
        true
      );
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregarDados(true);
  }, []);

  async function copiarTexto(texto: string, mensagemOk: string) {
    try {
      await navigator.clipboard.writeText(texto);
      mostrarFeedback(mensagemOk);
    } catch {
      mostrarFeedback(texto);
    }
  }

  function abrirModalNovoEspaco() {
    setNomeEspaco('');
    setSlugEspaco('');
    setSlugEditadoManualmente(false);
    setTipoEspaco('autonomo');
    setAdminNome('');
    setAdminEmail('');
    setAdminSenha('');
    setModalNovoAberto(true);
  }

  async function handleCriarEspaco(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!nomeEspaco.trim() || !adminNome.trim() || !adminEmail.trim()) {
      mostrarFeedback('Preencha nome do espaço, nome e e-mail do administrador.', true);
      return;
    }

    const slugFinal = slugEspaco.replace(/^-|-$/g, '');
    if (slugFinal.length < 3) {
      mostrarFeedback('O link personalizado precisa ter ao menos 3 caracteres.', true);
      return;
    }

    setSalvandoNovo(true);
    try {
      const res = await api<{
        message?: string;
        senha_temporaria?: string | null;
        tenant: {
          id: number;
          nome: string;
          slug: string;
          admin_email: string;
        };
      }>('/superadmin/tenants', {
        method: 'POST',
        body: JSON.stringify({
          nome_espaco: nomeEspaco.trim(),
          slug: slugFinal,
          tipo: tipoEspaco,
          admin_nome: adminNome.trim(),
          admin_email: adminEmail.trim().toLowerCase(),
          ...(adminSenha.trim() ? { admin_senha: adminSenha.trim() } : {}),
        }),
      });

      setModalNovoAberto(false);
      mostrarFeedback(res.message || 'Espaço criado com sucesso!');

      if (res.senha_temporaria) {
        setCredenciaisExibidas({
          titulo: 'Acesso do novo espaço gerado',
          tenantNome: res.tenant.nome,
          slug: res.tenant.slug,
          email: res.tenant.admin_email,
          senha: res.senha_temporaria,
        });
      }

      await carregarDados(false);
    } catch (err) {
      mostrarFeedback(
        err instanceof Error ? err.message : 'Erro ao criar espaço.',
        true
      );
    } finally {
      setSalvandoNovo(false);
    }
  }

  async function handleAlternarStatus(tenant: SuperAdminTenantItem) {
    setProcessandoId(tenant.id);
    try {
      const res = await api<{ message?: string }>(
        `/superadmin/tenants/${tenant.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ ativo: !tenant.ativo }),
        }
      );
      mostrarFeedback(res.message || 'Status atualizado.');
      await carregarDados(false);
    } catch (err) {
      mostrarFeedback(
        err instanceof Error ? err.message : 'Erro ao alterar status.',
        true
      );
    } finally {
      setProcessandoId(null);
    }
  }

  async function handleResetarSenha(tenant: SuperAdminTenantItem) {
    setProcessandoId(tenant.id);
    try {
      const res = await api<{
        message?: string;
        tenant_nome: string;
        tenant_slug: string;
        admin_email: string;
        senha_temporaria: string;
      }>(`/superadmin/tenants/${tenant.id}/reset-senha-admin`, {
        method: 'POST',
      });

      mostrarFeedback(res.message || 'Nova senha temporária gerada.');
      setCredenciaisExibidas({
        titulo: 'Nova senha temporária gerada',
        tenantNome: res.tenant_nome,
        slug: res.tenant_slug,
        email: res.admin_email,
        senha: res.senha_temporaria,
      });
      await carregarDados(false);
    } catch (err) {
      mostrarFeedback(
        err instanceof Error ? err.message : 'Erro ao redefinir senha.',
        true
      );
    } finally {
      setProcessandoId(null);
    }
  }

  return (
    <div className="client-shell">
      {toast && (
        <div
          className={`toast-flutuante ${toast.tipo === 'erro' ? 'toast-erro' : 'toast-ok'}`}
        >
          <span>{toast.texto}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="toast-close"
            aria-label="Fechar notificação"
          >
            ✕
          </button>
        </div>
      )}

      <header className="client-topbar">
        <div className="client-topbar-inner">
          <div className="client-brand">
            <div className="shell-logo-mark small" aria-hidden="true">
              <BrandLogo size={15} />
            </div>
            <div>
              <strong>Atendly</strong>
              <span>Painel da Plataforma (Superadmin)</span>
            </div>
          </div>

          <div className="client-user-actions">
            <button
              type="button"
              className="shell-theme-btn"
              onClick={alternarTema}
              aria-label={
                modo === 'dark'
                  ? 'Alternar para modo claro'
                  : 'Alternar para modo escuro'
              }
              title={
                modo === 'dark'
                  ? 'Alternar para modo claro'
                  : 'Alternar para modo escuro'
              }
            >
              {modo === 'dark' ? (
                <LightModeOutlinedIcon sx={{ fontSize: 18 }} />
              ) : (
                <DarkModeOutlinedIcon sx={{ fontSize: 18 }} />
              )}
            </button>

            <button
              type="button"
              className="client-user-pill"
              onClick={() => setPerfilAberto(true)}
              style={{ cursor: 'pointer', textAlign: 'left' }}
              title="Gerenciar minha conta"
            >
              <span className="client-user-avatar">
                {usuario.nome.charAt(0).toUpperCase()}
              </span>
              <div className="client-user-text">
                <strong>{usuario.nome}</strong>
                <span>{usuario.email}</span>
              </div>
            </button>

            <button type="button" className="btn-neutro" onClick={onSair}>
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="main-container" style={{ paddingTop: '24px' }}>
        <section className="top-action-bar">
          <div>
            <h2 className="section-title" style={{ marginBottom: '4px' }}>
              Administração da Plataforma
            </h2>
            <p className="section-subtitle">
              Gerencie espaços de profissionais e clínicas, acessos e auditoria do sistema.
            </p>
          </div>
          <div className="cta-group">
            <div className="view-switch" role="tablist" aria-label="Seções do painel da plataforma">
              <button
                type="button"
                role="tab"
                aria-selected={abaAtiva === 'espacos'}
                className={`view-switch-btn ${abaAtiva === 'espacos' ? 'ativo' : ''}`}
                onClick={() => setAbaAtiva('espacos')}
              >
                Espaços ({tenants.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={abaAtiva === 'auditoria'}
                className={`view-switch-btn ${abaAtiva === 'auditoria' ? 'ativo' : ''}`}
                onClick={() => setAbaAtiva('auditoria')}
              >
                Auditoria ({logs.length})
              </button>
            </div>
            <button
              type="button"
              className="btn-neutro"
              disabled={carregando}
              onClick={() => carregarDados(true)}
            >
              ↻ Atualizar
            </button>
            <button
              type="button"
              className="btn-royal"
              onClick={abrirModalNovoEspaco}
            >
              + Novo espaço
            </button>
          </div>
        </section>

        <section className="finance-kpi-grid">
          <div className="finance-kpi-card recebido">
            <span className="finance-kpi-label">Espaços ativos</span>
            <strong className="finance-kpi-value">{resumo?.tenants_ativos ?? 0}</strong>
            <span className="finance-kpi-sub">
              {resumo?.total_tenants ?? 0} cadastrado(s) • {resumo?.tenants_suspensos ?? 0} suspenso(s)
            </span>
          </div>
          <div className="finance-kpi-card previsto">
            <span className="finance-kpi-label">Pacientes ativos</span>
            <strong className="finance-kpi-value">{resumo?.total_pacientes ?? 0}</strong>
            <span className="finance-kpi-sub">
              {resumo?.total_admins ?? 0} profissional(is) admin
            </span>
          </div>
          <div className="finance-kpi-card">
            <span className="finance-kpi-label">Sessões no mês</span>
            <strong className="finance-kpi-value">{resumo?.agendamentos_mes ?? 0}</strong>
            <span className="finance-kpi-sub">Agendamentos aprovados na plataforma</span>
          </div>
          <div className="finance-kpi-card">
            <span className="finance-kpi-label">Saúde do sistema</span>
            <strong className="finance-kpi-value">
              {resumo?.banco_online ? 'Online' : '...'}
            </strong>
            <span className="finance-kpi-sub">API + PostgreSQL operacionais</span>
          </div>
        </section>

        {credenciaisExibidas && (
          <section
            className="card-white"
            style={{
              marginBottom: '18px',
              borderColor: 'var(--royal)',
            }}
          >
            <div className="agenda-toolbar" style={{ marginBottom: '10px' }}>
              <div>
                <h3 className="section-title">{credenciaisExibidas.titulo}</h3>
                <p className="section-subtitle">
                  {credenciaisExibidas.tenantNome} • E-mail:{' '}
                  <strong>{credenciaisExibidas.email}</strong> • Senha temporária:{' '}
                  <strong>{credenciaisExibidas.senha}</strong>
                </p>
              </div>
              <div className="finance-row-actions">
                <button
                  type="button"
                  className="btn-royal"
                  onClick={() =>
                    copiarTexto(
                      credenciaisExibidas.senha,
                      'Senha temporária copiada!'
                    )
                  }
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <ContentCopyOutlinedIcon sx={{ fontSize: 15 }} />
                  Copiar senha
                </button>
                <button
                  type="button"
                  className="btn-neutro"
                  onClick={() =>
                    copiarTexto(
                      `${origemSite}/agenda/${credenciaisExibidas.slug}`,
                      'Link público do espaço copiado!'
                    )
                  }
                >
                  Copiar link
                </button>
                <button
                  type="button"
                  className="toast-close"
                  onClick={() => setCredenciaisExibidas(null)}
                  aria-label="Fechar credenciais"
                >
                  ✕
                </button>
              </div>
            </div>
          </section>
        )}

        {abaAtiva === 'espacos' ? (
          <section className="card-white view-enter">
            <div className="agenda-toolbar">
              <div>
                <h3 className="section-title">Espaços cadastrados</h3>
                <p className="section-subtitle">
                  Cada espaço possui dados, pacientes, agenda e financeiro totalmente isolados.
                </p>
              </div>
            </div>

            {carregando ? (
              <div className="empty-state">Carregando espaços...</div>
            ) : tenants.length === 0 ? (
              <div className="empty-state">Nenhum espaço cadastrado.</div>
            ) : (
              <div className="pacientes-list">
                {tenants.map((t) => {
                  const linkPublico = `${origemSite}/agenda/${t.slug}`;
                  const ehTenantBase = t.id === usuario.tenant_id;
                  return (
                    <article key={t.id} className="finance-patient-card">
                      <div className="finance-patient-top">
                        <div className="finance-patient-info">
                          <div className="finance-row-top">
                            <strong className="slot-paciente">{t.nome}</strong>
                            <span
                              className={`pag-pill ${t.ativo ? 'pag-pago' : 'pag-pendente'}`}
                            >
                              {t.ativo ? 'Ativo' : 'Suspenso'}
                            </span>
                            <span className="tag-servico">
                              {t.tipo === 'clinica' ? 'Clínica' : 'Autônomo'}
                            </span>
                            <span className="private-note-time">
                              /agenda/{t.slug}
                            </span>
                          </div>
                          <div className="paciente-meta" style={{ marginTop: '6px' }}>
                            <span>
                              Admin: {t.admin_nome || 'Não definido'} (
                              {t.admin_email || '-'})
                            </span>
                            <span>•</span>
                            <span>{t.total_pacientes} paciente(s)</span>
                            <span>•</span>
                            <span>{t.total_agendamentos_mes} sessão(ões) no mês</span>
                          </div>
                        </div>

                        <div className="finance-row-actions">
                          <button
                            type="button"
                            className="btn-neutro"
                            onClick={() =>
                              copiarTexto(
                                linkPublico,
                                `Link de ${t.nome} copiado!`
                              )
                            }
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                          >
                            <ContentCopyOutlinedIcon sx={{ fontSize: 15 }} />
                            Link
                          </button>
                          <button
                            type="button"
                            className="btn-neutro"
                            disabled={processandoId === t.id || !t.admin_id}
                            onClick={() => handleResetarSenha(t)}
                            title="Gerar nova senha temporária para o administrador deste espaço"
                          >
                            Resetar senha
                          </button>
                          {!ehTenantBase && (
                            <button
                              type="button"
                              className={t.ativo ? 'btn-desmarcar-outline' : 'btn-aprovar'}
                              disabled={processandoId === t.id}
                              onClick={() => handleAlternarStatus(t)}
                            >
                              {t.ativo ? 'Suspender' : 'Reativar'}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          <section className="card-white view-enter">
            <div className="agenda-toolbar">
              <div>
                <h3 className="section-title">Log de auditoria</h3>
                <p className="section-subtitle">
                  Últimas 50 ações administrativas registradas na plataforma.
                </p>
              </div>
            </div>

            {carregando ? (
              <div className="empty-state">Carregando auditoria...</div>
            ) : logs.length === 0 ? (
              <div className="empty-state">
                Nenhuma ação administrativa registrada ainda.
              </div>
            ) : (
              <div className="pacientes-list">
                {logs.map((log) => (
                  <div key={log.id} className="finance-row">
                    <div className="finance-row-main">
                      <div className="finance-row-top">
                        <span className="slot-hora">
                          {formatarDataHoraBR(log.criado_em)}
                        </span>
                        <strong className="slot-paciente">
                          {ACAO_LABELS[log.acao] || log.acao}
                        </strong>
                        {log.tenant_nome && (
                          <span className="tag-servico">
                            {log.tenant_nome} ({log.tenant_slug})
                          </span>
                        )}
                      </div>
                      <div className="paciente-meta" style={{ marginTop: '4px' }}>
                        <span>
                          Por: {log.ator_nome || 'Sistema'} ({log.ator_email || '-'})
                        </span>
                        {log.ip && (
                          <>
                            <span>•</span>
                            <span>IP: {log.ip}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {modalNovoAberto && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!salvandoNovo) setModalNovoAberto(false);
          }}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="section-title">Novo espaço no Atendly</h3>
                <p className="section-subtitle">
                  Cria o espaço isolado, configurações iniciais e o acesso do administrador.
                </p>
              </div>
              <button
                type="button"
                className="toast-close"
                onClick={() => {
                  if (!salvandoNovo) setModalNovoAberto(false);
                }}
                aria-label="Fechar modal"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCriarEspaco} autoComplete="off">
              <label className="label-clean" htmlFor="sa-nome-espaco">
                Nome do profissional ou clínica
              </label>
              <input
                id="sa-nome-espaco"
                className="input-clean"
                type="text"
                required
                placeholder="Ex: Dra. Mariana Costa"
                value={nomeEspaco}
                onChange={(e) => {
                  const val = e.target.value;
                  setNomeEspaco(val);
                  if (!slugEditadoManualmente) {
                    setSlugEspaco(sanitizarSlug(val));
                  }
                }}
              />

              <label className="label-clean">Tipo de atuação</label>
              <div className="preset-chips" style={{ marginBottom: '12px' }}>
                <button
                  type="button"
                  className={`preset-chip ${tipoEspaco === 'autonomo' ? 'ativo' : ''}`}
                  onClick={() => setTipoEspaco('autonomo')}
                >
                  Profissional autônomo
                </button>
                <button
                  type="button"
                  className={`preset-chip ${tipoEspaco === 'clinica' ? 'ativo' : ''}`}
                  onClick={() => setTipoEspaco('clinica')}
                >
                  Clínica
                </button>
              </div>

              <label className="label-clean" htmlFor="sa-slug">
                Link personalizado (slug)
              </label>
              <input
                id="sa-slug"
                className="input-clean"
                type="text"
                required
                placeholder="ex: mariana-costa"
                value={slugEspaco}
                onChange={(e) => {
                  setSlugEditadoManualmente(true);
                  setSlugEspaco(sanitizarSlug(e.target.value));
                }}
              />

              <label className="label-clean" htmlFor="sa-admin-nome">
                Nome do administrador
              </label>
              <input
                id="sa-admin-nome"
                className="input-clean"
                type="text"
                required
                placeholder="Ex: Mariana Costa"
                value={adminNome}
                onChange={(e) => setAdminNome(e.target.value)}
              />

              <label className="label-clean" htmlFor="sa-admin-email">
                E-mail de acesso do administrador
              </label>
              <input
                id="sa-admin-email"
                className="input-clean"
                type="email"
                required
                placeholder="mariana@exemplo.com"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
              />

              <label className="label-clean" htmlFor="sa-admin-senha">
                Senha inicial (opcional — se vazio, gera senha temporária)
              </label>
              <input
                id="sa-admin-senha"
                className="input-clean"
                type="text"
                placeholder="Deixe em branco para gerar automaticamente"
                value={adminSenha}
                onChange={(e) => setAdminSenha(e.target.value)}
              />

              <button
                type="submit"
                className="btn-royal"
                style={{ width: '100%', marginTop: '8px' }}
                disabled={salvandoNovo}
              >
                {salvandoNovo ? 'Criando espaço...' : 'Criar espaço e acesso'}
              </button>
            </form>
          </div>
        </div>
      )}

      <MeuPerfilModal
        aberto={perfilAberto}
        usuario={usuario}
        onFechar={() => setPerfilAberto(false)}
        onPerfilAtualizado={(u) => {
          onPerfilAtualizado?.(u);
        }}
      />
    </div>
  );
}
