import { Inject } from '@nestjs/common';
import { WebSocketGateway, type OnGatewayInit } from '@nestjs/websockets';
import type { Namespace } from 'socket.io';

import { autenticacaoCanalPainelSchema, canalPainel } from '../../contratos';
import {
  VERIFICADOR_TOKEN_ACESSO,
  type VerificadorTokenAcesso,
} from '../autenticacao/verificador-token-acesso.porta';
import { RELOGIO, type Relogio } from '../tempo/relogio.porta';
import { autenticarPainel } from './autenticacao-painel';
import { protegerCanal } from './conexao-canal';

/** Canal `/painel` do lojista (RF09): autenticação pelo token de acesso, sala da loja do token. */
@WebSocketGateway({ namespace: canalPainel.namespace })
export class CanalPainelSocketio implements OnGatewayInit<Namespace> {
  constructor(
    @Inject(VERIFICADOR_TOKEN_ACESSO)
    private readonly verificador: VerificadorTokenAcesso,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  afterInit(canal: Namespace): void {
    protegerCanal(
      canal,
      autenticacaoCanalPainelSchema,
      autenticarPainel(this.verificador),
      this.relogio,
    );
  }
}
