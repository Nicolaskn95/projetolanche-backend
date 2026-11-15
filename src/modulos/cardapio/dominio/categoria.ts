import { fabricaErro } from '../../../compartilhado/erros/erro-aplicacao';
import { proximaOrdem, type ItemOrdenado } from './ordenacao';

/** Categoria do cardápio (ARQUITETURA-BANCO.md, seção 4.4). `ativa: false` = pausada (RF08). */
export interface Categoria {
  readonly id: string;
  readonly nome: string;
  readonly ordem: number;
  readonly ativa: boolean;
}

export type CategoriaNova = Omit<Categoria, 'id'>;

/** O que o lojista altera em uma categoria; a ordem muda só pela reordenação. */
export type AlteracoesCategoria = Partial<Pick<Categoria, 'nome' | 'ativa'>>;

/** Categoria nova entra ativa, no fim da lista da loja. */
export function novaCategoria(
  nome: string,
  existentes: readonly ItemOrdenado[],
): CategoriaNova {
  return { nome, ordem: proximaOrdem(existentes), ativa: true };
}

/** Categoria inexistente e categoria de outra loja respondem igual (ARQUITETURA.md, seção 6). */
export const categoriaNaoEncontrada = fabricaErro(
  'CATEGORIA_NAO_ENCONTRADA',
  'Categoria não encontrada.',
);

/** A categoria indicada precisa ser uma das da loja; senão CATEGORIA_NAO_ENCONTRADA. */
export function conferirCategoria(
  categoriaId: string,
  categoriasDaLoja: readonly string[],
): void {
  if (!categoriasDaLoja.includes(categoriaId)) throw categoriaNaoEncontrada();
}

/** Categoria com produtos não é excluída (ARQUITETURA.md, seção 12.1). */
export const categoriaComProdutos = fabricaErro(
  'CATEGORIA_COM_PRODUTOS',
  'A categoria ainda tem produtos. Exclua os produtos ou mude-os de categoria antes.',
);
