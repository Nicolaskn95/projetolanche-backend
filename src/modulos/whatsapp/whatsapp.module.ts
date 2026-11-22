import { Module } from '@nestjs/common';

import {
  CONFIGURACAO,
  type Configuracao,
} from '../../compartilhado/configuracao/configuracao';
import { PROVEDOR_WHATSAPP } from './aplicacao/portas/provedor-whatsapp.porta';
import { ProvedorWhatsappEvolution } from './infraestrutura/saida/provedor-whatsapp.evolution';

/**
 * WhatsApp da loja (RF30, RNF04). Nesta fatia só liga a porta ao adaptador da Evolution API; as rotas,
 * os consumidores e as portas exportadas chegam nas fatias B31 a B33.
 */
@Module({
  providers: [
    {
      provide: PROVEDOR_WHATSAPP,
      inject: [CONFIGURACAO],
      useFactory: (configuracao: Configuracao) =>
        new ProvedorWhatsappEvolution(configuracao.evolution),
    },
  ],
  exports: [PROVEDOR_WHATSAPP],
})
export class WhatsappModule {}
