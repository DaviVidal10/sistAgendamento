'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import MedicalServicesOutlinedIcon from '@mui/icons-material/MedicalServicesOutlined';
import AttachMoneyOutlinedIcon from '@mui/icons-material/AttachMoneyOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import { api } from '@/lib/api';
import { useTema } from '@/components/ThemeRegistry';
import type { PacienteResumo, SecaoAdmin, Servico } from '@/types';

interface CommandPaletteProps {
  aberto: boolean;
  onFechar: () => void;
  onNavegar: (secao: SecaoAdmin) => void;
  onSelecionarPaciente: (nomePaciente: string) => void;
  onSair: () => void;
}

interface ComandoItem {
  id: string;
  grupo: 'Navegação' | 'Ações rápidas' | 'Pacientes' | 'Serviços';
  titulo: string;
  subtitulo: string;
  palavrasChave: string;
  atalho?: string;
  icone: React.ReactNode;
  acao: () => void;
}

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function formatarMoeda(centavos?: number): string {
  return (Number(centavos || 0) / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function CommandPalette({
  aberto,
  onFechar,
  onNavegar,
  onSelecionarPaciente,
  onSair,
}: CommandPaletteProps) {
  const { modo, alternarTema } = useTema();
  const inputRef = useRef<HTMLInputElement>(null);
  const [consulta, setConsulta] = useState('');
  const [indiceAtivo, setIndiceAtivo] = useState(0);
  const [pacientes, setPacientes] = useState<PacienteResumo[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [carregandoDados, setCarregandoDados] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    setConsulta('');
    setIndiceAtivo(0);

    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);

    let cancelado = false;
    setCarregandoDados(true);
    Promise.all([
      api<PacienteResumo[]>('/agenda/clientes').catch(() => [] as PacienteResumo[]),
      api<Servico[]>('/agenda/servicos').catch(() => [] as Servico[]),
    ]).then(([listaPacientes, listaServicos]) => {
      if (cancelado) return;
      setPacientes(listaPacientes);
      setServicos(listaServicos.filter((s) => s.ativo !== false));
      setCarregandoDados(false);
    });

    return () => {
      cancelado = true;
      window.clearTimeout(timer);
    };
  }, [aberto]);

  const todosComandos = useMemo<ComandoItem[]>(() => {
    const iconSx = { fontSize: 18 };
    const navegacao: ComandoItem[] = [
      {
        id: 'nav-inicio',
        grupo: 'Navegação',
        titulo: 'Início',
        subtitulo: 'Visão geral do dia, alertas e pulso do mês',
        palavrasChave: 'inicio dashboard resumo home visao geral hoje',
        icone: <DashboardOutlinedIcon sx={iconSx} />,
        acao: () => {
          onNavegar('inicio');
          onFechar();
        },
      },
      {
        id: 'nav-agenda',
        grupo: 'Navegação',
        titulo: 'Agenda',
        subtitulo: 'Calendário diário, semana, recorrência e horários',
        palavrasChave: 'agenda calendario horarios semana recorrencia consultas',
        icone: <CalendarMonthOutlinedIcon sx={iconSx} />,
        acao: () => {
          onNavegar('agenda');
          onFechar();
        },
      },
      {
        id: 'nav-solicitacoes',
        grupo: 'Navegação',
        titulo: 'Solicitações',
        subtitulo: 'Aprovar ou recusar pedidos de pacientes',
        palavrasChave: 'solicitacoes pendentes aprovar recusar fila',
        icone: <InboxOutlinedIcon sx={iconSx} />,
        acao: () => {
          onNavegar('solicitacoes');
          onFechar();
        },
      },
      {
        id: 'nav-pacientes',
        grupo: 'Navegação',
        titulo: 'Pacientes',
        subtitulo: 'Lista de pacientes, senhas, WhatsApp e histórico',
        palavrasChave: 'pacientes clientes cadastro telefone historico senha',
        icone: <PeopleOutlineIcon sx={iconSx} />,
        acao: () => {
          onNavegar('pacientes');
          onFechar();
        },
      },
      {
        id: 'nav-servicos',
        grupo: 'Navegação',
        titulo: 'Serviços',
        subtitulo: 'Tipos de sessão, duração e valores',
        palavrasChave: 'servicos atendimento duracao preco valor terapia',
        icone: <MedicalServicesOutlinedIcon sx={iconSx} />,
        acao: () => {
          onNavegar('servicos');
          onFechar();
        },
      },
      {
        id: 'nav-financeiro',
        grupo: 'Navegação',
        titulo: 'Financeiro',
        subtitulo: 'Fechamento mensal, recebimentos e cobrança WhatsApp',
        palavrasChave: 'financeiro dinheiro fechamento mensal pix pagamento receber',
        icone: <AttachMoneyOutlinedIcon sx={iconSx} />,
        acao: () => {
          onNavegar('financeiro');
          onFechar();
        },
      },
      {
        id: 'nav-configuracoes',
        grupo: 'Navegação',
        titulo: 'Configurações',
        subtitulo: 'Regras de cobrança, chave Pix e mensagem WhatsApp',
        palavrasChave: 'configuracoes regras pix whatsapp cobranca clinica',
        icone: <SettingsOutlinedIcon sx={iconSx} />,
        acao: () => {
          onNavegar('configuracoes');
          onFechar();
        },
      },
    ];

    const acoes: ComandoItem[] = [
      {
        id: 'acao-tema',
        grupo: 'Ações rápidas',
        titulo:
          modo === 'dark'
            ? 'Ativar Modo Claro'
            : 'Ativar Modo Escuro',
        subtitulo: 'Alterna a aparência de todo o sistema',
        palavrasChave: 'tema modo claro escuro dark light aparencia cor',
        icone:
          modo === 'dark' ? (
            <LightModeOutlinedIcon sx={iconSx} />
          ) : (
            <DarkModeOutlinedIcon sx={iconSx} />
          ),
        acao: () => {
          alternarTema();
          onFechar();
        },
      },
      {
        id: 'acao-sair',
        grupo: 'Ações rápidas',
        titulo: 'Sair da conta',
        subtitulo: 'Encerra a sessão atual no painel',
        palavrasChave: 'sair logout deslogar encerrar sessao',
        icone: <LogoutOutlinedIcon sx={iconSx} />,
        acao: () => {
          onFechar();
          onSair();
        },
      },
    ];

    const itensPacientes: ComandoItem[] = pacientes.map((p) => ({
      id: `pac-${p.id}`,
      grupo: 'Pacientes',
      titulo: p.nome,
      subtitulo: [p.telefone, p.email].filter(Boolean).join(' • '),
      palavrasChave: `${p.nome} ${p.email} ${p.telefone || ''}`,
      icone: <PersonOutlineIcon sx={iconSx} />,
      acao: () => {
        onSelecionarPaciente(p.nome);
        onFechar();
      },
    }));

    const itensServicos: ComandoItem[] = servicos.map((s) => ({
      id: `srv-${s.id}`,
      grupo: 'Serviços',
      titulo: s.nome,
      subtitulo: `${s.duracao_minutos} min • ${formatarMoeda(s.valor_centavos)}`,
      palavrasChave: `${s.nome} servico`,
      icone: <MedicalServicesOutlinedIcon sx={iconSx} />,
      acao: () => {
        onNavegar('servicos');
        onFechar();
      },
    }));

    return [...navegacao, ...acoes, ...itensPacientes, ...itensServicos];
  }, [
    alternarTema,
    modo,
    onFechar,
    onNavegar,
    onSair,
    onSelecionarPaciente,
    pacientes,
    servicos,
  ]);

  const filtrados = useMemo(() => {
    const termo = normalizar(consulta.trim());
    if (!termo) {
      // Sem busca: mostra navegação, ações rápidas e até 5 pacientes
      const nav = todosComandos.filter((c) => c.grupo === 'Navegação');
      const acoes = todosComandos.filter((c) => c.grupo === 'Ações rápidas');
      const pacs = todosComandos
        .filter((c) => c.grupo === 'Pacientes')
        .slice(0, 5);
      return [...nav, ...acoes, ...pacs];
    }

    return todosComandos.filter((item) => {
      const alvo = normalizar(
        `${item.titulo} ${item.subtitulo} ${item.palavrasChave}`
      );
      return alvo.includes(termo);
    });
  }, [consulta, todosComandos]);

  useEffect(() => {
    setIndiceAtivo(0);
  }, [consulta]);

  useEffect(() => {
    if (!aberto) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onFechar();
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setIndiceAtivo((prev) =>
          filtrados.length > 0 ? (prev + 1) % filtrados.length : 0
        );
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setIndiceAtivo((prev) =>
          filtrados.length > 0
            ? (prev - 1 + filtrados.length) % filtrados.length
            : 0
        );
        return;
      }

      if (e.key === 'Enter') {
        const selecionado = filtrados[indiceAtivo];
        if (selecionado) {
          e.preventDefault();
          selecionado.acao();
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [aberto, filtrados, indiceAtivo, onFechar]);

  if (!aberto) return null;

  const gruposOrdenados: Array<ComandoItem['grupo']> = [
    'Navegação',
    'Pacientes',
    'Serviços',
    'Ações rápidas',
  ];

  return (
    <div
      className="cmd-backdrop"
      onClick={onFechar}
      role="dialog"
      aria-modal="true"
      aria-label="Busca rápida"
    >
      <div className="cmd-modal" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-search-bar">
          <SearchOutlinedIcon sx={{ fontSize: 20 }} className="cmd-search-icon" />
          <input
            ref={inputRef}
            type="text"
            className="cmd-input"
            placeholder="Ir para tela, buscar paciente, serviço ou alternar tema..."
            value={consulta}
            onChange={(e) => setConsulta(e.target.value)}
          />
          <kbd className="cmd-kbd">ESC</kbd>
        </div>

        <div className="cmd-results">
          {filtrados.length === 0 ? (
            <div className="cmd-empty">
              {carregandoDados
                ? 'Carregando pacientes e serviços...'
                : `Nenhum resultado encontrado para "${consulta}".`}
            </div>
          ) : (
            gruposOrdenados.map((grupo) => {
              const itensGrupo = filtrados.filter((item) => item.grupo === grupo);
              if (itensGrupo.length === 0) return null;

              return (
                <div className="cmd-group" key={grupo}>
                  <span className="cmd-group-label">{grupo}</span>
                  {itensGrupo.map((item) => {
                    const idxGlobal = filtrados.findIndex((f) => f.id === item.id);
                    const selecionado = idxGlobal === indiceAtivo;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`cmd-item ${selecionado ? 'ativo' : ''}`}
                        onMouseEnter={() => setIndiceAtivo(idxGlobal)}
                        onClick={item.acao}
                      >
                        <span className="cmd-item-icon">{item.icone}</span>
                        <span className="cmd-item-text">
                          <strong>{item.titulo}</strong>
                          <span>{item.subtitulo}</span>
                        </span>
                        <span className="cmd-item-enter">↵</span>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        <div className="cmd-footer">
          <span>
            <kbd className="cmd-kbd">↑</kbd> <kbd className="cmd-kbd">↓</kbd> navegar
          </span>
          <span>
            <kbd className="cmd-kbd">Enter</kbd> abrir
          </span>
          <span>
            <kbd className="cmd-kbd">Esc</kbd> fechar
          </span>
        </div>
      </div>
    </div>
  );
}
