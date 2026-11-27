import type { ContagemEntregasPeriodo } from '../../../contratos';
import { inicioDoDia } from './tempo-pedido';

const MILISSEGUNDOS_DIA = 24 * 60 * 60 * 1000;

/** O entregador da loja como a contagem o lê (cadastro atual). */
export interface EntregadorDaLoja {
  readonly id: string;
  readonly nome: string;
  readonly ativo: boolean;
}

/** Entregas concluídas de um entregador no período, como o repositório de pedidos agrega. */
export interface TotalDeEntregas {
  readonly entregadorId: string;
  readonly entregasConcluidas: number;
}

/**
 * Intervalo UTC `[inicioUtc, fimExclusivoUtc)` dos dias civis `dataInicio` a `dataFim` (`AAAA-MM-DD`)
 * no fuso `FUSO_HORARIO_PADRAO` (E4-4 a). O meio-dia UTC cai no mesmo dia civil de São Paulo, então
 * o dia seguinte é sempre a data mais 24 horas.
 */
export function intervaloDoPeriodo(
  dataInicio: string,
  dataFim: string,
): { inicioUtc: Date; fimExclusivoUtc: Date } {
  const meioDia = (data: string) => new Date(`${data}T12:00:00.000Z`);
  return {
    inicioUtc: inicioDoDia(meioDia(dataInicio)),
    fimExclusivoUtc: inicioDoDia(
      new Date(meioDia(dataFim).getTime() + MILISSEGUNDOS_DIA),
    ),
  };
}

/** Todos os entregadores da loja, na ordem recebida, com 0 para quem não concluiu entrega (RF28). */
export function contagemDoPeriodo(
  dataInicio: string,
  dataFim: string,
  entregadores: readonly EntregadorDaLoja[],
  totais: readonly TotalDeEntregas[],
): ContagemEntregasPeriodo {
  return {
    dataInicio,
    dataFim,
    entregadores: entregadores.map(({ id, nome, ativo }) => ({
      entregadorId: id,
      nome,
      ativo,
      entregasConcluidas: totais
        .filter((total) => total.entregadorId === id)
        .reduce((soma, total) => soma + total.entregasConcluidas, 0),
    })),
  };
}
