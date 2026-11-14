import { Controller, UseInterceptors } from '@nestjs/common';

import {
  rotaCadastrarLojista,
  rotaEntrar,
  type CadastrarLojistaEntrada,
  type EntrarEntrada,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { CadastrarLojista } from '../../aplicacao/casos-de-uso/cadastrar-lojista.caso-de-uso';
import { Entrar } from '../../aplicacao/casos-de-uso/entrar.caso-de-uso';
import type { SessaoIniciada } from '../../aplicacao/iniciar-sessao';
import { GravarCookieRenovacao } from './gravar-cookie-renovacao.interceptor';

/** Rotas de autenticação da fatia B1: cadastro e login (RF21). Ambas iniciam sessão. */
@Controller()
@UseInterceptors(GravarCookieRenovacao)
export class AutenticacaoControlador {
  constructor(
    private readonly cadastrarLojista: CadastrarLojista,
    private readonly entrar: Entrar,
  ) {}

  @Rota(rotaCadastrarLojista)
  cadastrar(
    @Entrada(rotaCadastrarLojista, 'corpo') entrada: CadastrarLojistaEntrada,
  ): Promise<SessaoIniciada> {
    return this.cadastrarLojista.executar(entrada);
  }

  @Rota(rotaEntrar)
  entrarComSenha(
    @Entrada(rotaEntrar, 'corpo') entrada: EntrarEntrada,
  ): Promise<SessaoIniciada> {
    return this.entrar.executar(entrada);
  }
}
