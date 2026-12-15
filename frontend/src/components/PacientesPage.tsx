'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { api } from '@/lib/api';
import { exportarParaExcel } from '@/lib/exportarExcel';
import type { AgendamentoCliente, PacienteResumo } from '@/types';

function formatarDataHoraBR(valor?: string | null): string | null {
  if (!valor) return null;
  const [dataParte, horaParte] = valor.split(' ');
  const [ano, mes, dia] = dataParte.split('-');
  return `${dia}/${mes}/${ano}${horaParte ? ` às ${horaParte.slice(0, 5)}` : ''}`;
}

function formatarDataBR(dataStr?: string): string {
  if (!dataStr) return '';
  const [ano, mes, dia] = dataStr.split('-');
  return `${dia}/${mes}/${ano}`;
}

function formatarHora(hora?: string): string {
  return hora?.slice(0, 5) || '';
}

function formatarMoeda(centavos?: number | null): string {
  return (Number(centavos || 0) / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function formatarValorInput(centavos?: number | null): string {
  if (centavos === null || centavos === undefined) return '';
  return (Number(centavos) / 100).toFixed(2).replace('.', ',');
}

function parseValorOpcionalParaCentavos(texto: string): number | null {
  const limpo = String(texto || '')
    .trim()
    .replace(/\s/g, '')
    .replace('R$', '');
  if (!limpo) return null;
  const normalizado = limpo.includes(',')
    ? limpo.replace(/\./g, '').replace(',', '.')
    : limpo;
  const num = Number(normalizado);
  if (!Number.isFinite(num) || num < 0) return -1;
  return Math.round(num * 100);
}

function formatarTimestampCurto(isoStr?: string | null): string {
  if (!isoStr) return '';
  const data = new Date(isoStr);
  if (Number.isNaN(data.getTime())) return '';
  return data.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function montarLinkWhatsApp(telefone?: string | null, nome?: string): string | null {
  if (!telefone) return null;
  const digitos = String(telefone).replace(/\D/g, '');
  if (digitos.length < 10) return null;
  const numero =
    digitos.length === 10 || digitos.length === 11 ? `55${digitos}` : digitos;
  const texto = encodeURIComponent(
    `Olá ${nome || ''}, tudo bem? Passando para confirmar nossa próxima consulta.`
  );
  return `https://wa.me/${numero}?text=${texto}`;
}

interface PacientesPageProps {
  buscaInicial?: string;
}

export function PacientesPage({ buscaInicial = '' }: PacientesPageProps = {}) {
  const [pacientes, setPacientes] = useState<PacienteResumo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState(buscaInicial);

  useEffect(() => {
    setBusca(buscaInicial);
  }, [buscaInicial]);
  const [toast, setToast] = useState<{ texto: string; tipo: 'ok' | 'erro' } | null>(null);

  const [modalAberto, setModalAberto] = useState(false);
  const [editandoPaciente, setEditandoPaciente] = useState<PacienteResumo | null>(null);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [valorPadraoTexto, setValorPadraoTexto] = useState('');
  const [senha, setSenha] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [credenciaisGeradas, setCredenciaisGeradas] = useState<{
    nome: string;
    email: string;
    senha: string;
  } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [abaStatus, setAbaStatus] = useState<'ativos' | 'arquivados'>('ativos');
  const [confirmandoAcao, setConfirmandoAcao] = useState<{
    id: number;
    tipo: 'arquivar' | 'excluir';
  } | null>(null);
  const [processandoId, setProcessandoId] = useState<number | null>(null);

  const [drawerPaciente, setDrawerPaciente] = useState<PacienteResumo | null>(null);
  const [historico, setHistorico] = useState<AgendamentoCliente[]>([]);
  const [carregandoHistorico, setCarregandoHistorico] = useState(false);
  const [editandoNotaId, setEditandoNotaId] = useState<number | null>(null);
  const [textoNota, setTextoNota] = useState('');
  const [editandoMotivoId, setEditandoMotivoId] = useState<number | null>(null);
  const [textoMotivo, setTextoMotivo] = useState('');
  const [salvandoMotivo, setSalvandoMotivo] = useState(false);
  const [salvandoNota, setSalvandoNota] = useState(false);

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

  async function carregarPacientes(exibirLoading = false) {
    if (exibirLoading) setCarregando(true);
    try {
      const lista = await api<PacienteResumo[]>(
        '/agenda/clientes?incluir_inativos=true'
      );
      setPacientes(lista);
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao carregar.', true);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregarPacientes(true);
  }, []);

  const pacientesAtivos = useMemo(
    () => pacientes.filter((p) => p.ativo !== false),
    [pacientes]
  );

  const pacientesArquivados = useMemo(
    () => pacientes.filter((p) => p.ativo === false),
    [pacientes]
  );

  const pacientesFiltrados = useMemo(() => {
    const base = abaStatus === 'ativos' ? pacientesAtivos : pacientesArquivados;
    const termo = busca.trim().toLowerCase();
    if (!termo) return base;
    return base.filter((p) => {
      const emNome = p.nome?.toLowerCase().includes(termo);
      const emEmail = p.email?.toLowerCase().includes(termo);
      const emTel = p.telefone?.toLowerCase().includes(termo);
      return Boolean(emNome || emEmail || emTel);
    });
  }, [abaStatus, pacientesAtivos, pacientesArquivados, busca]);

  const comConsultaAgendada = useMemo(
    () => pacientesAtivos.filter((p) => Boolean(p.proxima_consulta)).length,
    [pacientesAtivos]
  );

  const comWhatsApp = useMemo(
    () => pacientesAtivos.filter((p) => Boolean(montarLinkWhatsApp(p.telefone, p.nome))).length,
    [pacientesAtivos]
  );

  function handleExportarExcel() {
    if (pacientesFiltrados.length === 0) {
      mostrarFeedback('Nenhum paciente para exportar.', true);
      return;
    }

    const linhas = pacientesFiltrados.map((p) => ({
      Nome: p.nome,
      'E-mail': p.email,
      Telefone: p.telefone || '-',
      'Valor padrão (R$)':
        p.valor_sessao_padrao_centavos !== null &&
        p.valor_sessao_padrao_centavos !== undefined
          ? Number((p.valor_sessao_padrao_centavos / 100).toFixed(2))
          : '-',
      'Próxima consulta': formatarDataHoraBR(p.proxima_consulta) || '-',
      Sessões: p.total_agendamentos || 0,
      Concluídas: p.total_concluidas || 0,
      Faltas: p.total_faltas || 0,
    }));

    exportarParaExcel(linhas, 'Pacientes', 'pacientes-atendly.xlsx');
    mostrarFeedback('Planilha de pacientes exportada!');
  }

  function abrirCadastro() {
    setEditandoPaciente(null);
    setNome('');
    setEmail('');
    setTelefone('');
    setValorPadraoTexto('');
    setSenha('');
    setMostrarSenha(false);
    setModalAberto(true);
  }

  function abrirEdicao(paciente: PacienteResumo) {
    setEditandoPaciente(paciente);
    setNome(paciente.nome || '');
    setEmail(paciente.email || '');
    setTelefone(paciente.telefone || '');
    setValorPadraoTexto(formatarValorInput(paciente.valor_sessao_padrao_centavos));
    setSenha('');
    setMostrarSenha(false);
    setModalAberto(true);
  }

  function fecharModal() {
    if (!salvando) {
      setModalAberto(false);
      setEditandoPaciente(null);
      setMostrarSenha(false);
    }
  }

  async function handleSalvarPaciente(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!nome.trim() || !email.trim()) {
      mostrarFeedback('Preencha nome e e-mail do paciente.', true);
      return;
    }

    const valorPadraoCentavos = parseValorOpcionalParaCentavos(valorPadraoTexto);
    if (valorPadraoCentavos === -1) {
      mostrarFeedback('Informe um valor padrão válido (ex.: 150,00).', true);
      return;
    }

    setSalvando(true);
    try {
      if (editandoPaciente) {
        const res = await api<{ message?: string; paciente: PacienteResumo }>(
          `/agenda/clientes/${editandoPaciente.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              nome: nome.trim(),
              email: email.trim().toLowerCase(),
              telefone: telefone.trim(),
              valor_sessao_padrao_centavos: valorPadraoCentavos,
              ...(senha.trim() ? { senha: senha.trim() } : {}),
            }),
          }
        );
        mostrarFeedback(res.message || 'Dados atualizados.');

        if (drawerPaciente && drawerPaciente.id === editandoPaciente.id) {
          setDrawerPaciente((atual) =>
            atual ? { ...atual, ...res.paciente } : atual
          );
        }
      } else {
        const res = await api<{
          message?: string;
          senha_temporaria?: string | null;
          paciente?: PacienteResumo;
        }>('/agenda/clientes', {
          method: 'POST',
          body: JSON.stringify({
            nome: nome.trim(),
            email: email.trim().toLowerCase(),
            telefone: telefone.trim(),
            valor_sessao_padrao_centavos: valorPadraoCentavos,
            senha: senha.trim(),
          }),
        });
        if (res.senha_temporaria && res.paciente) {
          setCredenciaisGeradas({
            nome: res.paciente.nome,
            email: res.paciente.email,
            senha: res.senha_temporaria,
          });
        } else {
          setCredenciaisGeradas(null);
        }
        mostrarFeedback(res.message || 'Paciente cadastrado.');
      }

      setModalAberto(false);
      setEditandoPaciente(null);
      setSenha('');
      setMostrarSenha(false);
      await carregarPacientes();
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao salvar.', true);
    } finally {
      setSalvando(false);
    }
  }

  async function handleAlterarStatusPaciente(
    paciente: PacienteResumo,
    ativo: boolean
  ) {
    setProcessandoId(paciente.id);
    try {
      const res = await api<{ message?: string }>(
        `/agenda/clientes/${paciente.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ ativo }),
        }
      );

      mostrarFeedback(
        res.message || (ativo ? 'Paciente reativado.' : 'Paciente arquivado.')
      );
      setConfirmandoAcao(null);

      if (!ativo && drawerPaciente && drawerPaciente.id === paciente.id) {
        fecharDrawer();
      }

      await carregarPacientes();
    } catch (err) {
      mostrarFeedback(
        err instanceof Error ? err.message : 'Erro ao atualizar status.',
        true
      );
    } finally {
      setProcessandoId(null);
    }
  }

  async function handleExcluirPaciente(paciente: PacienteResumo) {
    setProcessandoId(paciente.id);
    try {
      const res = await api<{ message?: string }>(
        `/agenda/clientes/${paciente.id}`,
        { method: 'DELETE' }
      );

      mostrarFeedback(res.message || 'Paciente excluído definitivamente.');
      setConfirmandoAcao(null);

      if (drawerPaciente && drawerPaciente.id === paciente.id) {
        fecharDrawer();
      }

      await carregarPacientes();
    } catch (err) {
      mostrarFeedback(
        err instanceof Error ? err.message : 'Erro ao excluir paciente.',
        true
      );
    } finally {
      setProcessandoId(null);
    }
  }

  async function abrirHistorico(paciente: PacienteResumo) {
    setDrawerPaciente(paciente);
    setHistorico([]);
    setCarregandoHistorico(true);
    try {
      const dados = await api<{
        paciente: PacienteResumo;
        agendamentos: AgendamentoCliente[];
      }>(`/agenda/clientes/${paciente.id}/agendamentos`);
      setDrawerPaciente((atual) => ({ ...(atual || paciente), ...dados.paciente }));
      setHistorico(dados.agendamentos || []);
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao carregar.', true);
    } finally {
      setCarregandoHistorico(false);
    }
  }

  function fecharDrawer() {
    setDrawerPaciente(null);
    setHistorico([]);
    setEditandoNotaId(null);
    setTextoNota('');
    setEditandoMotivoId(null);
    setTextoMotivo('');
  }

  function abrirEdicaoNota(item: AgendamentoCliente) {
    setEditandoNotaId(item.id);
    setTextoNota(item.nota_privada || '');
  }

  function abrirEdicaoMotivo(item: AgendamentoCliente) {
    setEditandoMotivoId(item.id);
    setTextoMotivo(item.mensagem_admin || '');
  }

  async function handleSalvarMotivoRecusa(
    e: FormEvent<HTMLFormElement>,
    agendamentoId: number
  ) {
    e.preventDefault();
    if (!textoMotivo.trim()) {
      mostrarFeedback('Informe o motivo da recusa.', true);
      return;
    }

    setSalvandoMotivo(true);
    try {
      const res = await api<{
        message?: string;
        agendamento?: { mensagem_admin: string };
      }>(`/agenda/agendamentos/${agendamentoId}/motivo-recusa`, {
        method: 'PATCH',
        body: JSON.stringify({ mensagem_admin: textoMotivo.trim() }),
      });

      setHistorico((atual) =>
        atual.map((item) =>
          item.id === agendamentoId
            ? {
                ...item,
                mensagem_admin:
                  res.agendamento?.mensagem_admin ?? textoMotivo.trim(),
              }
            : item
        )
      );

      setEditandoMotivoId(null);
      setTextoMotivo('');
      mostrarFeedback(res.message || 'Motivo da recusa atualizado.');
    } catch (err) {
      mostrarFeedback(
        err instanceof Error ? err.message : 'Erro ao atualizar motivo.',
        true
      );
    } finally {
      setSalvandoMotivo(false);
    }
  }

  async function handleSalvarNotaHistorico(
    e: FormEvent<HTMLFormElement>,
    agendamentoId: number
  ) {
    e.preventDefault();
    setSalvandoNota(true);
    try {
      const res = await api<{
        message?: string;
        agendamento?: { nota_privada: string | null; nota_atualizada_em: string | null };
      }>(`/agenda/agendamentos/${agendamentoId}/nota`, {
        method: 'PATCH',
        body: JSON.stringify({ nota_privada: textoNota }),
      });

      setHistorico((atual) =>
        atual.map((item) =>
          item.id === agendamentoId
            ? {
                ...item,
                nota_privada: res.agendamento?.nota_privada ?? null,
                nota_atualizada_em: res.agendamento?.nota_atualizada_em ?? null,
              }
            : item
        )
      );

      setEditandoNotaId(null);
      setTextoNota('');
      mostrarFeedback(res.message || 'Anotação privada salva.');
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao salvar.', true);
    } finally {
      setSalvandoNota(false);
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
            <span>Pacientes ativos</span>
            <strong>{pacientesAtivos.length}</strong>
          </div>
          <div className="metric-pill">
            <span>Com próxima consulta</span>
            <strong>{comConsultaAgendada}</strong>
          </div>
          <div className="metric-pill">
            <span>Com WhatsApp</span>
            <strong>{comWhatsApp}</strong>
          </div>
        </div>

        <div className="cta-group">
          <button
            type="button"
            className="btn-neutro"
            onClick={handleExportarExcel}
            disabled={pacientesFiltrados.length === 0}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <FileDownloadOutlinedIcon sx={{ fontSize: 17 }} />
            Exportar Excel
          </button>
          <button type="button" className="btn-royal" onClick={abrirCadastro}>
            + Novo paciente
          </button>
        </div>
      </section>

      {credenciaisGeradas && (
        <section className="card-white" style={{ borderColor: '#a7f3d0', background: '#ecfdf5' }}>
          <div className="agenda-toolbar" style={{ marginBottom: '8px' }}>
            <div>
              <h3 className="section-title" style={{ color: '#065f46', marginBottom: '4px' }}>
                Acesso gerado para {credenciaisGeradas.nome}
              </h3>
              <p className="section-subtitle" style={{ color: '#047857', margin: 0 }}>
                Copie e envie ao paciente — a senha temporária só é exibida neste momento.
              </p>
            </div>
            <button
              type="button"
              className="toast-close"
              style={{ color: '#065f46' }}
              onClick={() => setCredenciaisGeradas(null)}
              aria-label="Fechar aviso de credenciais"
            >
              ✕
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ fontSize: '0.88rem', color: '#064e3b' }}>
              <strong>E-mail:</strong> {credenciaisGeradas.email} {' • '}
              <strong>Senha temporária:</strong>{' '}
              <code style={{ background: '#ffffff', padding: '2px 8px', borderRadius: '6px', border: '1px solid #a7f3d0', fontWeight: 700 }}>
                {credenciaisGeradas.senha}
              </code>
            </div>
            <button
              type="button"
              className="btn-aprovar"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(credenciaisGeradas.senha);
                  mostrarFeedback('Senha temporária copiada!');
                } catch {
                  mostrarFeedback(`Senha: ${credenciaisGeradas.senha}`);
                }
              }}
            >
              Copiar senha
            </button>
          </div>
        </section>
      )}

      <section className="card-white">
        <div className="pacientes-toolbar">
          <div>
            <h3 className="section-title" style={{ marginBottom: '4px' }}>
              {abaStatus === 'ativos' ? 'Pacientes ativos' : 'Pacientes arquivados'}
            </h3>
            <p className="section-subtitle" style={{ marginTop: 0, marginBottom: 0 }}>
              {abaStatus === 'ativos'
                ? 'Arquivar libera vagas futuras preservando todo o histórico clínico e financeiro.'
                : 'Pacientes arquivados não podem acessar a agenda, mas mantêm histórico preservado.'}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div className="filter-pills">
              <button
                type="button"
                className={`filter-pill ${abaStatus === 'ativos' ? 'ativo' : ''}`}
                onClick={() => {
                  setAbaStatus('ativos');
                  setConfirmandoAcao(null);
                }}
              >
                Ativos ({pacientesAtivos.length})
              </button>
              <button
                type="button"
                className={`filter-pill ${abaStatus === 'arquivados' ? 'ativo' : ''}`}
                onClick={() => {
                  setAbaStatus('arquivados');
                  setConfirmandoAcao(null);
                }}
              >
                Arquivados ({pacientesArquivados.length})
              </button>
            </div>

            <div className="search-input-wrap">
              <input
                type="search"
                className="input-clean search-input"
                placeholder="Buscar por nome, e-mail ou telefone..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>
          </div>
        </div>

        {carregando ? (
          <div className="empty-state">Carregando pacientes...</div>
        ) : pacientesFiltrados.length === 0 ? (
          <div className="empty-state">
            <p>
              {busca.trim()
                ? 'Nenhum paciente encontrado para essa busca.'
                : abaStatus === 'arquivados'
                  ? 'Nenhum paciente arquivado no momento.'
                  : 'Nenhum paciente cadastrado ainda.'}
            </p>
            {!busca.trim() && abaStatus === 'ativos' && (
              <button type="button" className="btn-royal" style={{ marginTop: '12px' }} onClick={abrirCadastro}>
                + Cadastrar primeiro paciente
              </button>
            )}
          </div>
        ) : (
          <div className="pacientes-list">
            {pacientesFiltrados.map((p) => {
              const linkWhats = montarLinkWhatsApp(p.telefone, p.nome);
              return (
                <div key={p.id} className="paciente-row">
                  <div className="paciente-main">
                    <div className="paciente-avatar">{p.nome.charAt(0).toUpperCase()}</div>
                    <div className="paciente-info">
                      <strong>{p.nome}</strong>
                      <div className="paciente-meta">
                        <span>{p.email}</span>
                        <span>•</span>
                        <span>{p.telefone || 'Sem telefone'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="paciente-stats">
                    {p.valor_sessao_padrao_centavos !== null &&
                      p.valor_sessao_padrao_centavos !== undefined && (
                        <span
                          className="tag-servico"
                          title="Valor padrão aplicado automaticamente às sessões deste paciente"
                        >
                          {formatarMoeda(p.valor_sessao_padrao_centavos)}/sessão
                        </span>
                      )}
                    {p.proxima_consulta ? (
                      <span className="badge-pill badge-ocupado">
                        Próxima: {formatarDataHoraBR(p.proxima_consulta)}
                      </span>
                    ) : (
                      <span className="paciente-sem-consulta">Sem consulta futura</span>
                    )}
                    {p.total_concluidas > 0 && (
                      <span className="conf-pill presenca-concluida">
                        {p.total_concluidas} concluída(s)
                      </span>
                    )}
                    {p.total_faltas > 0 && (
                      <span className="conf-pill presenca-falta">{p.total_faltas} falta(s)</span>
                    )}
                    <span className="paciente-count">{p.total_agendamentos || 0} sessão(ões)</span>
                  </div>

                  <div className="slot-actions">
                    {linkWhats && p.ativo !== false && (
                      <a className="btn-whatsapp" href={linkWhats} target="_blank" rel="noreferrer">
                        WhatsApp
                      </a>
                    )}
                    <button type="button" className="btn-neutro" onClick={() => abrirHistorico(p)}>
                      Histórico
                    </button>

                    {p.ativo !== false ? (
                      <>
                        <button type="button" className="btn-neutro" onClick={() => abrirEdicao(p)}>
                          Editar
                        </button>

                        {confirmandoAcao?.id === p.id ? (
                          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                            <button
                              type="button"
                              className={
                                confirmandoAcao.tipo === 'excluir'
                                  ? 'btn-recusar'
                                  : 'btn-desmarcar'
                              }
                              disabled={processandoId === p.id}
                              onClick={() =>
                                confirmandoAcao.tipo === 'excluir'
                                  ? handleExcluirPaciente(p)
                                  : handleAlterarStatusPaciente(p, false)
                              }
                            >
                              {processandoId === p.id
                                ? 'Aguarde...'
                                : confirmandoAcao.tipo === 'excluir'
                                  ? 'Confirmar exclusão?'
                                  : 'Arquivar?'}
                            </button>
                            <button
                              type="button"
                              className="btn-neutro"
                              disabled={processandoId === p.id}
                              onClick={() => setConfirmandoAcao(null)}
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn-desmarcar-outline"
                              onClick={() =>
                                setConfirmandoAcao({ id: p.id, tipo: 'arquivar' })
                              }
                              title="Arquivar paciente preservando histórico financeiro e clínico"
                            >
                              Arquivar
                            </button>
                            {!p.possui_historico_protegido && (
                              <button
                                type="button"
                                className="btn-recusar-outline"
                                onClick={() =>
                                  setConfirmandoAcao({ id: p.id, tipo: 'excluir' })
                                }
                                title="Excluir definitivamente (disponível apenas para cadastros sem histórico)"
                              >
                                Excluir
                              </button>
                            )}
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn-aprovar"
                          disabled={processandoId === p.id}
                          onClick={() => handleAlterarStatusPaciente(p, true)}
                        >
                          {processandoId === p.id ? 'Reativando...' : 'Reativar'}
                        </button>

                        {!p.possui_historico_protegido &&
                          (confirmandoAcao?.id === p.id &&
                          confirmandoAcao.tipo === 'excluir' ? (
                            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                              <button
                                type="button"
                                className="btn-recusar"
                                disabled={processandoId === p.id}
                                onClick={() => handleExcluirPaciente(p)}
                              >
                                Confirmar?
                              </button>
                              <button
                                type="button"
                                className="btn-neutro"
                                disabled={processandoId === p.id}
                                onClick={() => setConfirmandoAcao(null)}
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="btn-recusar-outline"
                              onClick={() =>
                                setConfirmandoAcao({ id: p.id, tipo: 'excluir' })
                              }
                            >
                              Excluir
                            </button>
                          ))}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {modalAberto && (
        <div className="modal-backdrop" onClick={fecharModal}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="section-title">
                  {editandoPaciente ? 'Editar paciente' : 'Novo paciente'}
                </h3>
                <p className="section-subtitle">
                  {editandoPaciente
                    ? 'Atualize os dados de contato do paciente.'
                    : 'Cadastre rapidamente para agendar consultas.'}
                </p>
              </div>
              <button type="button" className="toast-close" onClick={fecharModal} aria-label="Fechar modal">
                ✕
              </button>
            </div>

            <form onSubmit={handleSalvarPaciente} autoComplete="off">
              <label className="label-clean" htmlFor="pac-nome">Nome completo</label>
              <input
                id="pac-nome"
                className="input-clean"
                type="text"
                required
                autoComplete="off"
                placeholder="Ex: Ana Paula Souza"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
              />

              <label className="label-clean" htmlFor="pac-email">E-mail</label>
              <input
                id="pac-email"
                name="paciente_email_cadastro"
                className="input-clean"
                type="email"
                required
                autoComplete="off"
                placeholder="ana@exemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />

              <label className="label-clean" htmlFor="pac-tel">Telefone / WhatsApp (opcional)</label>
              <input
                id="pac-tel"
                name="paciente_telefone_cadastro"
                className="input-clean"
                type="tel"
                autoComplete="off"
                placeholder="(11) 99999-9999"
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
              />

              <label className="label-clean" htmlFor="pac-valor-padrao">
                Valor padrão da sessão (R$) (opcional)
              </label>
              <input
                id="pac-valor-padrao"
                name="paciente_valor_sessao_padrao"
                className="input-clean"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="Ex: 150,00 (usado automaticamente no fechamento mensal)"
                value={valorPadraoTexto}
                onChange={(e) => setValorPadraoTexto(e.target.value)}
              />

              <label className="label-clean" htmlFor="pac-senha">
                {editandoPaciente
                  ? 'Nova senha (opcional — deixe vazio para manter)'
                  : 'Senha inicial (opcional)'}
              </label>
              <div className="password-input-wrap">
                <input
                  id="pac-senha"
                  name="paciente_senha_inicial"
                  className="input-clean password-input"
                  type={mostrarSenha ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder={
                    editandoPaciente
                      ? 'Digite apenas se quiser redefinir a senha'
                      : 'Se vazio, gera uma senha automática exibida na tela'
                  }
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setMostrarSenha((atual) => !atual)}
                  aria-label={mostrarSenha ? 'Ocultar senha' : 'Visualizar senha'}
                  aria-pressed={mostrarSenha}
                  title={mostrarSenha ? 'Ocultar senha' : 'Visualizar senha'}
                >
                  {mostrarSenha ? (
                    <VisibilityOffOutlinedIcon fontSize="small" />
                  ) : (
                    <VisibilityOutlinedIcon fontSize="small" />
                  )}
                </button>
              </div>

              <button className="btn-royal" type="submit" style={{ width: '100%', marginTop: '4px' }} disabled={salvando}>
                {salvando ? 'Salvando...' : editandoPaciente ? 'Salvar alterações' : 'Cadastrar paciente'}
              </button>
            </form>
          </div>
        </div>
      )}

      {drawerPaciente && (
        <div className="drawer-backdrop" onClick={fecharDrawer}>
          <aside className="patient-drawer" onClick={(e) => e.stopPropagation()} aria-label="Ficha do paciente">
            <div className="drawer-header">
              <div className="paciente-main">
                <div className="paciente-avatar large">
                  {drawerPaciente.nome.charAt(0).toUpperCase()}
                </div>
                <div className="paciente-info">
                  <strong>{drawerPaciente.nome}</strong>
                  <div className="paciente-meta"><span>{drawerPaciente.email}</span></div>
                  <div className="paciente-meta">
                    <span>{drawerPaciente.telefone || 'Sem telefone cadastrado'}</span>
                  </div>
                </div>
              </div>
              <button type="button" className="toast-close" onClick={fecharDrawer} aria-label="Fechar ficha">
                ✕
              </button>
            </div>

            <div className="drawer-quick-actions">
              {montarLinkWhatsApp(drawerPaciente.telefone, drawerPaciente.nome) && (
                <a
                  className="btn-whatsapp"
                  href={montarLinkWhatsApp(drawerPaciente.telefone, drawerPaciente.nome) || '#'}
                  target="_blank"
                  rel="noreferrer"
                >
                  Chamar no WhatsApp
                </a>
              )}
              <button type="button" className="btn-neutro" onClick={() => abrirEdicao(drawerPaciente)}>
                Editar dados
              </button>
            </div>

            <div className="drawer-body">
              <div className="drawer-presence-summary">
                <span className="conf-pill presenca-concluida">
                  Concluídas:{' '}
                  {historico.filter((i) => i.status_agendamento === 'aprovado' && i.presenca_status === 'concluida').length}
                </span>
                <span className="conf-pill presenca-falta">
                  Faltas:{' '}
                  {historico.filter((i) => i.status_agendamento === 'aprovado' && i.presenca_status === 'falta').length}
                </span>
              </div>

              <h4 className="drawer-section-title">Histórico de consultas ({historico.length})</h4>

              {carregandoHistorico ? (
                <div className="empty-state">Carregando histórico...</div>
              ) : historico.length === 0 ? (
                <div className="empty-state">Este paciente ainda não possui consultas registradas.</div>
              ) : (
                <div className="drawer-history-list">
                  {historico.map((item) => (
                    <div key={item.id} className="history-item">
                      <div className="history-item-top">
                        <strong className="slot-hora">
                          {formatarDataBR(item.data)} • {formatarHora(item.hora_inicio)} – {formatarHora(item.hora_fim)}
                        </strong>
                        <div className="confirm-badges" style={{ marginTop: 0 }}>
                          <span className={`badge-pill badge-${item.status_agendamento || item.status}`}>
                            {item.status_agendamento || item.status}
                          </span>
                          {item.status_agendamento === 'aprovado' && item.presenca_status === 'concluida' && (
                            <span className="conf-pill presenca-concluida">✓ Concluída</span>
                          )}
                          {item.status_agendamento === 'aprovado' && item.presenca_status === 'falta' && (
                            <span className="conf-pill presenca-falta">✕ Falta</span>
                          )}
                        </div>
                      </div>

                      <div className="history-item-meta">
                        {item.recorrente && <span className="tag-recorrente">Recorrente</span>}
                        {item.servico_nome && (
                          <span className="tag-servico">
                            {item.servico_nome}
                            {(item.servico_valor_centavos || 0) > 0
                              ? ` • ${(Number(item.servico_valor_centavos) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`
                              : ''}
                          </span>
                        )}
                        {(item.status_agendamento || item.status) !== 'recusado' &&
                          item.mensagem_admin && (
                            <span className="history-note">{item.mensagem_admin}</span>
                          )}
                      </div>

                      {(item.status_agendamento || item.status) === 'recusado' &&
                        (editandoMotivoId === item.id ? (
                          <form
                            className="private-note-editor"
                            onSubmit={(e) => handleSalvarMotivoRecusa(e, item.id)}
                          >
                            <label className="label-clean" htmlFor={`pac-motivo-${item.id}`}>
                              Motivo da recusa (visível ao paciente)
                            </label>
                            <textarea
                              id={`pac-motivo-${item.id}`}
                              className="textarea-clean"
                              style={{ marginBottom: '8px' }}
                              rows={2}
                              maxLength={500}
                              placeholder="Escreva o motivo da recusa..."
                              value={textoMotivo}
                              onChange={(e) => setTextoMotivo(e.target.value)}
                            />
                            <div className="drawer-quick-actions">
                              <button
                                type="submit"
                                className="btn-aprovar"
                                disabled={salvandoMotivo}
                              >
                                {salvandoMotivo ? 'Salvando...' : 'Salvar motivo'}
                              </button>
                              <button
                                type="button"
                                className="btn-neutro"
                                disabled={salvandoMotivo}
                                onClick={() => {
                                  setEditandoMotivoId(null);
                                  setTextoMotivo('');
                                }}
                              >
                                Cancelar
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className="history-refusal-note" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            <span>
                              <strong>Motivo da recusa:</strong>{' '}
                              {item.mensagem_admin || 'Sem motivo informado.'}
                            </span>
                            <button
                              type="button"
                              className="private-note-edit-btn"
                              onClick={() => abrirEdicaoMotivo(item)}
                            >
                              Editar motivo
                            </button>
                          </div>
                        ))}

                      {editandoNotaId === item.id ? (
                        <form className="private-note-editor" onSubmit={(e) => handleSalvarNotaHistorico(e, item.id)}>
                          <label className="label-clean" htmlFor={`pac-nota-${item.id}`}>
                            Evolução privada (apenas profissional)
                          </label>
                          <textarea
                            id={`pac-nota-${item.id}`}
                            className="textarea-clean"
                            style={{ marginBottom: '8px' }}
                            rows={3}
                            maxLength={5000}
                            placeholder="Escreva a evolução clínica desta sessão..."
                            value={textoNota}
                            onChange={(e) => setTextoNota(e.target.value)}
                          />
                          <div className="drawer-quick-actions">
                            <button type="submit" className="btn-aprovar" disabled={salvandoNota}>
                              {salvandoNota ? 'Salvando...' : 'Salvar nota'}
                            </button>
                            <button
                              type="button"
                              className="btn-neutro"
                              disabled={salvandoNota}
                              onClick={() => {
                                setEditandoNotaId(null);
                                setTextoNota('');
                              }}
                            >
                              Cancelar
                            </button>
                          </div>
                        </form>
                      ) : item.nota_privada ? (
                        <div className="private-note-box">
                          <div className="private-note-header">
                            <span className="private-badge">Evolução privada</span>
                            {item.nota_atualizada_em && (
                              <span className="private-note-time">
                                {formatarTimestampCurto(item.nota_atualizada_em)}
                              </span>
                            )}
                            <button type="button" className="private-note-edit-btn" onClick={() => abrirEdicaoNota(item)}>
                              Editar
                            </button>
                          </div>
                          <p className="private-note-text">{item.nota_privada}</p>
                        </div>
                      ) : (
                        <div className="private-note-empty-row">
                          <button type="button" className="private-note-add-btn" onClick={() => abrirEdicaoNota(item)}>
                            + Anotar evolução privada
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}