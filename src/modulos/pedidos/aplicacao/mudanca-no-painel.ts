import type { PedidoPainel } from '../../../contratos';
import type { UnidadeTrabalho } from '../../../compartilhado/banco/unidade-trabalho.porta';
import type { Relogio } from '../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import {
  pedidoNaoEncontrado,
  transicaoInvalida,
} from '../dominio/erros-pedido';
import { comMudanca, type MudancaDeStatus } from '../dominio/mudanca-status';
import type { Pedido } from '../dominio/pedido';
import {
  EncerramentoNaoAplicado,
  gravarEncerramento,
  type CuponsDoEncerramento,
  type PagamentosDoEncerramento,
} from './gravacao-do-encerramento';
import {
  agendarAvisoDeCancelamentoAoEntregador,
  agendarMensagemDaMudanca,
  agendarMensagemDoEntregador,
} from './mensagem-ao-cliente';
import { comPagamento, type PedidoComPagamento } from './pagamento-do-pedido';
import { pedidoPainelDe } from './pedido-painel';
import type { AgendadorMensagens } from './portas/agendador-mensagens.porta';
import type { AgendadorPix } from './portas/agendador-pix.porta';
import type { NotificadorPedidos } from './portas/notificador-pedidos.porta';
import type { RepositorioPedidos } from './portas/repositorio-pedidos.porta';

/** Monta a mudança a partir do pedido lido e do instante, pela máquina de estados do domínio. */
export type MontarMudanca = (
  pedido: Pedido,
  em: Date,
) => MudancaDeStatus | Promise<MudancaDeStatus>;

async function paraOPainel(
  mudado: Promise<PedidoComPagamento>,
): Promise<PedidoPainel> {
  const { pedido, pagamento } = await mudado;
  return pedidoPainelDe(pedido, pagamento);
}

/**
 * Mudança de status pelo lojista e, com `encerrado`, pelo prazo de aceite vencido (RF37) (ARQUITETURA.md, seção 11.11): lê o pedido da loja, confere a
 * transição no domínio e grava com atualização condicional ao status lido. Se outra requisição mudou
 * o pedido no meio, nada é gravado e a resposta é TRANSICAO_STATUS_INVALIDA com o status de agora;
 * por isso dois avanços simultâneos deixam um só registro no histórico. O aviso sai depois da gravação.
 */
export class MudancaNoPainel {
  constructor(
    private readonly pedidos: RepositorioPedidos,
    private readonly relogio: Relogio,
    private readonly notificador: NotificadorPedidos,
    private readonly pagamentos: PagamentosDoEncerramento,
    private readonly unidade: UnidadeTrabalho,
    private readonly agendador: AgendadorPix,
    private readonly mensagens: AgendadorMensagens,
    private readonly cupons: CuponsDoEncerramento,
  ) {}

  mudar(
    tenantId: TenantId,
    pedidoId: string,
    montar: MontarMudanca,
  ): Promise<PedidoPainel> {
    return paraOPainel(
      this.aplicar(tenantId, pedidoId, montar, async (pedido, mudanca) => {
        if (!(await this.pedidos.mudarStatus(tenantId, pedido.id, mudanca))) {
          throw new EncerramentoNaoAplicado();
        }
        return null;
      }),
    );
  }

  /**
   * Recusa ou cancelamento (RF26): o pedido PIX pago tem o pagamento mudado para `estorno_pendente`
   * na mesma transação e o estorno agendado depois dela (seção 11.19).
   */
  encerrar(
    tenantId: TenantId,
    pedidoId: string,
    montar: MontarMudanca,
  ): Promise<PedidoPainel> {
    return paraOPainel(this.encerrado(tenantId, pedidoId, montar));
  }

  /**
   * O mesmo encerramento, devolvendo o pedido mudado e o pagamento: o cancelamento automático avisa
   * mais uma vez depois (RF38).
   */
  encerrado(
    tenantId: TenantId,
    pedidoId: string,
    montar: MontarMudanca,
  ): Promise<PedidoComPagamento> {
    return this.aplicar(tenantId, pedidoId, montar, async (pedido, mudanca) => {
      const { estornar } = await gravarEncerramento(
        this.unidade,
        this.pedidos,
        this.pagamentos,
        this.cupons,
        tenantId,
        pedido,
        mudanca,
      );
      return estornar;
    });
  }

  private async aplicar(
    tenantId: TenantId,
    pedidoId: string,
    montar: MontarMudanca,
    gravar: (
      pedido: Pedido,
      mudanca: MudancaDeStatus,
    ) => Promise<string | null>,
  ): Promise<PedidoComPagamento> {
    const pedido = await this.daLoja(tenantId, pedidoId);
    const mudanca = await montar(pedido, this.relogio.agora());
    const estornar = await this.gravarOuRecusar(tenantId, pedido, () =>
      gravar(pedido, mudanca),
    );
    if (estornar !== null) {
      await this.agendador.agendarEstorno(tenantId, estornar, pedido.numero);
    }
    const mudado = comMudanca(pedido, mudanca);
    const { pagamento } = await comPagamento(this.pagamentos, tenantId, mudado);
    this.notificador.pedidoAtualizado(tenantId, mudado, pagamento);
    await agendarMensagemDaMudanca(
      this.mensagens,
      tenantId,
      pedido,
      mudanca.registro.status,
    );
    await agendarMensagemDoEntregador(
      this.mensagens,
      tenantId,
      pedido,
      mudanca,
    );
    await agendarAvisoDeCancelamentoAoEntregador(
      this.mensagens,
      tenantId,
      pedido,
      mudanca,
    );
    return { pedido: mudado, pagamento };
  }

  /** Mudança que não valeu: TRANSICAO_STATUS_INVALIDA com o status de agora. */
  private async gravarOuRecusar(
    tenantId: TenantId,
    pedido: Pedido,
    gravar: () => Promise<string | null>,
  ): Promise<string | null> {
    try {
      return await gravar();
    } catch (erro) {
      if (!(erro instanceof EncerramentoNaoAplicado)) throw erro;
      throw transicaoInvalida((await this.daLoja(tenantId, pedido.id)).status);
    }
  }

  /** Pedido de outra loja ou inexistente: PEDIDO_NAO_ENCONTRADO (RNF14). */
  private async daLoja(tenantId: TenantId, pedidoId: string): Promise<Pedido> {
    const pedido = await this.pedidos.buscar(tenantId, pedidoId);
    if (pedido === null) throw pedidoNaoEncontrado();
    return pedido;
  }
}
