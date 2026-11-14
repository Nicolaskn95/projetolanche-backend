import type { CanActivate, ExecutionContext } from '@nestjs/common';

import type { PapelUsuario } from '../../contratos';
import { acessoNegado } from './erros-acesso';
import { sessaoDoContexto } from './sessao-atual';

/** Roda depois da GuardaTokenAcesso: o papel do token tem de ser o exigido pela rota. */
export class GuardaPapel implements CanActivate {
  constructor(private readonly papel: PapelUsuario) {}

  canActivate(contexto: ExecutionContext): boolean {
    if (sessaoDoContexto(contexto).papel !== this.papel) throw acessoNegado();
    return true;
  }
}
