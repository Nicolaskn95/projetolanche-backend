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
): Omit<
  LojaPainel,
  | 'id'
  | 'prazoAceiteMinutos'
  | 'faixasAceite'
  | 'pontoLoja'
  | keyof RegrasPedidoPainel
> {
  const {
    nome,
    slug,
    logoChave,
    corPrincipal,
    padraoFundo,
    estiloCabecalho,
    capaChave,
    telefone,
    endereco,
    modoEntrega,
  } = loja;
  return {
    nome,
    slug,
    logoUrl: urls.urlPublica(logoChave),
    corPrincipal,
    padraoFundo,
    estiloCabecalho,
    capaUrl: urls.urlPublica(capaChave),
    telefone,
    endereco,
    horarios: loja.horarios,
    modoEntrega,
  };
}

/**
 * Pedido mínimo e tempos estimados (RF25), iguais no painel e no cardápio público
 * ("exibidos no cardápio e no checkout").
 */
export function regrasPedidoDe(
  loja: Loja,
): Omit<RegrasPedidoPainel, 'pausada'> {
  const {
    pedidoMinimo,
    tempoEstimadoEntregaMinutos,
    tempoEstimadoRetiradaMinutos,
  } = loja;
  return {
    pedidoMinimo,
    tempoEstimadoEntregaMinutos,
    tempoEstimadoRetiradaMinutos,
  };
}

/** Loja no formato do painel. */
export function lojaPainelDe(loja: Loja, urls: UrlsImagens): LojaPainel {
  return {
    id: loja.id,
    ...dadosVisiveisDe(loja, urls),
    pausada: loja.pausada,
    ...regrasPedidoDe(loja),
    prazoAceiteMinutos: loja.prazoAceiteMinutos,
    faixasAceite: loja.faixasAceite,
    pontoLoja: loja.pontoLoja,
  };
}
