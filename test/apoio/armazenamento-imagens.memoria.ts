import type { ArmazenamentoImagens } from '../../src/compartilhado/imagens/armazenamento-imagens.porta';

/** Armazenamento em memória: remover chave inexistente não falha, como no S3. */
export class ArmazenamentoImagensMemoria implements ArmazenamentoImagens {
  readonly arquivos = new Map<string, Buffer>();
  /** Chaves pedidas em `remover`, na ordem. */
  readonly removidas: string[] = [];

  gravar(chave: string, conteudo: Buffer): Promise<void> {
    this.arquivos.set(chave, conteudo);
    return Promise.resolve();
  }

  remover(chave: string): Promise<void> {
    this.removidas.push(chave);
    this.arquivos.delete(chave);
    return Promise.resolve();
  }
}
