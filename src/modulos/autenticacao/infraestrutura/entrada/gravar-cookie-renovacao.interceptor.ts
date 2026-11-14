import {
  Inject,
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import { map, type Observable } from 'rxjs';

import type { Sessao } from '../../../../contratos';
import {
  CONFIGURACAO,
  type Configuracao,
} from '../../../../compartilhado/configuracao/configuracao';
import type { SessaoIniciada } from '../../aplicacao/iniciar-sessao';
import { gravarCookieRenovacao } from './cookie-renovacao';

/**
 * Para as rotas que iniciam sessão: grava o token de renovação no cookie e devolve
 * só a sessão no corpo. O token de renovação nunca vai no corpo.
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
    );
  }
}
