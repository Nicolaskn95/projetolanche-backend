import { canalPainel } from '../../../../contratos';
import type { EmissorTempoReal } from '../../../../compartilhado/tempo-real/emissor-tempo-real.porta';
import { salaDaSessao } from '../../../../compartilhado/tempo-real/salas';
import type { EncerradorConexoesSessao } from '../../aplicacao/portas/encerrador-conexoes-sessao.porta';

/** Derruba a conexão do `/painel` de cada sessão encerrada, pela sala `sessao:<sid>` (RF39). */
export class EncerradorConexoesSessaoTempoReal implements EncerradorConexoesSessao {
  constructor(private readonly emissor: EmissorTempoReal) {}

  encerrar(sids: readonly string[]): void {
    for (const sid of sids) {
      this.emissor.desconectar(canalPainel.namespace, salaDaSessao(sid));
    }
  }
}
