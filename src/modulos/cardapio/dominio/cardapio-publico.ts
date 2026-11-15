import type {
  CategoriaPublica,
  GrupoOpcoesPublico,
  ProdutoPublico,
} from '../../../contratos';
import type { UrlsImagens } from '../../../compartilhado/imagens/gravacao-imagens';
import type { Categoria } from './categoria';
import type { GrupoOpcoes } from './grupo-opcoes';
import { emOrdem } from './ordenacao';
import type { Produto } from './produto';

function produtoPublico(
  { id, nome, descricao, fotoChave, preco, esgotado, gruposOpcoesIds }: Produto,
  grupos: readonly GrupoOpcoesPublico[],
  urls: UrlsImagens,
): ProdutoPublico {
  return {
    id,
    nome,
    descricao,
    fotoUrl: urls.urlPublica(fotoChave),
    preco,
    esgotado,
    gruposOpcoes: gruposOpcoesIds.flatMap((grupoId) =>
      grupos.filter(({ id: daLoja }) => daLoja === grupoId),
    ),
  };
}

/**
 * Cardápio do cliente final (RF01, RF02; ARQUITETURA.md, seções 11.6 e 12.1): as categorias
 * ativas e com produto, pela ordem do lojista; os produtos de cada uma por `ordem`, com os grupos
 * na ordem do produto. Produto e opção esgotados vêm marcados, não omitidos. Um grupo citado que
 * a loja não tem é deixado de fora.
 */
export function categoriasPublicas(
  categorias: readonly Categoria[],
  produtos: readonly Produto[],
  grupos: readonly GrupoOpcoes[],
  urls: UrlsImagens,
): CategoriaPublica[] {
  return emOrdem(categorias.filter(({ ativa }) => ativa))
    .map(({ id, nome }) => ({
      id,
      nome,
      produtos: emOrdem(
        produtos.filter(({ categoriaId }) => categoriaId === id),
      ).map((produto) => produtoPublico(produto, grupos, urls)),
    }))
    .filter(({ produtos: daCategoria }) => daCategoria.length !== 0);
}
