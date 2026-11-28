import type { ListaPlanosDisponiveis } from '../../../../contratos';
import type { RepositorioPlanos } from '../portas/repositorio-planos.porta';

/** RF32: os planos ativos que o lojista pode assinar, na ordem de cadastro. */
export class ListarPlanosDisponiveis {
  constructor(private readonly planos: RepositorioPlanos) {}

  async executar(): Promise<ListaPlanosDisponiveis> {
    const todos = await this.planos.listar();
    return {
      planos: todos
        .filter(({ ativo }) => ativo)
        .map(({ id, nome, valorMensal }) => ({ id, nome, valorMensal })),
    };
  }
}
