import { achouDocumento } from '../../../../compartilhado/banco/achou-documento';
import { removeuUmDocumento } from '../../../../compartilhado/banco/removeu-um-documento';
import { traduzirChaveDuplicada } from '../../../../compartilhado/banco/chave-duplicada';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import {
  UsoDoClienteJaReservado,
  type RepositorioUsosCupom,
  type UsoCupom,
} from '../../aplicacao/portas/repositorio-usos-cupom.porta';
import type { DocumentoUsoCupom } from './usos-cupom.esquema';

/** Toda operação filtra por tenantId: uso de outra loja é como se não existisse (RNF14). */
export class RepositorioUsosCupomMongodb
  extends RepositorioMongoose<DocumentoUsoCupom>
  implements RepositorioUsosCupom
{
  async clienteJaUsou(
    tenantId: TenantId,
    cupomId: string,
    clienteWhatsapp: string,
  ): Promise<boolean> {
    return achouDocumento(
      await this.modelo.exists({ tenantId, cupomId, clienteWhatsapp }),
    );
  }

  /** O índice de um uso por cliente é identificado pela última chave, `clienteWhatsapp`. */
  async inserir(tenantId: TenantId, uso: UsoCupom): Promise<void> {
    try {
      await this.modelo.create([{ ...uso, tenantId }]);
    } catch (erro) {
      throw traduzirChaveDuplicada(erro, {
        clienteWhatsapp: () => new UsoDoClienteJaReservado(),
      });
    }
  }

  async removerDoPedido(
    tenantId: TenantId,
    pedidoId: string,
  ): Promise<boolean> {
    return removeuUmDocumento(
      await this.modelo.deleteOne({ tenantId, pedidoId }),
    );
  }

  async removerWhatsappDosPedidos(
    tenantId: TenantId,
    pedidoIds: readonly string[],
  ): Promise<void> {
    await this.modelo.updateMany(
      { tenantId, pedidoId: { $in: pedidoIds } },
      { $unset: { clienteWhatsapp: '' } },
    );
  }

  async removerDoCupom(tenantId: TenantId, cupomId: string): Promise<void> {
    await this.modelo.deleteMany({ tenantId, cupomId });
  }
}
