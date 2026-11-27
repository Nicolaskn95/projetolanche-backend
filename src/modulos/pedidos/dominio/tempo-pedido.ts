import {
  FUSO_HORARIO_PADRAO,
  type TempoEstimadoMinutos,
  type TipoEntrega,
} from '../../../contratos';

const MILISSEGUNDOS_MINUTO = 60 * 1000;

/** Os dois tempos estimados da loja (RF25); `null` = não informado. */
export interface TemposEstimados {
  readonly tempoEstimadoEntregaMinutos: TempoEstimadoMinutos | null;
  readonly tempoEstimadoRetiradaMinutos: TempoEstimadoMinutos | null;
}

/**
 * Previsão do pedido (RF17, E2-2), gravada na confirmação: instante da confirmação + tempo estimado
 * da loja para o tipo do pedido. `null` quando a loja não informou o tempo daquele tipo.
 */
export function previsaoDoPedido(
  confirmadoEm: Date,
  tipo: TipoEntrega,
  tempos: TemposEstimados,
): Date | null {
  const minutos =
    tipo === 'delivery'
      ? tempos.tempoEstimadoEntregaMinutos
      : tempos.tempoEstimadoRetiradaMinutos;
  if (minutos === null) return null;
  return new Date(confirmadoEm.getTime() + minutos * MILISSEGUNDOS_MINUTO);
}

/** Data e hora de parede no fuso da loja, em números (o idioma do formatador não importa). */
const PAREDE = new Intl.DateTimeFormat(undefined, {
  timeZone: FUSO_HORARIO_PADRAO,
  numberingSystem: 'latn',
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

/**
 * 00:00 do dia do instante no fuso `FUSO_HORARIO_PADRAO` (coluna Concluído do Kanban, E2-3). O fuso é
 * a diferença entre a hora de parede e o instante; vale para o dia inteiro porque `America/Sao_Paulo`
 * não tem horário de verão.
 */
export function inicioDoDia(instante: Date): Date {
  const p = Object.fromEntries(
    PAREDE.formatToParts(instante).map(({ type, value }) => [
      type,
      Number(value),
    ]),
  );
  const segundoInteiro = instante.getTime() - instante.getUTCMilliseconds();
  const paredeComoUtc = Date.UTC(
    p.year,
    p.month - 1,
    p.day,
    p.hour,
    p.minute,
    p.second,
  );
  const fuso = paredeComoUtc - segundoInteiro;
  return new Date(Date.UTC(p.year, p.month - 1, p.day) - fuso);
}

const HORA_MINUTO = new Intl.DateTimeFormat('en-GB', {
  timeZone: FUSO_HORARIO_PADRAO,
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
});

/** `HH:mm` do instante no fuso `FUSO_HORARIO_PADRAO` (previsão das mensagens, RF07). */
export function horaNoFuso(instante: Date): string {
  return HORA_MINUTO.format(instante);
}
