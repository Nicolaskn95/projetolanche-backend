import type { LojaPublica } from '../../../contratos';
import type { UrlsImagens } from '../../../compartilhado/imagens/gravacao-imagens';
import type { Relogio } from '../../../compartilhado/tempo/relogio.porta';
import {
  lojaNaoEncontrada,
  type ResolucaoTenant,
} from '../../../compartilhado/tenant/resolucao-tenant.porta';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import {
  pixDisponivel,
  pixExigeCpf,
  type ConfiguracaoPixDoCheckout,
} from '../dominio/conexao-pix';
import { disponibilidadeParaPedidos } from '../dominio/disponibilidade';
import { lojaAbertaEm } from '../dominio/horario-funcionamento';
import type { Loja } from '../dominio/loja';
import { dadosVisiveisDe, regrasPedidoDe } from './loja-painel';
import type { LojasPublicas } from './portas/lojas-publicas.porta';
import type { RepositorioLojas } from './portas/repositorio-lojas.porta';

/** Loja inexistente pelo slug ou pelo tenantId: LOJA_NAO_ENCONTRADA. */
export function existente(loja: Loja | null): Loja {
  if (loja === null) throw lojaNaoEncontrada();
  return loja;
}

/** Datas trafegam como texto ISO 8601 em UTC (ARQUITETURA.md, seção 1.4). */
function emTextoIso(instante: Date | null): string | null {
  return instante === null ? null : instante.toISOString();
}

/**
 * Loja para o cliente final: resolve o slug no tenantId (ResolucaoTenant) e devolve os dados
 * públicos da loja no instante do relógio: `aberta` só pelo horário de funcionamento (RF23) e a
 * disponibilidade para pedidos (RF20, RF24, E2-9), mais o pedido mínimo e os tempos (RF25).
 */
export class ServicoLojasPublicas implements ResolucaoTenant, LojasPublicas {
  constructor(
    private readonly repositorio: RepositorioLojas,
    private readonly urls: UrlsImagens,
    private readonly relogio: Relogio,
  ) {}

  async porSlug(slug: string): Promise<TenantId> {
    return existente(await this.repositorio.buscarPorSlug(slug)).id;
  }

  async obter(
    tenantId: TenantId,
    configuracaoPix: ConfiguracaoPixDoCheckout,
  ): Promise<LojaPublica> {
    const loja = existente(await this.repositorio.buscarPorId(tenantId));
    const agora = this.relogio.agora();
    const disponibilidade = disponibilidadeParaPedidos(loja, agora);
    return {
      ...dadosVisiveisDe(loja, this.urls),
      aberta: lojaAbertaEm(loja.horarios, agora),
      ...disponibilidade,
      proximaAberturaEm: emTextoIso(disponibilidade.proximaAberturaEm),
      ...regrasPedidoDe(loja),
      pixDisponivel: pixDisponivel(loja.provedorPix, configuracaoPix),
      pixExigeCpf: pixExigeCpf(loja.provedorPix, configuracaoPix),
      whatsappConectado: loja.whatsappConectado,
    };
  }
}
