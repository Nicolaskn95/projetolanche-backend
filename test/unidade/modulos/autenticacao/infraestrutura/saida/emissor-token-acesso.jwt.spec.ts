import { verify, type JwtPayload } from 'jsonwebtoken';

import { conteudoTokenAcessoSchema } from '../../../../../../src/contratos';
import { EmissorTokenAcessoJwt } from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/emissor-token-acesso.jwt';

const SEGREDO = 'segredo-de-teste-com-32-caracteres';
const conteudo = {
  sub: '0000000000000000000000aa',
  papel: 'lojista',
  tenantId: '65a1b2c3d4e5f60718293a4b',
} as const;

describe('EmissorTokenAcessoJwt', () => {
  it('assina com HS256 o conteudoTokenAcessoSchema e expira na validade configurada', () => {
    const { token, validadeSegundos } = new EmissorTokenAcessoJwt(
      SEGREDO,
      900,
    ).emitir(conteudo);

    const lido = verify(token, SEGREDO, {
      algorithms: ['HS256'],
    }) as JwtPayload;
    expect(validadeSegundos).toBe(900);
    expect(conteudoTokenAcessoSchema.parse(lido)).toEqual(conteudo);
    expect(lido.exp! - lido.iat!).toBe(900);
  });

  it('não é aceito com outro segredo', () => {
    const { token } = new EmissorTokenAcessoJwt(SEGREDO, 60).emitir(conteudo);

    expect(() =>
      verify(token, 'outro-segredo-qualquer-1234', { algorithms: ['HS256'] }),
    ).toThrow();
  });
});
