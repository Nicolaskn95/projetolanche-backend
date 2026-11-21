import type { HydratedDocument } from 'mongoose';

import { traduzirChaveDuplicada } from '../../../../compartilhado/banco/chave-duplicada';
import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import {
  ChaveIdempotenciaJaUsada,
  type RepositorioPedidos,
} from '../../aplicacao/portas/repositorio-pedidos.porta';
import type { Pedido, PedidoNovo } from '../../dominio/pedido';
import type { DocumentoPedido } from './pedidos.esquema';

function paraPedido(documento: HydratedDocument<DocumentoPedido>): Pedido {
  const {
    _id,
    tenantId: _tenantId,
    cupom: _cupom,
    entregadorId: _entregadorId,
    atualizadoEm: _atualizadoEm,
    ...pedido
  } = documento.toObject({ flattenObjectIds: true });
  return { ...pedido, id: _id };
}

/** Toda consulta filtra por tenantId: pedido de outra loja é como se não existisse (RNF14). */
export class RepositorioPedidosMongodb
  extends RepositorioMongoose<DocumentoPedido>
  implements RepositorioPedidos
{
  async buscarPorChaveIdempotencia(
    tenantId: TenantId,
    chaveIdempotencia: string,
  ): Promise<Pedido | null> {
    return converterSeExiste(
      await this.modelo.findOne({ tenantId, chaveIdempotencia }),
      paraPedido,
    );
  }

  /** O índice único identificado pela última chave, `chaveIdempotencia` (ARQUITETURA.md, 11.10). */
  async inserir(tenantId: TenantId, pedido: PedidoNovo): Promise<Pedido> {
    try {
      const [criado] = await this.modelo.create([
        {
          ...pedido,
          itens: [...pedido.itens],
          historicoStatus: [...pedido.historicoStatus],
          tenantId,
        },
      ]);
      return paraPedido(criado);
    } catch (erro) {
      throw traduzirChaveDuplicada(erro, {
        chaveIdempotencia: () => new ChaveIdempotenciaJaUsada(),
      });
    }
  }
}
