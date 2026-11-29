import { Controller } from '@nestjs/common';

import {
  rotaObterMetricasPlataforma,
  type MetricasPlataforma,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { ObterMetricasPlataforma } from '../../aplicacao/casos-de-uso/obter-metricas-plataforma.caso-de-uso';

/** Métricas da plataforma do Super Admin (RF34). */
@Controller()
export class MetricasAdminControlador {
  constructor(private readonly obter: ObterMetricasPlataforma) {}

  @Rota(rotaObterMetricasPlataforma)
  obterMetricas(): Promise<MetricasPlataforma> {
    return this.obter.executar();
  }
}
