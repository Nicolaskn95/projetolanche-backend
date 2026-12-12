import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import { GravacaoImagens } from '../../compartilhado/imagens/gravacao-imagens';
import { ImagensModule } from '../../compartilhado/imagens/imagens.module';
import { REFERENCIAS_IMAGENS_LOJAS } from '../../compartilhado/imagens/referencias-imagens.porta';
import {
  CONSULTA_CEP,
  type ConsultaCep,
} from '../entregas/aplicacao/portas/consulta-cep.porta';
import { ConsultaCepModule } from '../entregas/consulta-cep.module';
import { ConsultarCepPainel } from './aplicacao/casos-de-uso/consultar-cep-painel.caso-de-uso';
import { ConfigurarLoja } from './aplicacao/casos-de-uso/configurar-loja.caso-de-uso';
import {
  TrocarCapa,
  TrocarLogo,
} from './aplicacao/casos-de-uso/trocar-imagem-loja.caso-de-uso';
import { RELOGIO, type Relogio } from '../../compartilhado/tempo/relogio.porta';
import { RESOLUCAO_TENANT } from '../../compartilhado/tenant/resolucao-tenant.porta';
import { CONFIGURACAO_ENTREGA_LOJA } from './aplicacao/portas/configuracao-entrega-loja.porta';
import { CONEXAO_PIX_LOJA } from './aplicacao/portas/conexao-pix-loja.porta';
import { CONEXAO_WHATSAPP_LOJA } from './aplicacao/portas/conexao-whatsapp-loja.porta';
import { LOJAS_PARA_ADMINISTRACAO } from './aplicacao/portas/lojas-para-administracao.porta';
import { LOJAS_PARA_PEDIDO } from './aplicacao/portas/lojas-para-pedido.porta';
import { LOJAS_PUBLICAS } from './aplicacao/portas/lojas-publicas.porta';
import { SITUACAO_LOJA } from './aplicacao/portas/situacao-loja.porta';
import { LOJAS } from './aplicacao/portas/lojas.porta';
import {
  REPOSITORIO_LOJAS,
  type RepositorioLojas,
} from './aplicacao/portas/repositorio-lojas.porta';
import { ServicoLojas } from './aplicacao/servico-lojas';
import { ServicoLojasParaPedido } from './aplicacao/servico-lojas-para-pedido';
import { ServicoLojasPublicas } from './aplicacao/servico-lojas-publicas';
import { ConfiguracaoEntregaLojaMongodb } from './infraestrutura/saida/configuracao-entrega-loja.mongodb';
import { ConexaoWhatsappLojaMongodb } from './infraestrutura/saida/conexao-whatsapp-loja.mongodb';
import { LojasParaAdministracaoMongodb } from './infraestrutura/saida/lojas-para-administracao.mongodb';
import { ReferenciasImagensLojasMongodb } from './infraestrutura/saida/referencias-imagens-lojas.mongodb';
import { SituacaoLojaMongodb } from './infraestrutura/saida/situacao-loja.mongodb';
import { LojaControlador } from './infraestrutura/entrada/loja.controlador';
import {
  lojasEsquema,
  MODELO_LOJAS,
} from './infraestrutura/saida/lojas.esquema';
import { RepositorioLojasMongodb } from './infraestrutura/saida/repositorio-lojas.mongodb';

/**
 * Loja: a porta LOJAS para os outros módulos (o cadastro cria a loja por ela) e as rotas do painel
 * de dados, horários e cor (fatia B5) e do logo (fatia B6). Para o cardápio público (fatia B11),
 * a resolução do tenant pelo slug (RESOLUCAO_TENANT) e os dados públicos da loja (LOJAS_PUBLICAS).
 * Para a criação do pedido (fatia B17), a disponibilidade e as regras de pedido (LOJAS_PARA_PEDIDO).
 * Para o módulo pagamentos, a conexão com o provedor PIX (CONEXAO_PIX_LOJA, fatia B22).
 * Para o módulo whatsapp, a conexão do WhatsApp da loja (CONEXAO_WHATSAPP_LOJA, fatia B31).
 * Para o módulo entregas, a configuração de entrega gravada na loja (CONFIGURACAO_ENTREGA_LOJA, fatia B82).
 */
@Module({
  imports: [
    MongooseModule.forFeature([{ name: MODELO_LOJAS, schema: lojasEsquema }]),
    ImagensModule,
    ConsultaCepModule,
  ],
  controllers: [LojaControlador],
  providers: [
    provedorRepositorio(
      REPOSITORIO_LOJAS,
      MODELO_LOJAS,
      RepositorioLojasMongodb,
    ),
    { provide: CONEXAO_PIX_LOJA, useExisting: REPOSITORIO_LOJAS },
    provedorRepositorio(
      CONEXAO_WHATSAPP_LOJA,
      MODELO_LOJAS,
      ConexaoWhatsappLojaMongodb,
    ),
    provedorRepositorio(
      CONFIGURACAO_ENTREGA_LOJA,
      MODELO_LOJAS,
      ConfiguracaoEntregaLojaMongodb,
    ),
    provedorRepositorio(
      REFERENCIAS_IMAGENS_LOJAS,
      MODELO_LOJAS,
      ReferenciasImagensLojasMongodb,
    ),
    provedorRepositorio(SITUACAO_LOJA, MODELO_LOJAS, SituacaoLojaMongodb),
    provedorRepositorio(
      LOJAS_PARA_ADMINISTRACAO,
      MODELO_LOJAS,
      LojasParaAdministracaoMongodb,
    ),
    {
      provide: LOJAS,
      inject: [REPOSITORIO_LOJAS],
      useFactory: (repositorio: RepositorioLojas) =>
        new ServicoLojas(repositorio),
    },
    {
      provide: ServicoLojasPublicas,
      inject: [REPOSITORIO_LOJAS, GravacaoImagens, RELOGIO],
      useFactory: (
        repositorio: RepositorioLojas,
        imagens: GravacaoImagens,
        relogio: Relogio,
      ) => new ServicoLojasPublicas(repositorio, imagens, relogio),
    },
    { provide: RESOLUCAO_TENANT, useExisting: ServicoLojasPublicas },
    { provide: LOJAS_PUBLICAS, useExisting: ServicoLojasPublicas },
    {
      provide: LOJAS_PARA_PEDIDO,
      inject: [REPOSITORIO_LOJAS, RELOGIO],
      useFactory: (repositorio: RepositorioLojas, relogio: Relogio) =>
        new ServicoLojasParaPedido(repositorio, relogio),
    },
    {
      provide: ConsultarCepPainel,
      inject: [CONSULTA_CEP],
      useFactory: (ceps: ConsultaCep) => new ConsultarCepPainel(ceps),
    },
    ...[ConfigurarLoja, TrocarLogo, TrocarCapa].map((CasoDeUso) => ({
      provide: CasoDeUso,
      inject: [REPOSITORIO_LOJAS, GravacaoImagens],
      useFactory: (repositorio: RepositorioLojas, imagens: GravacaoImagens) =>
        new CasoDeUso(repositorio, imagens),
    })),
  ],
  exports: [
    LOJAS,
    RESOLUCAO_TENANT,
    LOJAS_PUBLICAS,
    LOJAS_PARA_PEDIDO,
    CONEXAO_PIX_LOJA,
    CONEXAO_WHATSAPP_LOJA,
    CONFIGURACAO_ENTREGA_LOJA,
    SITUACAO_LOJA,
    LOJAS_PARA_ADMINISTRACAO,
    REFERENCIAS_IMAGENS_LOJAS,
  ],
})
export class LojasModule {}
