import type { NotificacaoDePagamento } from './pagamentos-pix.porta';

/**
 * Produtor da fila `webhooks-pix` (seção 11.20): o trabalho de uma notificação vai para a fila, e
 * o webhook responde na hora (RNF02). Falha ao enfileirar lança, para o provedor tentar de novo.
 */
export interface FilaNotificacoesPix {
  enfileirar(notificacao: NotificacaoDePagamento): Promise<void>;
}

export const FILA_NOTIFICACOES_PIX = Symbol('FILA_NOTIFICACOES_PIX');
