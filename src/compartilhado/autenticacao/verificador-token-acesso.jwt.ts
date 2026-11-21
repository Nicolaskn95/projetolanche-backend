import { verify } from 'jsonwebtoken';

import { z } from 'zod';

import { conteudoTokenAcessoSchema } from '../../contratos';
import type { Relogio } from '../tempo/relogio.porta';
import type {
  TokenAcessoVerificado,
  VerificadorTokenAcesso,
} from './verificador-token-acesso.porta';

const MILISSEGUNDOS_POR_SEGUNDO = 1000;

const validadeSchema = z.object({ exp: z.number() });

/**
 * JWT HS256 com JWT_SEGREDO; a validade é conferida pelo Relogio da aplicação. O conteúdo
 * passa pelo conteudoTokenAcessoSchema, que descarta `iat` e `exp`; o `exp` volta à parte, como
 * instante. Token sem `exp` é recusado: a sessão é de curta duração (RNF08).
 */
export class VerificadorTokenAcessoJwt implements VerificadorTokenAcesso {
  constructor(
    private readonly segredo: string,
    private readonly relogio: Relogio,
  ) {}

  verificar(token: string): TokenAcessoVerificado | null {
    const decodificado = this.decodificar(token);
    const conteudo = conteudoTokenAcessoSchema.safeParse(decodificado);
    const validade = validadeSchema.safeParse(decodificado);
    if (!conteudo.success || !validade.success) return null;
    return {
      conteudo: conteudo.data,
      expiraEm: new Date(validade.data.exp * MILISSEGUNDOS_POR_SEGUNDO),
    };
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
