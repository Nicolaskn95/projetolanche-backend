import { UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';

import {
  TAMANHO_MAXIMO_IMAGEM_BYTES,
  type DefinicaoRota,
} from '../../contratos';

/**
 * Lê o `multipart/form-data` da rota, com um único arquivo no campo de `entrada.arquivo`, em
 * memória e cortado em TAMANHO_MAXIMO_IMAGEM_BYTES: o excedente nem chega a ser lido e vira
 * IMAGEM_MUITO_GRANDE no filtro global. O arquivo chega ao controlador por `@UploadedFile()`,
 * indefinido quando ausente; a GravacaoImagens decide o resto.
 */
export function ReceberImagem(rota: DefinicaoRota): MethodDecorator {
  const arquivo = rota.entrada.arquivo;
  if (arquivo === undefined) {
    throw new Error(
      `A rota ${rota.metodo} ${rota.caminho} não declara entrada.arquivo.`,
    );
  }
  return UseInterceptors(
    FileInterceptor(arquivo.campo, {
      limits: { fileSize: TAMANHO_MAXIMO_IMAGEM_BYTES },
    }),
  );
}
