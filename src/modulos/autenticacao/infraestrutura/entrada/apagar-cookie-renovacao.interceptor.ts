import {
  Inject,
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import type { Observable } from 'rxjs';

import {
  CONFIGURACAO,
  type Configuracao,
} from '../../../../compartilhado/configuracao/configuracao';
import { apagarCookieRenovacao } from './cookie-renovacao';

/** Para a rota de saída: o cookie é apagado sempre, exista ou não a sessão. */
@Injectable()
export class ApagarCookieRenovacao implements NestInterceptor {
  constructor(
    @Inject(CONFIGURACAO) private readonly configuracao: Configuracao,
  ) {}

  intercept(
    contexto: ExecutionContext,
    proximo: CallHandler,
  ): Observable<unknown> {
    apagarCookieRenovacao(
      contexto.switchToHttp().getResponse<Response>(),
      this.configuracao,
    );
    return proximo.handle();
  }
}
