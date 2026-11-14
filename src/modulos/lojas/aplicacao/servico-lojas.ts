import { converterSeExiste } from '../../../compartilhado/banco/converter-se-existe';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import { novaLoja, type DadosLojaNova, type Loja } from '../dominio/loja';
import type { Lojas, ResumoLoja } from './portas/lojas.porta';
import type { RepositorioLojas } from './portas/repositorio-lojas.porta';

function resumoDe(loja: Loja): ResumoLoja {
  return { id: loja.id, nome: loja.nome, slug: loja.slug };
}

/** Implementa a porta Lojas sobre o repositório do próprio módulo. */
export class ServicoLojas implements Lojas {
  constructor(private readonly repositorio: RepositorioLojas) {}

  async criar(dados: DadosLojaNova): Promise<ResumoLoja> {
    return resumoDe(await this.repositorio.inserir(novaLoja(dados)));
  }

  async obterResumo(tenantId: TenantId): Promise<ResumoLoja | null> {
    return converterSeExiste(
      await this.repositorio.buscarPorId(tenantId),
      resumoDe,
    );
  }
}
