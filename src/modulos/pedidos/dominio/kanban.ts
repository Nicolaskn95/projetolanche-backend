import { COLUNAS_KANBAN, type StatusPedido } from '../../../contratos';
import { inicioDoDia } from './tempo-pedido';

/**
 * O que a lista do Kanban traz (seção 5.1; ARQUITETURA.md, seção 11.11): os pedidos nos status das
 * colunas em andamento e os concluídos desde 00:00 de hoje no fuso da loja (dúvida E2-3).
 */
export interface FiltroKanban {
  readonly emAndamento: readonly StatusPedido[];
  readonly concluidosDesde: Date;
}

const EM_ANDAMENTO: readonly StatusPedido[] = COLUNAS_KANBAN.flatMap(
  (coluna) => coluna.status,
).filter((status) => status !== 'concluido');

export function filtroKanban(agora: Date): FiltroKanban {
  return { emAndamento: EM_ANDAMENTO, concluidosDesde: inicioDoDia(agora) };
}
