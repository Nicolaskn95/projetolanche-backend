import {
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';

import { naoAutenticado } from './erros-acesso';
import { gravarSessaoAtual, type RequisicaoAutenticada } from './sessao-atual';
import { extrairTokenBearer } from './token-bearer';
import {
  VERIFICADOR_TOKEN_ACESSO,
  type VerificadorTokenAcesso,
} from './verificador-token-acesso.porta';

/** Exige o token de acesso válido e guarda o conteúdo dele na requisição (seção 5.2). */
@Injectable()
export class GuardaTokenAcesso implements CanActivate {
  constructor(
    @Inject(VERIFICADOR_TOKEN_ACESSO)
    private readonly verificador: VerificadorTokenAcesso,
  ) {}

  canActivate(contexto: ExecutionContext): boolean {
    const requisicao = contexto
      .switchToHttp()
      .getRequest<RequisicaoAutenticada>();
    const token = extrairTokenBearer(requisicao.headers.authorization);
    const verificado =
      token === null ? null : this.verificador.verificar(token);
    if (verificado === null) throw naoAutenticado();
    gravarSessaoAtual(requisicao, verificado.conteudo);
    return true;
  }
}
