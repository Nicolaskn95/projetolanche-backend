import type { CriarPedidoEntrada } from '../../../contratos';
import type { UnidadeTrabalho } from '../../../compartilhado/banco/unidade-trabalho.porta';
import type { Relogio } from '../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type { TokensAleatorios } from '../../../compartilhado/tokens/tokens-aleatorios.porta';
import type { Clientes } from '../../clientes/aplicacao/portas/clientes.porta';
import {
  novoPedido,
  type Pedido,
  type PedidoConferido,
} from '../dominio/pedido';
import type { RepositorioContadores } from './portas/repositorio-contadores.porta';
import type { RepositorioPedidos } from './portas/repositorio-pedidos.porta';

/**
 * Passo 9 da seção 11.10 do ARQUITETURA.md: número, cliente e pedido numa única transação.
 * O trabalho pode ser repetido em conflito de escrita (dois pedidos na mesma loja disputam o
 * contador), por isso o instante e o token são definidos antes e nada nele sai do banco.
 */
export class GravacaoPedido {
  constructor(
    private readonly unidade: UnidadeTrabalho,
    private readonly contadores: RepositorioContadores,
    private readonly clientes: Clientes,
    private readonly pedidos: RepositorioPedidos,
    private readonly tokens: TokensAleatorios,
    private readonly relogio: Relogio,
  ) {}

  gravar(
    tenantId: TenantId,
    { cliente, chaveIdempotencia }: CriarPedidoEntrada,
    conferido: PedidoConferido,
  ): Promise<Pedido> {
    const instante = this.relogio.agora();
    const tokenAcompanhamento = this.tokens.gerar();
    return this.unidade.executar(async () => {
      const numero = await this.contadores.proximoNumeroPedido(tenantId);
      const clienteId = await this.clientes.registrarPedido(
        tenantId,
        { ...cliente, endereco: conferido.endereco },
        instante,
      );
      return this.pedidos.inserir(
        tenantId,
        novoPedido({
          conferido,
          numero,
          clienteId,
          cliente,
          tokenAcompanhamento,
          chaveIdempotencia,
          instante,
        }),
      );
    });
  }
}
