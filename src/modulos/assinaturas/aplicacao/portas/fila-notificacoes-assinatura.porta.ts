import type { NotificacaoAssinatura } from './cobranca-assinatura.porta';

/**
 * Produtor da fila `webhooks-assinatura` (seção 11.41): o webhook responde na hora e o job faz o
 * trabalho (RNF02). Falha ao enfileirar lança, para o Mercado Pago tentar de novo.
 */
export interface FilaNotificacoesAssinatura {
  enfileirar(notificacao: NotificacaoAssinatura): Promise<void>;
}

export const FILA_NOTIFICACOES_ASSINATURA = Symbol(
  'FILA_NOTIFICACOES_ASSINATURA',
);
