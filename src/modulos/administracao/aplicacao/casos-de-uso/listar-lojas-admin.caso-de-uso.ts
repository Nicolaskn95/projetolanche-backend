import {
  TAMANHO_PAGINA_LOJAS_ADMIN,
  type ListaLojasAdmin,
  type PaginaEntrada,
} from '../../../../contratos';
import { lerCursor, paginar } from '../../../../compartilhado/paginacao/cursor';
import type { AssinaturasParaAdministracao } from '../../../assinaturas/aplicacao/portas/assinaturas-para-administracao.porta';
import type { LojistasDaLojaConsulta } from '../../../autenticacao/aplicacao/portas/lojistas-da-loja.porta';
import type { LojasParaAdministracao } from '../../../lojas/aplicacao/portas/lojas-para-administracao.porta';
import { montarLojaAdmin } from '../montar-loja-admin';

/**
 * Lojas da plataforma para o Super Admin (RF14, RF15), da criada mais recentemente para a mais
 * antiga, em páginas de `TAMANHO_PAGINA_LOJAS_ADMIN`. Cada página faz uma consulta por coleção
 * (lojas, usuários, assinaturas), nunca uma por loja.
 */
export class ListarLojasAdmin {
  constructor(
    private readonly lojas: LojasParaAdministracao,
    private readonly lojistas: LojistasDaLojaConsulta,
    private readonly assinaturas: AssinaturasParaAdministracao,
  ) {}

  async executar({ cursor }: PaginaEntrada): Promise<ListaLojasAdmin> {
    const depoisDe = cursor === undefined ? null : lerCursor(cursor);
    const lidas = await this.lojas.listarPagina(
      depoisDe,
      TAMANHO_PAGINA_LOJAS_ADMIN + 1,
    );
    const { itens, proximoCursor } = paginar(
      lidas,
      TAMANHO_PAGINA_LOJAS_ADMIN,
      ({ tenantId, criadoEm }) => ({ id: tenantId, data: criadoEm }),
    );
    const [lojistas, assinaturas] = await Promise.all([
      this.lojistas.listarPorLojas(itens.map(({ tenantId }) => tenantId)),
      this.assinaturas.listarPorLojas(itens),
    ]);
    const lojas = itens.map((loja) =>
      montarLojaAdmin(
        loja,
        lojistas.find((l) => l.tenantId === loja.tenantId),
        assinaturas.find((a) => a.tenantId === loja.tenantId)!,
      ),
    );
    return { lojas, proximoCursor };
  }
}
