import type { ArmazenamentoImagens } from './armazenamento-imagens.porta';
import { arquivoAusente, formatoImagemInvalido } from './erros-imagem';
import type { ProcessamentoImagens } from './processamento-imagens.porta';
import { tipoPeloConteudo } from './tipo-imagem';

/** Arquivo recebido em `multipart/form-data`, como o entrega o Nest. */
export interface ArquivoEnviado {
  readonly buffer: Buffer;
}

/**
 * Envio de imagem do logo e da foto do produto (ARQUITETURA.md, seção 10): confere o tipo pelo
 * conteúdo, reprocessa em WebP, grava em uma chave nova e monta a URL pública a partir da chave.
 * O limite de tamanho é aplicado antes, na leitura do multipart (ReceberImagem).
 */
export class GravacaoImagens {
  constructor(
    private readonly processamento: ProcessamentoImagens,
    private readonly armazenamento: ArmazenamentoImagens,
    private readonly urlBase: string,
    private readonly gerarIdentificador: () => string,
  ) {}

  /**
   * Grava em `<pasta>/<identificador aleatório>.webp` e devolve a chave. A pasta já começa pelo
   * tenantId (ex: `<tenantId>/logo`).
   */
  async gravar(
    arquivo: ArquivoEnviado | undefined,
    pasta: string,
  ): Promise<string> {
    if (arquivo === undefined) throw arquivoAusente();
    if (tipoPeloConteudo(arquivo.buffer) === null) {
      throw formatoImagemInvalido();
    }
    const webp = await this.processamento
      .converterParaWebp(arquivo.buffer)
      .catch(() => {
        throw formatoImagemInvalido();
      });
    const chave = `${pasta}/${this.gerarIdentificador()}.webp`;
    await this.armazenamento.gravar(chave, webp);
    return chave;
  }

  remover(chave: string): Promise<void> {
    return this.armazenamento.remover(chave);
  }

  urlPublica(chave: string): string {
    return `${this.urlBase}/${chave}`;
  }
}
