import { Controller, UseInterceptors } from '@nestjs/common';

import {
  rotaCadastrarLojista,
  rotaEntrar,
  rotaRedefinirSenha,
  rotaRenovarSessao,
  rotaSair,
  rotaSolicitarRecuperacaoSenha,
  rotaTrocarSenhaLojista,
  rotaTrocarSenhaSuperAdmin,
  type CadastrarLojistaEntrada,
  type ConteudoTokenAcesso,
  type EntrarEntrada,
  type RedefinirSenhaEntrada,
  type SolicitarRecuperacaoSenhaEntrada,
  type TrocarSenhaEntrada,
} from '../../../../contratos';
import { SessaoAtual } from '../../../../compartilhado/autenticacao/sessao-atual';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { CadastrarLojista } from '../../aplicacao/casos-de-uso/cadastrar-lojista.caso-de-uso';
import { Entrar } from '../../aplicacao/casos-de-uso/entrar.caso-de-uso';
import { RedefinirSenha } from '../../aplicacao/casos-de-uso/redefinir-senha.caso-de-uso';
import { RenovarSessao } from '../../aplicacao/casos-de-uso/renovar-sessao.caso-de-uso';
import { Sair } from '../../aplicacao/casos-de-uso/sair.caso-de-uso';
import { SolicitarRecuperacaoSenha } from '../../aplicacao/casos-de-uso/solicitar-recuperacao-senha.caso-de-uso';
import { TrocarSenha } from '../../aplicacao/casos-de-uso/trocar-senha.caso-de-uso';
import type { SessaoIniciada } from '../../aplicacao/iniciar-sessao';
import { ApagarCookieRenovacao } from './apagar-cookie-renovacao.interceptor';
import { CookieRenovacao } from './cookie-renovacao';
import { GravarCookieRenovacao } from './gravar-cookie-renovacao.interceptor';

/**
 * Rotas de `/api/autenticacao`: cadastro e login (RF21) iniciam sessão; renovar e sair só usam
 * o cookie de renovação (acesso `cookie_renovacao`); recuperação e redefinição de senha (RF22)
 * respondem 204 e não iniciam sessão; a troca de senha pelo perfil (RF39, RF14) é do usuário
 * autenticado, lojista ou Super Admin.
 */
@Controller()
export class AutenticacaoControlador {
  constructor(
    private readonly cadastrarLojista: CadastrarLojista,
    private readonly entrar: Entrar,
    private readonly renovarSessao: RenovarSessao,
    private readonly sairDaSessao: Sair,
    private readonly solicitarRecuperacaoSenha: SolicitarRecuperacaoSenha,
    private readonly redefinirSenha: RedefinirSenha,
    private readonly trocarSenha: TrocarSenha,
  ) {}

  @Rota(rotaCadastrarLojista)
  @UseInterceptors(GravarCookieRenovacao)
  cadastrar(
    @Entrada(rotaCadastrarLojista, 'corpo') entrada: CadastrarLojistaEntrada,
  ): Promise<SessaoIniciada> {
    return this.cadastrarLojista.executar(entrada);
  }

  @Rota(rotaEntrar)
  @UseInterceptors(GravarCookieRenovacao)
  entrarComSenha(
    @Entrada(rotaEntrar, 'corpo') entrada: EntrarEntrada,
  ): Promise<SessaoIniciada> {
    return this.entrar.executar(entrada);
  }

  @Rota(rotaRenovarSessao)
  @UseInterceptors(GravarCookieRenovacao)
  renovar(@CookieRenovacao() token: string | null): Promise<SessaoIniciada> {
    return this.renovarSessao.executar(token);
  }

  @Rota(rotaSair)
  @UseInterceptors(ApagarCookieRenovacao)
  sair(@CookieRenovacao() token: string | null): Promise<void> {
    return this.sairDaSessao.executar(token);
  }

  @Rota(rotaSolicitarRecuperacaoSenha)
  solicitarRecuperacao(
    @Entrada(rotaSolicitarRecuperacaoSenha, 'corpo')
    entrada: SolicitarRecuperacaoSenhaEntrada,
  ): Promise<void> {
    return this.solicitarRecuperacaoSenha.executar(entrada);
  }

  @Rota(rotaRedefinirSenha)
  redefinir(
    @Entrada(rotaRedefinirSenha, 'corpo') entrada: RedefinirSenhaEntrada,
  ): Promise<void> {
    return this.redefinirSenha.executar(entrada);
  }

  @Rota(rotaTrocarSenhaLojista)
  trocarSenhaDoLojista(
    @Entrada(rotaTrocarSenhaLojista, 'corpo') entrada: TrocarSenhaEntrada,
    @SessaoAtual() sessao: ConteudoTokenAcesso,
  ): Promise<void> {
    return this.trocarSenha.executar(entrada, sessao);
  }

  @Rota(rotaTrocarSenhaSuperAdmin)
  trocarSenhaDoSuperAdmin(
    @Entrada(rotaTrocarSenhaSuperAdmin, 'corpo') entrada: TrocarSenhaEntrada,
    @SessaoAtual() sessao: ConteudoTokenAcesso,
  ): Promise<void> {
    return this.trocarSenha.executar(entrada, sessao);
  }
}
