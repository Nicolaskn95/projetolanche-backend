import type {
  DetalheErro,
  ItemPedido,
  ItemPedidoEntrada,
  OpcaoItemPedido,
} from '../../../contratos';
import type { ProdutoParaPedido } from '../../cardapio/dominio/produto-para-pedido';
import { carrinhoDesatualizado } from './erros-pedido';
import { formatarReais } from '../../../compartilhado/formatacao/reais';
import { precoUnitario, totalDoItem } from './valores';

/**
 * Conferência do carrinho com o cardápio atual (seção 5.6; ARQUITETURA.md, seção 11.10, passo 6).
 * Cada item é conferido na ordem da tabela, e só a primeira divergência dele entra.
 */

/** Opção escolhida, copiada do cardápio, com o que ainda falta conferir. */
interface OpcaoConferida {
  readonly copia: OpcaoItemPedido;
  readonly esgotada: boolean;
}

type Conferencia =
  { readonly item: ItemPedido } | { readonly divergencia: string };

/**
 * As opções escolhidas, na ordem dos grupos do produto e das opções no grupo. `null` quando as
 * opções mudaram: escolha fora dos grupos ou das opções atuais, ou fora do mínimo e máximo do grupo.
 * O contrato já recusa a mesma opção repetida, então cada escolha válida vira uma cópia.
 */
function opcoesConferidas(
  produto: ProdutoParaPedido,
  escolhidas: ItemPedidoEntrada['opcoes'],
): OpcaoConferida[] | null {
  const escolhida = (grupoId: string, opcaoId: string) =>
    escolhidas.some((e) => e.grupoId === grupoId && e.opcaoId === opcaoId);
  const porGrupo = produto.grupos.map((grupo) => ({
    grupo,
    opcoes: grupo.opcoes.filter(({ id }) => escolhida(grupo.id, id)),
  }));
  const dentroDosLimites = porGrupo.every(
    ({ grupo, opcoes }) =>
      opcoes.length >= grupo.minimo && opcoes.length <= grupo.maximo,
  );
  const conferidas = porGrupo.flatMap(({ grupo, opcoes }) =>
    opcoes.map(({ id, nome, precoAdicional, esgotada }) => ({
      copia: {
        grupoId: grupo.id,
        nomeGrupo: grupo.nome,
        opcaoId: id,
        nome,
        precoAdicional,
      },
      esgotada,
    })),
  );
  return dentroDosLimites && conferidas.length === escolhidas.length
    ? conferidas
    : null;
}

/** Depois de conferidos o produto e as opções: opção esgotada, preço e a cópia do item. */
function conferirEscolha(
  entrada: ItemPedidoEntrada,
  produto: ProdutoParaPedido,
  opcoes: readonly OpcaoConferida[],
): Conferencia {
  const esgotada = opcoes.find((opcao) => opcao.esgotada);
  if (esgotada !== undefined) {
    return {
      divergencia: `${esgotada.copia.nome} esgotou em ${produto.nome}.`,
    };
  }
  const copias = opcoes.map(({ copia }) => copia);
  const unitario = precoUnitario(produto.preco, copias);
  if (unitario !== entrada.precoUnitarioEsperado) {
    return {
      divergencia: `O preço de ${produto.nome} mudou de ${formatarReais(entrada.precoUnitarioEsperado)} para ${formatarReais(unitario)}.`,
    };
  }
  return {
    item: {
      produtoId: produto.id,
      nome: produto.nome,
      precoUnitario: produto.preco,
      quantidade: entrada.quantidade,
      observacao: entrada.observacao,
      opcoes: copias,
      total: totalDoItem(unitario, entrada.quantidade),
    },
  };
}

function conferirItem(
  entrada: ItemPedidoEntrada,
  produtos: readonly ProdutoParaPedido[],
): Conferencia {
  const produto = produtos.find(({ id }) => id === entrada.produtoId);
  if (produto === undefined || !produto.categoriaAtiva) {
    return { divergencia: 'Este item não está mais no cardápio.' };
  }
  if (produto.esgotado) return { divergencia: `${produto.nome} esgotou.` };
  const opcoes = opcoesConferidas(produto, entrada.opcoes);
  if (opcoes === null) {
    return {
      divergencia: `As opções de ${produto.nome} mudaram. Escolha de novo.`,
    };
  }
  return conferirEscolha(entrada, produto, opcoes);
}

/**
 * Os itens copiados para o pedido, a partir dos produtos lidos pela porta CardapioParaPedido (produto
 * que ela não devolveu é de outra loja ou não existe, RNF14). Qualquer divergência:
 * CARRINHO_DESATUALIZADO com todas elas, uma por item, no campo `itens.<índice enviado>`.
 */
export function itensDoPedido(
  itens: readonly ItemPedidoEntrada[],
  produtos: readonly ProdutoParaPedido[],
): ItemPedido[] {
  const conferencias = itens.map((entrada) => conferirItem(entrada, produtos));
  const detalhes: DetalheErro[] = conferencias.flatMap((conferencia, indice) =>
    'divergencia' in conferencia
      ? [{ campo: `itens.${indice}`, mensagem: conferencia.divergencia }]
      : [],
  );
  if (detalhes.length > 0) throw carrinhoDesatualizado(detalhes);
  return conferencias.flatMap((conferencia) =>
    'item' in conferencia ? [conferencia.item] : [],
  );
}
