import { Logger, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import {
  CONFIGURACAO,
  type Configuracao,
} from '../../compartilhado/configuracao/configuracao';
import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import {
  RESOLUCAO_TENANT,
  type ResolucaoTenant,
} from '../../compartilhado/tenant/resolucao-tenant.porta';
import {
  CONFIGURACAO_ENTREGA_LOJA,
  type ConfiguracaoEntregaLoja,
} from '../lojas/aplicacao/portas/configuracao-entrega-loja.porta';
import { LojasModule } from '../lojas/lojas.module';
import { ConsultaCepModule } from './consulta-cep.module';
import { CalcularEntregaRaio } from './aplicacao/casos-de-uso/calcular-entrega-raio.caso-de-uso';
import { ConfigurarEntrega } from './aplicacao/casos-de-uso/configurar-entrega.caso-de-uso';
import { EntregaPublica } from './aplicacao/casos-de-uso/entrega-publica.caso-de-uso';
import { GerirZonasEntrega } from './aplicacao/casos-de-uso/gerir-zonas-entrega.caso-de-uso';
import { EntregaRaioPublica } from './aplicacao/casos-de-uso/entrega-raio-publica.caso-de-uso';
import { LocalizarEnderecoLoja } from './aplicacao/casos-de-uso/localizar-endereco-loja.caso-de-uso';
import {
  CONSULTA_CEP,
  type ConsultaCep,
} from './aplicacao/portas/consulta-cep.porta';
import {
  GEOCODIFICACAO_ENDERECO,
  type GeocodificacaoEndereco,
} from './aplicacao/portas/geocodificacao-endereco.porta';
import {
  MEDICAO_ROTA,
  type MedicaoRota,
} from './aplicacao/portas/medicao-rota.porta';
import {
  REPOSITORIO_ZONAS_ENTREGA,
  type RepositorioZonasEntrega,
} from './aplicacao/portas/repositorio-zonas-entrega.porta';
import { ZONAS_ENTREGA } from './aplicacao/portas/zonas-entrega.porta';
import { ConfiguracaoEntregaControlador } from './infraestrutura/entrada/configuracao-entrega.controlador';
import { EntregaPublicaControlador } from './infraestrutura/entrada/entrega-publica.controlador';
import { EntregaRaioPublicaControlador } from './infraestrutura/entrada/entrega-raio-publica.controlador';
import { LocalizacaoLojaControlador } from './infraestrutura/entrada/localizacao-loja.controlador';
import { ZonasEntregaControlador } from './infraestrutura/entrada/zonas-entrega.controlador';
import { GeocodificacaoIndisponivel } from './infraestrutura/saida/geocodificacao.indisponivel';
import { MedicaoRotaIndisponivel } from './infraestrutura/saida/medicao-rota.indisponivel';
import { RepositorioZonasEntregaMongodb } from './infraestrutura/saida/repositorio-zonas-entrega.mongodb';
import {
  MODELO_ZONAS_ENTREGA,
  zonasEntregaEsquema,
} from './infraestrutura/saida/zonas-entrega.esquema';

const registro = new Logger('Entregas');

/**
 * Serviços de mapas (S6-5). Os adaptadores reais são da B86: até lá, as duas portas respondem "indisponível" e o
 * sistema segue o modelo (p6: pino na região aproximada; p9: contingência). Nunca registra a chave.
 */
function avisarSemProvedor(
  nome: string,
  servico: { url: string | null },
): void {
  registro.warn(
    servico.url === null
      ? `${nome} sem URL configurada: o serviço de mapas fica indisponível.`
      : `${nome} configurada, mas o adaptador do provedor ainda não existe: o serviço de mapas fica indisponível.`,
  );
}

/**
 * Entregas (B82: modo, faixas e raio em `/api/painel/entrega`): zonas de entrega do painel (fatia B14, RF11), bairros atendidos e consulta de CEP do
 * cliente (fatia B15, RF16, RNF16) e a porta ZONAS_ENTREGA, que acha a zona do endereço de um
 * pedido (ARQUITETURA-BACKEND.md, seção 2.6).
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MODELO_ZONAS_ENTREGA, schema: zonasEntregaEsquema },
    ]),
    LojasModule,
    ConsultaCepModule,
  ],
  controllers: [
    ZonasEntregaControlador,
    EntregaPublicaControlador,
    ConfiguracaoEntregaControlador,
    EntregaRaioPublicaControlador,
    LocalizacaoLojaControlador,
  ],
  providers: [
    provedorRepositorio(
      REPOSITORIO_ZONAS_ENTREGA,
      MODELO_ZONAS_ENTREGA,
      RepositorioZonasEntregaMongodb,
    ),
    {
      provide: GerirZonasEntrega,
      inject: [REPOSITORIO_ZONAS_ENTREGA],
      useFactory: (repositorio: RepositorioZonasEntrega) =>
        new GerirZonasEntrega(repositorio),
    },
    { provide: ZONAS_ENTREGA, useExisting: GerirZonasEntrega },
    {
      provide: EntregaPublica,
      inject: [
        RESOLUCAO_TENANT,
        REPOSITORIO_ZONAS_ENTREGA,
        CONSULTA_CEP,
        CONFIGURACAO_ENTREGA_LOJA,
      ],
      useFactory: (
        resolucao: ResolucaoTenant,
        repositorio: RepositorioZonasEntrega,
        ceps: ConsultaCep,
        configuracao: ConfiguracaoEntregaLoja,
      ) => new EntregaPublica(resolucao, repositorio, ceps, configuracao),
    },
    {
      provide: GEOCODIFICACAO_ENDERECO,
      inject: [CONFIGURACAO],
      useFactory: ({
        geocodificacao,
      }: Configuracao): GeocodificacaoEndereco => {
        avisarSemProvedor('GEOCODIFICACAO_URL', geocodificacao);
        return new GeocodificacaoIndisponivel();
      },
    },
    {
      provide: MEDICAO_ROTA,
      inject: [CONFIGURACAO],
      useFactory: ({ rotas }: Configuracao): MedicaoRota => {
        avisarSemProvedor('ROTAS_URL', rotas);
        return new MedicaoRotaIndisponivel();
      },
    },
    {
      provide: EntregaRaioPublica,
      inject: [
        RESOLUCAO_TENANT,
        CONFIGURACAO_ENTREGA_LOJA,
        CONSULTA_CEP,
        GEOCODIFICACAO_ENDERECO,
      ],
      useFactory: (
        resolucao: ResolucaoTenant,
        configuracao: ConfiguracaoEntregaLoja,
        ceps: ConsultaCep,
        geocodificacao: GeocodificacaoEndereco,
      ) =>
        new EntregaRaioPublica(resolucao, configuracao, ceps, geocodificacao),
    },
    {
      provide: LocalizarEnderecoLoja,
      inject: [GEOCODIFICACAO_ENDERECO],
      useFactory: (geocodificacao: GeocodificacaoEndereco) =>
        new LocalizarEnderecoLoja(geocodificacao),
    },
    {
      provide: CalcularEntregaRaio,
      inject: [
        RESOLUCAO_TENANT,
        CONFIGURACAO_ENTREGA_LOJA,
        MEDICAO_ROTA,
        CONFIGURACAO,
      ],
      useFactory: (
        resolucao: ResolucaoTenant,
        configuracao: ConfiguracaoEntregaLoja,
        medicao: MedicaoRota,
        { entregaFatorCorrecaoContingencia }: Configuracao,
      ) =>
        new CalcularEntregaRaio(
          resolucao,
          configuracao,
          medicao,
          entregaFatorCorrecaoContingencia,
        ),
    },
    {
      provide: ConfigurarEntrega,
      inject: [CONFIGURACAO_ENTREGA_LOJA],
      useFactory: (lojas: ConfiguracaoEntregaLoja) =>
        new ConfigurarEntrega(lojas),
    },
  ],
  exports: [ZONAS_ENTREGA, CalcularEntregaRaio],
})
export class EntregasModule {}
