import { Controller, UseInterceptors } from '@nestjs/common';

import {
  rotaCadastrarLojista,
  rotaEntrar,
  rotaRenovarSessao,
  rotaSair,
  type CadastrarLojistaEntrada,
  type EntrarEntrada,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { CadastrarLojista } from '../../aplicacao/casos-de-uso/cadastrar-lojista.caso-de-uso';
import { Entrar } from '../../aplicacao/casos-de-uso/entrar.caso-de-uso';
import { RenovarSessao } from '../../aplicacao/casos-de-uso/renovar-sessao.caso-de-uso';
import { Sair } from '../../aplicacao/casos-de-uso/sair.caso-de-uso';
import type { SessaoIniciada } from '../../aplicacao/iniciar-sessao';
import { ApagarCookieRenovacao } from './apagar-cookie-renovacao.interceptor';
import { CookieRenovacao } from './cookie-renovacao';
import { GravarCookieRenovacao } from './gravar-cookie-renovacao.interceptor';

/**
 * Rotas de `/api/autenticacao`: cadastro e login (RF21) iniciam sessão; renovar e sair só usam
 * o cookie de renovação (acesso `cookie_renovacao`).
 */
@Controller()
export class AutenticacaoControlador {
  constructor(
    private readonly cadastrarLojista: CadastrarLojista,
    private readonly entrar: Entrar,
    private readonly renovarSessao: RenovarSessao,
    private readonly sairDaSessao: Sair,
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
}
