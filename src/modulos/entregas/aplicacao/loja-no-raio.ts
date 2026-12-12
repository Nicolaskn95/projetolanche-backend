import type { Coordenadas, FaixaDistancia } from '../../../contratos';
import type { ResolucaoTenant } from '../../../compartilhado/tenant/resolucao-tenant.porta';
import type { ConfiguracaoEntregaLoja } from '../../lojas/aplicacao/portas/configuracao-entrega-loja.porta';
import { modoEntregaDiferente } from '../dominio/entrega-raio';

/** A loja do slug no modo raio, com o que o cálculo precisa. */
export interface LojaNoRaio {
  readonly pontoLoja: Coordenadas;
  readonly faixas: readonly FaixaDistancia[];
}

/**
 * Resolve a loja do slug e confere o modo: fora do modo raio, MODO_ENTREGA_DIFERENTE (S6-14). Modo raio sem
 * Ponto da loja não existe (PONTO_LOJA_OBRIGATORIO), mas documento assim recebe o mesmo erro: a tela relê a loja.
 */
export async function lojaNoRaio(
  resolucao: ResolucaoTenant,
  configuracao: ConfiguracaoEntregaLoja,
  slug: string,
): Promise<LojaNoRaio> {
  const tenantId = await resolucao.porSlug(slug);
  const gravada = await configuracao.obter(tenantId);
  if (gravada?.modoEntrega !== 'raio' || gravada.pontoLoja === null)
    throw modoEntregaDiferente();
  return { pontoLoja: gravada.pontoLoja, faixas: gravada.faixas };
}
