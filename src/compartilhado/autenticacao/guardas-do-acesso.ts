import type { CanActivate, Type } from '@nestjs/common';

import type { Acesso, DefinicaoRota } from '../../contratos';
import { GuardaPainelSomenteLeitura } from './guarda-painel-somente-leitura';
import { GuardaSessaoAtiva } from './guarda-sessao-ativa';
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
    return [GuardaTokenAcesso, GuardaSessaoAtiva, new GuardaPapel(acesso)];
  }
  return [];
}

/** Depois das guardas de acesso: só as rotas que listam PAINEL_SOMENTE_LEITURA em `erros` (seção 11.37). */
export function guardasDoPainel(definicao: DefinicaoRota): Type<CanActivate>[] {
  return definicao.erros.includes('PAINEL_SOMENTE_LEITURA')
    ? [GuardaPainelSomenteLeitura]
    : [];
}
