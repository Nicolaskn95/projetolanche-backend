import type { ProcessamentoImagens } from '../../src/compartilhado/imagens/processamento-imagens.porta';

/**
 * Processamento de mentira: devolve o original com o prefixo `webp:`, para o teste ver que o
 * arquivo gravado é o processado. Com `falhar`, recusa como o sharp recusa um arquivo corrompido.
 */
export class ProcessamentoImagensFalso implements ProcessamentoImagens {
  falhar = false;
  recebidos: Buffer[] = [];

  converterParaWebp(conteudo: Buffer): Promise<Buffer> {
    this.recebidos.push(conteudo);
    if (this.falhar) {
      return Promise.reject(
        new Error('Input buffer contains unsupported image format'),
      );
    }
    return Promise.resolve(Buffer.concat([Buffer.from('webp:'), conteudo]));
  }
}
