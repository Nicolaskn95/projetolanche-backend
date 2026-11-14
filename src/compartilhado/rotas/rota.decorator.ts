import {
  applyDecorators,
  HttpCode,
  RequestMapping,
  RequestMethod,
  UseGuards,
} from '@nestjs/common';

import type { DefinicaoRota } from '../../contratos';
import { guardasDoAcesso } from '../autenticacao/guardas-do-acesso';
import { guardasDoLimite } from '../limite-requisicoes/guarda-limite-requisicoes';

/** Prefixo global de todas as rotas (ARQUITETURA.md, seção 7.1). */
export const PREFIXO_API = 'api';

/**
 * Liga o método do controlador à rota definida no contrato: mesmo método HTTP, mesmo caminho
 * e o status de sucesso de `saida.status`. As guardas vêm do campo `acesso` (seção 5.1),
 * precedidas pela do limite de requisições quando `erros` prevê LIMITE_REQUISICOES (seção 5.2).
 * O caminho do contrato já traz `/api`, que o Nest acrescenta pelo prefixo global.
 */
export function Rota(definicao: DefinicaoRota): MethodDecorator {
  return applyDecorators(
    RequestMapping({
      path: definicao.caminho.slice(PREFIXO_API.length + 1),
      method: RequestMethod[definicao.metodo],
    }),
    HttpCode(definicao.saida.status),
    UseGuards(
      ...guardasDoLimite(definicao),
      ...guardasDoAcesso(definicao.acesso),
    ),
  );
}
