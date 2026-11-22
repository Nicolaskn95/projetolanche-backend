import type { UnidadeTrabalho } from '../../src/compartilhado/banco/unidade-trabalho.porta';

/**
 * Executa o trabalho e informa se há uma unidade em andamento. Não desfaz nada: conta em
 * `desfeitas` os trabalhos que lançaram, que o banco de verdade desfaria.
 */
export class UnidadeTrabalhoFalsa implements UnidadeTrabalho {
  emAndamento = false;
  desfeitas = 0;

  async executar<T>(trabalho: () => Promise<T>): Promise<T> {
    this.emAndamento = true;
    try {
      return await trabalho();
    } catch (erro) {
      this.desfeitas += 1;
      throw erro;
    } finally {
      this.emAndamento = false;
    }
  }
}
