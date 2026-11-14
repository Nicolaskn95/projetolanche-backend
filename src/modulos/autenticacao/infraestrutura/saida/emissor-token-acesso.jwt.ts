import { sign } from 'jsonwebtoken';

import type { ConteudoTokenAcesso } from '../../../../contratos';
import type { EmissorTokenAcesso } from '../../aplicacao/portas/emissor-token-acesso.porta';
import type { TokenAcessoEmitido } from '../../dominio/sessao';

/** JWT HS256 com JWT_SEGREDO e validade de JWT_VALIDADE_SEGUNDOS (ARQUITETURA.md, seção 5.2). */
export class EmissorTokenAcessoJwt implements EmissorTokenAcesso {
  constructor(
    private readonly segredo: string,
    private readonly validadeSegundos: number,
  ) {}

  emitir(conteudo: ConteudoTokenAcesso): TokenAcessoEmitido {
    const token = sign(conteudo, this.segredo, {
      algorithm: 'HS256',
      expiresIn: this.validadeSegundos,
    });
    return { token, validadeSegundos: this.validadeSegundos };
  }
}
