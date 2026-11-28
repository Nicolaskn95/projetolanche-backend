import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import {
  UsoDoClienteJaReservado,
  type RepositorioUsosCupom,
  type UsoCupom,
} from '../../src/modulos/cupons/aplicacao/portas/repositorio-usos-cupom.porta';

/** Usos de cupom em memória, com os dois índices únicos da seção 4.15 (o de cliente, parcial). */
export class RepositorioUsosCupomMemoria implements RepositorioUsosCupom {
  usos: (UsoCupom & { readonly tenantId: TenantId })[] = [];

  clienteJaUsou(
    tenantId: TenantId,
    cupomId: string,
    clienteWhatsapp: string,
  ): Promise<boolean> {
    return Promise.resolve(
      this.usos.some(
        (u) =>
          u.tenantId === tenantId &&
          u.cupomId === cupomId &&
          u.clienteWhatsapp === clienteWhatsapp,
      ),
    );
  }

  /** Como os dois índices únicos: o de pedido lança o erro do banco; o de cliente, UsoDoClienteJaReservado. */
  inserir(tenantId: TenantId, uso: UsoCupom): Promise<void> {
    const daLoja = this.usos.filter((u) => u.tenantId === tenantId);
    if (daLoja.some((u) => u.pedidoId === uso.pedidoId)) {
      return Promise.reject(
        Object.assign(new Error('E11000'), { code: 11000 }),
      );
    }
    const clienteRepetido = daLoja.some(
      (u) =>
        uso.umUsoPorCliente &&
        u.umUsoPorCliente &&
        u.cupomId === uso.cupomId &&
        u.clienteWhatsapp === uso.clienteWhatsapp,
    );
    if (clienteRepetido) return Promise.reject(new UsoDoClienteJaReservado());
    this.usos.push({ ...uso, tenantId });
    return Promise.resolve();
  }

  removerDoPedido(tenantId: TenantId, pedidoId: string): Promise<boolean> {
    return Promise.resolve(
      this.remover(
        (u) => u.tenantId === tenantId && u.pedidoId === pedidoId,
      ) === 1,
    );
  }

  removerDoCupom(tenantId: TenantId, cupomId: string): Promise<void> {
    this.remover((u) => u.tenantId === tenantId && u.cupomId === cupomId);
    return Promise.resolve();
  }

  private remover(alvo: (uso: UsoCupom & { tenantId: TenantId }) => boolean) {
    const antes = this.usos.length;
    this.usos = this.usos.filter((u) => !alvo(u));
    return antes - this.usos.length;
  }
}
