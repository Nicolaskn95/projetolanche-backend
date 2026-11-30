import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import { ServicoCuponsParaPedido } from '../../src/modulos/cupons/aplicacao/servico-cupons-para-pedido';
import type { DadosCupom } from '../../src/modulos/cupons/dominio/cupom';
import type { Pedido } from '../../src/modulos/pedidos/dominio/pedido';
import { RepositorioCuponsMemoria } from './repositorio-cupons.memoria';
import { RepositorioUsosCupomMemoria } from './repositorio-usos-cupom.memoria';

export const CUPOM_DE_TESTE: DadosCupom = {
  codigo: 'BEMVINDO',
  desconto: { tipo: 'valor_fixo', valor: 500 },
  validoAte: null,
  subtotalMinimo: 0,
  limiteUsos: null,
  umUsoPorCliente: true,
};

/** O módulo cupons em memória, com o serviço de verdade sobre os repositórios falsos. */
export class CuponsEmMemoria {
  readonly cupons = new RepositorioCuponsMemoria();
  readonly usos = new RepositorioUsosCupomMemoria();
  readonly servico = new ServicoCuponsParaPedido(this.cupons, this.usos);

  /** Cadastra o cupom e reserva o uso dele para o pedido, como a criação faria. */
  async reservado(
    tenantId: TenantId,
    pedido: Pick<Pedido, 'id' | 'cliente' | 'subtotal'>,
    dados: DadosCupom = CUPOM_DE_TESTE,
  ): Promise<{ cupomId: string; codigo: string }> {
    const { id, codigo } = await this.cupons.inserir(tenantId, dados);
    await this.cupons.somarUso(tenantId, id);
    await this.usos.inserir(tenantId, {
      cupomId: id,
      pedidoId: pedido.id,
      clienteWhatsapp: pedido.cliente.whatsapp ?? '',
      umUsoPorCliente: dados.umUsoPorCliente,
    });
    return { cupomId: id, codigo };
  }

  async usosRealizados(tenantId: TenantId, cupomId: string) {
    return (await this.cupons.buscar(tenantId, cupomId))?.usosRealizados;
  }
}
