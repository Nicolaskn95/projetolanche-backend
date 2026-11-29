import { FUSO_HORARIO_PADRAO } from '../../contratos';

const DATA_E_HORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO_HORARIO_PADRAO,
  numberingSystem: 'latn',
  hourCycle: 'h23',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** Data e hora para o usuário, no fuso de São Paulo: `DD/MM/AAAA às HH:mm` (seção 11.37). */
export function dataEHoraEmSaoPaulo(instante: Date): string {
  const partes = Object.fromEntries(
    DATA_E_HORA.formatToParts(instante).map(({ type, value }) => [type, value]),
  );
  return `${partes.day}/${partes.month}/${partes.year} às ${partes.hour}:${partes.minute}`;
}
