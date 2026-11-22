import { Module } from '@nestjs/common';

import {
  CONFIGURACAO,
  type Configuracao,
} from '../../compartilhado/configuracao/configuracao';
import { RELOGIO, type Relogio } from '../../compartilhado/tempo/relogio.porta';
import { PROVEDOR_PIX } from './aplicacao/portas/provedor-pix.porta';
import { ProvedorPixMercadoPago } from './infraestrutura/saida/provedor-pix.mercado-pago';

/**
 * Pagamentos PIX: a porta do provedor e o Mercado Pago como primeiro adaptador (fatia B21,
 * seção 11.14). Os casos de uso e as rotas chegam nas fatias seguintes; trocar de provedor é
 * trocar o adaptador aqui.
 */
@Module({
  providers: [
    {
      provide: PROVEDOR_PIX,
      inject: [CONFIGURACAO, RELOGIO],
      useFactory: (configuracao: Configuracao, relogio: Relogio) =>
        new ProvedorPixMercadoPago(
          configuracao.mercadoPago,
          configuracao.urlApiPublica,
          relogio,
        ),
    },
  ],
  exports: [PROVEDOR_PIX],
})
export class PagamentosModule {}
