import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

import type { ConteudoTokenAcesso } from '../../contratos';
import { sessaoDoContexto } from '../autenticacao/sessao-atual';
import { tenantIdDe, type TenantId } from './tenant-id';

/** O tenant do painel vem só do token de acesso validado (ARQUITETURA.md, seção 5.3). */
export function tenantDaSessao(sessao: ConteudoTokenAcesso): TenantId {
  if (sessao.papel !== 'lojista') {
    throw new Error(
      'TenantAtual só pode ser usado em rota com acesso lojista.',
    );
  }
  return tenantIdDe(sessao.tenantId);
}

/** Entrega ao parâmetro do controlador o tenantId do token: `@TenantAtual() tenantId: TenantId`. */
export const TenantAtual = createParamDecorator(
  (_dados: unknown, contexto: ExecutionContext) =>
    tenantDaSessao(sessaoDoContexto(contexto)),
);
