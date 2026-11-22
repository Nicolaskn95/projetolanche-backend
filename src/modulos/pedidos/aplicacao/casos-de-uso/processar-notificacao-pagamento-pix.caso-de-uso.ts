import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type {
  NotificacaoDePagamento,
  PagamentosPix,
} from '../../../pagamentos/aplicacao/portas/pagamentos-pix.porta';
import type { PagamentoDaNotificacao } from '../../../pagamentos/aplicacao/portas/repositorio-pagamentos.porta';
import { decidirPagamentoConsultado } from '../../../pagamentos/dominio/decisao-pagamento';
import type { Pedido } from '../../dominio/pedido';
import type { AgendadorPix } from '../portas/agendador-pix.porta';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';
import type { ConfirmarPagamentoPix } from './confirmar-pagamento-pix.caso-de-uso';

/** O que o job fez, para o consumidor registrar no log (RNF13): nunca o corpo nem dado do cliente. */
export type ResultadoNotificacao =
  | { readonly tipo: 'confirmado' }
  | { readonly tipo: 'estorno_agendado' }
  | { readonly tipo: 'sem_efeito' }
  | { readonly tipo: 'cobranca_sem_pedido' }
  | {
      readonly tipo: 'sem_credenciais' | 'valor_divergente';
      readonly tenantId: TenantId;
      readonly numeroPedido: number;
    };

const SEM_EFEITO: ResultadoNotificacao = { tipo: 'sem_efeito' };

/**
 * Job `notificacao-pagamento` (seção 11.17): acha o pagamento, pergunta ao provedor, decide pela
 * tabela do domínio e confirma ou estorna o pagamento tardio. Toda mudança é condicional à
 * situação lida, então repetir a notificação ou processá-la em paralelo muda o pedido uma vez
 * (RNF10). Provedor fora lança, para o job ser repetido.
 */
export class ProcessarNotificacaoPagamentoPix {
  constructor(
    private readonly pagamentos: Pick<
      PagamentosPix,
      | 'buscarPorIdExternoDaNotificacao'
      | 'consultarNoProvedor'
      | 'mudarSituacao'
    >,
    private readonly pedidos: Pick<RepositorioPedidos, 'buscar'>,
    private readonly confirmar: Pick<ConfirmarPagamentoPix, 'executar'>,
    private readonly agendador: Pick<AgendadorPix, 'agendarEstorno'>,
    private readonly relogio: Relogio,
  ) {}

  async executar({
    provedor,
    idExterno,
  }: NotificacaoDePagamento): Promise<ResultadoNotificacao> {
    const pagamento = await this.pagamentos.buscarPorIdExternoDaNotificacao(
      provedor,
      idExterno,
    );
    if (pagamento === null) return { tipo: 'cobranca_sem_pedido' };
    const pedido = await this.pedidos.buscar(
      pagamento.tenantId,
      pagamento.pedidoId,
    );
    if (pedido === null) return { tipo: 'cobranca_sem_pedido' };
    return this.decidir(pagamento, pedido);
  }

  private async decidir(
    pagamento: PagamentoDaNotificacao,
    pedido: Pedido,
  ): Promise<ResultadoNotificacao> {
    const { tenantId } = pagamento;
    const consulta = await this.pagamentos.consultarNoProvedor(
      tenantId,
      pagamento.idExterno,
      pagamento.idConta,
    );
    const alerta = { tenantId, numeroPedido: pedido.numero };
    if (consulta.tipo === 'sem_credenciais') {
      return { tipo: 'sem_credenciais', ...alerta };
    }
    const decisao = decidirPagamentoConsultado(
      pagamento.situacao,
      consulta.consultado,
      pagamento.valor,
    );
    if (decisao === 'valor_divergente') {
      return { tipo: 'valor_divergente', ...alerta };
    }
    if (decisao === 'confirmar') {
      const confirmou = await this.confirmar.executar(
        tenantId,
        pagamento,
        pedido,
      );
      return confirmou ? { tipo: 'confirmado' } : SEM_EFEITO;
    }
    if (decisao === 'estornar_tardio') {
      return this.estornarTardio(pagamento, pedido);
    }
    return SEM_EFEITO;
  }

  /** Pagamento `expirado` ou `cancelado` que o provedor aprovou: devolve o dinheiro (seção 5.4). */
  private async estornarTardio(
    { tenantId, id, situacao }: PagamentoDaNotificacao,
    pedido: Pedido,
  ): Promise<ResultadoNotificacao> {
    const mudou = await this.pagamentos.mudarSituacao(tenantId, id, {
      de: situacao,
      para: 'estorno_pendente',
      em: this.relogio.agora(),
    });
    if (!mudou) return SEM_EFEITO;
    await this.agendador.agendarEstorno(tenantId, id, pedido.numero);
    return { tipo: 'estorno_agendado' };
  }
}
