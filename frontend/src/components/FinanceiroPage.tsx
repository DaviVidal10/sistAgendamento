'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import { api } from '@/lib/api';
import { montarMensagemFechamento } from '@/lib/fechamento';
import { exportarParaExcel } from '@/lib/exportarExcel';
import type {
  ConfiguracaoClinica,
  FinanceiroLancamento,
  FinanceiroPacienteGrupo,
  FinanceiroResponse,
  FinanceiroResumo,
  FormaPagamento,
  StatusPagamento,
} from '@/types';

const FORMAS_PAGAMENTO: Array<{ id: FormaPagamento; label: string }> = [
  { id: 'pix', label: 'Pix' },
  { id: 'cartao', label: 'Cartão' },
  { id: 'outro', label: 'Outro' },
];

const FORMA_LABELS: Record<string, string> = Object.fromEntries(
  FORMAS_PAGAMENTO.map((f) => [f.id, f.label])
);

const FILTROS_SESSAO = [
  { id: 'todos', label: 'Todas' },
  { id: 'a_receber', label: 'A receber' },
  { id: 'previsto', label: 'Previstas' },
  { id: 'pago', label: 'Pagas' },
  { id: 'sem_valor', label: 'Sem valor' },
];

const FILTROS_PACIENTE = [
  { id: 'todos', label: 'Todos' },
  { id: 'aberto', label: 'Em aberto' },
  { id: 'previsto', label: 'Previsto' },
  { id: 'quitado', label: 'Quitados' },
];

const STATUS_MES_INFO: Record<string, { label: string; classe: string }> = {
  aberto: { label: 'Em aberto', classe: 'pag-pendente' },
  parcial: { label: 'Parcial', classe: 'pag-pendente' },
  previsto: { label: 'Previsto', classe: 'pag-previsto' },
  quitado: { label: '✓ Quitado', classe: 'pag-pago' },
  sem_valor: { label: 'Sem valor', classe: 'pag-isento' },
};

function obterMesAtual(): string {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
}

function deslocarMes(mesStr: string, delta: number): string {
  const [ano, mes] = mesStr.split('-').map(Number);
  const data = new Date(ano, mes - 1 + delta, 1);
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`;
}

function formatarNomeMes(mesStr: string): string {
  const [ano, mes] = mesStr.split('-').map(Number);
  return new Date(ano, mes - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

function formatarMoeda(centavos?: number | null): string {
  return (Number(centavos || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarValorInput(centavos?: number | null): string {
  return (Number(centavos || 0) / 100).toFixed(2).replace('.', ',');
}

function parseValorParaCentavos(texto: string): number {
  const limpo = String(texto || '').trim().replace(/\s/g, '').replace('R$', '');
  if (!limpo) return 0;
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
  const num = Number(normalizado);
  if (!Number.isFinite(num) || num < 0) return -1;
  return Math.round(num * 100);
}

function formatarDataBR(dataStr?: string): string {
  if (!dataStr) return '';
  const [ano, mes, dia] = dataStr.split('-');
  return `${dia}/${mes}/${ano}`;
}

function formatarHora(hora?: string): string {
  return hora?.slice(0, 5) || '';
}

function formatarDataCurtaIso(iso?: string | null): string {
  if (!iso) return '';
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return '';
  return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function formatarDataCompletaIso(iso?: string | null): string {
  if (!iso) return '';
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return '';
  return data.toLocaleDateString('pt-BR');
}

function formatarDataHoraIso(iso?: string | null): string {
  if (!iso) return '';
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return '';
  return data.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatarListaDatasBR(datas: string[]): string {
  if (!datas || datas.length === 0) return '';
  if (datas.length === 1) return datas[0];
  return `${datas.slice(0, -1).join(', ')} e ${datas[datas.length - 1]}`;
}

function escaparHtml(texto: string): string {
  return String(texto || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function montarWhatsAppComTexto(telefone?: string | null, texto = ''): string | null {
  if (!telefone) return null;
  const digitos = String(telefone).replace(/\D/g, '');
  if (digitos.length < 10) return null;
  const numero = digitos.length === 10 || digitos.length === 11 ? `55${digitos}` : digitos;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

export function FinanceiroPage({ onAbrirConfiguracoes }: { onAbrirConfiguracoes?: () => void }) {
  const mesAtual = obterMesAtual();
  const [mesSelecionado, setMesSelecionado] = useState(mesAtual);
  const [config, setConfig] = useState<ConfiguracaoClinica | null>(null);
  const [resumo, setResumo] = useState<FinanceiroResumo | null>(null);
  const [porPaciente, setPorPaciente] = useState<FinanceiroPacienteGrupo[]>([]);
  const [lancamentos, setLancamentos] = useState<FinanceiroLancamento[]>([]);
  const [modoVisao, setModoVisao] = useState<'mensal' | 'por_sessao'>('mensal');
  const modoInicializadoRef = useRef(false);
  const [filtroSessao, setFiltroSessao] = useState('todos');
  const [filtroPaciente, setFiltroPaciente] = useState('todos');
  const [carregando, setCarregando] = useState(true);
  const [salvandoId, setSalvandoId] = useState<string | number | null>(null);
  const [toast, setToast] = useState<{ texto: string; tipo: 'ok' | 'erro' } | null>(null);

  const [itemEditando, setItemEditando] = useState<FinanceiroLancamento | null>(null);
  const [editValorTexto, setEditValorTexto] = useState('0,00');
  const [editStatus, setEditStatus] = useState<StatusPagamento>('pendente');
  const [editForma, setEditForma] = useState<FormaPagamento>('pix');

  const [pacienteQuitando, setPacienteQuitando] = useState<FinanceiroPacienteGrupo | null>(null);
  const [formaQuitacao, setFormaQuitacao] = useState<FormaPagamento>('pix');
  const [incluirPrevistasQuitacao, setIncluirPrevistasQuitacao] = useState(false);

  const [reciboPaciente, setReciboPaciente] = useState<FinanceiroPacienteGrupo | null>(null);
  const [registroProfissional, setRegistroProfissional] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return localStorage.getItem('atendly_recibo_registro') || '';
    } catch {
      return '';
    }
  });
  const [cpfPacienteRecibo, setCpfPacienteRecibo] = useState('');

  function mostrarFeedback(texto: string, isErro = false) {
    setToast({ texto: texto || (isErro ? 'Ocorreu um erro.' : 'Operação realizada.'), tipo: isErro ? 'erro' : 'ok' });
  }

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  async function carregarFinanceiro(mes = mesSelecionado, exibirLoading = false) {
    if (exibirLoading) setCarregando(true);
    try {
      const dados = await api<FinanceiroResponse>(`/agenda/financeiro?mes=${mes}`);
      setConfig(dados.configuracoes || null);
      setResumo(dados.resumo);
      setPorPaciente(dados.por_paciente || []);
      setLancamentos(dados.lancamentos || []);
      if (!modoInicializadoRef.current && dados.configuracoes?.modelo_cobranca) {
        setModoVisao(dados.configuracoes.modelo_cobranca);
        modoInicializadoRef.current = true;
      }
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao carregar.', true);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregarFinanceiro(mesSelecionado, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mesSelecionado]);

  useEffect(() => {
    if (!itemEditando && !pacienteQuitando) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !salvandoId) {
        setItemEditando(null);
        setPacienteQuitando(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [itemEditando, pacienteQuitando, salvandoId]);

  const lancamentosFiltrados = useMemo(
    () => (filtroSessao === 'todos' ? lancamentos : lancamentos.filter((l) => l.situacao_financeira === filtroSessao)),
    [lancamentos, filtroSessao]
  );

  const pacientesFiltrados = useMemo(() => {
    if (filtroPaciente === 'todos') return porPaciente;
    if (filtroPaciente === 'aberto') {
      return porPaciente.filter((p) => p.status_mes === 'aberto' || p.status_mes === 'parcial');
    }
    return porPaciente.filter((p) => p.status_mes === filtroPaciente);
  }, [porPaciente, filtroPaciente]);

  const formasComValor = useMemo(() => {
    if (!resumo?.por_forma) return [];
    return FORMAS_PAGAMENTO.filter((f) => Number(resumo.por_forma[f.id] || 0) > 0).map((f) => ({
      ...f,
      valor: resumo.por_forma[f.id],
    }));
  }, [resumo]);

  function handleExportarExcel() {
    if (lancamentos.length === 0) {
      mostrarFeedback('Nenhum lançamento neste mês para exportar.', true);
      return;
    }
    const dados = lancamentos.map((l) => ({
      Data: formatarDataBR(l.data),
      Horário: formatarHora(l.hora_inicio),
      Paciente: l.cliente_nome,
      Serviço: l.servico_nome || 'Atendimento padrão',
      Comparecimento: l.presenca_status,
      Situação: l.situacao_financeira,
      Pagamento: l.pagamento_status,
      Forma: l.forma_pagamento ? FORMA_LABELS[l.forma_pagamento] || l.forma_pagamento : '-',
      'Pago em': formatarDataCompletaIso(l.pago_em) || '-',
      'Valor (R$)': Number((Number(l.valor_cobrado_centavos || 0) / 100).toFixed(2)),
    }));
    exportarParaExcel(dados, `Financeiro ${mesSelecionado}`, `financeiro-${mesSelecionado}.xlsx`);
    mostrarFeedback('Relatório financeiro exportado em Excel!');
  }

  function montarTextoFechamentoPaciente(grupo: FinanceiroPacienteGrupo): string {
    const temAberto = grupo.total_a_receber_centavos > 0;
    const sessoesAlvo = temAberto
      ? grupo.sessoes.filter((s) => s.situacao_financeira === 'a_receber')
      : grupo.sessoes.filter((s) => ['a_receber', 'previsto', 'pago'].includes(s.situacao_financeira));
    const datas = sessoesAlvo.length > 0 ? sessoesAlvo.map((s) => s.data_curta) : grupo.datas_todas;
    const totalCentavos = temAberto ? grupo.total_a_receber_centavos : grupo.total_previsto_centavos;
    return montarMensagemFechamento(config?.mensagem_fechamento, {
      paciente: grupo.cliente_nome,
      mes: formatarNomeMes(mesSelecionado),
      qtd: datas.length,
      datas: formatarListaDatasBR(datas),
      total: formatarMoeda(totalCentavos),
      chavePix: config?.chave_pix || '',
    });
  }

  async function registrarCobrancaEnviada(grupo: FinanceiroPacienteGrupo) {
    if (grupo.agendamentos_pendentes_mes_ids.length === 0) return;
    try {
      const res = await api<{ cobranca_enviada_em?: string | null }>(
        `/agenda/financeiro/paciente/${grupo.cliente_id}/cobranca-enviada`,
        {
          method: 'PATCH',
          body: JSON.stringify({ mes: mesSelecionado }),
        }
      );
      if (res.cobranca_enviada_em) {
        setPorPaciente((anterior) =>
          anterior.map((p) =>
            p.cliente_id === grupo.cliente_id
              ? { ...p, cobranca_enviada_em: res.cobranca_enviada_em }
              : p
          )
        );
      }
    } catch {
      // Registro silencioso: não bloqueia o envio no WhatsApp nem a cópia do texto.
    }
  }

  async function handleCopiarResumoPaciente(grupo: FinanceiroPacienteGrupo, texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      mostrarFeedback('Resumo mensal copiado!');
    } catch {
      mostrarFeedback(texto);
    }
    void registrarCobrancaEnviada(grupo);
  }

  function abrirModalEditar(item: FinanceiroLancamento) {
    setItemEditando(item);
    setEditValorTexto(formatarValorInput(item.valor_cobrado_centavos));
    setEditStatus(item.pagamento_status || 'pendente');
    const formaValida = FORMAS_PAGAMENTO.some((f) => f.id === item.forma_pagamento);
    setEditForma(formaValida && item.forma_pagamento ? item.forma_pagamento : 'pix');
  }

  function abrirModalQuitarMes(grupo: FinanceiroPacienteGrupo) {
    setPacienteQuitando(grupo);
    setFormaQuitacao('pix');
    setIncluirPrevistasQuitacao(grupo.total_a_receber_centavos === 0);
  }

  function abrirModalRecibo(grupo: FinanceiroPacienteGrupo) {
    setReciboPaciente(grupo);
    setCpfPacienteRecibo('');
  }

  function handleImprimirRecibo() {
    if (!reciboPaciente) return;
    const sessoesPagas = reciboPaciente.sessoes.filter(
      (s) => s.situacao_financeira === 'pago'
    );
    if (sessoesPagas.length === 0) {
      mostrarFeedback('Não há sessões pagas neste mês para emitir recibo.', true);
      return;
    }

    try {
      localStorage.setItem('atendly_recibo_registro', registroProfissional.trim());
    } catch {
      // ignora restrição de storage
    }

    const janela = window.open('', '_blank', 'width=820,height=900');
    if (!janela) {
      mostrarFeedback(
        'Não foi possível abrir a janela de impressão. Libere pop-ups para este site.',
        true
      );
      return;
    }

    const nomeProfissional = escaparHtml(config?.nome_clinica || 'Atendly');
    const regLimpo = registroProfissional.trim();
    const cpfPacLimpo = cpfPacienteRecibo.trim();
    const nomePaciente = escaparHtml(reciboPaciente.cliente_nome);
    const mesFormatado = escaparHtml(formatarNomeMes(mesSelecionado));
    const totalFormatado = escaparHtml(
      formatarMoeda(reciboPaciente.total_recebido_centavos)
    );
    const hojeBR = escaparHtml(new Date().toLocaleDateString('pt-BR'));

    const linhasHtml = sessoesPagas
      .map((s) => {
        const forma = s.forma_pagamento
          ? FORMA_LABELS[s.forma_pagamento] || s.forma_pagamento
          : '-';
        const pagoEm = s.pago_em ? formatarDataCompletaIso(s.pago_em) : '-';
        return `<tr>
          <td>${escaparHtml(formatarDataBR(s.data))} às ${escaparHtml(formatarHora(s.hora_inicio))}</td>
          <td>${escaparHtml(s.servico_nome || 'Atendimento')}</td>
          <td>${escaparHtml(forma)}</td>
          <td>${escaparHtml(pagoEm)}</td>
          <td style="text-align:right;font-weight:600;">${escaparHtml(formatarMoeda(s.valor_cobrado_centavos))}</td>
        </tr>`;
      })
      .join('');

    janela.document.write(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Recibo - ${nomePaciente} (${mesFormatado})</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 36px; background: #fff; }
    .box { max-width: 720px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 14px; padding: 32px; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #f1f5f9; padding-bottom: 18px; margin-bottom: 22px; }
    .brand { font-size: 20px; font-weight: 800; color: #0f172a; margin: 0 0 4px; }
    .sub { font-size: 13px; color: #475569; margin: 0; }
    .tag { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #1d4ed8; background: #eff6ff; padding: 6px 12px; border-radius: 999px; }
    .texto { font-size: 15px; line-height: 1.65; color: #1e293b; margin: 0 0 22px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 22px; font-size: 13.5px; }
    th { text-align: left; padding: 10px 8px; border-bottom: 2px solid #e2e8f0; color: #475569; font-weight: 700; font-size: 12px; text-transform: uppercase; }
    td { padding: 10px 8px; border-bottom: 1px solid #f1f5f9; }
    .total-row { display: flex; justify-content: space-between; align-items: center; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 18px; margin-bottom: 36px; }
    .total-label { font-size: 14px; font-weight: 600; color: #475569; }
    .total-val { font-size: 20px; font-weight: 800; color: #065f46; }
    .assinatura { margin-top: 44px; text-align: center; }
    .linha { width: 280px; border-top: 1px solid #94a3b8; margin: 0 auto 8px; }
    .rodape { margin-top: 28px; text-align: center; font-size: 11.5px; color: #94a3b8; }
    @media print {
      body { padding: 0; }
      .box { border: none; padding: 0; }
    }
  </style>
</head>
<body>
  <div class="box">
    <div class="top">
      <div>
        <h1 class="brand">${nomeProfissional}</h1>
        ${regLimpo ? `<p class="sub">${escaparHtml(regLimpo)}</p>` : ''}
        <p class="sub">Emitido em ${hojeBR}</p>
      </div>
      <span class="tag">Recibo de Pagamento</span>
    </div>
    <p class="texto">
      Recebi de <strong>${nomePaciente}</strong>${cpfPacLimpo ? ` (CPF: ${escaparHtml(cpfPacLimpo)})` : ''} a importância de <strong>${totalFormatado}</strong>, referente a <strong>${sessoesPagas.length} atendimento(s)</strong> realizado(s) em <strong>${mesFormatado}</strong>, discriminados abaixo:
    </p>
    <table>
      <thead>
        <tr>
          <th>Data / Horário</th>
          <th>Atendimento</th>
          <th>Forma</th>
          <th>Pago em</th>
          <th style="text-align:right;">Valor</th>
        </tr>
      </thead>
      <tbody>
        ${linhasHtml}
      </tbody>
    </table>
    <div class="total-row">
      <span class="total-label">Total recebido no mês</span>
      <span class="total-val">${totalFormatado}</span>
    </div>
    <div class="assinatura">
      <div class="linha"></div>
      <strong>${nomeProfissional}</strong>
      ${regLimpo ? `<p class="sub" style="margin-top:2px;">${escaparHtml(regLimpo)}</p>` : ''}
    </div>
    <p class="rodape">Documento gerado via Atendly • Referência: ${mesFormatado}</p>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
    janela.document.close();
  }

  async function handleAlternarPagoRapido(item: FinanceiroLancamento) {
    const proximoStatus = item.pagamento_status === 'pago' ? 'pendente' : 'pago';
    setSalvandoId(item.agendamento_id);
    try {
      const res = await api<{ message?: string }>(`/agenda/agendamentos/${item.agendamento_id}/pagamento`, {
        method: 'PATCH',
        body: JSON.stringify({ pagamento_status: proximoStatus, forma_pagamento: proximoStatus === 'pago' ? 'pix' : null }),
      });
      mostrarFeedback(res.message || 'Pagamento atualizado.');
      await carregarFinanceiro(mesSelecionado, false);
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao atualizar.', true);
    } finally {
      setSalvandoId(null);
    }
  }

  async function handleSalvarEdicaoModal(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!itemEditando) return;
    const centavos = parseValorParaCentavos(editValorTexto);
    if (centavos < 0) {
      mostrarFeedback('Informe um valor válido (ex.: 85,00).', true);
      return;
    }
    setSalvandoId(itemEditando.agendamento_id);
    try {
      const res = await api<{ message?: string }>(`/agenda/agendamentos/${itemEditando.agendamento_id}/pagamento`, {
        method: 'PATCH',
        body: JSON.stringify({
          pagamento_status: editStatus,
          forma_pagamento: editStatus === 'pago' ? editForma : null,
          valor_cobrado_centavos: centavos,
        }),
      });
      mostrarFeedback(res.message || 'Pagamento atualizado.');
      setItemEditando(null);
      await carregarFinanceiro(mesSelecionado, false);
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao salvar.', true);
    } finally {
      setSalvandoId(null);
    }
  }

  async function handleConfirmarQuitacaoMes(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!pacienteQuitando) return;
    setSalvandoId(`pac-${pacienteQuitando.cliente_id}`);
    try {
      const res = await api<{ message?: string }>(`/agenda/financeiro/paciente/${pacienteQuitando.cliente_id}/pagar-mes`, {
        method: 'PATCH',
        body: JSON.stringify({ mes: mesSelecionado, forma_pagamento: formaQuitacao, incluir_previstas: incluirPrevistasQuitacao }),
      });
      mostrarFeedback(res.message || 'Fechamento mensal quitado.');
      setPacienteQuitando(null);
      await carregarFinanceiro(mesSelecionado, false);
    } catch (err) {
      mostrarFeedback(err instanceof Error ? err.message : 'Erro ao quitar.', true);
    } finally {
      setSalvandoId(null);
    }
  }
  return (
    <div>
      {toast && (
        <div className={`toast-flutuante ${toast.tipo === 'erro' ? 'toast-erro' : 'toast-ok'}`}>
          <span>{toast.texto}</span>
          <button type="button" onClick={() => setToast(null)} className="toast-close" aria-label="Fechar notificação">✕</button>
        </div>
      )}

      <section className="top-action-bar">
        <div className="finance-month-bar">
          <button type="button" className="btn-neutro" onClick={() => setMesSelecionado((m) => deslocarMes(m, -1))} aria-label="Mês anterior">‹ Anterior</button>
          <strong className="finance-month-title">{formatarNomeMes(mesSelecionado)}</strong>
          <button type="button" className="btn-neutro" onClick={() => setMesSelecionado((m) => deslocarMes(m, 1))} aria-label="Próximo mês">Próximo ›</button>
          {mesSelecionado !== mesAtual && (
            <button type="button" className="btn-outline-royal" style={{ padding: '7px 12px', fontSize: '0.8rem' }} onClick={() => setMesSelecionado(mesAtual)}>Mês atual</button>
          )}
        </div>

        <div className="cta-group">
          <div className="view-switch" role="tablist" aria-label="Modo de visualização financeira">
            <button type="button" role="tab" aria-selected={modoVisao === 'mensal'} className={`view-switch-btn ${modoVisao === 'mensal' ? 'ativo' : ''}`} onClick={() => setModoVisao('mensal')}>Fechamento mensal</button>
            <button type="button" role="tab" aria-selected={modoVisao === 'por_sessao'} className={`view-switch-btn ${modoVisao === 'por_sessao' ? 'ativo' : ''}`} onClick={() => setModoVisao('por_sessao')}>Por sessão</button>
          </div>
          <button type="button" className="btn-neutro" disabled={lancamentos.length === 0} onClick={handleExportarExcel} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <FileDownloadOutlinedIcon sx={{ fontSize: 17 }} />
            Excel
          </button>
          <button type="button" className="btn-neutro" disabled={carregando} onClick={() => carregarFinanceiro(mesSelecionado, true)}>↻ Atualizar</button>
        </div>
      </section>

      {config && (
        <section className="finance-rule-strip">
          <span>
            <strong>Regra ativa:</strong> A receber {config.momento_cobranca === 'pos_sessao' ? 'após sessão concluída' : 'logo ao agendar'}
            {' • '}{config.cobrar_falta ? 'Faltas cobradas' : 'Faltas não cobradas'}
            {(resumo?.qtd_sem_valor || 0) > 0 && ` • ${resumo?.qtd_sem_valor} sessão(ões) sem valor definido`}
          </span>
          {onAbrirConfiguracoes && (
            <button type="button" className="private-note-add-btn" onClick={onAbrirConfiguracoes}>Ajustar regras ›</button>
          )}
        </section>
      )}

      <section className="finance-kpi-grid">
        <div className="finance-kpi-card recebido">
          <span className="finance-kpi-label">Recebido no mês</span>
          <strong className="finance-kpi-value">{formatarMoeda(resumo?.recebido_centavos)}</strong>
          <span className="finance-kpi-sub">{resumo?.qtd_pagas || 0} sessão(ões) paga(s)</span>
        </div>
        <div className="finance-kpi-card pendente">
          <span className="finance-kpi-label">A receber</span>
          <strong className="finance-kpi-value">{formatarMoeda(resumo?.pendente_centavos)}</strong>
          <span className="finance-kpi-sub">{resumo?.qtd_pendentes || 0} em aberto</span>
        </div>
        <div className="finance-kpi-card previsto">
          <span className="finance-kpi-label">Previsto no mês</span>
          <strong className="finance-kpi-value">{formatarMoeda(resumo?.previsto_centavos)}</strong>
          <span className="finance-kpi-sub">
            {(resumo?.qtd_previstas || 0) > 0 ? `${resumo?.qtd_previstas} futura(s) • ${resumo?.total_sessoes || 0} no mês` : `${resumo?.total_sessoes || 0} sessão(ões) no mês`}
          </span>
        </div>
        <div className="finance-kpi-card">
          <span className="finance-kpi-label">Ticket médio</span>
          <strong className="finance-kpi-value">{formatarMoeda(resumo?.ticket_medio_centavos)}</strong>
          <span className="finance-kpi-sub">{(resumo?.qtd_isentas || 0) > 0 ? `${resumo?.qtd_isentas} isenta(s)` : 'Média por sessão cobrada'}</span>
        </div>
      </section>

      {formasComValor.length > 0 && (
        <section className="finance-methods-bar">
          <span className="label-clean" style={{ marginRight: '4px' }}>Recebido por forma:</span>
          {formasComValor.map((f) => (
            <span key={f.id} className="finance-method-chip">{f.label}: <strong className="slot-hora">{formatarMoeda(f.valor)}</strong></span>
          ))}
        </section>
      )}

      {modoVisao === 'mensal' ? (
        <section className="card-white view-enter" key="visao-mensal">
          <div className="agenda-toolbar">
            <div>
              <h3 className="section-title">Fechamento mensal por paciente</h3>
              <p className="section-subtitle">Consolida todas as sessões do paciente no mês para envio rápido no WhatsApp e quitação em 1 clique.</p>
            </div>
            <div className="filter-pills">
              {FILTROS_PACIENTE.map((item) => (
                <button type="button" key={item.id} className={`filter-pill ${filtroPaciente === item.id ? 'ativo' : ''}`} onClick={() => setFiltroPaciente(item.id)}>{item.label}</button>
              ))}
            </div>
          </div>

          {carregando ? (
            <div className="empty-state">Carregando fechamento mensal...</div>
          ) : pacientesFiltrados.length === 0 ? (
            <div className="empty-state">Nenhum paciente com sessões neste mês para o filtro selecionado.</div>
          ) : (
            <div className="pacientes-list">
              {pacientesFiltrados.map((grupo) => {
                const statusInfo = STATUS_MES_INFO[grupo.status_mes] || STATUS_MES_INFO.sem_valor;
                const textoFechamento = montarTextoFechamentoPaciente(grupo);
                const linkWhats = montarWhatsAppComTexto(grupo.cliente_telefone, textoFechamento);
                const podeQuitar = grupo.agendamentos_pendentes_mes_ids.length > 0;
                return (
                  <article key={grupo.cliente_id} className="finance-patient-card">
                    <div className="finance-patient-top">
                      <div className="finance-patient-info">
                        <div className="finance-row-top">
                          <strong className="slot-paciente">{grupo.cliente_nome}</strong>
                          <span
                            className={`pag-pill ${statusInfo.classe}`}
                            title={
                              grupo.status_mes === 'quitado' && grupo.ultima_confirmacao_pagamento_em
                                ? `Pagamento confirmado em ${formatarDataHoraIso(grupo.ultima_confirmacao_pagamento_em)}`
                                : undefined
                            }
                          >
                            {statusInfo.label}
                            {grupo.status_mes === 'quitado' && grupo.ultima_confirmacao_pagamento_em
                              ? ` • ${formatarDataCurtaIso(grupo.ultima_confirmacao_pagamento_em)}`
                              : ''}
                          </span>
                          {grupo.status_mes !== 'quitado' && grupo.cobranca_enviada_em && (
                            <span
                              className="pag-pill pag-cobranca"
                              title={`Cobrança enviada em ${formatarDataHoraIso(grupo.cobranca_enviada_em)}`}
                            >
                              Cobrança enviada • {formatarDataCurtaIso(grupo.cobranca_enviada_em)}
                            </span>
                          )}
                          <span className="private-note-time">
                            {grupo.qtd_sessoes_mes} sessão(ões) no mês
                            {grupo.qtd_concluidas > 0 ? ` • ${grupo.qtd_concluidas} concluída(s)` : ''}
                          </span>
                        </div>
                        <div className="finance-dates-row">
                          {grupo.sessoes.map((s) => (
                            <span key={s.agendamento_id} className={`finance-date-chip sit-${s.situacao_financeira}`} title={`${s.data_curta} às ${formatarHora(s.hora_inicio)} — ${formatarMoeda(s.valor_cobrado_centavos)}`}>
                              {s.data_curta}{s.situacao_financeira === 'pago' ? ' ✓' : ''}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="finance-patient-right">
                        <div className="finance-patient-totals">
                          {grupo.total_a_receber_centavos > 0 ? (
                            <>
                              <span className="private-note-time">A receber</span>
                              <strong className="finance-row-amount slot-hora">{formatarMoeda(grupo.total_a_receber_centavos)}</strong>
                            </>
                          ) : grupo.total_previsto_centavos > 0 ? (
                            <>
                              <span className="private-note-time">{grupo.status_mes === 'quitado' ? 'Recebido' : 'Previsto'}</span>
                              <strong className="finance-row-amount slot-hora">{formatarMoeda(grupo.total_previsto_centavos)}</strong>
                            </>
                          ) : (
                            <strong className="finance-row-amount slot-hora">Sem valor</strong>
                          )}
                        </div>
                        <div className="finance-row-actions">
                          {grupo.total_previsto_centavos > 0 && (linkWhats ? (
                            <>
                              <a
                                className="btn-whatsapp"
                                href={linkWhats}
                                target="_blank"
                                rel="noreferrer"
                                title="Abrir WhatsApp com o resumo mensal pronto"
                                onClick={() => { void registrarCobrancaEnviada(grupo); }}
                              >
                                Enviar fechamento
                              </a>
                              <button
                                type="button"
                                className="btn-neutro"
                                onClick={() => handleCopiarResumoPaciente(grupo, textoFechamento)}
                                title="Copiar texto do resumo mensal"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                              >
                                <ContentCopyOutlinedIcon sx={{ fontSize: 15 }} />
                                Copiar
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="btn-neutro"
                              onClick={() => handleCopiarResumoPaciente(grupo, textoFechamento)}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                            >
                              <ContentCopyOutlinedIcon sx={{ fontSize: 15 }} />
                              Copiar resumo
                            </button>
                          ))}
                          {grupo.total_recebido_centavos > 0 && (
                            <button
                              type="button"
                              className="btn-neutro"
                              onClick={() => abrirModalRecibo(grupo)}
                              title="Gerar recibo mensal para imprimir ou salvar em PDF"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                            >
                              <PrintOutlinedIcon sx={{ fontSize: 15 }} />
                              Recibo
                            </button>
                          )}
                          {podeQuitar && (
                            <button type="button" className="btn-aprovar" disabled={salvandoId === `pac-${grupo.cliente_id}`} onClick={() => abrirModalQuitarMes(grupo)}>✓ Quitar mês</button>
                          )}
                          {grupo.status_mes === 'sem_valor' && (
                            <button type="button" className="btn-neutro" onClick={() => setModoVisao('por_sessao')}>Definir valores</button>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section className="card-white view-enter" key="visao-sessao">
          <div className="agenda-toolbar">
            <div>
              <h3 className="section-title">Sessões do mês</h3>
              <p className="section-subtitle">Detalhe individual por atendimento — ideal para cobrança avulsa ou ajuste pontual de valor.</p>
            </div>
            <div className="filter-pills">
              {FILTROS_SESSAO.map((item) => (
                <button type="button" key={item.id} className={`filter-pill ${filtroSessao === item.id ? 'ativo' : ''}`} onClick={() => setFiltroSessao(item.id)}>{item.label}</button>
              ))}
            </div>
          </div>

          {carregando ? (
            <div className="empty-state">Carregando sessões do mês...</div>
          ) : lancamentosFiltrados.length === 0 ? (
            <div className="empty-state">Nenhuma sessão encontrada para este mês e filtro.</div>
          ) : (
            <div className="pacientes-list">
              {lancamentosFiltrados.map((item) => {
                const pago = item.situacao_financeira === 'pago';
                const isento = item.situacao_financeira === 'isento';
                const semValor = item.situacao_financeira === 'sem_valor';
                const prevista = item.situacao_financeira === 'previsto';
                const faltaNaoCobrada = item.situacao_financeira === 'falta_nao_cobrada';
                const dataPagoCurta = pago ? formatarDataCurtaIso(item.pago_em) : '';
                const pillLabel = pago
                  ? `✓ Pago${item.forma_pagamento ? ` • ${FORMA_LABELS[item.forma_pagamento] || item.forma_pagamento}` : ''}${dataPagoCurta ? ` • ${dataPagoCurta}` : ''}`
                  : isento ? 'Isento' : semValor ? 'Sem valor' : faltaNaoCobrada ? 'Falta (não cobrada)' : prevista ? 'Prevista' : 'A receber';
                const pillClass = pago ? 'pag-pago' : isento || semValor || faltaNaoCobrada ? 'pag-isento' : prevista ? 'pag-previsto' : 'pag-pendente';
                return (
                  <div key={item.agendamento_id} className="finance-row">
                    <div className="finance-row-main">
                      <div className="finance-row-top">
                        <span className="slot-hora">{formatarDataBR(item.data)} • {formatarHora(item.hora_inicio)}</span>
                        <strong className="slot-paciente">{item.cliente_nome}</strong>
                        {item.servico_nome && <span className="tag-servico">{item.servico_nome}</span>}
                        {item.presenca_status === 'concluida' && <span className="conf-pill presenca-concluida">✓ Concluída</span>}
                        {item.presenca_status === 'falta' && <span className="conf-pill presenca-falta">✕ Falta</span>}
                      </div>
                    </div>
                    <div className="finance-row-right">
                      <strong className="finance-row-amount slot-hora">{isento ? 'Isento' : semValor ? 'R$ 0,00' : formatarMoeda(item.valor_cobrado_centavos)}</strong>
                      <span
                        className={`pag-pill ${pillClass}`}
                        title={pago && item.pago_em ? `Confirmado em ${formatarDataHoraIso(item.pago_em)}` : undefined}
                      >
                        {pillLabel}
                      </span>
                      <div className="finance-row-actions">
                        {!isento && !semValor && (
                          <button type="button" className={pago ? 'btn-neutro' : 'btn-aprovar'} disabled={salvandoId === item.agendamento_id} onClick={() => handleAlternarPagoRapido(item)}>
                            {pago ? 'Reabrir' : '✓ Pago'}
                          </button>
                        )}
                        <button type="button" className="btn-neutro" disabled={salvandoId === item.agendamento_id} onClick={() => abrirModalEditar(item)}>Editar</button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {reciboPaciente && (
        <div className="modal-backdrop" onClick={() => setReciboPaciente(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="section-title">Recibo mensal</h3>
                <p className="section-subtitle">
                  {reciboPaciente.cliente_nome} • {formatarNomeMes(mesSelecionado)}
                </p>
              </div>
              <button
                type="button"
                className="toast-close"
                onClick={() => setReciboPaciente(null)}
                aria-label="Fechar modal"
              >
                ✕
              </button>
            </div>

            <div className="preview-box" style={{ marginBottom: '14px' }}>
              Serão listadas{' '}
              <strong>
                {reciboPaciente.sessoes.filter((s) => s.situacao_financeira === 'pago').length}{' '}
                sessão(ões) quitada(s)
              </strong>
              , totalizando{' '}
              <strong>{formatarMoeda(reciboPaciente.total_recebido_centavos)}</strong>.
            </div>

            <label className="label-clean" htmlFor="recibo-registro-prof">
              Registro profissional / CPF ou CNPJ (opcional — fica salvo neste navegador)
            </label>
            <input
              id="recibo-registro-prof"
              className="input-clean"
              type="text"
              placeholder="Ex: CRP 02/12345 • CPF 000.000.000-00"
              value={registroProfissional}
              onChange={(e) => setRegistroProfissional(e.target.value)}
            />

            <label className="label-clean" htmlFor="recibo-cpf-pac">
              CPF do paciente (opcional)
            </label>
            <input
              id="recibo-cpf-pac"
              className="input-clean"
              type="text"
              placeholder="Ex: 000.000.000-00"
              value={cpfPacienteRecibo}
              onChange={(e) => setCpfPacienteRecibo(e.target.value)}
            />

            <div className="modal-actions-row">
              <button
                type="button"
                className="btn-neutro"
                onClick={() => setReciboPaciente(null)}
              >
                Fechar
              </button>
              <button
                type="button"
                className="btn-royal"
                style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                onClick={handleImprimirRecibo}
              >
                <PrintOutlinedIcon sx={{ fontSize: 17 }} />
                Imprimir / Salvar PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {pacienteQuitando && (
        <div className="modal-backdrop" onClick={() => { if (!salvandoId) setPacienteQuitando(null); }}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="section-title">Quitar fechamento do mês</h3>
                <p className="section-subtitle">{pacienteQuitando.cliente_nome} • {formatarNomeMes(mesSelecionado)}</p>
              </div>
              <button type="button" className="toast-close" onClick={() => { if (!salvandoId) setPacienteQuitando(null); }} aria-label="Fechar modal">✕</button>
            </div>
            <form onSubmit={handleConfirmarQuitacaoMes}>
              <div className="preview-box">
                {incluirPrevistasQuitacao ? (
                  <>Serão quitadas <strong>{pacienteQuitando.agendamentos_pendentes_mes_ids.length} sessão(ões)</strong> do mês (incluindo previstas), totalizando <strong>{formatarMoeda(pacienteQuitando.total_previsto_centavos - pacienteQuitando.total_recebido_centavos)}</strong>.</>
                ) : (
                  <>Serão quitadas <strong>{pacienteQuitando.agendamentos_a_receber_ids.length} sessão(ões)</strong> em aberto, totalizando <strong>{formatarMoeda(pacienteQuitando.total_a_receber_centavos)}</strong>.</>
                )}
              </div>
              {pacienteQuitando.qtd_previstas > 0 && pacienteQuitando.qtd_a_receber > 0 && (
                <label className="config-checkbox-row" htmlFor="quitar-incluir-previstas">
                  <input id="quitar-incluir-previstas" type="checkbox" checked={incluirPrevistasQuitacao} onChange={(e) => setIncluirPrevistasQuitacao(e.target.checked)} />
                  <span>Incluir também {pacienteQuitando.qtd_previstas} sessão(ões) futura(s) deste mês (pagamento adiantado)</span>
                </label>
              )}
              <label className="label-clean">Forma de pagamento</label>
              <div className="preset-chips" style={{ flexWrap: 'wrap', marginBottom: '16px' }}>
                {FORMAS_PAGAMENTO.map((f) => (
                  <button type="button" key={f.id} className={`preset-chip ${formaQuitacao === f.id ? 'ativo' : ''}`} onClick={() => setFormaQuitacao(f.id)}>{f.label}</button>
                ))}
              </div>
              <button type="submit" className="btn-royal" style={{ width: '100%' }} disabled={Boolean(salvandoId)}>{salvandoId ? 'Quitando...' : 'Confirmar quitação do mês'}</button>
            </form>
          </div>
        </div>
      )}

      {itemEditando && (
        <div className="modal-backdrop" onClick={() => { if (!salvandoId) setItemEditando(null); }}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="section-title">Editar pagamento</h3>
                <p className="section-subtitle">{itemEditando.cliente_nome} • {formatarDataBR(itemEditando.data)} às {formatarHora(itemEditando.hora_inicio)}</p>
              </div>
              <button type="button" className="toast-close" onClick={() => { if (!salvandoId) setItemEditando(null); }} aria-label="Fechar modal">✕</button>
            </div>
            <form onSubmit={handleSalvarEdicaoModal}>
              <label className="label-clean" htmlFor="fin-valor">Valor da sessão (R$)</label>
              <input id="fin-valor" name="valorSessao" className="input-clean" type="text" inputMode="decimal" placeholder="Ex: 85,00" value={editValorTexto} onChange={(e) => setEditValorTexto(e.target.value)} />
              <label className="label-clean">Status do pagamento</label>
              <div className="preset-chips" style={{ marginBottom: '14px' }}>
                {([{ id: 'pendente', label: 'Pendente' }, { id: 'pago', label: 'Pago' }, { id: 'isento', label: 'Isento' }] as const).map((opt) => (
                  <button type="button" key={opt.id} className={`preset-chip ${editStatus === opt.id ? 'ativo' : ''}`} onClick={() => setEditStatus(opt.id)}>{opt.label}</button>
                ))}
              </div>
              {editStatus === 'pago' && (
                <>
                  <label className="label-clean">Forma de pagamento</label>
                  <div className="preset-chips" style={{ flexWrap: 'wrap', marginBottom: '14px' }}>
                    {FORMAS_PAGAMENTO.map((f) => (
                      <button type="button" key={f.id} className={`preset-chip ${editForma === f.id ? 'ativo' : ''}`} onClick={() => setEditForma(f.id)}>{f.label}</button>
                    ))}
                  </div>
                </>
              )}
              <button type="submit" className="btn-royal" style={{ width: '100%' }} disabled={Boolean(salvandoId)}>{salvandoId ? 'Salvando...' : 'Salvar pagamento'}</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}