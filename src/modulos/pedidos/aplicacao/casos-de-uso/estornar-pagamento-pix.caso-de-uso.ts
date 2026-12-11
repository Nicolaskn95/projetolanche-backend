import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { PagamentosPix } from '../../../pagamentos/aplicacao/portas/pagamentos-pix.porta';
import type { PagamentoPix } from '../../../pagamentos/dominio/pagamento-pix';
import type { Pedido } from '../../dominio/pedido';
import type { NotificadorPedidos } from '../portas/notificador-pedidos.porta';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

/** O que o job fez, para o consumidor registrar no log (RNF13): nunca token nem Copia e Cola. */
export type ResultadoEstornoPix =
  | { readonly tipo: 'estornado' | 'sem_efeito' }
  | {
      readonly tipo: 'falhou';
      readonly tenantId: TenantId;
      readonly numeroPedido: number;
    };

const SEM_EFEITO: ResultadoEstornoPix = { tipo: 'sem_efeito' };

/**
 * Job `estornar-pagamento` (seção 11.19; RF26: "recusar um pedido pago gera o estorno"). Só age
 * em pagamento `estorno_pendente`. Estorno integral no provedor com a chave `estorno-<id>`: a
 * repetição do job não estorna duas vezes. Provedor fora ou estorno recusado lançam, e o BullMQ
 * repete (RNF02); credenciais recusadas ou loja sem conexão não adiantam repetir, então vão direto
 * a `estorno_falhou`. Toda mudança é condicional à situação lida (RNF10) e o aviso sai depois.
 */
export class EstornarPagamentoPix {
  constructor(
    private readonly pagamentos: Pick<
      PagamentosPix,
      'buscarPorId' | 'estornarNoProvedor' | 'mudarSituacao'
    >,
    private readonly pedidos: Pick<RepositorioPedidos, 'buscar'>,
    private readonly notificador: Pick<NotificadorPedidos, 'pedidoAtualizado'>,
    private readonly relogio: Relogio,
  ) {}

  async executar(
    tenantId: TenantId,
    pagamentoId: string,
  ): Promise<ResultadoEstornoPix> {
    const alvo = await this.pendenteDeEstorno(tenantId, pagamentoId);
    if (alvo === null) return SEM_EFEITO;
    const resposta = await this.pagamentos.estornarNoProvedor(
      tenantId,
      alvo.pagamento.id,
      alvo.pagamento.idExterno,
      alvo.pagamento.provedor,
      alvo.pagamento.idConta,
    );
    return this.concluir(
      tenantId,
      alvo,
      resposta.tipo === 'estornado' ? 'estornado' : 'estorno_falhou',
    );
  }

  /** Última tentativa esgotada (evento de falha do BullMQ): o estorno não foi feito. */
  async registrarFalha(
    tenantId: TenantId,
    pagamentoId: string,
  ): Promise<ResultadoEstornoPix> {
    const alvo = await this.pendenteDeEstorno(tenantId, pagamentoId);
    return alvo === null
      ? SEM_EFEITO
      : this.concluir(tenantId, alvo, 'estorno_falhou');
  }

  private async pendenteDeEstorno(
    tenantId: TenantId,
    pagamentoId: string,
  ): Promise<{ pagamento: PagamentoPix; pedido: Pedido } | null> {
    const pagamento = await this.pagamentos.buscarPorId(tenantId, pagamentoId);
    if (pagamento?.situacao !== 'estorno_pendente') return null;
    const pedido = await this.pedidos.buscar(tenantId, pagamento.pedidoId);
    return pedido === null ? null : { pagamento, pedido };
  }

  private async concluir(
    tenantId: TenantId,
    { pagamento, pedido }: { pagamento: PagamentoPix; pedido: Pedido },
    para: 'estornado' | 'estorno_falhou',
  ): Promise<ResultadoEstornoPix> {
    const mudou = await this.pagamentos.mudarSituacao(tenantId, pagamento.id, {
      de: 'estorno_pendente',
      para,
      em: this.relogio.agora(),
    });
    if (!mudou) return SEM_EFEITO;
    this.notificador.pedidoAtualizado(tenantId, pedido, {
      ...pagamento,
      situacao: para,
    });
    return para === 'estornado'
      ? { tipo: 'estornado' }
      : { tipo: 'falhou', tenantId, numeroPedido: pedido.numero };
  }
}
