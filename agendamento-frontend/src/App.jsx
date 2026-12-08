import { useEffect, useState } from 'react';
import './App.css';
import { Login } from './components/Login';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminShell } from './components/AdminShell';
import { PacientesPage } from './components/PacientesPage';
import { ClienteDashboard } from './components/ClienteDashboard';
import { ConfirmacaoPublica } from './components/ConfirmacaoPublica';

function obterTokenConfirmacaoDaUrl() {
  const match = window.location.pathname.match(/^\/confirmar\/([^/]+)\/?$/);
  return match ? match[1] : null;
}

function App() {
  const [tokenConfirmacao] = useState(() => obterTokenConfirmacaoDaUrl());
  const [usuario, setUsuario] = useState(() => {
    const salvo = localStorage.getItem('usuario');
    return salvo ? JSON.parse(salvo) : null;
  });
  const [secaoAdmin, setSecaoAdmin] = useState('agenda');
  const [avisoSessao, setAvisoSessao] = useState('');

  useEffect(() => {
    function handleSessaoExpirada(event) {
      setSecaoAdmin('agenda');
      setUsuario(null);
      setAvisoSessao(
        event.detail || 'Sua sessão expirou. Faça login novamente.'
      );
    }

    window.addEventListener('sessao-expirada', handleSessaoExpirada);
    return () => {
      window.removeEventListener('sessao-expirada', handleSessaoExpirada);
    };
  }, []);

  if (tokenConfirmacao) {
    return <ConfirmacaoPublica token={tokenConfirmacao} />;
  }

  function entrar(dadosUsuario) {
    setAvisoSessao('');
    setUsuario(dadosUsuario);
  }

  function sair() {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
    setSecaoAdmin('agenda');
    setAvisoSessao('');
    setUsuario(null);
  }

  if (!usuario) {
    return <Login onLoginSucesso={entrar} avisoInicial={avisoSessao} />;
  }

  if (usuario.tipo === 'admin') {
    return (
      <AdminShell
        usuario={usuario}
        onSair={sair}
        secaoAtiva={secaoAdmin}
        onTrocarSecao={setSecaoAdmin}
      >
        {secaoAdmin === 'agenda' ? <AdminDashboard /> : <PacientesPage />}
      </AdminShell>
    );
  }

  return (
    <div className="client-shell">
      <header className="client-topbar">
        <div className="client-topbar-inner">
          <div className="client-brand">
            <div className="shell-logo-mark small" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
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

export default App;