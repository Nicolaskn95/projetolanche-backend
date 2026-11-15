/**
 * Reprocessamento de toda imagem aceita (RNF17): WebP, no máximo LARGURA_MAXIMA_IMAGEM_PX de
 * largura, sem ampliar imagem menor. Rejeita a promessa quando o conteúdo não se deixa ler.
 */
export interface ProcessamentoImagens {
  converterParaWebp(conteudo: Buffer): Promise<Buffer>;
}

export const PROCESSAMENTO_IMAGENS = Symbol('PROCESSAMENTO_IMAGENS');
