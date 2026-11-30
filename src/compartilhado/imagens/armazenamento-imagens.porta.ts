/** Um arquivo guardado, sem o conteúdo. */
export interface ObjetoArmazenado {
  readonly chave: string;
  readonly modificadoEm: Date;
}

/** Armazenamento de arquivos por chave (API S3: MinIO local, Cloudflare R2 em produção). */
export interface ArmazenamentoImagens {
  /** Grava o WebP na chave, substituindo o que houver nela. */
  gravar(chave: string, conteudo: Buffer): Promise<void>;
  /** Apaga o arquivo da chave; chave inexistente não é erro. */
  remover(chave: string): Promise<void>;
  /** Todos os arquivos do bucket, de todas as páginas da listagem. */
  listar(): Promise<readonly ObjetoArmazenado[]>;
}

export const ARMAZENAMENTO_IMAGENS = Symbol('ARMAZENAMENTO_IMAGENS');
