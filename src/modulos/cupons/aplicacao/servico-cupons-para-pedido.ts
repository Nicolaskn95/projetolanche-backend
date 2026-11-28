import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import {
  avaliarCupom,
  normalizarCodigoCupom,
  type AvaliacaoCupom,
} from '../dominio/cupom';
import type {
  CuponsParaPedido,
  PedidoParaCupom,
} from './portas/cupons-para-pedido.porta';
import type { RepositorioCupons } from './portas/repositorio-cupons.porta';

/** Avalia o cupom da loja pelo código digitado; cupom de outra loja é "não encontrado" (RNF14). */
export class ServicoCuponsParaPedido implements CuponsParaPedido {
  constructor(private readonly repositorio: RepositorioCupons) {}

  async avaliar(
    tenantId: TenantId,
    { codigo, subtotal }: PedidoParaCupom,
    instante: Date,
  ): Promise<AvaliacaoCupom> {
    const cupom = await this.repositorio.buscarPorCodigo(
      tenantId,
      normalizarCodigoCupom(codigo),
    );
    return avaliarCupom(cupom, subtotal, instante);
  }
}
