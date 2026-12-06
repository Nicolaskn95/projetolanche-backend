import type { EncerradorConexoesSessao } from '../../src/modulos/autenticacao/aplicacao/portas/encerrador-conexoes-sessao.porta';

/** Guarda os `sid` cujas conexões foram derrubadas; com `falhar`, lança como um tempo real fora do ar. */
export class EncerradorConexoesSessaoFalso implements EncerradorConexoesSessao {
  readonly encerradas: string[] = [];
  falhar = false;

  encerrar(sids: readonly string[]): void {
    if (this.falhar) throw new Error('tempo real fora do ar');
    this.encerradas.push(...sids);
  }
}
