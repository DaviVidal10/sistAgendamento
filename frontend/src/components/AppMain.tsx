'use client';

import { useEffect, useState } from 'react';
import { Login } from '@/components/Login';
import { AdminDashboard } from '@/components/AdminDashboard';
import { AdminShell } from '@/components/AdminShell';
import { SolicitacoesPage } from '@/components/SolicitacoesPage';
import { PacientesPage } from '@/components/PacientesPage';
import { ServicosPage } from '@/components/ServicosPage';
import { FinanceiroPage } from '@/components/FinanceiroPage';
import { ConfiguracoesPage } from '@/components/ConfiguracoesPage';
import { ClienteDashboard } from '@/components/ClienteDashboard';
import type { SecaoAdmin, Usuario } from '@/types';

export function AppMain() {
  const [hidratado, setHidratado] = useState(false);
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [secaoAdmin, setSecaoAdmin] = useState<SecaoAdmin>('agenda');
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
      setSecaoAdmin('agenda');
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
    setSecaoAdmin('agenda');
    setPendentesCount(0);
    setAvisoSessao('');
    setUsuario(null);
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
        onTrocarSecao={setSecaoAdmin}
        pendentesCount={pendentesCount}
      >
        {secaoAdmin === 'agenda' ? (
          <AdminDashboard
            onAtualizarPendentes={setPendentesCount}
            onAbrirSolicitacoes={() => setSecaoAdmin('solicitacoes')}
          />
        ) : secaoAdmin === 'solicitacoes' ? (
          <SolicitacoesPage
            onAtualizarPendentes={setPendentesCount}
            onIrParaAgenda={() => setSecaoAdmin('agenda')}
          />
        ) : secaoAdmin === 'servicos' ? (
          <ServicosPage />
        ) : secaoAdmin === 'financeiro' ? (
          <FinanceiroPage
            onAbrirConfiguracoes={() => setSecaoAdmin('configuracoes')}
          />
        ) : secaoAdmin === 'configuracoes' ? (
          <ConfiguracoesPage />
        ) : (
          <PacientesPage />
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