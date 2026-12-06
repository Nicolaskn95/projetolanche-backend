import { Logger, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import {
  UNIDADE_TRABALHO,
  type UnidadeTrabalho,
} from '../../compartilhado/banco/unidade-trabalho.porta';
import {
  CONFIGURACAO,
  type Configuracao,
} from '../../compartilhado/configuracao/configuracao';
import { ConsumidorEnvioEmail } from '../../compartilhado/email/consumidor-envio-email';
import { EmailModule } from '../../compartilhado/email/email.module';
import { MONTAGEM_EMAIL } from '../../compartilhado/email/montagem-email.porta';
import {
  FILA_EMAIL,
  type FilaEmail,
} from '../../compartilhado/email/fila-email.porta';
import { SESSAO_ATIVA } from '../../compartilhado/autenticacao/sessao-ativa.porta';
import {
  EMISSOR_TEMPO_REAL,
  type EmissorTempoReal,
} from '../../compartilhado/tempo-real/emissor-tempo-real.porta';
import { TempoRealModule } from '../../compartilhado/tempo-real/tempo-real.module';
import { RELOGIO, type Relogio } from '../../compartilhado/tempo/relogio.porta';
import {
  TOKENS_ALEATORIOS,
  type TokensAleatorios,
} from '../../compartilhado/tokens/tokens-aleatorios.porta';
import {
  ASSINATURAS_PARA_CADASTRO,
  type AssinaturasParaCadastro,
} from '../assinaturas/aplicacao/portas/repositorio-assinaturas.porta';
import { AssinaturasModule } from '../assinaturas/assinaturas.module';
import { LOJAS, type Lojas } from '../lojas/aplicacao/portas/lojas.porta';
import { LojasModule } from '../lojas/lojas.module';
import { ContasLojista } from './aplicacao/contas-lojista.servico';
import { EmissorLinkSenha } from './aplicacao/emissor-link-senha';
import { GravarContaLojista } from './aplicacao/gravar-conta-lojista';
import { CONTAS_LOJISTA_PARA_ADMINISTRACAO } from './aplicacao/portas/contas-lojista-para-administracao.porta';
import { CadastrarLojista } from './aplicacao/casos-de-uso/cadastrar-lojista.caso-de-uso';
import { CriarPrimeiroSuperAdmin } from './aplicacao/casos-de-uso/criar-primeiro-super-admin.caso-de-uso';
import { Entrar } from './aplicacao/casos-de-uso/entrar.caso-de-uso';
import { RedefinirSenha } from './aplicacao/casos-de-uso/redefinir-senha.caso-de-uso';
import { RenovarSessao } from './aplicacao/casos-de-uso/renovar-sessao.caso-de-uso';
import { Sair } from './aplicacao/casos-de-uso/sair.caso-de-uso';
import { TrocarSenha } from './aplicacao/casos-de-uso/trocar-senha.caso-de-uso';
import { SessaoAtiva } from './aplicacao/sessao-ativa';
import { SolicitarRecuperacaoSenha } from './aplicacao/casos-de-uso/solicitar-recuperacao-senha.caso-de-uso';
import { IniciarSessao } from './aplicacao/iniciar-sessao';
import { MontagemEmailAutenticacao } from './aplicacao/montagem-email-autenticacao';
import {
  EMISSOR_TOKEN_ACESSO,
  type EmissorTokenAcesso,
} from './aplicacao/portas/emissor-token-acesso.porta';
import {
  ENCERRADOR_CONEXOES_SESSAO,
  type EncerradorConexoesSessao,
} from './aplicacao/portas/encerrador-conexoes-sessao.porta';
import {
  HASH_SENHA,
  type HashSenha,
} from './aplicacao/portas/hash-senha.porta';
import {
  LOJISTAS_DA_LOJA,
  type LojistasDaLojaConsulta,
} from './aplicacao/portas/lojistas-da-loja.porta';
import {
  REPOSITORIO_SESSOES,
  type RepositorioSessoes,
} from './aplicacao/portas/repositorio-sessoes.porta';
import {
  REPOSITORIO_TOKENS_REDEFINICAO,
  type RepositorioTokensRedefinicao,
} from './aplicacao/portas/repositorio-tokens-redefinicao.porta';
import {
  REPOSITORIO_USUARIOS,
  type RepositorioUsuarios,
} from './aplicacao/portas/repositorio-usuarios.porta';
import {
  TOKENS_OPACOS,
  type TokensOpacos,
} from './aplicacao/portas/tokens-opacos.porta';
import { AutenticacaoControlador } from './infraestrutura/entrada/autenticacao.controlador';
import { EmissorTokenAcessoJwt } from './infraestrutura/saida/emissor-token-acesso.jwt';
import { EncerradorConexoesSessaoTempoReal } from './infraestrutura/saida/encerrador-conexoes-sessao.tempo-real';
import { HashSenhaArgon2 } from './infraestrutura/saida/hash-senha.argon2';
import { RepositorioSessoesMongodb } from './infraestrutura/saida/repositorio-sessoes.mongodb';
import { RepositorioTokensRedefinicaoMongodb } from './infraestrutura/saida/repositorio-tokens-redefinicao.mongodb';
import { RepositorioUsuariosMongodb } from './infraestrutura/saida/repositorio-usuarios.mongodb';
import {
  MODELO_SESSOES,
  sessoesEsquema,
} from './infraestrutura/saida/sessoes.esquema';
import {
  MODELO_TOKENS_REDEFINICAO,
  tokensRedefinicaoEsquema,
} from './infraestrutura/saida/tokens-redefinicao-senha.esquema';
import { TokensOpacosCrypto } from './infraestrutura/saida/tokens-opacos.crypto';
import {
  MODELO_USUARIOS,
  usuariosEsquema,
} from './infraestrutura/saida/usuarios.esquema';

@Module({
  imports: [
    LojasModule,
    AssinaturasModule,
    EmailModule,
    TempoRealModule,
    MongooseModule.forFeature([
      { name: MODELO_USUARIOS, schema: usuariosEsquema },
      { name: MODELO_SESSOES, schema: sessoesEsquema },
      { name: MODELO_TOKENS_REDEFINICAO, schema: tokensRedefinicaoEsquema },
    ]),
  ],
  controllers: [AutenticacaoControlador],
  providers: [
    provedorRepositorio(
      REPOSITORIO_USUARIOS,
      MODELO_USUARIOS,
      RepositorioUsuariosMongodb,
    ),
    provedorRepositorio(
      REPOSITORIO_SESSOES,
      MODELO_SESSOES,
      RepositorioSessoesMongodb,
    ),
    provedorRepositorio(
      REPOSITORIO_TOKENS_REDEFINICAO,
      MODELO_TOKENS_REDEFINICAO,
      RepositorioTokensRedefinicaoMongodb,
    ),
    { provide: LOJISTAS_DA_LOJA, useExisting: REPOSITORIO_USUARIOS },
    {
      provide: MONTAGEM_EMAIL,
      inject: [LOJISTAS_DA_LOJA, LOJAS, RELOGIO, CONFIGURACAO],
      useFactory: (
        lojistas: LojistasDaLojaConsulta,
        lojas: Lojas,
        relogio: Relogio,
        configuracao: Configuracao,
      ) =>
        new MontagemEmailAutenticacao(
          lojistas,
          lojas,
          relogio,
          configuracao.urlFrontend,
        ),
    },
    ConsumidorEnvioEmail,
    { provide: HASH_SENHA, useClass: HashSenhaArgon2 },
    {
      provide: TOKENS_OPACOS,
      inject: [TOKENS_ALEATORIOS],
      useFactory: (aleatorios: TokensAleatorios) =>
        new TokensOpacosCrypto(aleatorios),
    },
    {
      provide: EMISSOR_TOKEN_ACESSO,
      inject: [CONFIGURACAO],
      useFactory: (configuracao: Configuracao) =>
        new EmissorTokenAcessoJwt(
          configuracao.jwtSegredo,
          configuracao.jwtValidadeSegundos,
        ),
    },
    {
      provide: IniciarSessao,
      inject: [
        EMISSOR_TOKEN_ACESSO,
        TOKENS_OPACOS,
        REPOSITORIO_SESSOES,
        RELOGIO,
        CONFIGURACAO,
      ],
      useFactory: (
        emissor: EmissorTokenAcesso,
        tokens: TokensOpacos,
        sessoes: RepositorioSessoes,
        relogio: Relogio,
        configuracao: Configuracao,
      ) =>
        new IniciarSessao(
          emissor,
          tokens,
          sessoes,
          relogio,
          configuracao.sessaoValidadeDias,
        ),
    },
    {
      provide: GravarContaLojista,
      inject: [
        UNIDADE_TRABALHO,
        LOJAS,
        REPOSITORIO_USUARIOS,
        ASSINATURAS_PARA_CADASTRO,
      ],
      useFactory: (
        unidade: UnidadeTrabalho,
        lojas: Lojas,
        usuarios: RepositorioUsuarios,
        assinaturas: AssinaturasParaCadastro,
      ) => new GravarContaLojista(unidade, lojas, usuarios, assinaturas),
    },
    {
      provide: CadastrarLojista,
      inject: [GravarContaLojista, HASH_SENHA, IniciarSessao],
      useFactory: (
        gravarConta: GravarContaLojista,
        hashSenha: HashSenha,
        iniciarSessao: IniciarSessao,
      ) => new CadastrarLojista(gravarConta, hashSenha, iniciarSessao),
    },
    {
      provide: EmissorLinkSenha,
      inject: [
        REPOSITORIO_TOKENS_REDEFINICAO,
        TOKENS_OPACOS,
        RELOGIO,
        CONFIGURACAO,
      ],
      useFactory: (
        tokensRedefinicao: RepositorioTokensRedefinicao,
        tokens: TokensOpacos,
        relogio: Relogio,
        configuracao: Configuracao,
      ) =>
        new EmissorLinkSenha(
          tokensRedefinicao,
          tokens,
          relogio,
          configuracao.urlFrontend,
        ),
    },
    {
      provide: CONTAS_LOJISTA_PARA_ADMINISTRACAO,
      inject: [
        GravarContaLojista,
        HASH_SENHA,
        TOKENS_OPACOS,
        REPOSITORIO_USUARIOS,
        LOJAS,
        EmissorLinkSenha,
        FILA_EMAIL,
      ],
      useFactory: (
        gravarConta: GravarContaLojista,
        hashSenha: HashSenha,
        tokens: TokensOpacos,
        usuarios: RepositorioUsuarios,
        lojas: Lojas,
        emissorLink: EmissorLinkSenha,
        filaEmail: FilaEmail,
      ) =>
        new ContasLojista(
          gravarConta,
          hashSenha,
          tokens,
          usuarios,
          lojas,
          emissorLink,
          filaEmail,
        ),
    },
    {
      provide: CriarPrimeiroSuperAdmin,
      inject: [REPOSITORIO_USUARIOS, HASH_SENHA],
      useFactory: (usuarios: RepositorioUsuarios, hashSenha: HashSenha) =>
        new CriarPrimeiroSuperAdmin(usuarios, hashSenha),
    },
    {
      provide: Entrar,
      inject: [REPOSITORIO_USUARIOS, LOJAS, HASH_SENHA, IniciarSessao],
      useFactory: (
        usuarios: RepositorioUsuarios,
        lojas: Lojas,
        hashSenha: HashSenha,
        iniciarSessao: IniciarSessao,
      ) => new Entrar(usuarios, lojas, hashSenha, iniciarSessao),
    },
    {
      provide: RenovarSessao,
      inject: [
        REPOSITORIO_SESSOES,
        REPOSITORIO_USUARIOS,
        LOJAS,
        TOKENS_OPACOS,
        EMISSOR_TOKEN_ACESSO,
        RELOGIO,
        CONFIGURACAO,
      ],
      useFactory: (
        sessoes: RepositorioSessoes,
        usuarios: RepositorioUsuarios,
        lojas: Lojas,
        tokens: TokensOpacos,
        emissor: EmissorTokenAcesso,
        relogio: Relogio,
        configuracao: Configuracao,
      ) =>
        new RenovarSessao(
          sessoes,
          usuarios,
          lojas,
          tokens,
          emissor,
          relogio,
          configuracao.sessaoValidadeDias,
        ),
    },
    {
      provide: Sair,
      inject: [REPOSITORIO_SESSOES, TOKENS_OPACOS],
      useFactory: (sessoes: RepositorioSessoes, tokens: TokensOpacos) =>
        new Sair(sessoes, tokens),
    },
    {
      provide: SolicitarRecuperacaoSenha,
      inject: [REPOSITORIO_USUARIOS, EmissorLinkSenha, FILA_EMAIL],
      useFactory: (
        usuarios: RepositorioUsuarios,
        emissorLink: EmissorLinkSenha,
        filaEmail: FilaEmail,
      ) => new SolicitarRecuperacaoSenha(usuarios, emissorLink, filaEmail),
    },
    {
      provide: ENCERRADOR_CONEXOES_SESSAO,
      inject: [EMISSOR_TEMPO_REAL],
      useFactory: (emissor: EmissorTempoReal) =>
        new EncerradorConexoesSessaoTempoReal(emissor),
    },
    {
      provide: SESSAO_ATIVA,
      inject: [REPOSITORIO_SESSOES, RELOGIO],
      useFactory: (sessoes: RepositorioSessoes, relogio: Relogio) =>
        new SessaoAtiva(sessoes, relogio),
    },
    {
      provide: TrocarSenha,
      inject: [
        UNIDADE_TRABALHO,
        REPOSITORIO_USUARIOS,
        REPOSITORIO_SESSOES,
        HASH_SENHA,
        ENCERRADOR_CONEXOES_SESSAO,
      ],
      useFactory: (
        unidade: UnidadeTrabalho,
        usuarios: RepositorioUsuarios,
        sessoes: RepositorioSessoes,
        hashSenha: HashSenha,
        encerrador: EncerradorConexoesSessao,
      ) =>
        new TrocarSenha(
          unidade,
          usuarios,
          sessoes,
          hashSenha,
          encerrador,
          new Logger(TrocarSenha.name),
        ),
    },
    {
      provide: RedefinirSenha,
      inject: [
        UNIDADE_TRABALHO,
        REPOSITORIO_TOKENS_REDEFINICAO,
        REPOSITORIO_USUARIOS,
        REPOSITORIO_SESSOES,
        TOKENS_OPACOS,
        HASH_SENHA,
        RELOGIO,
      ],
      useFactory: (
        unidade: UnidadeTrabalho,
        tokensRedefinicao: RepositorioTokensRedefinicao,
        usuarios: RepositorioUsuarios,
        sessoes: RepositorioSessoes,
        tokens: TokensOpacos,
        hashSenha: HashSenha,
        relogio: Relogio,
      ) =>
        new RedefinirSenha(
          unidade,
          tokensRedefinicao,
          usuarios,
          sessoes,
          tokens,
          hashSenha,
          relogio,
        ),
    },
  ],
  exports: [LOJISTAS_DA_LOJA, CONTAS_LOJISTA_PARA_ADMINISTRACAO, SESSAO_ATIVA],
})
export class AutenticacaoModule {}
