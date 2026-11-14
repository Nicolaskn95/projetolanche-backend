import {
  Inject,
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import { catchError, map, throwError, type Observable } from 'rxjs';

import type { Sessao } from '../../../../contratos';
import {
  CONFIGURACAO,
  type Configuracao,
} from '../../../../compartilhado/configuracao/configuracao';
import { ErroAplicacao } from '../../../../compartilhado/erros/erro-aplicacao';
import type { SessaoIniciada } from '../../aplicacao/iniciar-sessao';
import {
  apagarCookieRenovacao,
  gravarCookieRenovacao,
} from './cookie-renovacao';

function sessaoTerminou(erro: unknown): boolean {
  return erro instanceof ErroAplicacao && erro.codigo === 'SESSAO_INVALIDA';
}

/**
 * Para as rotas que iniciam ou renovam sessão: grava o token de renovação no cookie e devolve
 * só a sessão no corpo. O token de renovação nunca vai no corpo. Com SESSAO_INVALIDA, apaga o
 * cookie, que não vale mais.
 */
@Injectable()
export class GravarCookieRenovacao implements NestInterceptor {
  constructor(
    @Inject(CONFIGURACAO) private readonly configuracao: Configuracao,
  ) {}

  intercept(
    contexto: ExecutionContext,
    proximo: CallHandler<SessaoIniciada>,
  ): Observable<Sessao> {
    const resposta = contexto.switchToHttp().getResponse<Response>();
    return proximo.handle().pipe(
      map(({ sessao, tokenRenovacao }) => {
        gravarCookieRenovacao(resposta, tokenRenovacao, this.configuracao);
        return sessao;
      }),
      catchError((erro: unknown) => {
        if (sessaoTerminou(erro))
          apagarCookieRenovacao(resposta, this.configuracao);
        return throwError(() => erro);
      }),
    );
  }
}
