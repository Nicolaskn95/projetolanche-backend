import type { ConfiguracaoPixPlataforma } from '../../../contratos';
import type { Relogio } from '../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import { pixDisponivel } from '../dominio/conexao-pix';
import { disponibilidadeParaPedidos } from '../dominio/disponibilidade';
import { mensagemIndisponibilidade } from '../dominio/mensagem-indisponibilidade';
import { regrasPedidoDe } from './loja-painel';
import type {
  LojaParaPedido,
  LojasParaPedido,
} from './portas/lojas-para-pedido.porta';
import type { RepositorioLojas } from './portas/repositorio-lojas.porta';
import { existente } from './servico-lojas-publicas';

/**
 * Implementa LojasParaPedido sobre o repositório do módulo: a disponibilidade pela mesma
 * `disponibilidadeParaPedidos` do cardápio público, no instante do relógio (RF20, RF24, E2-9).
 */
export class ServicoLojasParaPedido implements LojasParaPedido {
  constructor(
    private readonly repositorio: RepositorioLojas,
    private readonly relogio: Relogio,
  ) {}

  async obter(tenantId: TenantId): Promise<LojaParaPedido> {
    const loja = existente(await this.repositorio.buscarPorId(tenantId));
    return {
      nome: loja.nome,
      slug: loja.slug,
      indisponibilidade: mensagemIndisponibilidade(
        disponibilidadeParaPedidos(loja, this.relogio.agora()),
      ),
      prazoAceiteMinutos: loja.prazoAceiteMinutos,
      ...regrasPedidoDe(loja),
    };
  }

  async pixDisponivel(
    tenantId: TenantId,
    configuracaoPix: ConfiguracaoPixPlataforma,
  ): Promise<boolean> {
    const loja = existente(await this.repositorio.buscarPorId(tenantId));
    return pixDisponivel(loja.provedorPix, configuracaoPix);
  }
}
