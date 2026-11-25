import { atualizouUmDocumento } from '../../../../compartilhado/banco/atualizou-um-documento';
import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../compartilhado/tenant/tenant-id';
import type { ConexaoWhatsappLoja } from '../../aplicacao/portas/conexao-whatsapp-loja.porta';
import {
  whatsappLojaDe,
  type NovaSituacaoWhatsapp,
  type WhatsappLoja,
} from '../../dominio/whatsapp-loja';
import type { DocumentoLoja } from './lojas.esquema';

/**
 * Adaptador da porta `ConexaoWhatsappLoja` sobre `lojas.whatsapp` (RF30). Fica à parte do
 * `RepositorioLojasMongodb` porque `obter` já é, ali, o da conexão PIX.
 */
export class ConexaoWhatsappLojaMongodb
  extends RepositorioMongoose<DocumentoLoja>
  implements ConexaoWhatsappLoja
{
  async obter(tenantId: TenantId): Promise<WhatsappLoja | null> {
    return converterSeExiste(
      await this.modelo.findById(tenantId).lean(),
      (loja) => whatsappLojaDe(loja.whatsapp),
    );
  }

  async buscarPorTokenWebhook(
    hash: string,
  ): Promise<{ tenantId: TenantId; instancia: string | null } | null> {
    return converterSeExiste(
      await this.modelo
        .findOne({ 'whatsapp.tokenWebhookHash': hash })
        .select({ 'whatsapp.instancia': 1 })
        .lean(),
      (loja) => ({
        tenantId: tenantIdDe(loja._id.toString()),
        instancia: whatsappLojaDe(loja.whatsapp).instancia,
      }),
    );
  }

  async gravarToken(tenantId: TenantId, hash: string): Promise<void> {
    await this.modelo.updateOne(
      { _id: tenantId },
      { $set: { 'whatsapp.tokenWebhookHash': hash } },
    );
  }

  async gravarInstancia(
    tenantId: TenantId,
    instancia: string | null,
  ): Promise<void> {
    await this.modelo.updateOne(
      { _id: tenantId },
      { $set: { 'whatsapp.instancia': instancia } },
    );
  }

  async gravarSituacao(
    tenantId: TenantId,
    atualizadoEmLido: Date | null,
    nova: NovaSituacaoWhatsapp,
    instante: Date,
  ): Promise<boolean> {
    const resultado = await this.modelo.updateOne(
      { _id: tenantId, 'whatsapp.atualizadoEm': atualizadoEmLido },
      {
        $set: {
          'whatsapp.situacao': nova.situacao,
          'whatsapp.numero': nova.numero,
          'whatsapp.conectadoEm': nova.conectadoEm,
          'whatsapp.caiuEm': nova.caiuEm,
          'whatsapp.atualizadoEm': instante,
        },
      },
    );
    return atualizouUmDocumento(resultado);
  }

  async listarParaVarredura(): Promise<readonly TenantId[]> {
    const lojas = await this.modelo
      .find({ 'whatsapp.situacao': { $in: ['conectado', 'conectando'] } })
      .select({ _id: 1 })
      .lean();
    return lojas.map((loja) => tenantIdDe(loja._id.toString()));
  }
}
