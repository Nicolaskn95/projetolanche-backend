import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { AvisoDeVencimento } from '../../dominio/situacao-da-loja';

/**
 * Produtor do job `aviso-assinatura` na fila `envio-email` (seção 11.41): só o `tenantId`, o tipo e
 * as datas; o e-mail do lojista é lido pelo consumidor, no módulo autenticacao (RNF13).
 */
export interface FilaAvisosAssinatura {
  enfileirar(tenantId: TenantId, aviso: AvisoDeVencimento): Promise<void>;
}

export const FILA_AVISOS_ASSINATURA = Symbol('FILA_AVISOS_ASSINATURA');
