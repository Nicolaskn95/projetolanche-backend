import type {
  ArmazenamentoImagens,
  ObjetoArmazenado,
} from '../../src/compartilhado/imagens/armazenamento-imagens.porta';

/** Armazenamento em memória: remover chave inexistente não falha, como no S3. */
export class ArmazenamentoImagensMemoria implements ArmazenamentoImagens {
  readonly arquivos = new Map<string, Buffer>();
  /** Chaves pedidas em `remover`, na ordem. */
  readonly removidas: string[] = [];

  /** Data de modificação por chave; sem entrada, vale `agora`. */
  readonly modificadoEm = new Map<string, Date>();

  listar(): Promise<readonly ObjetoArmazenado[]> {
    return Promise.resolve(
      [...this.arquivos.keys()].map((chave) => ({
        chave,
        modificadoEm: this.modificadoEm.get(chave) ?? new Date(),
      })),
    );
  }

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
