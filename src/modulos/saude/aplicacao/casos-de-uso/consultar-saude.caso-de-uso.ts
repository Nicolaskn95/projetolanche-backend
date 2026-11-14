import type { SaudeSaida, SituacaoSaude } from '../../../../contratos';
import { comTempoLimite } from '../../../../compartilhado/tempo/com-tempo-limite';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import { montarSaude } from '../../dominio/saude';
import type { VerificadorComponente } from '../portas/verificador-componente.porta';

export interface VerificadoresSaude {
  readonly mongodb: VerificadorComponente;
  readonly redis: VerificadorComponente;
}

/** Tempo máximo de cada verificação, para a rota de saúde nunca ficar pendurada. */
export const TEMPO_LIMITE_VERIFICACAO_MS = 1000;

/** Consulta a situação da aplicação e das dependências, verificadas em paralelo. */
export class ConsultarSaude {
  constructor(
    private readonly verificadores: VerificadoresSaude,
    private readonly relogio: Relogio,
    private readonly tempoLimiteMs: number,
  ) {}

  async executar(): Promise<SaudeSaida> {
    const [mongodb, redis] = await Promise.all([
      this.situacaoDe(this.verificadores.mongodb),
      this.situacaoDe(this.verificadores.redis),
    ]);
    return montarSaude({ mongodb, redis }, this.relogio.agora());
  }

  private situacaoDe(
    verificador: VerificadorComponente,
  ): Promise<SituacaoSaude> {
    return comTempoLimite(verificador.verificar(), this.tempoLimiteMs).then(
      () => 'operante',
      () => 'inoperante',
    );
  }
}
