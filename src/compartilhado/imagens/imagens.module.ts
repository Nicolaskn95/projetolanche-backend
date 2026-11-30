import { randomUUID } from 'node:crypto';

import { Module } from '@nestjs/common';

import { CONFIGURACAO, type Configuracao } from '../configuracao/configuracao';
import {
  ARMAZENAMENTO_IMAGENS,
  type ArmazenamentoImagens,
} from './armazenamento-imagens.porta';
import { ArmazenamentoImagensS3 } from './armazenamento-imagens.s3';
import { GravacaoImagens } from './gravacao-imagens';
import {
  PROCESSAMENTO_IMAGENS,
  type ProcessamentoImagens,
} from './processamento-imagens.porta';
import { ProcessamentoImagensSharp } from './processamento-imagens.sharp';

/** Imagens do logo e da foto do produto (seção 10): sharp para processar, S3 para guardar. */
@Module({
  providers: [
    { provide: PROCESSAMENTO_IMAGENS, useClass: ProcessamentoImagensSharp },
    {
      provide: ARMAZENAMENTO_IMAGENS,
      inject: [CONFIGURACAO],
      useFactory: (configuracao: Configuracao) =>
        new ArmazenamentoImagensS3(configuracao.armazenamento),
    },
    {
      provide: GravacaoImagens,
      inject: [PROCESSAMENTO_IMAGENS, ARMAZENAMENTO_IMAGENS, CONFIGURACAO],
      useFactory: (
        processamento: ProcessamentoImagens,
        armazenamento: ArmazenamentoImagens,
        configuracao: Configuracao,
      ) =>
        new GravacaoImagens(
          processamento,
          armazenamento,
          configuracao.armazenamento.urlPublica,
          randomUUID,
        ),
    },
  ],
  exports: [GravacaoImagens, ARMAZENAMENTO_IMAGENS],
})
export class ImagensModule {}
