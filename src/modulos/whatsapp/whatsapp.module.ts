import { Module } from '@nestjs/common';

import {
  CONFIGURACAO,
  type Configuracao,
} from '../../compartilhado/configuracao/configuracao';
import { RELOGIO, type Relogio } from '../../compartilhado/tempo/relogio.porta';
import {
  TOKENS_ALEATORIOS,
  type TokensAleatorios,
} from '../../compartilhado/tokens/tokens-aleatorios.porta';
import {
  CONEXAO_WHATSAPP_LOJA,
  type ConexaoWhatsappLoja,
} from '../lojas/aplicacao/portas/conexao-whatsapp-loja.porta';
import { LojasModule } from '../lojas/lojas.module';
import { IniciarConexaoWhatsapp } from './aplicacao/casos-de-uso/iniciar-conexao-whatsapp.caso-de-uso';
import { ObterWhatsapp } from './aplicacao/casos-de-uso/obter-whatsapp.caso-de-uso';
import {
  PROVEDOR_WHATSAPP,
  type ProvedorWhatsapp,
} from './aplicacao/portas/provedor-whatsapp.porta';
import { WhatsappControlador } from './infraestrutura/entrada/whatsapp.controlador';
import { ProvedorWhatsappEvolution } from './infraestrutura/saida/provedor-whatsapp.evolution';

/**
 * WhatsApp da loja (RF30, RNF04): adaptador da Evolution API (B30) e rotas de situação e
 * geração do QR Code no painel (B31). O webhook e a varredura chegam em B32; o envio em B33.
 */
@Module({
  imports: [LojasModule],
  controllers: [WhatsappControlador],
  providers: [
    {
      provide: PROVEDOR_WHATSAPP,
      inject: [CONFIGURACAO],
      useFactory: (configuracao: Configuracao) =>
        new ProvedorWhatsappEvolution(configuracao.evolution),
    },
    {
      provide: ObterWhatsapp,
      inject: [CONEXAO_WHATSAPP_LOJA],
      useFactory: (conexaoLoja: ConexaoWhatsappLoja) =>
        new ObterWhatsapp(conexaoLoja),
    },
    {
      provide: IniciarConexaoWhatsapp,
      inject: [
        CONEXAO_WHATSAPP_LOJA,
        PROVEDOR_WHATSAPP,
        TOKENS_ALEATORIOS,
        RELOGIO,
        CONFIGURACAO,
      ],
      useFactory: (
        conexaoLoja: ConexaoWhatsappLoja,
        provedor: ProvedorWhatsapp,
        tokens: TokensAleatorios,
        relogio: Relogio,
        configuracao: Configuracao,
      ) =>
        new IniciarConexaoWhatsapp(
          conexaoLoja,
          provedor,
          tokens,
          relogio,
          configuracao.evolution.urlRetorno,
        ),
    },
  ],
  exports: [PROVEDOR_WHATSAPP],
})
export class WhatsappModule {}
