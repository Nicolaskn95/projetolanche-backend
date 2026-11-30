import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import {
  avaliarCupom,
  MENSAGEM_CUPOM_ESGOTADO,
  MENSAGEM_CUPOM_JA_USADO,
  mensagemDescontoMudou,
  normalizarCodigoCupom,
  recusa,
  type AvaliacaoCupom,
  type Cupom,
} from '../dominio/cupom';
import type {
  CuponsParaPedido,
  PedidoParaCupom,
  ReservaDeCupom,
  ResultadoReserva,
} from './portas/cupons-para-pedido.porta';
import type { RepositorioCupons } from './portas/repositorio-cupons.porta';
import {
  UsoDoClienteJaReservado,
  type RepositorioUsosCupom,
  type UsoCupom,
} from './portas/repositorio-usos-cupom.porta';

const RESERVADO: ResultadoReserva = { tipo: 'reservado' };

/**
 * Avalia, reserva e devolve o uso do cupom da loja (seções 11.28 e 11.29); cupom de outra loja é
 * "não encontrado" e nenhum uso de outra loja é lido ou mudado (RNF14).
 */
export class ServicoCuponsParaPedido implements CuponsParaPedido {
  constructor(
    private readonly repositorio: RepositorioCupons,
    private readonly usos: RepositorioUsosCupom,
  ) {}

  async avaliar(
    tenantId: TenantId,
    { codigo, whatsapp, subtotal }: PedidoParaCupom,
    instante: Date,
  ): Promise<AvaliacaoCupom> {
    const cupom = await this.repositorio.buscarPorCodigo(
      tenantId,
      normalizarCodigoCupom(codigo),
    );
    return this.avaliarLido(tenantId, cupom, whatsapp, subtotal, instante);
  }

  async reservar(
    tenantId: TenantId,
    { cupomId, pedidoId, whatsapp, subtotal, desconto }: ReservaDeCupom,
    instante: Date,
  ): Promise<ResultadoReserva> {
    const cupom = await this.repositorio.buscar(tenantId, cupomId);
    const avaliacao = await this.avaliarLido(
      tenantId,
      cupom,
      whatsapp,
      subtotal,
      instante,
    );
    if (avaliacao.tipo === 'invalido') return avaliacao;
    if (avaliacao.desconto !== desconto) {
      return recusa(
        mensagemDescontoMudou(avaliacao.codigo, {
          esperado: desconto,
          calculado: avaliacao.desconto,
        }),
      );
    }
    if (!(await this.repositorio.somarUso(tenantId, cupomId))) {
      return recusa(MENSAGEM_CUPOM_ESGOTADO);
    }
    return this.gravarUso(tenantId, {
      cupomId,
      pedidoId,
      clienteWhatsapp: whatsapp,
      umUsoPorCliente: avaliacao.umUsoPorCliente,
    });
  }

  /** O índice barrou um pedido simultâneo do mesmo cliente: "Você já usou este cupom." */
  private async gravarUso(
    tenantId: TenantId,
    uso: UsoCupom,
  ): Promise<ResultadoReserva> {
    try {
      await this.usos.inserir(tenantId, uso);
      return RESERVADO;
    } catch (erro) {
      if (erro instanceof UsoDoClienteJaReservado) {
        return recusa(MENSAGEM_CUPOM_JA_USADO);
      }
      throw erro;
    }
  }

  async devolver(
    tenantId: TenantId,
    cupomId: string,
    pedidoId: string,
  ): Promise<void> {
    if (await this.usos.removerDoPedido(tenantId, pedidoId)) {
      await this.repositorio.descontarUso(tenantId, cupomId);
    }
  }

  anonimizarUsos(
    tenantId: TenantId,
    pedidoIds: readonly string[],
  ): Promise<void> {
    return this.usos.removerWhatsappDosPedidos(tenantId, pedidoIds);
  }

  /** O uso do cliente só é consultado quando pesa: com WhatsApp e cupom de um uso por cliente. */
  private async avaliarLido(
    tenantId: TenantId,
    cupom: Cupom | null,
    whatsapp: string | null,
    subtotal: number,
    instante: Date,
  ): Promise<AvaliacaoCupom> {
    const cupomId = cupom?.umUsoPorCliente ? cupom.id : null;
    if (cupomId === null || whatsapp === null) {
      return avaliarCupom(cupom, false, subtotal, instante);
    }
    const usou = await this.usos.clienteJaUsou(tenantId, cupomId, whatsapp);
    return avaliarCupom(cupom, usou, subtotal, instante);
  }
}
