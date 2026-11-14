import type { CanActivate, Type } from '@nestjs/common';

import type { Acesso } from '../../contratos';
import { GuardaPapel } from './guarda-papel';
import { GuardaTokenAcesso } from './guarda-token-acesso';

/**
 * Guardas que o decorador Rota aplica conforme o campo `acesso` da rota (seção 5.1).
 * Rotas `publico` e `cookie_renovacao` não usam token de acesso.
 */
export function guardasDoAcesso(
  acesso: Acesso,
): (CanActivate | Type<CanActivate>)[] {
  if (acesso === 'lojista' || acesso === 'super_admin') {
    return [GuardaTokenAcesso, new GuardaPapel(acesso)];
  }
  return [];
}
