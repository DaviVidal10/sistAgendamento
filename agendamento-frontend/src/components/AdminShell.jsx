import { useState } from 'react';

const ITENS_MENU = [
  {
    id: 'agenda',
    label: 'Agenda',
    descricao: 'Horários, reservas e aprovações',
    disponivel: true,
  },
  {
    id: 'pacientes',
    label: 'Pacientes',
    descricao: 'Cadastro, WhatsApp e histórico de consultas',
    disponivel: true,
  },
];

function IconeMenu({ id }) {
  if (id === 'agenda') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="18" rx="3" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    );
  }

  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export function AdminShell({
  usuario,
  onSair,
  secaoAtiva,
  onTrocarSecao,
  children,
}) {
  const [menuMobileAberto, setMenuMobileAberto] = useState(false);

  const itemAtual =
    ITENS_MENU.find((item) => item.id === secaoAtiva) || ITENS_MENU[0];

  const [dataHojeFormatada] = useState(() =>
    new Date().toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    })
  );

  function selecionarSecao(id) {
    onTrocarSecao(id);
    setMenuMobileAberto(false);
  }

  return (
    <div className="admin-shell">
      {/* BARRA SUPERIOR MOBILE */}
      <header className="admin-mobile-bar">
        <button
          type="button"
          className="admin-mobile-menu-btn"
          onClick={() => setMenuMobileAberto(true)}
          aria-label="Abrir menu"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="4" y1="7" x2="20" y2="7" />
            <line x1="4" y1="12" x2="20" y2="12" />
            <line x1="4" y1="17" x2="20" y2="17" />
          </svg>
        </button>

        <div className="admin-mobile-brand">
          <span className="shell-logo-mark small" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
            </svg>
          </span>
          <strong>{itemAtual.label}</strong>
        </div>

        <button type="button" className="btn-neutro" onClick={onSair}>
          Sair
        </button>
      </header>

      {/* BACKDROP MOBILE */}
      {menuMobileAberto && (
        <div
          className="admin-sidebar-backdrop"
          onClick={() => setMenuMobileAberto(false)}
        />
      )}

      {/* SIDEBAR FLUTUANTE (ESTILO PULSO) */}
      <aside className={`admin-sidebar ${menuMobileAberto ? 'aberta' : ''}`}>
        <div className="shell-brand">
          <div className="shell-logo-mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
            </svg>
          </div>

          <div className="shell-brand-text">
            <strong>sistAgendamento</strong>
            <span>Painel Clínico</span>
          </div>

          <button
            type="button"
            className="admin-sidebar-close"
            onClick={() => setMenuMobileAberto(false)}
            aria-label="Fechar menu"
          >
            ✕
          </button>
        </div>

        <nav className="shell-nav" aria-label="Navegação administrativa">
          <span className="shell-nav-label">Gestão</span>

          {ITENS_MENU.map((item) => {
            const ativo = secaoAtiva === item.id;

            return (
              <button
                key={item.id}
                type="button"
                className={`shell-nav-item ${ativo ? 'ativo' : ''}`}
                onClick={() => selecionarSecao(item.id)}
              >
                <IconeMenu id={item.id} />
                <span className="shell-nav-item-text">{item.label}</span>
                {!item.disponivel && (
                  <span className="shell-nav-tag">Em breve</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="shell-footer">
          <div className="shell-user-card">
            <div className="shell-avatar">
              {usuario.nome.charAt(0).toUpperCase()}
            </div>

            <div className="shell-user-info">
              <strong>{usuario.nome}</strong>
              <span>{usuario.email}</span>
            </div>
          </div>

          <button type="button" className="shell-logout-btn" onClick={onSair}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            Sair da conta
          </button>
        </div>
      </aside>

      {/* CONTEÚDO PRINCIPAL */}
      <main className="admin-content">
        <header className="admin-page-header">
          <div>
            <h1 className="admin-page-title">{itemAtual.label}</h1>
            <p className="admin-page-subtitle">{itemAtual.descricao}</p>
          </div>

          <span className="admin-date-chip">{dataHojeFormatada}</span>
        </header>

        <div className="admin-page-body">{children}</div>
      </main>
    </div>
  );
}
