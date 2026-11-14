import type { ContadorRequisicoes } from '../../src/compartilhado/limite-requisicoes/contador-requisicoes.porta';
import type { Relogio } from '../../src/compartilhado/tempo/relogio.porta';
import { RelogioFixo } from './relogio.fixo';

/**
 * Contador em memória com janela fixa, como o do Redis: a janela começa na primeira
 * requisição e, quando acaba, a contagem recomeça do zero.
 */
export class ContadorRequisicoesMemoria implements ContadorRequisicoes {
  private readonly janelas = new Map<string, { fim: number; total: number }>();

  constructor(private readonly relogio: Relogio = new RelogioFixo()) {}

  contar(chave: string, janelaSegundos: number): Promise<number> {
    const agora = this.relogio.agora().getTime();
    const atual = this.janelas.get(chave);
    const janela =
      atual !== undefined && agora < atual.fim
        ? atual
        : { fim: agora + janelaSegundos * 1000, total: 0 };
    janela.total += 1;
    this.janelas.set(chave, janela);
    return Promise.resolve(janela.total);
  }
}
