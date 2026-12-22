'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import { Login } from '@/components/Login';
import { InicioPage } from '@/components/InicioPage';
import { AdminDashboard } from '@/components/AdminDashboard';
import { AdminShell } from '@/components/AdminShell';
import { SolicitacoesPage } from '@/components/SolicitacoesPage';
import { PacientesPage } from '@/components/PacientesPage';
import { ServicosPage } from '@/components/ServicosPage';
import { FinanceiroPage } from '@/components/FinanceiroPage';
import { ConfiguracoesPage } from '@/components/ConfiguracoesPage';
import { ClienteDashboard } from '@/components/ClienteDashboard';
import { SuperAdminDashboard } from '@/components/SuperAdminDashboard';
import { MeuPerfilModal } from '@/components/MeuPerfilModal';
import { TrocaSenhaObrigatoria } from '@/components/TrocaSenhaObrigatoria';
import { BrandLogo } from '@/components/BrandLogo';
import { useTema } from '@/components/ThemeRegistry';
import { api } from '@/lib/api';
import type { EspacoPublico, SecaoAdmin, TipoTenant, Usuario } from '@/types';

interface AppMainProps {
  tenantSlugInicial?: string;
}

export function AppMain({ tenantSlugInicial }: AppMainProps = {}) {
  const { modo, alternarTema } = useTema();
  const [hidratado, setHidratado] = useState(false);
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [espacoPublico, setEspacoPublico] = useState<EspacoPublico | null>(null);
  const [erroEspaco, setErroEspaco] = useState('');
  const [carregandoEspaco, setCarregandoEspaco] = useState(
    Boolean(tenantSlugInicial)
  );
  const [secaoAdmin, setSecaoAdmin] = useState<SecaoAdmin>('inicio');
  const [buscaPaciente, setBuscaPaciente] = useState('');
  const [pendentesCount, setPendentesCount] = useState(0);
  const [avisoSessao, setAvisoSessao] = useState('');
  const [perfilClienteAberto, setPerfilClienteAberto] = useState(false);

  useEffect(() => {
    let ativo = true;

    try {
      const salvo = localStorage.getItem('usuario');
      const tokenSalvo = localStorage.getItem('token');
      if (salvo) {
        const parsed = JSON.parse(salvo) as Usuario;
        if (
          !tenantSlugInicial ||
          !parsed.tenant_slug ||
          parsed.tenant_slug === tenantSlugInicial.trim().toLowerCase()
        ) {
          setUsuario(parsed);

          if (tokenSalvo) {
            api<{ usuario: Usuario }>('/auth/me')
              .then((res) => {
                if (!ativo || !res?.usuario) return;
                const sincronizado: Usuario = {
                  ...parsed,
                  ...res.usuario,
                };
                setUsuario(sincronizado);
                try {
                  localStorage.setItem('usuario', JSON.stringify(sincronizado));
                } catch {
                  // ignora restrição de storage
                }
              })
              .catch(() => {
                // Em caso de 401, api.ts já dispara sessao-expirada; outros erros mantêm sessão local
              });
          }
        }
      }
    } catch {
      localStorage.removeItem('usuario');
    } finally {
      setHidratado(true);
    }

    function handleSessaoExpirada(event: Event) {
      const customEvent = event as CustomEvent<string>;
      setSecaoAdmin('inicio');
      setBuscaPaciente('');
      setPendentesCount(0);
      setUsuario(null);
      setAvisoSessao(
        customEvent.detail || 'Sua sessão expirou. Faça login novamente.'
      );
    }

    window.addEventListener('sessao-expirada', handleSessaoExpirada);
    return () => {
      ativo = false;
      window.removeEventListener('sessao-expirada', handleSessaoExpirada);
    };
  }, [tenantSlugInicial]);

  useEffect(() => {
    if (!tenantSlugInicial) return;
    let ativo = true;
    setCarregandoEspaco(true);
    setErroEspaco('');

    api<EspacoPublico>(
      `/auth/espaco/${encodeURIComponent(tenantSlugInicial.trim().toLowerCase())}`
    )
      .then((dados) => {
        if (ativo) setEspacoPublico(dados);
      })
      .catch((err) => {
        if (ativo) {
          setErroEspaco(
            err instanceof Error
              ? err.message
              : 'Agenda profissional não encontrada.'
          );
        }
      })
      .finally(() => {
        if (ativo) setCarregandoEspaco(false);
      });

    return () => {
      ativo = false;
    };
  }, [tenantSlugInicial]);

  function entrar(dadosUsuario: Usuario) {
    setAvisoSessao('');
    setUsuario(dadosUsuario);
  }

  function sair() {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
    setSecaoAdmin('inicio');
    setBuscaPaciente('');
    setPendentesCount(0);
    setAvisoSessao('');
    setUsuario(null);
  }

  function atualizarIdentidadeLocal(
    novoNome: string,
    novoTipo: TipoTenant,
    novoSlug?: string
  ) {
    setUsuario((atual) => {
      if (!atual) return atual;
      const atualizado: Usuario = {
        ...atual,
        tenant_nome: novoNome,
        tenant_tipo: novoTipo,
        ...(novoSlug ? { tenant_slug: novoSlug } : {}),
      };
      try {
        localStorage.setItem('usuario', JSON.stringify(atualizado));
      } catch {
        // ignora restrição de storage
      }
      return atualizado;
    });
  }

  function atualizarPerfilLocal(usuarioAtualizado: Usuario) {
    setUsuario(usuarioAtualizado);
  }

  function trocarSecao(novaSecao: SecaoAdmin) {
    if (novaSecao !== 'pacientes') {
      setBuscaPaciente('');
    }
    setSecaoAdmin(novaSecao);
  }

  function abrirPacientePelaBusca(nomePaciente: string) {
    setBuscaPaciente(nomePaciente);
    setSecaoAdmin('pacientes');
  }

  if (!hidratado || carregandoEspaco) {
    return (
      <div className="auth-wrapper">
        <div className="empty-state">Carregando...</div>
      </div>
    );
  }

  if (tenantSlugInicial && erroEspaco && !usuario) {
    return (
      <div className="auth-wrapper">
        <div className="auth-card">
          <div className="auth-heading">
            <h2>Agenda não encontrada</h2>
            <p>{erroEspaco}</p>
          </div>
          <Link href="/" className="btn-royal auth-submit" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}>
            Ir para a página inicial
          </Link>
        </div>
      </div>
    );
  }

  if (!usuario) {
    return (
      <Login
        onLoginSucesso={entrar}
        avisoInicial={avisoSessao}
        espacoPublico={espacoPublico}
      />
    );
  }

  if (usuario.precisa_trocar_senha) {
    return (
      <TrocaSenhaObrigatoria
        usuario={usuario}
        onSenhaAtualizada={atualizarPerfilLocal}
        onSair={sair}
      />
    );
  }

  if (usuario.tipo === 'superadmin' || usuario.perfil === 'superadmin') {
    return (
      <SuperAdminDashboard
        usuario={usuario}
        onSair={sair}
        onPerfilAtualizado={atualizarPerfilLocal}
      />
    );
  }

  if (usuario.tipo === 'admin' || usuario.perfil === 'admin') {
    return (
      <AdminShell
        usuario={usuario}
        onSair={sair}
        secaoAtiva={secaoAdmin}
        onTrocarSecao={trocarSecao}
        onSelecionarPaciente={abrirPacientePelaBusca}
        onPerfilAtualizado={atualizarPerfilLocal}
        pendentesCount={pendentesCount}
      >
        {secaoAdmin === 'inicio' ? (
          <InicioPage
            usuario={usuario}
            onNavegar={trocarSecao}
            onAtualizarPendentes={setPendentesCount}
          />
        ) : secaoAdmin === 'agenda' ? (
          <AdminDashboard
            onAtualizarPendentes={setPendentesCount}
            onAbrirSolicitacoes={() => trocarSecao('solicitacoes')}
          />
        ) : secaoAdmin === 'solicitacoes' ? (
          <SolicitacoesPage
            onAtualizarPendentes={setPendentesCount}
            onIrParaAgenda={() => trocarSecao('agenda')}
          />
        ) : secaoAdmin === 'servicos' ? (
          <ServicosPage />
        ) : secaoAdmin === 'financeiro' ? (
          <FinanceiroPage
            onAbrirConfiguracoes={() => trocarSecao('configuracoes')}
          />
        ) : secaoAdmin === 'configuracoes' ? (
          <ConfiguracoesPage
            onIdentidadeAtualizada={atualizarIdentidadeLocal}
          />
        ) : (
          <PacientesPage buscaInicial={buscaPaciente} />
        )}
      </AdminShell>
    );
  }

  return (
    <div className="client-shell">
      <header className="client-topbar">
        <div className="client-topbar-inner">
          <div className="client-brand">
            <div className="shell-logo-mark small" aria-hidden="true">
              <BrandLogo size={15} />
            </div>
            <div>
              <strong>{usuario.tenant_nome || 'Atendly'}</strong>
              <span>Área do Paciente</span>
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
              onClick={() => setPerfilClienteAberto(true)}
              style={{ cursor: 'pointer', textAlign: 'left' }}
              title="Configurações da minha conta"
              aria-label="Abrir configurações da minha conta"
            >
              <span className="client-user-avatar">
                {usuario.nome.charAt(0).toUpperCase()}
              </span>
              <div className="client-user-text">
                <strong>{usuario.nome}</strong>
                <span>{usuario.email}</span>
              </div>
            </button>

            <button type="button" className="btn-neutro" onClick={sair}>
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="main-container" style={{ paddingTop: '24px' }}>
        <ClienteDashboard />
      </main>

      <MeuPerfilModal
        aberto={perfilClienteAberto}
        usuario={usuario}
        onFechar={() => setPerfilClienteAberto(false)}
        onPerfilAtualizado={atualizarPerfilLocal}
      />
    </div>
  );
}
