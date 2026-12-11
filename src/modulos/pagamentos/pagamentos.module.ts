import { BullModule } from '@nestjs/bullmq';
import { Logger, Module } from '@nestjs/common';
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
import {
  UNIDADE_TRABALHO,
  type UnidadeTrabalho,
} from '../../compartilhado/banco/unidade-trabalho.porta';
import {
  configuracoesPlataformaEsquema,
  MODELO_CONFIGURACOES_PLATAFORMA,
} from './infraestrutura/saida/configuracoes-plataforma.esquema';
import { RepositorioConfiguracaoPixMongodb } from './infraestrutura/saida/repositorio-configuracao-pix.mongodb';
import { ConfiguracaoPixAdminControlador } from './infraestrutura/entrada/configuracao-pix-admin.controlador';
import { ObterConfiguracaoPix } from './aplicacao/casos-de-uso/obter-configuracao-pix.caso-de-uso';
import { ObterConfiguracaoPixDoCheckout } from './aplicacao/casos-de-uso/obter-configuracao-pix-do-checkout.caso-de-uso';
import { SalvarConfiguracaoPix } from './aplicacao/casos-de-uso/salvar-configuracao-pix.caso-de-uso';
import {
  CONFIGURACAO_PIX_PARA_CHECKOUT,
  type ConfiguracaoPixParaCheckout,
} from './aplicacao/portas/configuracao-pix-para-checkout.porta';
import {
  REPOSITORIO_CONFIGURACAO_PIX,
  type RepositorioConfiguracaoPix,
} from './aplicacao/portas/repositorio-configuracao-pix.porta';
import { FILA_WEBHOOKS_PIX } from '../../compartilhado/filas/filas';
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
import { DesconectarProvedorPix } from './aplicacao/casos-de-uso/desconectar-provedor-pix.caso-de-uso';
import { IniciarConexaoProvedorPix } from './aplicacao/casos-de-uso/iniciar-conexao-provedor-pix.caso-de-uso';
import { ObterProvedorPix } from './aplicacao/casos-de-uso/obter-provedor-pix.caso-de-uso';
import { ReceberNotificacaoPix } from './aplicacao/casos-de-uso/receber-notificacao-pix.caso-de-uso';
import {
  FILA_NOTIFICACOES_PIX,
  type FilaNotificacoesPix,
} from './aplicacao/portas/fila-notificacoes-pix.porta';
import { PAGAMENTOS_PIX } from './aplicacao/portas/pagamentos-pix.porta';
import {
  CATALOGO_PROVEDORES_PIX,
  type CatalogoProvedoresPix,
} from './aplicacao/portas/catalogo-provedores-pix.porta';
import {
  REPOSITORIO_ESTADOS_CONEXAO_PIX,
  type RepositorioEstadosConexaoPix,
} from './aplicacao/portas/repositorio-estados-conexao-pix.porta';
import {
  REPOSITORIO_PAGAMENTOS,
  type RepositorioPagamentos,
} from './aplicacao/portas/repositorio-pagamentos.porta';
import { ServicoCredenciaisPix } from './aplicacao/servico-credenciais-pix';
import { ServicoPagamentosPix } from './aplicacao/servico-pagamentos-pix';
import { urlRetornoConexaoPix } from './aplicacao/url-retorno-conexao-pix';
import { CatalogoProvedoresPixFixo } from './infraestrutura/saida/catalogo-provedores-pix.fixo';
import { ProvedorPixControlador } from './infraestrutura/entrada/provedor-pix.controlador';
import { WebhookPixControlador } from './infraestrutura/entrada/webhook-pix.controlador';
import { FilaNotificacoesPixBullmq } from './infraestrutura/saida/fila-notificacoes-pix.bullmq';
import {
  estadosConexaoPixEsquema,
  MODELO_ESTADOS_CONEXAO_PIX,
} from './infraestrutura/saida/estados-conexao-pix.esquema';
import {
  MODELO_PAGAMENTOS,
  pagamentosEsquema,
} from './infraestrutura/saida/pagamentos.esquema';
import { ProvedorPixMercadoPago } from './infraestrutura/saida/provedor-pix.mercado-pago';
import { ProvedorPixPagBank } from './infraestrutura/saida/provedor-pix.pagbank';
import { RepositorioEstadosConexaoPixMongodb } from './infraestrutura/saida/repositorio-estados-conexao-pix.mongodb';
import { RepositorioPagamentosMongodb } from './infraestrutura/saida/repositorio-pagamentos.mongodb';

const urlRetorno = (configuracao: Configuracao) =>
  urlRetornoConexaoPix(configuracao.urlFrontend);

/**
 * Pagamentos PIX: a porta do provedor e o Mercado Pago como primeiro adaptador (fatia B21,
 * seção 11.14), a conexão OAuth da loja (fatia B22, RF29) e as credenciais válidas para as
 * chamadas ao provedor, os pagamentos dos pedidos PIX (porta PAGAMENTOS_PIX, fatia B23) e o webhook
 * de notificação do pagamento (fatia B24, RNF08). Trocar de
 * provedor é trocar o adaptador aqui.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: MODELO_ESTADOS_CONEXAO_PIX,
        schema: estadosConexaoPixEsquema,
      },
      { name: MODELO_PAGAMENTOS, schema: pagamentosEsquema },
      {
        name: MODELO_CONFIGURACOES_PLATAFORMA,
        schema: configuracoesPlataformaEsquema,
      },
    ]),
    LojasModule,
    BullModule.registerQueue({ name: FILA_WEBHOOKS_PIX }),
  ],
  controllers: [
    ProvedorPixControlador,
    WebhookPixControlador,
    ConfiguracaoPixAdminControlador,
  ],
  providers: [
    { provide: FILA_NOTIFICACOES_PIX, useClass: FilaNotificacoesPixBullmq },
    {
      provide: ReceberNotificacaoPix,
      inject: [
        CATALOGO_PROVEDORES_PIX,
        FILA_NOTIFICACOES_PIX,
        REPOSITORIO_PAGAMENTOS,
      ],
      useFactory: (
        catalogo: CatalogoProvedoresPix,
        fila: FilaNotificacoesPix,
        pagamentos: RepositorioPagamentos,
      ) => new ReceberNotificacaoPix(catalogo, fila, pagamentos),
    },
    {
      provide: CATALOGO_PROVEDORES_PIX,
      inject: [CONFIGURACAO, RELOGIO],
      useFactory: (configuracao: Configuracao, relogio: Relogio) =>
        new CatalogoProvedoresPixFixo([
          new ProvedorPixMercadoPago(configuracao.mercadoPago, relogio),
          new ProvedorPixPagBank(configuracao.pagBank, relogio),
        ]),
    },
    provedorRepositorio(
      REPOSITORIO_ESTADOS_CONEXAO_PIX,
      MODELO_ESTADOS_CONEXAO_PIX,
      RepositorioEstadosConexaoPixMongodb,
    ),
    provedorRepositorio(
      REPOSITORIO_CONFIGURACAO_PIX,
      MODELO_CONFIGURACOES_PLATAFORMA,
      RepositorioConfiguracaoPixMongodb,
    ),
    {
      provide: ObterConfiguracaoPix,
      inject: [REPOSITORIO_CONFIGURACAO_PIX],
      useFactory: (repositorio: RepositorioConfiguracaoPix) =>
        new ObterConfiguracaoPix(repositorio),
    },
    {
      provide: CONFIGURACAO_PIX_PARA_CHECKOUT,
      inject: [ObterConfiguracaoPix, CATALOGO_PROVEDORES_PIX],
      useFactory: (
        configuracao: ObterConfiguracaoPix,
        catalogo: CatalogoProvedoresPix,
      ) => new ObterConfiguracaoPixDoCheckout(catalogo, configuracao),
    },
    {
      provide: SalvarConfiguracaoPix,
      inject: [REPOSITORIO_CONFIGURACAO_PIX],
      useFactory: (repositorio: RepositorioConfiguracaoPix) =>
        new SalvarConfiguracaoPix(
          repositorio,
          new Logger('ConfiguracaoPixPlataforma'),
        ),
    },
    provedorRepositorio(
      REPOSITORIO_PAGAMENTOS,
      MODELO_PAGAMENTOS,
      RepositorioPagamentosMongodb,
    ),
    {
      provide: ObterProvedorPix,
      inject: [CONEXAO_PIX_LOJA],
      useFactory: (conexaoLoja: ConexaoPixLoja) =>
        new ObterProvedorPix(conexaoLoja),
    },
    {
      provide: DesconectarProvedorPix,
      inject: [UNIDADE_TRABALHO, REPOSITORIO_PAGAMENTOS, CONEXAO_PIX_LOJA],
      useFactory: (
        unidade: UnidadeTrabalho,
        pagamentos: RepositorioPagamentos,
        conexaoLoja: ConexaoPixLoja,
      ) => new DesconectarProvedorPix(unidade, pagamentos, conexaoLoja),
    },
    {
      provide: IniciarConexaoProvedorPix,
      inject: [
        REPOSITORIO_ESTADOS_CONEXAO_PIX,
        TOKENS_ALEATORIOS,
        CATALOGO_PROVEDORES_PIX,
        RELOGIO,
        CONFIGURACAO,
        CONFIGURACAO_PIX_PARA_CHECKOUT,
      ],
      useFactory: (
        estados: RepositorioEstadosConexaoPix,
        tokens: TokensAleatorios,
        catalogo: CatalogoProvedoresPix,
        relogio: Relogio,
        configuracao: Configuracao,
        configuracaoPix: ConfiguracaoPixParaCheckout,
      ) =>
        new IniciarConexaoProvedorPix(
          estados,
          tokens,
          catalogo,
          relogio,
          urlRetorno(configuracao),
          configuracaoPix,
        ),
    },
    {
      provide: ConcluirConexaoProvedorPix,
      inject: [
        REPOSITORIO_ESTADOS_CONEXAO_PIX,
        CATALOGO_PROVEDORES_PIX,
        CONEXAO_PIX_LOJA,
        CIFRADOR,
        RELOGIO,
        CONFIGURACAO,
        CONFIGURACAO_PIX_PARA_CHECKOUT,
      ],
      useFactory: (
        estados: RepositorioEstadosConexaoPix,
        catalogo: CatalogoProvedoresPix,
        conexaoLoja: ConexaoPixLoja,
        cifrador: Cifrador,
        relogio: Relogio,
        configuracao: Configuracao,
        configuracaoPix: ConfiguracaoPixParaCheckout,
      ) =>
        new ConcluirConexaoProvedorPix(
          estados,
          catalogo,
          conexaoLoja,
          cifrador,
          relogio,
          urlRetorno(configuracao),
          configuracaoPix,
        ),
    },
    {
      provide: ServicoCredenciaisPix,
      inject: [CONEXAO_PIX_LOJA, CATALOGO_PROVEDORES_PIX, CIFRADOR, RELOGIO],
      useFactory: (
        conexaoLoja: ConexaoPixLoja,
        catalogo: CatalogoProvedoresPix,
        cifrador: Cifrador,
        relogio: Relogio,
      ) => new ServicoCredenciaisPix(conexaoLoja, catalogo, cifrador, relogio),
    },
    {
      provide: PAGAMENTOS_PIX,
      inject: [
        ServicoCredenciaisPix,
        CATALOGO_PROVEDORES_PIX,
        CONEXAO_PIX_LOJA,
        REPOSITORIO_PAGAMENTOS,
        RELOGIO,
      ],
      useFactory: (
        credenciais: ServicoCredenciaisPix,
        catalogo: CatalogoProvedoresPix,
        conexaoLoja: ConexaoPixLoja,
        repositorio: RepositorioPagamentos,
        relogio: Relogio,
      ) =>
        new ServicoPagamentosPix(
          credenciais,
          catalogo,
          conexaoLoja,
          repositorio,
          relogio,
        ),
    },
  ],
  exports: [
    CATALOGO_PROVEDORES_PIX,
    ServicoCredenciaisPix,
    PAGAMENTOS_PIX,
    CONFIGURACAO_PIX_PARA_CHECKOUT,
  ],
})
export class PagamentosModule {}
