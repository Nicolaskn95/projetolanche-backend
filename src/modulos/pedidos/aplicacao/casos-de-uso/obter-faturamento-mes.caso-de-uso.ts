import {
  FUSO_HORARIO_PADRAO,
  type FaturamentoMes,
  type ObterFaturamentoEntrada,
} from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import {
  intervaloDoMesNoFuso,
  mesCivilNoFuso,
} from '../../../../compartilhado/tempo/mes-civil';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import { montarFaturamentoMes } from '../../dominio/faturamento';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

/**
 * Faturamento, taxas de entrega, quantidade de pedidos e ticket médio do mês da loja, com uma linha por
 * dia (RF13, E5-2 a E5-4). Sem `mes`, o mês atual no fuso da loja.
 */
export class ObterFaturamentoMes {
  constructor(
    private readonly pedidos: RepositorioPedidos,
    private readonly relogio: Relogio,
  ) {}

  async executar(
    tenantId: TenantId,
    {
      mes = mesCivilNoFuso(this.relogio.agora(), FUSO_HORARIO_PADRAO),
    }: ObterFaturamentoEntrada,
  ): Promise<FaturamentoMes> {
    const { inicio, fim } = intervaloDoMesNoFuso(mes, FUSO_HORARIO_PADRAO);
    const somas = await this.pedidos.somarConcluidosPorDia(
      tenantId,
      inicio,
      fim,
    );
    return montarFaturamentoMes(mes, somas);
  }
}
