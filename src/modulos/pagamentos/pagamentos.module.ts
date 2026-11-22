import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import {
  CONFIGURACAO,
  type Configuracao,
} from '../../compartilhado/configuracao/configuracao';
import {
  CIFRADOR,
  type Cifrador,
} from '../../compartilhado/criptografia/cifrador.porta';
import { RELOGIO, type Relogio } from '../../compartilhado/tempo/relogio.porta';
import {
  TOKENS_ALEATORIOS,
  type TokensAleatorios,
} from '../../compartilhado/tokens/tokens-aleatorios.porta';
import {
  CONEXAO_PIX_LOJA,
  type ConexaoPixLoja,
} from '../lojas/aplicacao/portas/conexao-pix-loja.porta';
import { LojasModule } from '../lojas/lojas.module';
import { ConcluirConexaoProvedorPix } from './aplicacao/casos-de-uso/concluir-conexao-provedor-pix.caso-de-uso';
import { IniciarConexaoProvedorPix } from './aplicacao/casos-de-uso/iniciar-conexao-provedor-pix.caso-de-uso';
import { ObterProvedorPix } from './aplicacao/casos-de-uso/obter-provedor-pix.caso-de-uso';
import {
  PROVEDOR_PIX,
  type ProvedorPix,
} from './aplicacao/portas/provedor-pix.porta';
import {
  REPOSITORIO_ESTADOS_CONEXAO_PIX,
  type RepositorioEstadosConexaoPix,
} from './aplicacao/portas/repositorio-estados-conexao-pix.porta';
import { ServicoCredenciaisPix } from './aplicacao/servico-credenciais-pix';
import { urlRetornoConexaoPix } from './aplicacao/url-retorno-conexao-pix';
import { ProvedorPixControlador } from './infraestrutura/entrada/provedor-pix.controlador';
import {
  estadosConexaoPixEsquema,
  MODELO_ESTADOS_CONEXAO_PIX,
} from './infraestrutura/saida/estados-conexao-pix.esquema';
import { ProvedorPixMercadoPago } from './infraestrutura/saida/provedor-pix.mercado-pago';
import { RepositorioEstadosConexaoPixMongodb } from './infraestrutura/saida/repositorio-estados-conexao-pix.mongodb';

const urlRetorno = (configuracao: Configuracao) =>
  urlRetornoConexaoPix(configuracao.urlFrontend);

/**
 * Pagamentos PIX: a porta do provedor e o Mercado Pago como primeiro adaptador (fatia B21,
 * seção 11.14), a conexão OAuth da loja (fatia B22, RF29) e as credenciais válidas para as
 * chamadas ao provedor. Trocar de provedor é trocar o adaptador aqui.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: MODELO_ESTADOS_CONEXAO_PIX,
        schema: estadosConexaoPixEsquema,
      },
    ]),
    LojasModule,
  ],
  controllers: [ProvedorPixControlador],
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
    provedorRepositorio(
      REPOSITORIO_ESTADOS_CONEXAO_PIX,
      MODELO_ESTADOS_CONEXAO_PIX,
      RepositorioEstadosConexaoPixMongodb,
    ),
    {
      provide: ObterProvedorPix,
      inject: [CONEXAO_PIX_LOJA],
      useFactory: (conexaoLoja: ConexaoPixLoja) =>
        new ObterProvedorPix(conexaoLoja),
    },
    {
      provide: IniciarConexaoProvedorPix,
      inject: [
        REPOSITORIO_ESTADOS_CONEXAO_PIX,
        TOKENS_ALEATORIOS,
        PROVEDOR_PIX,
        RELOGIO,
        CONFIGURACAO,
      ],
      useFactory: (
        estados: RepositorioEstadosConexaoPix,
        tokens: TokensAleatorios,
        provedor: ProvedorPix,
        relogio: Relogio,
        configuracao: Configuracao,
      ) =>
        new IniciarConexaoProvedorPix(
          estados,
          tokens,
          provedor,
          relogio,
          urlRetorno(configuracao),
        ),
    },
    {
      provide: ConcluirConexaoProvedorPix,
      inject: [
        REPOSITORIO_ESTADOS_CONEXAO_PIX,
        PROVEDOR_PIX,
        CONEXAO_PIX_LOJA,
        CIFRADOR,
        RELOGIO,
        CONFIGURACAO,
      ],
      useFactory: (
        estados: RepositorioEstadosConexaoPix,
        provedor: ProvedorPix,
        conexaoLoja: ConexaoPixLoja,
        cifrador: Cifrador,
        relogio: Relogio,
        configuracao: Configuracao,
      ) =>
        new ConcluirConexaoProvedorPix(
          estados,
          provedor,
          conexaoLoja,
          cifrador,
          relogio,
          urlRetorno(configuracao),
        ),
    },
    {
      provide: ServicoCredenciaisPix,
      inject: [CONEXAO_PIX_LOJA, PROVEDOR_PIX, CIFRADOR, RELOGIO],
      useFactory: (
        conexaoLoja: ConexaoPixLoja,
        provedor: ProvedorPix,
        cifrador: Cifrador,
        relogio: Relogio,
      ) => new ServicoCredenciaisPix(conexaoLoja, provedor, cifrador, relogio),
    },
  ],
  exports: [PROVEDOR_PIX, ServicoCredenciaisPix],
})
export class PagamentosModule {}
