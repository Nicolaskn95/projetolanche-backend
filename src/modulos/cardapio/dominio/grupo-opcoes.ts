import { fabricaErro } from '../../../compartilhado/erros/erro-aplicacao';
import { fabricaErroDeCampo } from '../../../compartilhado/erros/erro-de-campo';

/** Opção de um grupo: adicional ou variação (ARQUITETURA-BANCO.md, seção 4.6). */
export interface Opcao {
  readonly id: string;
  readonly nome: string;
  /** Centavos somados ao preço do item quando a opção é escolhida; pode ser zero. */
  readonly precoAdicional: number;
  readonly esgotada: boolean;
}

/** Opção a gravar: com `id`, mantém a opção existente; sem `id`, nasce com identificador novo. */
export type OpcaoSalva = Omit<Opcao, 'id'> & { readonly id?: string };

/**
 * Grupo de opções da loja, reutilizável em vários produtos (ARQUITETURA.md, seção 12.1).
 * A ordem de `opcoes` é a ordem de exibição. Não tem indicador de pausa próprio (dúvida 1, seção 12.2).
 */
export interface GrupoOpcoes {
  readonly id: string;
  readonly nome: string;
  readonly minimo: number;
  readonly maximo: number;
  readonly opcoes: Opcao[];
}

/** O que se grava de um grupo: a lista `opcoes` substitui a atual, na ordem recebida. */
export type DadosGrupoOpcoes = Omit<GrupoOpcoes, 'id' | 'opcoes'> & {
  readonly opcoes: readonly OpcaoSalva[];
};

/** Grupo como a tela de gestão o recebe, com o número de produtos que o usam. */
export type GrupoOpcoesNoPainel = GrupoOpcoes & {
  readonly quantidadeProdutos: number;
};

/** Grupo inexistente e grupo de outra loja respondem igual (ARQUITETURA.md, seção 6). */
export const grupoOpcoesNaoEncontrado = fabricaErro(
  'GRUPO_OPCOES_NAO_ENCONTRADO',
  'Grupo de opções não encontrado.',
);

export const opcaoNaoEncontrada = fabricaErro(
  'OPCAO_NAO_ENCONTRADA',
  'Opção não encontrada.',
);

const opcaoRepetida = (indice: number) =>
  fabricaErroDeCampo(
    'VALIDACAO',
    'Confira os campos informados.',
    `opcoes.${indice}.id`,
    'Há opção repetida no grupo.',
  )();

/**
 * Na edição do grupo, cada `id` enviado precisa ser de uma opção atual do grupo
 * (senão OPCAO_NAO_ENCONTRADA) e aparecer uma vez só (senão VALIDACAO, no campo repetido).
 */
export function conferirOpcoesEnviadas(
  atuais: readonly Opcao[],
  enviadas: readonly OpcaoSalva[],
): void {
  const doGrupo = new Set(atuais.map(({ id }) => id));
  const vistos = new Set<string>();
  enviadas.forEach(({ id }, indice) => {
    if (id === undefined) return;
    if (!doGrupo.has(id)) throw opcaoNaoEncontrada();
    if (vistos.has(id)) throw opcaoRepetida(indice);
    vistos.add(id);
  });
}

/** Cópia dos grupos por nome, na ordem alfabética do português (maiúsculas e acentos à parte). */
export function emOrdemDeNome(grupos: readonly GrupoOpcoes[]): GrupoOpcoes[] {
  return [...grupos].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** O que a contagem precisa de um produto: os grupos que ele usa. */
export interface UsoDeGrupos {
  readonly gruposOpcoesIds: readonly string[];
}

/** Grupo com `quantidadeProdutos`: quantos dos produtos recebidos (os da loja) usam o grupo. */
export function noPainel(
  grupo: GrupoOpcoes,
  produtos: readonly UsoDeGrupos[],
): GrupoOpcoesNoPainel {
  const quantidadeProdutos = produtos.filter(({ gruposOpcoesIds }) =>
    gruposOpcoesIds.includes(grupo.id),
  ).length;
  return { ...grupo, quantidadeProdutos };
}
