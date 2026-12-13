'use client';

import { ReactNode, useEffect, useState } from 'react';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import MedicalServicesOutlinedIcon from '@mui/icons-material/MedicalServicesOutlined';
import AttachMoneyOutlinedIcon from '@mui/icons-material/AttachMoneyOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import MenuOutlinedIcon from '@mui/icons-material/MenuOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import { useTema } from '@/components/ThemeRegistry';
import { CommandPalette } from '@/components/CommandPalette';
import { BrandLogo } from '@/components/BrandLogo';
import { MeuPerfilModal } from '@/components/MeuPerfilModal';
import type { SecaoAdmin, Usuario } from '@/types';

interface MenuItem {
  id: SecaoAdmin;
  label: string;
  descricao: string;
  disponivel: boolean;
}

const GRUPOS_MENU: Array<{ titulo: string; itens: MenuItem[] }> = [
  {
    titulo: 'Rotina',
    itens: [
      {
        id: 'inicio',
        label: 'Início',
        descricao: 'Seus atendimentos do dia e pendências imediatas',
        disponivel: true,
      },
      {
        id: 'agenda',
        label: 'Agenda',
        descricao: 'Horários, reservas e acompanhamento diário',
        disponivel: true,
      },
      {
        id: 'solicitacoes',
        label: 'Solicitações',
        descricao: 'Aprovação e recusa de pedidos de pacientes',
        disponivel: true,
      },
    ],
  },
  {
    titulo: 'Gestão',
    itens: [
      {
        id: 'pacientes',
        label: 'Pacientes',
        descricao: 'Cadastro, WhatsApp e histórico de consultas',
        disponivel: true,
      },
      {
        id: 'servicos',
        label: 'Serviços',
        descricao: 'Tipos de atendimento, duração e valores',
        disponivel: true,
      },
      {
        id: 'financeiro',
        label: 'Financeiro',
        descricao: 'Resumo mensal de recebimentos e previsões',
        disponivel: true,
      },
      {
        id: 'configuracoes',
        label: 'Configurações',
        descricao: 'Regras de cobrança, fechamento mensal e WhatsApp',
        disponivel: true,
      },
    ],
  },
];

const TODOS_ITENS_MENU = GRUPOS_MENU.flatMap((grupo) => grupo.itens);

function IconeMenu({ id }: { id: SecaoAdmin }) {
  const sx = { fontSize: 19 };
  switch (id) {
    case 'inicio':
      return <DashboardOutlinedIcon sx={sx} />;
    case 'agenda':
      return <CalendarMonthOutlinedIcon sx={sx} />;
    case 'solicitacoes':
      return <InboxOutlinedIcon sx={sx} />;
    case 'servicos':
      return <MedicalServicesOutlinedIcon sx={sx} />;
    case 'financeiro':
      return <AttachMoneyOutlinedIcon sx={sx} />;
    case 'configuracoes':
      return <SettingsOutlinedIcon sx={sx} />;
    default:
      return <PeopleOutlineIcon sx={sx} />;
  }
}

function formatarDataHojePTBR(): string {
  const texto = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

interface AdminShellProps {
  usuario: Usuario;
  onSair: () => void;
  secaoAtiva: SecaoAdmin;
  onTrocarSecao: (secao: SecaoAdmin) => void;
  onSelecionarPaciente?: (nomePaciente: string) => void;
  onPerfilAtualizado?: (usuarioAtualizado: Usuario) => void;
  pendentesCount?: number;
  children: ReactNode;
}

export function AdminShell({
  usuario,
  onSair,
  secaoAtiva,
  onTrocarSecao,
  onSelecionarPaciente,
  onPerfilAtualizado,
  pendentesCount = 0,
  children,
}: AdminShellProps) {
  const { modo, alternarTema } = useTema();
  const [menuMobileAberto, setMenuMobileAberto] = useState(false);
  const [buscaRapidaAberta, setBuscaRapidaAberta] = useState(false);
  const [perfilAberto, setPerfilAberto] = useState(false);

  const itemAtual =
    TODOS_ITENS_MENU.find((item) => item.id === secaoAtiva) ||
    TODOS_ITENS_MENU[0];

  const [dataHojeFormatada] = useState(() => formatarDataHojePTBR());

  useEffect(() => {
    function handleAtalhoTeclado(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setBuscaRapidaAberta((atual) => !atual);
      }
    }

    window.addEventListener('keydown', handleAtalhoTeclado);
    return () => window.removeEventListener('keydown', handleAtalhoTeclado);
  }, []);

  function selecionarSecao(id: SecaoAdmin) {
    onTrocarSecao(id);
    setMenuMobileAberto(false);
  }

  function handleSelecionarPaciente(nomePaciente: string) {
    if (onSelecionarPaciente) {
      onSelecionarPaciente(nomePaciente);
    } else {
      onTrocarSecao('pacientes');
    }
    setMenuMobileAberto(false);
  }

  return (
    <div className="admin-shell">
      <header className="admin-mobile-bar">
        <button
          type="button"
          className="admin-mobile-menu-btn"
          onClick={() => setMenuMobileAberto(true)}
          aria-label="Abrir menu"
        >
          <MenuOutlinedIcon fontSize="small" />
        </button>

        <div className="admin-mobile-brand">
          <span className="shell-logo-mark small" aria-hidden="true">
            <BrandLogo size={15} />
          </span>
          <strong>{itemAtual.label}</strong>
        </div>

        <div className="admin-mobile-actions">
          <button
            type="button"
            className="shell-icon-btn"
            onClick={() => setBuscaRapidaAberta(true)}
            aria-label="Busca rápida"
            title="Busca rápida (Ctrl+K)"
          >
            <SearchOutlinedIcon sx={{ fontSize: 18 }} />
          </button>

          <button
            type="button"
            className="shell-icon-btn"
            onClick={alternarTema}
            aria-label={
              modo === 'dark'
                ? 'Alternar para modo claro'
                : 'Alternar para modo escuro'
            }
            title={modo === 'dark' ? 'Modo claro' : 'Modo escuro'}
          >
            {modo === 'dark' ? (
              <LightModeOutlinedIcon sx={{ fontSize: 18 }} />
            ) : (
              <DarkModeOutlinedIcon sx={{ fontSize: 18 }} />
            )}
          </button>

          <button type="button" className="btn-neutro" onClick={onSair}>
            Sair
          </button>
        </div>
      </header>

      {menuMobileAberto && (
        <div
          className="admin-sidebar-backdrop"
          onClick={() => setMenuMobileAberto(false)}
        />
      )}

      <aside className={`admin-sidebar ${menuMobileAberto ? 'aberta' : ''}`}>
        <div className="shell-brand">
          <button
            type="button"
            className="shell-brand-btn"
            onClick={() => selecionarSecao('inicio')}
            title="Ir para o Início"
            aria-label="Ir para o Início"
          >
            <div className="shell-logo-mark" aria-hidden="true">
              <BrandLogo size={19} />
            </div>

            <div className="shell-brand-text">
              <strong>{usuario.tenant_nome || 'Atendly'}</strong>
              <span>Agendamentos</span>
            </div>
          </button>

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
          {GRUPOS_MENU.map((grupo) => (
            <div className="shell-nav-group" key={grupo.titulo}>
              <span className="shell-nav-label">{grupo.titulo}</span>

              {grupo.itens.map((item) => {
                const ativo = secaoAtiva === item.id;
                const mostrarBadgePendentes =
                  item.id === 'solicitacoes' && pendentesCount > 0;

                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`shell-nav-item ${ativo ? 'ativo' : ''}`}
                    onClick={() => selecionarSecao(item.id)}
                  >
                    <IconeMenu id={item.id} />
                    <span className="shell-nav-item-text">{item.label}</span>
                    {mostrarBadgePendentes && (
                      <span
                        className="shell-nav-badge"
                        aria-label={`${pendentesCount} pendente(s)`}
                      >
                        {pendentesCount}
                      </span>
                    )}
                    {!item.disponivel && (
                      <span className="shell-nav-tag">Em breve</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="shell-footer">
          <button
            type="button"
            className="shell-user-card shell-user-card-btn"
            onClick={() => {
              setMenuMobileAberto(false);
              setPerfilAberto(true);
            }}
            title="Editar minha conta e senha"
            aria-label="Editar minha conta e senha"
          >
            <div className="shell-avatar">
              {usuario.nome.charAt(0).toUpperCase()}
            </div>

            <div className="shell-user-info">
              <strong>{usuario.nome}</strong>
              <span>{usuario.email}</span>
            </div>

            <span className="shell-user-chevron" aria-hidden="true">
              ›
            </span>
          </button>

          <button type="button" className="shell-logout-btn" onClick={onSair}>
            <LogoutOutlinedIcon sx={{ fontSize: 17 }} />
            Sair da conta
          </button>
        </div>
      </aside>

      <main className="admin-content">
        <header className="admin-page-header">
          <div>
            <h1 className="admin-page-title">{itemAtual.label}</h1>
            <p className="admin-page-subtitle">{itemAtual.descricao}</p>
          </div>

          <div className="admin-header-tools">
            <button
              type="button"
              className="shell-search-trigger"
              onClick={() => setBuscaRapidaAberta(true)}
              aria-label="Abrir busca rápida (Ctrl+K)"
            >
              <SearchOutlinedIcon sx={{ fontSize: 16 }} />
              <span>Buscar...</span>
              <kbd className="cmd-kbd">Ctrl K</kbd>
            </button>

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

            <span className="admin-date-chip">{dataHojeFormatada}</span>
          </div>
        </header>

        <div className="admin-page-body view-enter" key={secaoAtiva}>
          {children}
        </div>
      </main>

      <CommandPalette
        aberto={buscaRapidaAberta}
        onFechar={() => setBuscaRapidaAberta(false)}
        onNavegar={selecionarSecao}
        onSelecionarPaciente={handleSelecionarPaciente}
        onSair={onSair}
      />

      <MeuPerfilModal
        aberto={perfilAberto}
        usuario={usuario}
        onFechar={() => setPerfilAberto(false)}
        onPerfilAtualizado={(usuarioAtualizado) =>
          onPerfilAtualizado?.(usuarioAtualizado)
        }
      />
    </div>
  );
}
