'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import type { HorarioAgenda, PacienteResumo, Servico } from '@/types';

const DIAS_SEMANA = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

function calcularQtdBlocos(inicio: string, fim: string, duracaoMin: number): number {
  if (!inicio || !fim || !duracaoMin || duracaoMin <= 0) return 0;
  const [h1, m1] = inicio.split(':').map(Number);
  const [h2, m2] = fim.split(':').map(Number);
  const diferenca = h2 * 60 + m2 - (h1 * 60 + m1);
  return diferenca > 0 ? Math.floor(diferenca / duracaoMin) : 0;
}

function calcularFimPorQuantidade(
  inicio: string,
  duracaoMin: number,
  quantidade: number
): string | null {
  if (!inicio || !Number.isFinite(duracaoMin) || duracaoMin <= 0) return null;
  if (!Number.isInteger(quantidade) || quantidade <= 0) return null;
  const [h1, m1] = inicio.split(':').map(Number);
  if (!Number.isFinite(h1) || !Number.isFinite(m1)) return null;
  const totalMin = h1 * 60 + m1 + duracaoMin * quantidade;
  if (totalMin > 23 * 60 + 59) return null;
  const hh = String(Math.floor(totalMin / 60)).padStart(2, '0');
  const mm = String(totalMin % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function calcularInfoRecorrencia(
  dataStr: string,
  somarDias: (d: string, n: number) => string,
  intervaloDias = 7,
  qtdSessoes: number | null = null
) {
  if (!dataStr) return null;
  const [ano, mes, dia] = dataStr.split('-').map(Number);
  const dataInicio = new Date(Date.UTC(ano, mes - 1, dia));
  const diaSemana = DIAS_SEMANA[new Date(ano, mes - 1, dia).getDay()];

  if (qtdSessoes && qtdSessoes > 0) {
    const ultimaDataStr = somarDias(dataStr, (qtdSessoes - 1) * intervaloDias);
    const [uAno, uMes, uDia] = ultimaDataStr.split('-');
    return { diaSemana, sessoes: qtdSessoes, ultimaDataBR: `${uDia}/${uMes}/${uAno}`, ateFimDoAno: false };
  }

  const fimAno = new Date(Date.UTC(ano, 11, 31));
  if (dataInicio > fimAno) return null;

  const diferencaDias = Math.floor((fimAno.getTime() - dataInicio.getTime()) / 86400000);
  const sessoes = Math.floor(diferencaDias / intervaloDias) + 1;
  const ultimaDataStr = somarDias(dataStr, (sessoes - 1) * intervaloDias);
  const [uAno, uMes, uDia] = ultimaDataStr.split('-');
  return { diaSemana, sessoes, ultimaDataBR: `${uDia}/${uMes}/${uAno}`, ateFimDoAno: true };
}

export interface LiberarFaixaPayload {
  modoLiberar: 'unico' | 'grade';
  dataFaixa: string;
  inicioFaixa: string;
  fimFaixa: string;
  duracao: number;
  diasGrade: number[];
  semanasGrade: number;
  qtdBlocosPreview: number;
}

export interface RecorrenciaPayload {
  cliente_id: number;
  servico_id: number | null;
  data_inicio: string;
  hora_inicio: string;
  hora_fim: string;
  intervalo_dias: number;
  quantidade_sessoes: number | null;
  mensagem_admin: string;
  valido: boolean;
}

export interface ReservaPayload {
  horario_id: number;
  cliente_id: number;
  servico_id: number | null;
  mensagem_admin: string;
}

interface AgendaModaisProps {
  modalAtivo: 'liberar' | 'recorrencia' | 'reservar' | null;
  dataInicial: string;
  horarioParaReservar: HorarioAgenda | null;
  hoje: string;
  clientes: PacienteResumo[];
  servicos: Servico[];
  enviando: boolean;
  somarDias: (d: string, n: number) => string;
  formatarDataCompleta: (d?: string) => string;
  formatarHora: (h?: string) => string;
  formatarMoedaCurta: (c?: number | null) => string;
  onFechar: () => void;
  onLiberarFaixa: (p: LiberarFaixaPayload) => void;
  onCriarRecorrencia: (p: RecorrenciaPayload) => void;
  onReservarHorario: (p: ReservaPayload) => void;
}

export function AgendaModais({
  modalAtivo,
  dataInicial,
  horarioParaReservar,
  hoje,
  clientes,
  servicos,
  enviando,
  somarDias,
  formatarDataCompleta,
  formatarHora,
  formatarMoedaCurta,
  onFechar,
  onLiberarFaixa,
  onCriarRecorrencia,
  onReservarHorario,
}: AgendaModaisProps) {
  const clientePadrao = clientes.length > 0 ? String(clientes[0].id) : '';

  const [modoLiberar, setModoLiberar] = useState<'unico' | 'grade'>('unico');
  const [dataFaixa, setDataFaixa] = useState(dataInicial || hoje);
  const [inicioFaixa, setInicioFaixa] = useState('08:00');
  const [fimFaixa, setFimFaixa] = useState('12:00');
  const [duracao, setDuracao] = useState<number | string>(60);
  const [quantidadeHorarios, setQuantidadeHorarios] = useState<string>('4');
  const [diasGrade, setDiasGrade] = useState<number[]>([1, 2, 3, 4, 5]);
  const [semanasGrade, setSemanasGrade] = useState(4);

  const [clienteRecorrenciaId, setClienteRecorrenciaId] = useState(clientePadrao);
  const [dataRecorrencia, setDataRecorrencia] = useState(dataInicial || hoje);
  const [inicioRecorrencia, setInicioRecorrencia] = useState('09:00');
  const [fimRecorrencia, setFimRecorrencia] = useState('10:00');
  const [intervaloRecorrencia, setIntervaloRecorrencia] = useState(7);
  const [qtdSessoesRecorrencia, setQtdSessoesRecorrencia] = useState<number | null>(null);
  const [servicoRecorrenciaId, setServicoRecorrenciaId] = useState('');
  const [msgRecorrencia, setMsgRecorrencia] = useState('');

  const [clienteReservaId, setClienteReservaId] = useState(clientePadrao);
  const [servicoReservaId, setServicoReservaId] = useState('');
  const [msgReserva, setMsgReserva] = useState('');

  useEffect(() => {
    if (!modalAtivo) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !enviando) onFechar();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalAtivo, enviando, onFechar]);

  const qtdNum = Number(quantidadeHorarios);
  const quantidadeValida =
    quantidadeHorarios.trim() !== '' &&
    Number.isInteger(qtdNum) &&
    qtdNum > 0;
  const fimCalculadoExcedeDia =
    quantidadeValida &&
    Number(duracao) > 0 &&
    calcularFimPorQuantidade(inicioFaixa, Number(duracao), qtdNum) === null;

  const qtdBlocosPreview =
    quantidadeValida && !fimCalculadoExcedeDia
      ? calcularQtdBlocos(inicioFaixa, fimFaixa, Number(duracao))
      : 0;

  function atualizarPorQuantidade(novaQtdStr: string) {
    setQuantidadeHorarios(novaQtdStr);
    const n = Number(novaQtdStr);
    if (novaQtdStr.trim() !== '' && Number.isInteger(n) && n > 0) {
      const novoFim = calcularFimPorQuantidade(inicioFaixa, Number(duracao), n);
      if (novoFim) setFimFaixa(novoFim);
    }
  }

  function atualizarInicioFaixa(novoInicio: string) {
    setInicioFaixa(novoInicio);
    if (quantidadeValida) {
      const novoFim = calcularFimPorQuantidade(novoInicio, Number(duracao), qtdNum);
      if (novoFim) setFimFaixa(novoFim);
    }
  }

  function atualizarDuracaoFaixa(novaDuracao: number | string) {
    setDuracao(novaDuracao);
    const durNum = Number(novaDuracao);
    if (quantidadeValida && durNum > 0) {
      const novoFim = calcularFimPorQuantidade(inicioFaixa, durNum, qtdNum);
      if (novoFim) setFimFaixa(novoFim);
    }
  }

  function atualizarFimFaixa(novoFim: string) {
    setFimFaixa(novoFim);
    const qtdCalculada = calcularQtdBlocos(inicioFaixa, novoFim, Number(duracao));
    if (qtdCalculada > 0) {
      setQuantidadeHorarios(String(qtdCalculada));
    }
  }

  const previewGrade = useMemo(() => {
    if (!dataFaixa || diasGrade.length === 0 || qtdBlocosPreview === 0) return null;
    const totalDias = semanasGrade * 7;
    let diasSelecionados = 0;
    let ultimaData = dataFaixa;
    for (let i = 0; i < totalDias; i++) {
      const dataStr = somarDias(dataFaixa, i);
      const [ano, mes, dia] = dataStr.split('-').map(Number);
      if (diasGrade.includes(new Date(ano, mes - 1, dia).getDay())) {
        diasSelecionados++;
        ultimaData = dataStr;
      }
    }
    const [uAno, uMes, uDia] = ultimaData.split('-');
    return {
      diasSelecionados,
      totalBlocos: diasSelecionados * qtdBlocosPreview,
      ultimaDataBR: `${uDia}/${uMes}/${uAno}`,
    };
  }, [dataFaixa, diasGrade, semanasGrade, qtdBlocosPreview, somarDias]);

  const infoRecorrencia = calcularInfoRecorrencia(
    dataRecorrencia,
    somarDias,
    intervaloRecorrencia,
    qtdSessoesRecorrencia
  );

  function alternarDiaGrade(diaIndice: number) {
    setDiasGrade((atual) =>
      atual.includes(diaIndice)
        ? atual.filter((d) => d !== diaIndice)
        : [...atual, diaIndice].sort((a, b) => a - b)
    );
  }

  function handleSubmitLiberar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onLiberarFaixa({
      modoLiberar,
      dataFaixa,
      inicioFaixa,
      fimFaixa,
      duracao: Number(duracao),
      diasGrade,
      semanasGrade,
      qtdBlocosPreview,
    });
  }

  function handleSubmitRecorrencia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onCriarRecorrencia({
      cliente_id: Number(clienteRecorrenciaId),
      servico_id: servicoRecorrenciaId ? Number(servicoRecorrenciaId) : null,
      data_inicio: dataRecorrencia,
      hora_inicio: inicioRecorrencia,
      hora_fim: fimRecorrencia,
      intervalo_dias: intervaloRecorrencia,
      quantidade_sessoes: qtdSessoesRecorrencia,
      mensagem_admin: msgRecorrencia,
      valido: Boolean(infoRecorrencia),
    });
  }

  function handleSubmitReserva(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!horarioParaReservar) return;
    onReservarHorario({
      horario_id: horarioParaReservar.id,
      cliente_id: Number(clienteReservaId),
      servico_id: servicoReservaId ? Number(servicoReservaId) : null,
      mensagem_admin: msgReserva,
    });
  }

  if (!modalAtivo) return null;

  return (
    <>
      {modalAtivo === 'liberar' && (
        <div className="modal-backdrop" onClick={onFechar}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="section-title">Liberar horários</h3>
                <p className="section-subtitle">Defina uma faixa de atendimento.</p>
              </div>
              <button type="button" className="toast-close" onClick={onFechar} aria-label="Fechar modal">✕</button>
            </div>
            <form onSubmit={handleSubmitLiberar}>
              <div className="preset-chips" style={{ marginTop: 0, marginBottom: '14px' }}>
                <button type="button" className={`preset-chip ${modoLiberar === 'unico' ? 'ativo' : ''}`} onClick={() => setModoLiberar('unico')}>Dia único</button>
                <button type="button" className={`preset-chip ${modoLiberar === 'grade' ? 'ativo' : ''}`} onClick={() => setModoLiberar('grade')}>Grade semanal</button>
              </div>

              {modoLiberar === 'grade' && (
                <>
                  <label className="label-clean">Dias da semana</label>
                  <div className="preset-chips" style={{ flexWrap: 'wrap', marginBottom: '12px' }}>
                    {[
                      { id: 1, label: 'Seg' }, { id: 2, label: 'Ter' }, { id: 3, label: 'Qua' },
                      { id: 4, label: 'Qui' }, { id: 5, label: 'Sex' }, { id: 6, label: 'Sáb' }, { id: 0, label: 'Dom' },
                    ].map((dia) => (
                      <button type="button" key={dia.id} className={`preset-chip ${diasGrade.includes(dia.id) ? 'ativo' : ''}`} onClick={() => alternarDiaGrade(dia.id)}>{dia.label}</button>
                    ))}
                  </div>
                  <label className="label-clean">Período da grade</label>
                  <div className="preset-chips" style={{ flexWrap: 'wrap', marginBottom: '12px' }}>
                    {[1, 2, 4, 8].map((qtd) => (
                      <button type="button" key={qtd} className={`preset-chip ${semanasGrade === qtd ? 'ativo' : ''}`} onClick={() => setSemanasGrade(qtd)}>{qtd} {qtd === 1 ? 'semana' : 'semanas'}</button>
                    ))}
                  </div>
                </>
              )}

              <label className="label-clean" htmlFor="liberar-data">{modoLiberar === 'grade' ? 'A partir da data' : 'Data do atendimento'}</label>
              <input id="liberar-data" name="dataFaixa" className="input-clean" type="date" required min={hoje} value={dataFaixa} onChange={(e) => setDataFaixa(e.target.value)} />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label className="label-clean" htmlFor="liberar-inicio">Início</label>
                  <input id="liberar-inicio" name="inicioFaixa" className="input-clean" type="time" required value={inicioFaixa} onChange={(e) => atualizarInicioFaixa(e.target.value)} />
                </div>
                <div>
                  <label className="label-clean" htmlFor="liberar-fim">Fim</label>
                  <input id="liberar-fim" name="fimFaixa" className="input-clean" type="time" required value={fimFaixa} onChange={(e) => atualizarFimFaixa(e.target.value)} />
                </div>
              </div>

              <label className="label-clean" htmlFor="liberar-quantidade">
                Quantidade de horários por dia
              </label>
              <div className="preset-chips">
                {[1, 2, 4, 6, 8].map((qtd) => (
                  <button
                    type="button"
                    key={qtd}
                    className={`preset-chip ${quantidadeValida && qtdNum === qtd ? 'ativo' : ''}`}
                    onClick={() => atualizarPorQuantidade(String(qtd))}
                  >
                    {qtd} {qtd === 1 ? 'horário' : 'horários'}
                  </button>
                ))}
              </div>
              <input
                id="liberar-quantidade"
                name="quantidadeHorarios"
                className="input-clean"
                type="number"
                min="1"
                max="24"
                step="1"
                required
                placeholder="Ex: 4"
                value={quantidadeHorarios}
                onChange={(e) => atualizarPorQuantidade(e.target.value)}
              />

              <label className="label-clean" htmlFor="liberar-duracao">Duração de cada consulta</label>
              <div className="preset-chips">
                {[30, 45, 50, 60].map((min) => (
                  <button type="button" key={min} className={`preset-chip ${Number(duracao) === min ? 'ativo' : ''}`} onClick={() => atualizarDuracaoFaixa(min)}>{min} min</button>
                ))}
              </div>
              <input id="liberar-duracao" name="duracao" className="input-clean" type="number" min="10" step="5" required value={duracao} onChange={(e) => atualizarDuracaoFaixa(e.target.value)} />

              <div className="preview-box">
                {!quantidadeValida ? (
                  <span style={{ color: '#991b1b' }}>Informe uma quantidade inteira maior que zero (ex.: 1, 2, 4...).</span>
                ) : fimCalculadoExcedeDia ? (
                  <span style={{ color: '#991b1b' }}>Essa quantidade de horários ultrapassa 23:59 para o início escolhido. Reduza a quantidade ou antecipe o início.</span>
                ) : qtdBlocosPreview === 0 ? (
                  <span style={{ color: '#991b1b' }}>O horário final deve ser maior que o inicial.</span>
                ) : modoLiberar === 'grade' ? (
                  previewGrade ? (
                    <span>Serão gerados até <strong>{previewGrade.totalBlocos} horários</strong> ({qtdBlocosPreview}/dia em <strong>{previewGrade.diasSelecionados} dia(s)</strong>) de <strong>{duracao} min</strong> até <strong>{previewGrade.ultimaDataBR}</strong>.</span>
                  ) : (
                    <span style={{ color: '#991b1b' }}>Selecione pelo menos um dia da semana.</span>
                  )
                ) : (
                  <span>Serão gerados <strong>{qtdBlocosPreview} {qtdBlocosPreview === 1 ? 'horário' : 'horários'}</strong> de <strong>{duracao} minutos</strong>{dataFaixa ? ` em ${formatarDataCompleta(dataFaixa)}` : ''}.</span>
                )}
              </div>

              <button className="btn-royal" type="submit" style={{ width: '100%' }} disabled={enviando || qtdBlocosPreview === 0 || (modoLiberar === 'grade' && !previewGrade)}>
                {enviando ? 'Liberando horários...' : modoLiberar === 'grade' ? `Gerar grade (${previewGrade?.totalBlocos || 0} horários)` : `Gerar ${qtdBlocosPreview} ${qtdBlocosPreview === 1 ? 'horário' : 'horários'}`}
              </button>
            </form>
          </div>
        </div>
      )}

      {modalAtivo === 'recorrencia' && (
        <div className="modal-backdrop" onClick={onFechar}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="section-title">Reserva recorrente</h3>
                <p className="section-subtitle">Agende sessões semanais ou quinzenais respeitando conflitos.</p>
              </div>
              <button type="button" className="toast-close" onClick={onFechar} aria-label="Fechar modal">✕</button>
            </div>
            <form onSubmit={handleSubmitRecorrencia}>
              <label className="label-clean" htmlFor="rec-paciente">Paciente</label>
              <select id="rec-paciente" name="clienteRecorrenciaId" className="select-clean" required value={clienteRecorrenciaId} onChange={(e) => setClienteRecorrenciaId(e.target.value)}>
                {clientes.length === 0 && <option value="">Nenhum paciente cadastrado</option>}
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome} ({c.email})</option>)}
              </select>

              <label className="label-clean">Frequência</label>
              <div className="preset-chips" style={{ marginBottom: '12px' }}>
                <button type="button" className={`preset-chip ${intervaloRecorrencia === 7 ? 'ativo' : ''}`} onClick={() => setIntervaloRecorrencia(7)}>Semanal (7 dias)</button>
                <button type="button" className={`preset-chip ${intervaloRecorrencia === 14 ? 'ativo' : ''}`} onClick={() => setIntervaloRecorrencia(14)}>Quinzenal (14 dias)</button>
              </div>

              <label className="label-clean">Duração da série</label>
              <div className="preset-chips" style={{ marginBottom: '12px', flexWrap: 'wrap' }}>
                {[{ valor: 4, label: '4 sessões' }, { valor: 8, label: '8 sessões' }, { valor: 12, label: '12 sessões' }, { valor: null, label: 'Até 31/12' }].map((op) => (
                  <button type="button" key={op.label} className={`preset-chip ${qtdSessoesRecorrencia === op.valor ? 'ativo' : ''}`} onClick={() => setQtdSessoesRecorrencia(op.valor)}>{op.label}</button>
                ))}
              </div>

              <label className="label-clean" htmlFor="rec-data">Data da primeira sessão</label>
              <input id="rec-data" name="dataRecorrencia" className="input-clean" type="date" required min={hoje} value={dataRecorrencia} onChange={(e) => setDataRecorrencia(e.target.value)} />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label className="label-clean" htmlFor="rec-inicio">Início</label>
                  <input id="rec-inicio" name="inicioRecorrencia" className="input-clean" type="time" required value={inicioRecorrencia} onChange={(e) => setInicioRecorrencia(e.target.value)} />
                </div>
                <div>
                  <label className="label-clean" htmlFor="rec-fim">Fim</label>
                  <input id="rec-fim" name="fimRecorrencia" className="input-clean" type="time" required value={fimRecorrencia} onChange={(e) => setFimRecorrencia(e.target.value)} />
                </div>
              </div>

              {servicos.length > 0 && (
                <>
                  <label className="label-clean" htmlFor="rec-servico">Tipo de atendimento / Serviço (opcional)</label>
                  <select id="rec-servico" name="servicoRecorrenciaId" className="select-clean" value={servicoRecorrenciaId} onChange={(e) => setServicoRecorrenciaId(e.target.value)}>
                    <option value="">Sem serviço específico</option>
                    {servicos.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nome} ({s.duracao_minutos} min{s.valor_centavos > 0 ? ` • ${formatarMoedaCurta(s.valor_centavos)}` : ''})
                      </option>
                    ))}
                  </select>
                </>
              )}

              <label className="label-clean" htmlFor="rec-obs">Observação para o paciente (opcional)</label>
              <input id="rec-obs" name="msgRecorrencia" className="input-clean" type="text" placeholder="Ex: Sessão de acompanhamento" value={msgRecorrencia} onChange={(e) => setMsgRecorrencia(e.target.value)} />

              {infoRecorrencia && (
                <div className="preview-box">
                  Serão criadas <strong>{infoRecorrencia.sessoes} sessão(ões)</strong> ({intervaloRecorrencia === 14 ? 'a cada 14 dias' : 'semanais'}, <strong>{infoRecorrencia.diaSemana}</strong>) até <strong>{infoRecorrencia.ultimaDataBR}</strong>.
                </div>
              )}

              <button className="btn-royal" type="submit" style={{ width: '100%' }} disabled={enviando || clientes.length === 0 || !infoRecorrencia || fimRecorrencia <= inicioRecorrencia}>
                {enviando ? 'Criando reserva...' : 'Confirmar reserva recorrente'}
              </button>
            </form>
          </div>
        </div>
      )}

      {modalAtivo === 'reservar' && horarioParaReservar && (
        <div className="modal-backdrop" onClick={onFechar}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="section-title">Agendar consulta</h3>
                <p className="section-subtitle">Reserve este horário diretamente para um paciente.</p>
              </div>
              <button type="button" className="toast-close" onClick={onFechar} aria-label="Fechar modal">✕</button>
            </div>
            <div className="preview-box">
              <strong>{formatarDataCompleta(horarioParaReservar.data)}</strong>{' • '}
              <span className="slot-hora">{formatarHora(horarioParaReservar.hora_inicio)} às {formatarHora(horarioParaReservar.hora_fim)}</span>
            </div>
            <form onSubmit={handleSubmitReserva}>
              <label className="label-clean" htmlFor="res-paciente">Paciente</label>
              <select id="res-paciente" name="clienteReservaId" className="select-clean" required value={clienteReservaId} onChange={(e) => setClienteReservaId(e.target.value)}>
                {clientes.length === 0 && <option value="">Nenhum paciente cadastrado</option>}
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome} ({c.email})</option>)}
              </select>

              {servicos.length > 0 && (
                <>
                  <label className="label-clean" htmlFor="res-servico">Tipo de atendimento / Serviço (opcional)</label>
                  <select id="res-servico" name="servicoReservaId" className="select-clean" value={servicoReservaId} onChange={(e) => setServicoReservaId(e.target.value)}>
                    <option value="">Sem serviço específico</option>
                    {servicos.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nome} ({s.duracao_minutos} min{s.valor_centavos > 0 ? ` • ${formatarMoedaCurta(s.valor_centavos)}` : ''})
                      </option>
                    ))}
                  </select>
                </>
              )}

              <label className="label-clean" htmlFor="res-obs">Observação para o paciente (opcional)</label>
              <input id="res-obs" name="msgReserva" className="input-clean" type="text" placeholder="Ex: Primeira avaliação ou retorno" value={msgReserva} onChange={(e) => setMsgReserva(e.target.value)} />

              <button className="btn-royal" type="submit" style={{ width: '100%' }} disabled={enviando || clientes.length === 0 || !clienteReservaId}>
                {enviando ? 'Agendando...' : 'Confirmar agendamento'}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}