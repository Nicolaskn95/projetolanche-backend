import { verify } from 'jsonwebtoken';

import {
  conteudoTokenAcessoSchema,
  type ConteudoTokenAcesso,
} from '../../contratos';
import type { Relogio } from '../tempo/relogio.porta';
import type { VerificadorTokenAcesso } from './verificador-token-acesso.porta';

const MILISSEGUNDOS_POR_SEGUNDO = 1000;

/**
 * JWT HS256 com JWT_SEGREDO; a validade é conferida pelo Relogio da aplicação. O conteúdo
 * passa pelo conteudoTokenAcessoSchema, que descarta `iat` e `exp`.
 */
export class VerificadorTokenAcessoJwt implements VerificadorTokenAcesso {
  constructor(
    private readonly segredo: string,
    private readonly relogio: Relogio,
  ) {}

  verificar(token: string): ConteudoTokenAcesso | null {
    const conteudo = conteudoTokenAcessoSchema.safeParse(
      this.decodificar(token),
    );
    return conteudo.success ? conteudo.data : null;
  }

  private decodificar(token: string): unknown {
    try {
      return verify(token, this.segredo, {
        algorithms: ['HS256'],
        clockTimestamp: Math.floor(
          this.relogio.agora().getTime() / MILISSEGUNDOS_POR_SEGUNDO,
        ),
      });
    } catch {
      return null;
    }
  }
}
