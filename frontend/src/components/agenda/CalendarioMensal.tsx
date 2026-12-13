'use client';

import { useMemo } from 'react';
import { ehHorarioDisponivelParaAdmin } from '@/lib/agendaTempo';
import type { HorarioAgenda } from '@/types';

function obterStatusOcupado(status: string): boolean {
  return ['pendente', 'ocupado', 'aprovado'].includes(status);
}

interface CalendarioMensalProps {
  mesExibido: Date;
  dataSelecionada: string;
  hoje: string;
  horariosPorData: Record<string, HorarioAgenda[]>;
  onAlterarMes: (direcao: number) => void;
  onSelecionarDia: (data: string) => void;
  onIrParaHoje?: () => void;
}

export function CalendarioMensal({
  mesExibido,
  dataSelecionada,
  hoje,
  horariosPorData,
  onAlterarMes,
  onSelecionarDia,
  onIrParaHoje,
}: CalendarioMensalProps) {
  const diasCalendario = useMemo(() => {
    const ano = mesExibido.getFullYear();
    const mes = mesExibido.getMonth();

    const primeiroDiaSemana = new Date(ano, mes, 1).getDay();
    const quantidadeDias = new Date(ano, mes + 1, 0).getDate();

    const dias: Array<{ dia: number; data: string; horarios: HorarioAgenda[] } | null> = [];
    for (let i = 0; i < primeiroDiaSemana; i++) dias.push(null);

    for (let dia = 1; dia <= quantidadeDias; dia++) {
      const data = `${ano}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
      dias.push({ dia, data, horarios: horariosPorData[data] || [] });
    }
    return dias;
  }, [mesExibido, horariosPorData]);

  const nomeMes = mesExibido.toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="card-white">
      <div className="agenda-toolbar" style={{ marginBottom: '12px' }}>
        <div>
          <div className="section-title">Calendário</div>
          <p className="section-subtitle">Selecione um dia para ver os horários.</p>
        </div>
        {dataSelecionada !== hoje && onIrParaHoje && (
          <button type="button" className="btn-neutro" onClick={onIrParaHoje}>
            Hoje
          </button>
        )}
      </div>

      <div className="cal-month-bar">
        <button type="button" className="cal-nav-btn" onClick={() => onAlterarMes(-1)} aria-label="Mês anterior">
          ‹
        </button>
        <strong style={{ textTransform: 'capitalize' }}>{nomeMes}</strong>
        <button type="button" className="cal-nav-btn" onClick={() => onAlterarMes(1)} aria-label="Próximo mês">
          ›
        </button>
      </div>

      <div className="cal-weekdays">
        {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((dia) => (
          <span key={dia}>{dia}</span>
        ))}
      </div>

      <div className="cal-days-grid">
        {diasCalendario.map((item, indice) => {
          if (!item) return <div key={`vazio-${indice}`} />;
          const ehPassado = item.data < hoje;
          const temVaga =
            !ehPassado &&
            item.horarios.some((h) => ehHorarioDisponivelParaAdmin(h));
          const qtdOcupados = item.horarios.filter((h) =>
            obterStatusOcupado(h.status)
          ).length;
          const temOcupado = qtdOcupados > 0;
          const selecionado = item.data === dataSelecionada;
          const ehHoje = item.data === hoje;
          const tituloDia = ehPassado
            ? temOcupado
              ? `${qtdOcupados} atendimento(s) registrado(s) (data encerrada)`
              : 'Agenda encerrada (sem atendimentos)'
            : `${item.horarios.filter((h) => h.status !== 'encerrado').length} horário(s)`;

          return (
            <button
              type="button"
              key={item.data}
              className={[
                'cal-day',
                ehPassado ? 'passado' : '',
                temVaga ? 'tem-vaga' : '',
                temOcupado ? 'tem-ocupado' : '',
                selecionado ? 'selecionado' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => onSelecionarDia(item.data)}
              title={tituloDia}
            >
              <span>{item.dia}</span>
              {ehHoje && <span style={{ fontSize: '9px', display: 'block' }}>Hoje</span>}
            </button>
          );
        })}
      </div>

      <div className="cal-legenda">
        <span className="legenda-item">
          <span className="dot-verde" />
          Horários livres
        </span>
        <span className="legenda-item">
          <span className="dot-azul" />
          Horários ocupados
        </span>
      </div>
    </div>
  );
}