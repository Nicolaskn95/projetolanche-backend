import {
  TAMANHO_PAGINA_LOJAS_ADMIN,
  type ListaLojasAdmin,
  type LojaAdmin,
  type PaginaEntrada,
} from '../../../../contratos';
import { lerCursor, paginar } from '../../../../compartilhado/paginacao/cursor';
import type { AssinaturasParaAdministracao } from '../../../assinaturas/aplicacao/portas/assinaturas-para-administracao.porta';
import type {
  LojistaDaLoja,
  LojistasDaLojaConsulta,
} from '../../../autenticacao/aplicacao/portas/lojistas-da-loja.porta';
import type { LojasParaAdministracao } from '../../../lojas/aplicacao/portas/lojas-para-administracao.porta';

function isoOuNulo(data: Date | null): string | null {
  if (data === null) return null;
  return data.toISOString();
}

function dadosDoLojista(
  lojista: LojistaDaLoja | undefined,
): LojaAdmin['lojista'] {
  if (lojista === undefined) return { nome: '', email: '' };
  return { nome: lojista.nome, email: lojista.email };
}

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
    const lojas = itens.map((loja): LojaAdmin => {
      const lojista = lojistas.find((l) => l.tenantId === loja.tenantId);
      const { assinatura, plano } = assinaturas.find(
        (a) => a.tenantId === loja.tenantId,
      )!;
      return {
        id: loja.tenantId,
        nome: loja.nome,
        slug: loja.slug,
        criadoEm: loja.criadoEm.toISOString(),
        situacao: loja.situacao,
        bloqueadaPeloSuperAdmin: loja.bloqueadaPeloSuperAdmin,
        // Toda loja nasce com o lojista (cadastro numa transação só); o vazio nunca aparece.
        lojista: dadosDoLojista(lojista),
        assinatura: {
          situacao: assinatura.situacao,
          fimTeste: assinatura.fimTeste.toISOString(),
          plano,
          proximaCobrancaEm: isoOuNulo(assinatura.proximaCobrancaEm),
        },
      };
    });
    return { lojas, proximoCursor };
  }
}
