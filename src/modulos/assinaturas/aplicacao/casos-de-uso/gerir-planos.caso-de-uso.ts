import type { ListaPlanos, SalvarPlanoEntrada } from '../../../../contratos';
import { planoNaoEncontrado, type Plano } from '../../dominio/plano';
import type { RepositorioPlanos } from '../portas/repositorio-planos.porta';

function existente(plano: Plano | null): Plano {
  if (plano === null) throw planoNaoEncontrado();
  return plano;
}

/**
 * Planos do SaaS mantidos pelo Super Admin (RF31, seção 11.34). Ativar ou desativar com o mesmo valor
 * não é erro (RNF10).
 */
export class GerirPlanos {
  constructor(private readonly repositorio: RepositorioPlanos) {}

  async listar(): Promise<ListaPlanos> {
    return { planos: await this.repositorio.listar() };
  }

  criar(entrada: SalvarPlanoEntrada): Promise<Plano> {
    return this.repositorio.inserir(entrada);
  }

  async editar(planoId: string, entrada: SalvarPlanoEntrada): Promise<Plano> {
    return existente(await this.repositorio.atualizar(planoId, entrada));
  }

  async alterarAtivo(planoId: string, ativo: boolean): Promise<Plano> {
    return existente(await this.repositorio.alterarAtivo(planoId, ativo));
  }
}
