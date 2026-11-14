import type { UnidadeTrabalho } from '../../src/compartilhado/banco/unidade-trabalho.porta';

/** Executa o trabalho e informa se há uma unidade em andamento. Não desfaz nada. */
export class UnidadeTrabalhoFalsa implements UnidadeTrabalho {
  emAndamento = false;

  async executar<T>(trabalho: () => Promise<T>): Promise<T> {
    this.emAndamento = true;
    try {
      return await trabalho();
    } finally {
      this.emAndamento = false;
    }
  }
}
