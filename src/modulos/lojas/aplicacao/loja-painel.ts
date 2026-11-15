import type { LojaPainel } from '../../../contratos';
import type { UrlsImagens } from '../../../compartilhado/imagens/gravacao-imagens';
import type { Loja } from '../dominio/loja';

/**
 * O tenant vem do token validado, então a loja da sessão sempre existe. Se não existir, o estado
 * está inconsistente: erro interno, não erro de negócio (as rotas não preveem LOJA_NAO_ENCONTRADA).
 */
export function daSessao(loja: Loja | null): Loja {
  if (loja === null) {
    throw new Error('A loja do tenantId da sessão não existe.');
  }
  return loja;
}

/** O que o painel e o cliente final veem da loja; o banco guarda só a chave do logo. */
export function dadosVisiveisDe(
  loja: Loja,
  urls: UrlsImagens,
): Omit<LojaPainel, 'id'> {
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
  return { id: loja.id, ...dadosVisiveisDe(loja, urls) };
}
