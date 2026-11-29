import {
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';

import { naoAutenticado, painelSomenteLeituraErro } from './erros-acesso';
import { painelSomenteLeitura } from './painel-somente-leitura';
import { sessaoDoContexto } from './sessao-atual';
import {
  SITUACAO_PAINEL,
  type ConsultaSituacaoPainel,
} from './situacao-painel.porta';
import { tenantDaSessao } from '../tenant/tenant-atual.decorator';

/**
 * Depois da guarda do token e do papel: lê a situação da loja a cada requisição (nunca pelo token,
 * que dura 15 minutos) e fecha a rota de alteração se a loja está bloqueada.
 */
@Injectable()
export class GuardaPainelSomenteLeitura implements CanActivate {
  constructor(
    @Inject(SITUACAO_PAINEL) private readonly lojas: ConsultaSituacaoPainel,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const tenantId = tenantDaSessao(sessaoDoContexto(contexto));
    // Loja que sumiu com o token ainda válido: NAO_AUTENTICADO (comentário de ERROS_ROTA_AUTENTICADA).
    const loja = await this.lojas.obter(tenantId);
    if (loja === null) throw naoAutenticado();
    if (painelSomenteLeitura(loja.situacao)) throw painelSomenteLeituraErro();
    return true;
  }
}
