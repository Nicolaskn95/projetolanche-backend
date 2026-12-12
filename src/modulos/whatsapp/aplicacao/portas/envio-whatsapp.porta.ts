import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/** O que aconteceu com um envio (seção 11.24): erro esperado nunca lança. */
export type ResultadoEnvioWhatsapp =
  | 'enviada'
  | 'sem_conexao'
  | 'numero_invalido'
  | 'indisponivel'
  /** O texto pode ter saído: repetir duplicaria a mensagem. */
  | 'sem_confirmacao';

/**
 * Porta exportada pelo módulo `whatsapp` aos demais (ARQUITETURA-BACKEND.md, seção 2.8): envia um
 * texto pelo WhatsApp da loja. Nunca grava o texto nem o telefone em log (RNF13).
 */
export interface EnvioWhatsapp {
  /** `telefone` com DDD, como o cliente o informou; a conversão para o formato do provedor é daqui. */
  enviar(
    tenantId: TenantId,
    telefone: string,
    texto: string,
  ): Promise<ResultadoEnvioWhatsapp>;
}

export const ENVIO_WHATSAPP = Symbol('ENVIO_WHATSAPP');
