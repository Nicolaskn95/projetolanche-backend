import type {
  CriarPedidoEntrada,
  EntregaPedidoEntrada,
  PedidoPublico,
} from '../../../../contratos';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { ResolucaoTenant } from '../../../../compartilhado/tenant/resolucao-tenant.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { CardapioParaPedido } from '../../../cardapio/aplicacao/portas/cardapio-para-pedido.porta';
import type { CuponsParaPedido } from '../../../cupons/aplicacao/portas/cupons-para-pedido.porta';
import type { CalcularEntregaRaio } from '../../../entregas/aplicacao/casos-de-uso/calcular-entrega-raio.caso-de-uso';
import type { LojaNoRaio } from '../../../entregas/aplicacao/loja-no-raio';
import type { ZonasEntrega } from '../../../entregas/aplicacao/portas/zonas-entrega.porta';
import type { ConfiguracaoPixParaCheckout } from '../../../pagamentos/aplicacao/portas/configuracao-pix-para-checkout.porta';
import type { ConfiguracaoEntregaLoja } from '../../../lojas/aplicacao/portas/configuracao-entrega-loja.porta';
import type { LojasParaPedido } from '../../../lojas/aplicacao/portas/lojas-para-pedido.porta';
import type { PagamentosPix } from '../../../pagamentos/aplicacao/portas/pagamentos-pix.porta';
import {
  cupomInvalido,
  descontoDoCupom,
  SEM_CUPOM,
  type DescontoDoPedido,
} from '../../dominio/cupom-do-pedido';
import type { MedicaoRaio } from '../../dominio/calculo-entrega';
import {
  cpfDaEntrada,
  descricaoDaCobranca,
} from '../../dominio/pagamento-do-pedido';
import {
  conferirCarrinho,
  conferirPedido,
  garantirLojaDisponivel,
  type ContextoDoPedido,
  type Pedido,
  type PedidoConferido,
} from '../../dominio/pedido';
import {
  CupomRecusadoNaGravacao,
  type GravacaoPedido,
} from '../gravacao-pedido';
import { comPagamento, type PedidoComPagamento } from '../pagamento-do-pedido';
import { pedidoPublicoDe } from '../pedido-publico';
import { agendarMensagemDaMudanca } from '../mensagem-ao-cliente';
import { agendarCancelamentoAutomatico } from '../agendamento-do-aceite';
import type { AgendadorCancelamento } from '../portas/agendador-cancelamento.porta';
import type { AgendadorMensagens } from '../portas/agendador-mensagens.porta';
import type { AgendadorPix } from '../portas/agendador-pix.porta';
import type { NotificadorPedidos } from '../portas/notificador-pedidos.porta';
import {
  ChaveIdempotenciaJaUsada,
  type RepositorioPedidos,
} from '../portas/repositorio-pedidos.porta';

/**
 * O contexto da conferência mais o nome da loja, para a descrição da cobrança PIX. O `raio` ainda
 * não está nele: só se mede a rota depois de a loja estar recebendo pedidos.
 */
type ContextoDaCriacao = Omit<ContextoDoPedido, 'raio'> & {
  readonly nome: string;
  /** A loja no modo raio, com o que o cálculo precisa; `null` no modo bairro. */
  readonly lojaNoRaio: LojaNoRaio | null;
};

/**
 * Cria o pedido (RF03 a RF06, RF16, RF18, RF20, RF25), na ordem das seções 11.10, 11.16 e 11.29 do
 * ARQUITETURA.md. Idempotente (RNF10): a chave já usada na loja devolve o pedido criado com ela,
 * sem conferir nada de novo, sem cobrar de novo e sem avisar o painel de novo. No PIX, a cobrança é
 * criada antes da transação (RNF02), a expiração é agendada depois dela e o painel não é avisado
 * (RF10: o pedido só aparece para o lojista depois de pago).
 */
export class CriarPedido {
  constructor(
    private readonly resolucao: ResolucaoTenant,
    private readonly pedidos: RepositorioPedidos,
    private readonly lojas: LojasParaPedido,
    private readonly zonas: ZonasEntrega,
    private readonly cardapio: CardapioParaPedido,
    private readonly gravacao: GravacaoPedido,
    private readonly notificador: NotificadorPedidos,
    private readonly pagamentos: Pick<
      PagamentosPix,
      'gerarCobranca' | 'buscarPorPedido'
    >,
    private readonly agendador: AgendadorPix,
    private readonly mensagens: AgendadorMensagens,
    private readonly cupons: Pick<CuponsParaPedido, 'avaliar'>,
    private readonly relogio: Relogio,
    private readonly configuracaoPix: ConfiguracaoPixParaCheckout,
    private readonly cancelamentos: AgendadorCancelamento,
    private readonly configuracaoEntrega: ConfiguracaoEntregaLoja,
    private readonly entregaRaio: Pick<CalcularEntregaRaio, 'calcularPara'>,
  ) {}

  async executar(
    slug: string,
    entrada: CriarPedidoEntrada,
  ): Promise<PedidoPublico> {
    const tenantId = await this.resolucao.porSlug(slug);
    const { pedido, pagamento } = await this.pedidoDaChave(tenantId, entrada);
    return pedidoPublicoDe(pedido, pagamento);
  }

  private async pedidoDaChave(
    tenantId: TenantId,
    entrada: CriarPedidoEntrada,
  ): Promise<PedidoComPagamento> {
    const existente = await this.pedidoGravado(tenantId, entrada);
    if (existente !== null) return existente;
    try {
      return await this.criar(tenantId, entrada);
    } catch (erro) {
      if (
        !(erro instanceof ChaveIdempotenciaJaUsada) &&
        !(erro instanceof CupomRecusadoNaGravacao)
      ) {
        throw erro;
      }
      // A transação desta foi desfeita. Outra requisição com a mesma chave pode ter gravado
      // primeiro, e o uso do cupom dela recusar o desta (seção 11.29): o pedido pela chave vem antes.
      const gravado = await this.pedidoGravado(tenantId, entrada);
      if (gravado !== null) return gravado;
      throw erro instanceof CupomRecusadoNaGravacao
        ? cupomInvalido(erro.motivo)
        : erro;
    }
  }

  private async pedidoGravado(
    tenantId: TenantId,
    { chaveIdempotencia }: CriarPedidoEntrada,
  ): Promise<PedidoComPagamento | null> {
    const pedido = await this.pedidos.buscarPorChave(tenantId, {
      chaveIdempotencia,
    });
    return pedido === null
      ? null
      : comPagamento(this.pagamentos, tenantId, pedido);
  }

  private async criar(
    tenantId: TenantId,
    entrada: CriarPedidoEntrada,
  ): Promise<PedidoComPagamento> {
    const lido = await this.lerContexto(tenantId, entrada);
    garantirLojaDisponivel(lido);
    const contexto = {
      ...lido,
      raio: await this.medirRaio(lido.lojaNoRaio, entrada.entrega),
    };
    const carrinho = conferirCarrinho(entrada, contexto);
    const desconto = await this.descontoDoCupom(
      tenantId,
      entrada,
      carrinho.subtotal,
    );
    const conferido = conferirPedido(
      carrinho,
      desconto,
      entrada.pagamento,
      contexto,
    );
    if (conferido.formaPagamento !== 'pix') {
      const pedido = await this.gravacao.gravar(
        tenantId,
        entrada,
        conferido,
        null,
      );
      this.notificador.pedidoRecebido(tenantId, pedido, null);
      await agendarMensagemDaMudanca(this.mensagens, tenantId, pedido, 'novo');
      await agendarCancelamentoAutomatico(this.cancelamentos, tenantId, pedido);
      return { pedido, pagamento: null };
    }
    return this.criarComPix(tenantId, entrada, conferido, contexto.nome);
  }

  /**
   * Passo 5 no modo raio (RF05, RF20, p9): a distância e a faixa do `pontoEntrega`, medidas antes da
   * transação, como a cobrança PIX (RNF02); `null` fora do raio e fora do Delivery no modo raio.
   * Serviço de rotas fora do ar vira a Estimativa por contingência dentro do cálculo.
   */
  private async medirRaio(
    loja: LojaNoRaio | null,
    entrega: EntregaPedidoEntrada,
  ): Promise<MedicaoRaio | null> {
    const pontoEntrega =
      entrega.tipo === 'delivery' ? entrega.pontoEntrega : null;
    if (loja === null || pontoEntrega == null) return null;
    const resultado = await this.entregaRaio.calcularPara(loja, pontoEntrega);
    return resultado.situacao === 'atendido' ? resultado : null;
  }

  /** Passo 6a (seção 11.29): o cupom sobre o subtotal do cardápio, com o WhatsApp do pedido. */
  private async descontoDoCupom(
    tenantId: TenantId,
    { cupom, cliente }: CriarPedidoEntrada,
    subtotal: number,
  ): Promise<DescontoDoPedido> {
    if (cupom == null) return SEM_CUPOM;
    const avaliacao = await this.cupons.avaliar(
      tenantId,
      { codigo: cupom.codigo, whatsapp: cliente.whatsapp, subtotal },
      this.relogio.agora(),
    );
    return descontoDoCupom(avaliacao, cupom.descontoEsperado);
  }

  /** Passos 8b a 10 da seção 11.16. */
  private async criarComPix(
    tenantId: TenantId,
    entrada: CriarPedidoEntrada,
    conferido: PedidoConferido,
    nomeLoja: string,
  ): Promise<PedidoComPagamento> {
    const cobranca = await this.pagamentos.gerarCobranca(tenantId, {
      valor: conferido.total,
      descricao: descricaoDaCobranca(nomeLoja),
      chaveIdempotencia: entrada.chaveIdempotencia,
      cpfPagador: cpfDaEntrada(entrada),
      nomePagador: entrada.cliente.nome,
    });
    const pedido = await this.gravacao.gravar(
      tenantId,
      entrada,
      conferido,
      cobranca,
    );
    const pagamento = await this.pagamentoGravado(tenantId, pedido);
    await this.agendador.agendarExpiracao(
      tenantId,
      pagamento.id,
      pagamento.expiraEm,
      pedido.numero,
    );
    return { pedido, pagamento };
  }

  private async pagamentoGravado(tenantId: TenantId, pedido: Pedido) {
    const pagamento = await this.pagamentos.buscarPorPedido(
      tenantId,
      pedido.id,
    );
    if (pagamento === null) {
      throw new Error('O pagamento gravado com o pedido não foi achado.');
    }
    return pagamento;
  }

  /**
   * A loja, a zona do Delivery e os produtos do carrinho: leituras indexadas e independentes,
   * feitas juntas (RNF02); a conferência depois segue a ordem da seção 11.10.
   */
  private async lerContexto(
    tenantId: TenantId,
    { entrega, itens }: CriarPedidoEntrada,
  ): Promise<ContextoDaCriacao> {
    const [loja, entregaDaLoja, pixDisponivel, zona, produtos] =
      await Promise.all([
        this.lojas.obter(tenantId),
        this.configuracaoEntrega.obter(tenantId),
        this.pixDisponivelDaLoja(tenantId),
        this.zonaDoDelivery(tenantId, entrega),
        this.cardapio.obterProdutos(
          tenantId,
          itens.map(({ produtoId }) => produtoId),
        ),
      ]);
    const lojaNoRaio =
      entregaDaLoja?.modoEntrega === 'raio' && entregaDaLoja.pontoLoja !== null
        ? { pontoLoja: entregaDaLoja.pontoLoja, faixas: entregaDaLoja.faixas }
        : null;
    return {
      ...loja,
      modoEntrega: lojaNoRaio === null ? 'bairro' : 'raio',
      lojaNoRaio,
      pixDisponivel,
      zona,
      produtos,
    };
  }

  /** A zona do endereço do Delivery (RF11); a Retirada não procura zona. */
  private async zonaDoDelivery(
    tenantId: TenantId,
    entrega: EntregaPedidoEntrada,
  ) {
    if (entrega.tipo !== 'delivery') return null;
    const { cidade, bairro } = entrega.endereco;
    return this.zonas.buscarPorLugar(tenantId, cidade, bairro);
  }

  /** Definição de PIX da plataforma lida a cada pedido, sem cache: desligar vale na hora (seção 11.40). */
  private async pixDisponivelDaLoja(tenantId: TenantId): Promise<boolean> {
    return this.lojas.pixDisponivel(
      tenantId,
      await this.configuracaoPix.obter(),
    );
  }
}
