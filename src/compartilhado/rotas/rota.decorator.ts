import { RequestMapping, RequestMethod } from '@nestjs/common';

import type { DefinicaoRota } from '../../contratos';

/** Prefixo global de todas as rotas (ARQUITETURA.md, seção 7.1). */
export const PREFIXO_API = 'api';

/**
 * Liga o método do controlador à rota definida no contrato: mesmo método HTTP e mesmo caminho.
 * O caminho do contrato já traz `/api`, que o Nest acrescenta pelo prefixo global.
 */
export function Rota(definicao: DefinicaoRota): MethodDecorator {
  return RequestMapping({
    path: definicao.caminho.slice(PREFIXO_API.length + 1),
    method: RequestMethod[definicao.metodo],
  });
}
