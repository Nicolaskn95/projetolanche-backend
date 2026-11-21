import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { TokensAleatorios } from '../../src/compartilhado/tokens/tokens-aleatorios.porta';
import type { NotificadorPedidos } from '../../src/modulos/pedidos/aplicacao/portas/notificador-pedidos.porta';
import type { RepositorioContadores } from '../../src/modulos/pedidos/aplicacao/portas/repositorio-contadores.porta';
import {
  ChaveIdempotenciaJaUsada,
  type RepositorioPedidos,
} from '../../src/modulos/pedidos/aplicacao/portas/repositorio-pedidos.porta';
import type {
  Pedido,
  PedidoNovo,
} from '../../src/modulos/pedidos/dominio/pedido';
import { proximoId } from './ids';

/** Pedidos em memória, com a chave de idempotência única por loja, como o índice do MongoDB. */
export class RepositorioPedidosMemoria implements RepositorioPedidos {
  pedidos: (Pedido & { readonly tenantId: TenantId })[] = [];

  /** Chamado antes de cada gravação; o teste o usa para simular outra requisição gravando antes. */
  aoGravar: () => void = () => undefined;

  buscarPorChaveIdempotencia(
    tenantId: TenantId,
    chaveIdempotencia: string,
  ): Promise<Pedido | null> {
    const pedido = this.pedidos.find(
      (p) =>
        p.tenantId === tenantId && p.chaveIdempotencia === chaveIdempotencia,
    );
    return Promise.resolve(pedido === undefined ? null : semTenant(pedido));
  }

  async inserir(tenantId: TenantId, pedido: PedidoNovo): Promise<Pedido> {
    this.aoGravar();
    if (
      await this.buscarPorChaveIdempotencia(tenantId, pedido.chaveIdempotencia)
    ) {
      throw new ChaveIdempotenciaJaUsada();
    }
    const gravado = {
      ...pedido,
      id: proximoId(),
      criadoEm: new Date('2026-11-20T22:00:00.000Z'),
    };
    this.pedidos.push({ ...gravado, tenantId });
    return gravado;
  }
}

function semTenant({
  tenantId: _tenantId,
  ...pedido
}: Pedido & { readonly tenantId: TenantId }): Pedido {
  return pedido;
}

/** Um contador por loja, começando em 1. */
export class RepositorioContadoresMemoria implements RepositorioContadores {
  readonly valores = new Map<TenantId, number>();

  aoGravar: () => void = () => undefined;

  proximoNumeroPedido(tenantId: TenantId): Promise<number> {
    this.aoGravar();
    const valor = (this.valores.get(tenantId) ?? 0) + 1;
    this.valores.set(tenantId, valor);
    return Promise.resolve(valor);
  }
}

/** Guarda o que foi avisado, para o teste conferir. */
export class NotificadorPedidosMemoria implements NotificadorPedidos {
  readonly recebidos: Pedido[] = [];

  /** Chamado a cada aviso; o teste o usa para ver se o aviso ocorre fora da transação. */
  aoAvisar: () => void = () => undefined;

  pedidoRecebido(pedido: Pedido): void {
    this.aoAvisar();
    this.recebidos.push(pedido);
  }
}

/** Tokens previsíveis: `<prefixo>-1`, `<prefixo>-2`... */
export class TokensAleatoriosFalso implements TokensAleatorios {
  private gerados = 0;

  constructor(private readonly prefixo = 'token') {}

  gerar(): string {
    this.gerados += 1;
    return `${this.prefixo}-${this.gerados}`;
  }
}
