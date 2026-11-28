import type {
  FaturamentoDia,
  FaturamentoMes,
  NumerosFaturamento,
} from '../../../contratos';

/** Soma dos pedidos concluídos de um dia civil, como o repositório de pedidos agrega. */
export interface SomaDoDia {
  readonly dia: string;
  readonly faturamento: number;
  readonly taxasEntrega: number;
  readonly quantidadePedidos: number;
}

type Somas = Omit<NumerosFaturamento, 'ticketMedio'>;

const SEM_PEDIDOS: Somas = {
  faturamento: 0,
  taxasEntrega: 0,
  quantidadePedidos: 0,
};

/** Ticket médio em centavos, para baixo; 0 sem pedidos (RF13, E5-3). */
function numeros(somas: Somas): NumerosFaturamento {
  const { faturamento, quantidadePedidos } = somas;
  return {
    ...somas,
    ticketMedio:
      quantidadePedidos === 0 ? 0 : Math.floor(faturamento / quantidadePedidos),
  };
}

function diasDoMes(mes: string): string[] {
  const [ano, numero] = mes.split('-').map(Number);
  const ultimo = new Date(Date.UTC(ano, numero, 0)).getUTCDate();
  return Array.from(
    { length: ultimo },
    (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`,
  );
}

/**
 * Faturamento do mês (`AAAA-MM`): uma linha por dia, dias vazios com zero, e o total do mês somado dos dias
 * (RF13, E5-2 a E5-4). O ticket médio do mês é calculado com os números do mês, não pela média dos dias.
 */
export function montarFaturamentoMes(
  mes: string,
  somasPorDia: readonly SomaDoDia[],
): FaturamentoMes {
  const somaDe = new Map(somasPorDia.map((soma) => [soma.dia, soma]));
  const dias: FaturamentoDia[] = diasDoMes(mes).map((dia) => ({
    dia,
    ...numeros({ ...SEM_PEDIDOS, ...somaDe.get(dia) }),
  }));
  const totalMes = numeros(
    dias.reduce<Somas>(
      (total, dia) => ({
        faturamento: total.faturamento + dia.faturamento,
        taxasEntrega: total.taxasEntrega + dia.taxasEntrega,
        quantidadePedidos: total.quantidadePedidos + dia.quantidadePedidos,
      }),
      SEM_PEDIDOS,
    ),
  );
  return { mes, totalMes, dias };
}
