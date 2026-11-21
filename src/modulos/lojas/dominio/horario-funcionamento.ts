import {
  DIAS_SEMANA,
  FUSO_HORARIO_PADRAO,
  type DiaSemana,
  type HorariosSemana,
} from '../../../contratos';
import { horariosSobrepostos } from './erros-loja';

/**
 * Horário de funcionamento (RF23; regras na seção 11.4 do ARQUITETURA.md).
 *
 * Cada faixa vira um arco na semana, contada em minutos a partir de domingo 00:00: começa no
 * minuto em que abre e dura até o fechamento, que pode cair no dia seguinte. A semana é circular,
 * então a faixa de sábado que atravessa a meia-noite continua no domingo. O minuto do fechamento
 * já fica de fora: 18:00 a 22:00 atende até 21:59.
 */

const MINUTOS_DIA = 24 * 60;
const MINUTOS_SEMANA = DIAS_SEMANA.length * MINUTOS_DIA;

/** Onde a faixa está na entrada: o dia e a posição na lista do dia. */
export interface PosicaoFaixa {
  readonly dia: DiaSemana;
  readonly indice: number;
}

interface ArcoNaSemana extends PosicaoFaixa {
  readonly inicio: number;
  readonly duracao: number;
}

/** Resto sempre positivo, para a volta de sábado para domingo. */
function restoPositivo(valor: number, divisor: number): number {
  return ((valor % divisor) + divisor) % divisor;
}

function minutosDoDia(hora: string): number {
  const [horas, minutos] = hora.split(':').map(Number);
  return horas * 60 + minutos;
}

function arcosDaSemana(horarios: HorariosSemana): ArcoNaSemana[] {
  return DIAS_SEMANA.flatMap((dia, numeroDia) =>
    horarios[dia].map((faixa, indice) => {
      const abertura = minutosDoDia(faixa.abertura);
      return {
        dia,
        indice,
        inicio: numeroDia * MINUTOS_DIA + abertura,
        // Abertura igual ao fechamento é recusada na entrada, então a duração nunca é zero.
        duracao: restoPositivo(
          minutosDoDia(faixa.fechamento) - abertura,
          MINUTOS_DIA,
        ),
      };
    }),
  );
}

function contem(arco: ArcoNaSemana, minutoDaSemana: number): boolean {
  return (
    restoPositivo(minutoDaSemana - arco.inicio, MINUTOS_SEMANA) < arco.duracao
  );
}

/** Dois arcos de uma volta se cruzam quando um começa dentro do outro. */
function seCruzam(a: ArcoNaSemana, b: ArcoNaSemana): boolean {
  return contem(a, b.inicio) || contem(b, a.inicio);
}

/**
 * Faixas que se sobrepõem a alguma outra, no mesmo dia ou com a faixa do dia anterior que
 * atravessa a meia-noite (inclusive sábado para domingo). Cada faixa aparece uma vez, na ordem
 * de `DIAS_SEMANA` e da lista do dia. Lista vazia: nenhuma sobreposição.
 */
export function faixasSobrepostas(horarios: HorariosSemana): PosicaoFaixa[] {
  const arcos = arcosDaSemana(horarios);
  return arcos
    .filter((arco, i) =>
      arcos.some((outro, j) => i !== j && seCruzam(arco, outro)),
    )
    .map(({ dia, indice }) => ({ dia, indice }));
}

/** Recusa a semana com faixas sobrepostas: HORARIOS_SOBREPOSTOS, um detalhe por faixa. */
export function garantirHorariosSemSobreposicao(
  horarios: HorariosSemana,
): void {
  const sobrepostas = faixasSobrepostas(horarios);
  if (sobrepostas.length !== 0) {
    throw horariosSobrepostos(sobrepostas);
  }
}

/** Data e hora de parede em São Paulo, em números (o idioma do formatador não importa). */
const RELOGIO_DE_PAREDE = new Intl.DateTimeFormat(undefined, {
  timeZone: FUSO_HORARIO_PADRAO,
  numberingSystem: 'latn',
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
});

function minutoDaSemanaEm(instante: Date): number {
  const partes = Object.fromEntries(
    RELOGIO_DE_PAREDE.formatToParts(instante).map((parte) => [
      parte.type,
      Number(parte.value),
    ]),
  );
  const diaDaSemana = new Date(
    Date.UTC(partes.year, partes.month - 1, partes.day),
  ).getUTCDay();
  return diaDaSemana * MINUTOS_DIA + partes.hour * 60 + partes.minute;
}

/** Dia da semana e hora de parede ("18:00") do instante no fuso `FUSO_HORARIO_PADRAO`. */
export function diaEHoraEm(instante: Date): {
  readonly dia: DiaSemana;
  readonly hora: string;
} {
  const minuto = minutoDaSemanaEm(instante);
  const doDia = minuto % MINUTOS_DIA;
  const doisDigitos = (valor: number) => String(valor).padStart(2, '0');
  return {
    dia: DIAS_SEMANA[Math.floor(minuto / MINUTOS_DIA)],
    hora: `${doisDigitos(Math.floor(doDia / 60))}:${doisDigitos(doDia % 60)}`,
  };
}

/**
 * A loja está aberta no instante, pelo horário de funcionamento no fuso `FUSO_HORARIO_PADRAO`:
 * vale a faixa do dia e a do dia anterior que atravessa a meia-noite.
 */
export function lojaAbertaEm(
  horarios: HorariosSemana,
  instante: Date,
): boolean {
  const minuto = minutoDaSemanaEm(instante);
  return arcosDaSemana(horarios).some((arco) => contem(arco, minuto));
}

const MILISSEGUNDOS_MINUTO = 60 * 1000;

/**
 * Minutos até o arco abrir depois do minuto dado, de 1 a uma semana inteira: no minuto exato
 * da abertura a loja já está aberta, então a próxima abertura desse arco é a da semana seguinte.
 */
function minutosAteAbrir(arco: ArcoNaSemana, minutoDaSemana: number): number {
  return restoPositivo(arco.inicio - minutoDaSemana - 1, MINUTOS_SEMANA) + 1;
}

/**
 * Início da primeira faixa que abre depois do instante (RF20; ARQUITETURA.md, seção 11.8),
 * procurando do dia atual até sete dias à frente: a faixa de hoje que ainda vai abrir conta.
 * Loja sem nenhuma faixa: `null`. A conta soma minutos ao instante, o que vale porque o fuso
 * `FUSO_HORARIO_PADRAO` não tem horário de verão.
 */
export function proximaAbertura(
  horarios: HorariosSemana,
  instante: Date,
): Date | null {
  const minuto = minutoDaSemanaEm(instante);
  const esperas = arcosDaSemana(horarios).map((arco) =>
    minutosAteAbrir(arco, minuto),
  );
  if (esperas.length === 0) return null;
  const inicioDoMinuto =
    instante.getTime() -
    restoPositivo(instante.getTime(), MILISSEGUNDOS_MINUTO);
  return new Date(inicioDoMinuto + Math.min(...esperas) * MILISSEGUNDOS_MINUTO);
}
