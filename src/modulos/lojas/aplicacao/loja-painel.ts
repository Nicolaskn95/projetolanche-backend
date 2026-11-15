import type { LojaPainel } from '../../../contratos';
import type { GravacaoImagens } from '../../../compartilhado/imagens/gravacao-imagens';
import type { Loja } from '../dominio/loja';

/** Quem monta a URL pública de uma imagem a partir da chave (seção 10). */
export type UrlsImagens = Pick<GravacaoImagens, 'urlPublica'>;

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

/** Loja no formato do painel; o banco guarda só a chave do logo. */
export function lojaPainelDe(loja: Loja, urls: UrlsImagens): LojaPainel {
  const { id, nome, slug, logoChave, corPrincipal, telefone, endereco } = loja;
  return {
    id,
    nome,
    slug,
    logoUrl: logoChave === null ? null : urls.urlPublica(logoChave),
    corPrincipal,
    telefone,
    endereco,
    horarios: loja.horarios,
  };
}
