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

/** 00:00 do dia (`AAAA-MM-DD`) no fuso, como instante UTC. */
function inicioDoDia(dia: string, fuso: string): Date {
  const meiaNoiteUtc = new Date(`${dia}T00:00:00.000Z`);
  return new Date(
    meiaNoiteUtc.getTime() - deslocamentoDoFuso(meiaNoiteUtc, fuso),
  );
}

/** 00:00 do dia 1 do mês (`AAAA-MM`) no fuso, como instante UTC. */
function inicioDoMes(mes: string, fuso: string): Date {
  return inicioDoDia(`${mes}-01`, fuso);
}

/**
 * 00:00, no fuso, do dia seguinte ao dia do instante nesse fuso. Pressupõe fuso sem horário de
 * verão na virada do dia.
 */
export function inicioDoDiaSeguinteNoFuso(instante: Date, fuso: string): Date {
  const [ano, mes, dia] = dataCivilNoFuso(instante, fuso)
    .split('-')
    .map(Number);
  const seguinte = new Date(Date.UTC(ano, mes - 1, dia + 1));
  return inicioDoDia(seguinte.toISOString().slice(0, 10), fuso);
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

/**
 * O mesmo dia e hora do mês seguinte, contados no fuso; dia que não existe no mês seguinte vira o
 * último dia dele (31/01 → 28/02 ou 29/02). Pressupõe fuso sem horário de verão entre os dois instantes.
 */
export function mesmoDiaNoMesSeguinte(instante: Date, fuso: string): Date {
  const milissegundos = instante.getTime() % 1000;
  const deslocamento = deslocamentoDoFuso(
    new Date(instante.getTime() - milissegundos),
    fuso,
  );
  const parede = new Date(instante.getTime() + deslocamento);
  const ano = parede.getUTCFullYear();
  const mesSeguinte = parede.getUTCMonth() + 1;
  const ultimoDia = new Date(Date.UTC(ano, mesSeguinte + 1, 0)).getUTCDate();
  const paredeSeguinte = Date.UTC(
    ano,
    mesSeguinte,
    Math.min(parede.getUTCDate(), ultimoDia),
    parede.getUTCHours(),
    parede.getUTCMinutes(),
    parede.getUTCSeconds(),
    parede.getUTCMilliseconds(),
  );
  return new Date(paredeSeguinte - deslocamento);
}
