import { Module } from '@nestjs/common';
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
import { RELOGIO, type Relogio } from '../../compartilhado/tempo/relogio.porta';
import { LOJAS, type Lojas } from '../lojas/aplicacao/portas/lojas.porta';
import { LojasModule } from '../lojas/lojas.module';
import { CadastrarLojista } from './aplicacao/casos-de-uso/cadastrar-lojista.caso-de-uso';
import { Entrar } from './aplicacao/casos-de-uso/entrar.caso-de-uso';
import { RenovarSessao } from './aplicacao/casos-de-uso/renovar-sessao.caso-de-uso';
import { Sair } from './aplicacao/casos-de-uso/sair.caso-de-uso';
import { IniciarSessao } from './aplicacao/iniciar-sessao';
import {
  EMISSOR_TOKEN_ACESSO,
  type EmissorTokenAcesso,
} from './aplicacao/portas/emissor-token-acesso.porta';
import {
  HASH_SENHA,
  type HashSenha,
} from './aplicacao/portas/hash-senha.porta';
import {
  REPOSITORIO_SESSOES,
  type RepositorioSessoes,
} from './aplicacao/portas/repositorio-sessoes.porta';
import {
  REPOSITORIO_USUARIOS,
  type RepositorioUsuarios,
} from './aplicacao/portas/repositorio-usuarios.porta';
import {
  TOKENS_RENOVACAO,
  type TokensRenovacao,
} from './aplicacao/portas/tokens-renovacao.porta';
import { AutenticacaoControlador } from './infraestrutura/entrada/autenticacao.controlador';
import { EmissorTokenAcessoJwt } from './infraestrutura/saida/emissor-token-acesso.jwt';
import { HashSenhaArgon2 } from './infraestrutura/saida/hash-senha.argon2';
import { RepositorioSessoesMongodb } from './infraestrutura/saida/repositorio-sessoes.mongodb';
import { RepositorioUsuariosMongodb } from './infraestrutura/saida/repositorio-usuarios.mongodb';
import {
  MODELO_SESSOES,
  sessoesEsquema,
} from './infraestrutura/saida/sessoes.esquema';
import { TokensRenovacaoCrypto } from './infraestrutura/saida/tokens-renovacao.crypto';
import {
  MODELO_USUARIOS,
  usuariosEsquema,
} from './infraestrutura/saida/usuarios.esquema';

@Module({
  imports: [
    LojasModule,
    MongooseModule.forFeature([
      { name: MODELO_USUARIOS, schema: usuariosEsquema },
      { name: MODELO_SESSOES, schema: sessoesEsquema },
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
    { provide: HASH_SENHA, useClass: HashSenhaArgon2 },
    { provide: TOKENS_RENOVACAO, useClass: TokensRenovacaoCrypto },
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
        TOKENS_RENOVACAO,
        REPOSITORIO_SESSOES,
        RELOGIO,
        CONFIGURACAO,
      ],
      useFactory: (
        emissor: EmissorTokenAcesso,
        tokens: TokensRenovacao,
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
      provide: CadastrarLojista,
      inject: [
        UNIDADE_TRABALHO,
        LOJAS,
        REPOSITORIO_USUARIOS,
        HASH_SENHA,
        IniciarSessao,
      ],
      useFactory: (
        unidade: UnidadeTrabalho,
        lojas: Lojas,
        usuarios: RepositorioUsuarios,
        hashSenha: HashSenha,
        iniciarSessao: IniciarSessao,
      ) =>
        new CadastrarLojista(
          unidade,
          lojas,
          usuarios,
          hashSenha,
          iniciarSessao,
        ),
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
        TOKENS_RENOVACAO,
        EMISSOR_TOKEN_ACESSO,
        RELOGIO,
        CONFIGURACAO,
      ],
      useFactory: (
        sessoes: RepositorioSessoes,
        usuarios: RepositorioUsuarios,
        lojas: Lojas,
        tokens: TokensRenovacao,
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
      inject: [REPOSITORIO_SESSOES, TOKENS_RENOVACAO],
      useFactory: (sessoes: RepositorioSessoes, tokens: TokensRenovacao) =>
        new Sair(sessoes, tokens),
    },
  ],
})
export class AutenticacaoModule {}
