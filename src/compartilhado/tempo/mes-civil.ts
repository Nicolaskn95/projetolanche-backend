import { dataCivilNoFuso } from './data-civil';

/** Mês do instante no fuso pedido, como `AAAA-MM`. */
export function mesCivilNoFuso(instante: Date, fuso: string): string {
  return dataCivilNoFuso(instante, fuso).slice(0, 7);
}

/** Diferença, em milissegundos, entre a hora de parede do fuso e o UTC num instante de segundo inteiro. */
function deslocamentoDoFuso(instante: Date, fuso: string): number {
  const dia = dataCivilNoFuso(instante, fuso);
  const hora = new Intl.DateTimeFormat('en-GB', {
    timeZone: fuso,
    numberingSystem: 'latn',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(instante);
  const paredeComoUtc = Date.parse(`${dia}T${hora}.000Z`);
  return paredeComoUtc - instante.getTime();
}

/** 00:00 do dia 1 do mês (`AAAA-MM`) no fuso, como instante UTC. */
function inicioDoMes(mes: string, fuso: string): Date {
  const meiaNoiteUtc = new Date(`${mes}-01T00:00:00.000Z`);
  return new Date(
    meiaNoiteUtc.getTime() - deslocamentoDoFuso(meiaNoiteUtc, fuso),
  );
}

/**
 * Intervalo `[inicio, fim)` do mês `AAAA-MM` no fuso: 00:00 do dia 1 até 00:00 do dia 1 do mês seguinte
 * (fim exclusivo). Pressupõe fuso sem horário de verão na virada do mês.
 */
export function intervaloDoMesNoFuso(
  mes: string,
  fuso: string,
): { inicio: Date; fim: Date } {
  const [ano, numero] = mes.split('-').map(Number);
  const seguinte = new Date(Date.UTC(ano, numero, 1)).toISOString().slice(0, 7);
  return { inicio: inicioDoMes(mes, fuso), fim: inicioDoMes(seguinte, fuso) };
}
