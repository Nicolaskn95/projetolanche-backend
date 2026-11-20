import type { LojaPainel } from '../../../contratos';
import { naoAutenticado } from '../../../compartilhado/autenticacao/erros-acesso';
import type { UrlsImagens } from '../../../compartilhado/imagens/gravacao-imagens';
import type { Loja } from '../dominio/loja';

/**
 * Token ainda válido de loja que não existe mais: NAO_AUTENTICADO, para o front-end renovar e,
 * com SESSAO_INVALIDA, ir para o login (ARQUITETURA.md, seção 5.2).
 */
export function daSessao(loja: Loja | null): Loja {
  if (loja === null) throw naoAutenticado();
  return loja;
}

/** Pausa (RF24) e regras de pedido (RF25): só o painel as vê como estão gravadas. */
type RegrasPedidoPainel = Pick<
  LojaPainel,
  | 'pausada'
  | 'pedidoMinimo'
  | 'tempoEstimadoEntregaMinutos'
  | 'tempoEstimadoRetiradaMinutos'
>;

/** O que o painel e o cliente final veem da loja; o banco guarda só a chave do logo. */
export function dadosVisiveisDe(
  loja: Loja,
  urls: UrlsImagens,
): Omit<LojaPainel, 'id' | keyof RegrasPedidoPainel> {
  const { nome, slug, logoChave, corPrincipal, telefone, endereco } = loja;
  return {
    nome,
    slug,
    logoUrl: urls.urlPublica(logoChave),
    corPrincipal,
    telefone,
    endereco,
    horarios: loja.horarios,
  };
}

/** Loja no formato do painel. */
export function lojaPainelDe(loja: Loja, urls: UrlsImagens): LojaPainel {
  const {
    pausada,
    pedidoMinimo,
    tempoEstimadoEntregaMinutos,
    tempoEstimadoRetiradaMinutos,
  } = loja;
  return {
    id: loja.id,
    ...dadosVisiveisDe(loja, urls),
    pausada,
    pedidoMinimo,
    tempoEstimadoEntregaMinutos,
    tempoEstimadoRetiradaMinutos,
  };
}
