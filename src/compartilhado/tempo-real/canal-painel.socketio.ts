import { Inject } from '@nestjs/common';
import { WebSocketGateway, type OnGatewayInit } from '@nestjs/websockets';
import type { Namespace } from 'socket.io';

import { autenticacaoCanalPainelSchema, canalPainel } from '../../contratos';
import {
  SESSAO_ATIVA,
  type ConsultaSessaoAtiva,
} from '../autenticacao/sessao-ativa.porta';
import {
  VERIFICADOR_TOKEN_ACESSO,
  type VerificadorTokenAcesso,
} from '../autenticacao/verificador-token-acesso.porta';
import { RELOGIO, type Relogio } from '../tempo/relogio.porta';
import { autenticarPainel } from './autenticacao-painel';
import { protegerCanal } from './conexao-canal';

/** Canal `/painel` do lojista (RF09): autenticação pelo token de acesso e pela sessão dele, sala da loja do token. */
@WebSocketGateway({ namespace: canalPainel.namespace })
export class CanalPainelSocketio implements OnGatewayInit<Namespace> {
  constructor(
    @Inject(VERIFICADOR_TOKEN_ACESSO)
    private readonly verificador: VerificadorTokenAcesso,
    @Inject(SESSAO_ATIVA) private readonly sessoes: ConsultaSessaoAtiva,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  afterInit(canal: Namespace): void {
    protegerCanal(
      canal,
      autenticacaoCanalPainelSchema,
      autenticarPainel(this.verificador, this.sessoes),
      this.relogio,
    );
  }
}
