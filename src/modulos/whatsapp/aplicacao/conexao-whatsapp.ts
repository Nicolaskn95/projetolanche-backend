import { createHash } from 'node:crypto';

import {
  rotaReceberWebhookWhatsappEvolution,
  type ConexaoWhatsapp,
} from '../../../contratos';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type { WhatsappLoja } from '../../lojas/dominio/whatsapp-loja';

function dataIso(data: Date | null): string | null {
  return data === null ? null : data.toISOString();
}

/** A situação da conexão como o painel a vê (seção 11.22, RF30). */
export function conexaoWhatsappDe(whatsapp: WhatsappLoja): ConexaoWhatsapp {
  return {
    situacao: whatsapp.situacao,
    numero: whatsapp.numero,
    conectadoEm: dataIso(whatsapp.conectadoEm),
    caiuEm: dataIso(whatsapp.caiuEm),
  };
}

/** Nome da instância da loja na Evolution API (seção 11.21, RNF04). */
export function nomeInstanciaWhatsapp(tenantId: TenantId): string {
  return `loja-${tenantId}`;
}

/** SHA-256 em hexadecimal do token do webhook (seção 11.22, RNF08). */
export function hashTokenWebhook(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** URL do webhook enviada à Evolution API: `EVOLUTION_URL_RETORNO` + caminho do contrato com o token. */
export function urlWebhookWhatsapp(urlRetorno: string, token: string): string {
  return (
    urlRetorno +
    rotaReceberWebhookWhatsappEvolution.caminho.replace(':tokenWebhook', token)
  );
}
