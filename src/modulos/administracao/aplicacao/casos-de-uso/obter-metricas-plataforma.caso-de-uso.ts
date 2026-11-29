import type { MetricasPlataforma } from '../../../../contratos';
import type { AssinaturasParaAdministracao } from '../../../assinaturas/aplicacao/portas/assinaturas-para-administracao.porta';
import type { LojasParaAdministracao } from '../../../lojas/aplicacao/portas/lojas-para-administracao.porta';
import type { PedidosParaAdministracao } from '../../../pedidos/aplicacao/portas/pedidos-para-administracao.porta';

/**
 * Métricas da plataforma (RF34, E6-10 (a)): lojas por situação e o total, receita das lojas `ativa`
 * e todos os pedidos. Contadas na hora, sem cache.
 */
export class ObterMetricasPlataforma {
  constructor(
    private readonly lojas: LojasParaAdministracao,
    private readonly assinaturas: AssinaturasParaAdministracao,
    private readonly pedidos: PedidosParaAdministracao,
  ) {}

  async executar(): Promise<MetricasPlataforma> {
    const [contagem, ativas, totalPedidos] = await Promise.all([
      this.lojas.contarPorSituacao(),
      this.lojas.listarIdsPorSituacao('ativa'),
      this.pedidos.contarTodosDaPlataforma(),
    ]);
    const receitaMensalRecorrente =
      await this.assinaturas.somarValorMensal(ativas);
    const total = Object.values(contagem).reduce((a, b) => a + b, 0);
    return {
      lojas: { ...contagem, total },
      receitaMensalRecorrente,
      totalPedidos,
    };
  }
}
