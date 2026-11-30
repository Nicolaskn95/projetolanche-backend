import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import {
  UNIDADE_TRABALHO,
  type UnidadeTrabalho,
} from '../../compartilhado/banco/unidade-trabalho.porta';
import {
  RESOLUCAO_TENANT,
  type ResolucaoTenant,
} from '../../compartilhado/tenant/resolucao-tenant.porta';
import {
  LOJAS_PUBLICAS,
  type LojasPublicas,
} from '../lojas/aplicacao/portas/lojas-publicas.porta';
import {
  CONFIGURACAO_PIX_PARA_CHECKOUT,
  type ConfiguracaoPixParaCheckout,
} from '../pagamentos/aplicacao/portas/configuracao-pix-para-checkout.porta';
import { PagamentosModule } from '../pagamentos/pagamentos.module';
import { LojasModule } from '../lojas/lojas.module';
import { ObterCardapioPublico } from './aplicacao/casos-de-uso/obter-cardapio-publico.caso-de-uso';
import { CardapioPublicoControlador } from './infraestrutura/entrada/cardapio-publico.controlador';
import { GerirCategorias } from './aplicacao/casos-de-uso/gerir-categorias.caso-de-uso';
import { GerirGruposOpcoes } from './aplicacao/casos-de-uso/gerir-grupos-opcoes.caso-de-uso';
import { GravacaoImagens } from '../../compartilhado/imagens/gravacao-imagens';
import { ImagensModule } from '../../compartilhado/imagens/imagens.module';
import { REFERENCIAS_IMAGENS_PRODUTOS } from '../../compartilhado/imagens/referencias-imagens.porta';
import { TrocarFotoProduto } from './aplicacao/casos-de-uso/trocar-foto-produto.caso-de-uso';
import { GerirProdutos } from './aplicacao/casos-de-uso/gerir-produtos.caso-de-uso';
import { ObterCardapioPainel } from './aplicacao/casos-de-uso/obter-cardapio-painel.caso-de-uso';
import {
  REPOSITORIO_CATEGORIAS,
  type RepositorioCategorias,
} from './aplicacao/portas/repositorio-categorias.porta';
import {
  REPOSITORIO_GRUPOS_OPCOES,
  type RepositorioGruposOpcoes,
} from './aplicacao/portas/repositorio-grupos-opcoes.porta';
import {
  REPOSITORIO_PRODUTOS,
  type RepositorioProdutos,
} from './aplicacao/portas/repositorio-produtos.porta';
import { CARDAPIO_PARA_PEDIDO } from './aplicacao/portas/cardapio-para-pedido.porta';
import { ServicoCardapioParaPedido } from './aplicacao/servico-cardapio-para-pedido';
import { CardapioControlador } from './infraestrutura/entrada/cardapio.controlador';
import { CategoriasControlador } from './infraestrutura/entrada/categorias.controlador';
import { GruposOpcoesControlador } from './infraestrutura/entrada/grupos-opcoes.controlador';
import { ProdutosControlador } from './infraestrutura/entrada/produtos.controlador';
import {
  categoriasEsquema,
  MODELO_CATEGORIAS,
} from './infraestrutura/saida/categorias.esquema';
import {
  gruposOpcoesEsquema,
  MODELO_GRUPOS_OPCOES,
} from './infraestrutura/saida/grupos-opcoes.esquema';
import {
  MODELO_PRODUTOS,
  produtosEsquema,
} from './infraestrutura/saida/produtos.esquema';
import { RepositorioCategoriasMongodb } from './infraestrutura/saida/repositorio-categorias.mongodb';
import { RepositorioGruposOpcoesMongodb } from './infraestrutura/saida/repositorio-grupos-opcoes.mongodb';
import { ReferenciasImagensProdutosMongodb } from './infraestrutura/saida/referencias-imagens-produtos.mongodb';
import { RepositorioProdutosMongodb } from './infraestrutura/saida/repositorio-produtos.mongodb';

/**
 * Cardápio do painel (RF08): categorias (B7), grupos de opções (B8), produtos (B9) e foto do
 * produto (B10). Cardápio público do cliente final pelo slug (B11, RF01 e RF02). Porta
 * CARDAPIO_PARA_PEDIDO, que dá ao módulo pedidos os produtos da loja (B16).
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MODELO_CATEGORIAS, schema: categoriasEsquema },
      { name: MODELO_GRUPOS_OPCOES, schema: gruposOpcoesEsquema },
      { name: MODELO_PRODUTOS, schema: produtosEsquema },
    ]),
    ImagensModule,
    LojasModule,
    PagamentosModule,
  ],
  controllers: [
    CardapioControlador,
    CardapioPublicoControlador,
    CategoriasControlador,
    GruposOpcoesControlador,
    ProdutosControlador,
  ],
  providers: [
    provedorRepositorio(
      REPOSITORIO_CATEGORIAS,
      MODELO_CATEGORIAS,
      RepositorioCategoriasMongodb,
    ),
    provedorRepositorio(
      REPOSITORIO_GRUPOS_OPCOES,
      MODELO_GRUPOS_OPCOES,
      RepositorioGruposOpcoesMongodb,
    ),
    provedorRepositorio(
      REPOSITORIO_PRODUTOS,
      MODELO_PRODUTOS,
      RepositorioProdutosMongodb,
    ),
    provedorRepositorio(
      REFERENCIAS_IMAGENS_PRODUTOS,
      MODELO_PRODUTOS,
      ReferenciasImagensProdutosMongodb,
    ),
    {
      provide: GerirCategorias,
      inject: [REPOSITORIO_CATEGORIAS, REPOSITORIO_PRODUTOS],
      useFactory: (
        categorias: RepositorioCategorias,
        produtos: RepositorioProdutos,
      ) => new GerirCategorias(categorias, produtos),
    },
    {
      provide: GerirGruposOpcoes,
      inject: [
        REPOSITORIO_GRUPOS_OPCOES,
        REPOSITORIO_PRODUTOS,
        UNIDADE_TRABALHO,
      ],
      useFactory: (
        grupos: RepositorioGruposOpcoes,
        produtos: RepositorioProdutos,
        unidade: UnidadeTrabalho,
      ) => new GerirGruposOpcoes(grupos, produtos, unidade),
    },
    {
      provide: GerirProdutos,
      inject: [
        REPOSITORIO_PRODUTOS,
        REPOSITORIO_CATEGORIAS,
        REPOSITORIO_GRUPOS_OPCOES,
        GravacaoImagens,
      ],
      useFactory: (
        produtos: RepositorioProdutos,
        categorias: RepositorioCategorias,
        grupos: RepositorioGruposOpcoes,
        imagens: GravacaoImagens,
      ) => new GerirProdutos(produtos, categorias, grupos, imagens),
    },
    {
      provide: TrocarFotoProduto,
      inject: [REPOSITORIO_PRODUTOS, GravacaoImagens],
      useFactory: (produtos: RepositorioProdutos, imagens: GravacaoImagens) =>
        new TrocarFotoProduto(produtos, imagens),
    },
    {
      provide: ObterCardapioPainel,
      inject: [
        REPOSITORIO_CATEGORIAS,
        REPOSITORIO_GRUPOS_OPCOES,
        REPOSITORIO_PRODUTOS,
        GravacaoImagens,
      ],
      useFactory: (
        categorias: RepositorioCategorias,
        grupos: RepositorioGruposOpcoes,
        produtos: RepositorioProdutos,
        imagens: GravacaoImagens,
      ) => new ObterCardapioPainel(categorias, grupos, produtos, imagens),
    },
    {
      provide: ObterCardapioPublico,
      inject: [
        RESOLUCAO_TENANT,
        LOJAS_PUBLICAS,
        REPOSITORIO_CATEGORIAS,
        REPOSITORIO_GRUPOS_OPCOES,
        REPOSITORIO_PRODUTOS,
        GravacaoImagens,
        CONFIGURACAO_PIX_PARA_CHECKOUT,
      ],
      useFactory: (
        resolucao: ResolucaoTenant,
        lojas: LojasPublicas,
        categorias: RepositorioCategorias,
        grupos: RepositorioGruposOpcoes,
        produtos: RepositorioProdutos,
        imagens: GravacaoImagens,
        configuracaoPix: ConfiguracaoPixParaCheckout,
      ) =>
        new ObterCardapioPublico(
          resolucao,
          lojas,
          categorias,
          grupos,
          produtos,
          imagens,
          configuracaoPix,
        ),
    },
    {
      provide: CARDAPIO_PARA_PEDIDO,
      inject: [
        REPOSITORIO_PRODUTOS,
        REPOSITORIO_CATEGORIAS,
        REPOSITORIO_GRUPOS_OPCOES,
      ],
      useFactory: (
        produtos: RepositorioProdutos,
        categorias: RepositorioCategorias,
        grupos: RepositorioGruposOpcoes,
      ) => new ServicoCardapioParaPedido(produtos, categorias, grupos),
    },
  ],
  exports: [CARDAPIO_PARA_PEDIDO, REFERENCIAS_IMAGENS_PRODUTOS],
})
export class CardapioModule {}
