import type { HorarioAgenda } from '@/types';

export const ANTECEDENCIA_MINIMA_CLIENTE_MINUTOS = 120;

export function obterDataLocal(): string {
  const d = new Date();
  const ano = d.getFullYear();
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export function minutosAteInicioLocal(
  dataSQL: string,
  horaInicio: string
): number {
  if (!dataSQL || !horaInicio) return -1;
  const [ano, mes, dia] = dataSQL.slice(0, 10).split('-').map(Number);
  const [hora, min] = horaInicio.slice(0, 5).split(':').map(Number);
  const inicio = new Date(ano, mes - 1, dia, hora || 0, min || 0, 0, 0);
  return Math.floor((inicio.getTime() - Date.now()) / 60000);
}

export function ehHorarioPassadoLocal(
  dataSQL: string,
  horaInicio: string
): boolean {
  return minutosAteInicioLocal(dataSQL, horaInicio) <= 0;
}

export function ehHorarioDisponivelParaAdmin(h: HorarioAgenda): boolean {
  return h.status === 'livre' && !ehHorarioPassadoLocal(h.data, h.hora_inicio);
}

export function ehHorarioDisponivelParaPaciente(h: HorarioAgenda): boolean {
  return (
    h.status === 'livre' &&
    minutosAteInicioLocal(h.data, h.hora_inicio) >=
      ANTECEDENCIA_MINIMA_CLIENTE_MINUTOS
  );
}
