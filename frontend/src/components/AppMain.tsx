'use client';

import { useEffect, useState } from 'react';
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
import { useTema } from '@/components/ThemeRegistry';
import type { SecaoAdmin, Usuario } from '@/types';

export function AppMain() {
  const { modo, alternarTema } = useTema();
  const [hidratado, setHidratado] = useState(false);
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [secaoAdmin, setSecaoAdmin] = useState<SecaoAdmin>('inicio');
  const [buscaPaciente, setBuscaPaciente] = useState('');
  const [pendentesCount, setPendentesCount] = useState(0);
  const [avisoSessao, setAvisoSessao] = useState('');

  useEffect(() => {
    try {
      const salvo = localStorage.getItem('usuario');
      if (salvo) {
        setUsuario(JSON.parse(salvo) as Usuario);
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
      window.removeEventListener('sessao-expirada', handleSessaoExpirada);
    };
  }, []);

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

  if (!hidratado) {
    return (
      <div className="auth-wrapper">
        <div className="empty-state">Carregando...</div>
      </div>
    );
  }

  if (!usuario) {
    return <Login onLoginSucesso={entrar} avisoInicial={avisoSessao} />;
  }

  if (usuario.tipo === 'admin' || usuario.perfil === 'admin') {
    return (
      <AdminShell
        usuario={usuario}
        onSair={sair}
        secaoAtiva={secaoAdmin}
        onTrocarSecao={trocarSecao}
        onSelecionarPaciente={abrirPacientePelaBusca}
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
          <ConfiguracoesPage />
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
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
              </svg>
            </div>
            <div>
              <strong>sistAgendamento</strong>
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

            <div className="client-user-pill">
              <span className="client-user-avatar">
                {usuario.nome.charAt(0).toUpperCase()}
              </span>
              <div className="client-user-text">
                <strong>{usuario.nome}</strong>
                <span>{usuario.email}</span>
              </div>
            </div>

            <button type="button" className="btn-neutro" onClick={sair}>
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="main-container" style={{ paddingTop: '24px' }}>
        <ClienteDashboard />
      </main>
    </div>
  );
}
