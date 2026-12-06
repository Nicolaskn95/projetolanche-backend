import {
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';

import { exigirSessaoAtiva } from './exigir-sessao-ativa';
import { sessaoDoContexto } from './sessao-atual';
import { SESSAO_ATIVA, type ConsultaSessaoAtiva } from './sessao-ativa.porta';

/**
 * Depois da guarda do token e antes da do papel: confere a cada requisição que a sessão do `sid`
 * ainda existe (RF39), para encerrá-la, por troca de senha ou saída, valer na requisição seguinte.
 */
@Injectable()
export class GuardaSessaoAtiva implements CanActivate {
  constructor(
    @Inject(SESSAO_ATIVA) private readonly sessoes: ConsultaSessaoAtiva,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    await exigirSessaoAtiva(this.sessoes, sessaoDoContexto(contexto));
    return true;
  }
}
