import type { CriarPedidoEntrada } from '../../../contratos';
import type { UnidadeTrabalho } from '../../../compartilhado/banco/unidade-trabalho.porta';
import type { Relogio } from '../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type { TokensAleatorios } from '../../../compartilhado/tokens/tokens-aleatorios.porta';
import type { Clientes } from '../../clientes/aplicacao/portas/clientes.porta';
import type { PagamentosPix } from '../../pagamentos/aplicacao/portas/pagamentos-pix.porta';
import { pixIndisponivel } from '../../pagamentos/dominio/erros-pagamentos';
import type { CobrancaGerada } from '../../pagamentos/dominio/pagamento-pix';
import {
  novoPedido,
  type Pedido,
  type PedidoConferido,
} from '../dominio/pedido';
import type { RepositorioContadores } from './portas/repositorio-contadores.porta';
import type { RepositorioPedidos } from './portas/repositorio-pedidos.porta';

/**
 * Passo 9 das seções 11.10 e 11.16 do ARQUITETURA.md: número, cliente, pedido e, no PIX, o
 * pagamento, numa única transação. O trabalho pode ser repetido em conflito de escrita (dois pedidos
 * na mesma loja disputam o contador; o pedido PIX e a desconexão disputam a loja), por isso o
 * instante, o token e a cobrança são definidos antes e nada nele sai do banco.
 */
export class GravacaoPedido {
  constructor(
    private readonly unidade: UnidadeTrabalho,
    private readonly contadores: RepositorioContadores,
    private readonly clientes: Clientes,
    private readonly pedidos: RepositorioPedidos,
    private readonly pagamentos: Pick<PagamentosPix, 'registrar'>,
    private readonly tokens: TokensAleatorios,
    private readonly relogio: Relogio,
  ) {}

  /** `cobranca`: a do PIX, criada antes da transação; `null` nas outras formas. */
  gravar(
    tenantId: TenantId,
    { cliente, chaveIdempotencia }: CriarPedidoEntrada,
    conferido: PedidoConferido,
    cobranca: CobrancaGerada | null,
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
      const pedido = await this.pedidos.inserir(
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
      if (cobranca !== null) await this.registrar(tenantId, pedido, cobranca);
      return pedido;
    });
  }

  /**
   * A loja desconectou ou trocou de conta depois da cobrança: lança dentro do trabalho, e a
   * transação inteira é desfeita (seção 11.15, "Corrida com a criação do pedido PIX").
   */
  private async registrar(
    tenantId: TenantId,
    pedido: Pedido,
    cobranca: CobrancaGerada,
  ): Promise<void> {
    const registrou = await this.pagamentos.registrar(tenantId, {
      ...cobranca,
      pedidoId: pedido.id,
      valor: pedido.total,
    });
    if (!registrou) throw pixIndisponivel();
  }
}
