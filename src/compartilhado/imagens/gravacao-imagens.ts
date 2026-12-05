import type { ArmazenamentoImagens } from './armazenamento-imagens.porta';
import { arquivoAusente, formatoImagemInvalido } from './erros-imagem';
import type { ProcessamentoImagens } from './processamento-imagens.porta';
import { tipoPeloConteudo } from './tipo-imagem';

/** Arquivo recebido em `multipart/form-data`, como o entrega o Nest. */
export interface ArquivoEnviado {
  readonly buffer: Buffer;
}

/** Quem monta a URL pública de uma imagem a partir da chave (seção 10). */
export type UrlsImagens = Pick<GravacaoImagens, 'urlPublica'>;

/** Onde o dono de uma imagem guarda a chave dela (a loja guarda o logo; o produto, a foto). */
export interface ChaveDaImagem<D> {
  /**
   * Grava a chave nova, ou `null`, em uma operação só e devolve o dono como estava antes. Assim,
   * dois envios simultâneos removem, cada um, o arquivo que substituíram. Dono inexistente: lança
   * o erro que o caso de uso escolher.
   */
  trocar(chave: string | null): Promise<D>;
  /** A chave que o dono guardava; `null` se ele não tinha imagem. */
  de(dono: D): string | null;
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
    larguraMaximaPx?: number,
  ): Promise<string> {
    if (arquivo === undefined) throw arquivoAusente();
    if (tipoPeloConteudo(arquivo.buffer) === null) {
      throw formatoImagemInvalido();
    }
    const webp = await this.processamento
      .converterParaWebp(arquivo.buffer, larguraMaximaPx)
      .catch(() => {
        throw formatoImagemInvalido();
      });
    const chave = `${pasta}/${this.gerarIdentificador()}.webp`;
    await this.armazenamento.gravar(chave, webp);
    return chave;
  }

  /**
   * Envio ou troca (seção 10, item 7): grava em chave nova, troca a chave do dono e remove o
   * arquivo anterior. Se a troca falhar, o arquivo novo é removido e o erro segue.
   */
  async enviar<D>(
    arquivo: ArquivoEnviado | undefined,
    pasta: string,
    dono: ChaveDaImagem<D>,
    larguraMaximaPx?: number,
  ): Promise<{ anterior: D; chave: string }> {
    const chave = await this.gravar(arquivo, pasta, larguraMaximaPx);
    const anterior = await dono.trocar(chave).catch(async (erro: unknown) => {
      await this.remover(chave);
      throw erro;
    });
    await this.remover(dono.de(anterior));
    return { anterior, chave };
  }

  /** Tira a imagem do dono e remove o arquivo; dono sem imagem termina sem erro. */
  async retirar<D>(dono: ChaveDaImagem<D>): Promise<void> {
    await this.remover(dono.de(await dono.trocar(null)));
  }

  /** Sem chave não há o que remover. */
  async remover(chave: string | null): Promise<void> {
    if (chave !== null) await this.armazenamento.remover(chave);
  }

  /** Sem chave, sem URL (`logoUrl` e `fotoUrl` saem `null`). */
  urlPublica(chave: string | null): string | null {
    return chave === null ? null : `${this.urlBase}/${chave}`;
  }
}
