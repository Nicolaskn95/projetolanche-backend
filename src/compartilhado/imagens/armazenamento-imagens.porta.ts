/** Armazenamento de arquivos por chave (API S3: MinIO local, Cloudflare R2 em produção). */
export interface ArmazenamentoImagens {
  /** Grava o WebP na chave, substituindo o que houver nela. */
  gravar(chave: string, conteudo: Buffer): Promise<void>;
  /** Apaga o arquivo da chave; chave inexistente não é erro. */
  remover(chave: string): Promise<void>;
}

export const ARMAZENAMENTO_IMAGENS = Symbol('ARMAZENAMENTO_IMAGENS');
