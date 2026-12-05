import sharp from 'sharp';

import { LARGURA_MAXIMA_IMAGEM_PX } from '../../contratos';
import type { ProcessamentoImagens } from './processamento-imagens.porta';

/**
 * Reprocessa com o sharp: aplica a orientação EXIF (foto de celular), reduz para no máximo
 * 800 px de largura sem ampliar e grava em WebP, sem os metadados do original.
 */
export class ProcessamentoImagensSharp implements ProcessamentoImagens {
  converterParaWebp(
    conteudo: Buffer,
    larguraMaximaPx: number = LARGURA_MAXIMA_IMAGEM_PX,
  ): Promise<Buffer> {
    return sharp(conteudo)
      .autoOrient()
      .resize({ width: larguraMaximaPx, withoutEnlargement: true })
      .webp()
      .toBuffer();
  }
}
