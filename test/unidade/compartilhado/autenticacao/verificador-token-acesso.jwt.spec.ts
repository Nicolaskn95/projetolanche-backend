import { sign } from 'jsonwebtoken';

import { VerificadorTokenAcessoJwt } from '../../../../src/compartilhado/autenticacao/verificador-token-acesso.jwt';
import { EmissorTokenAcessoJwt } from '../../../../src/modulos/autenticacao/infraestrutura/saida/emissor-token-acesso.jwt';
import { CONFIGURACAO_TESTE } from '../../../apoio/configuracao-teste';
import {
  AGORA_SEGUNDOS,
  assinarToken,
} from '../../../apoio/controlador-acesso-teste';
import { RelogioFixo } from '../../../apoio/relogio.fixo';

const LOJISTA = {
  sub: '0000000000000000000000aa',
  papel: 'lojista',
  tenantId: '65a1b2c3d4e5f60718293a4b',
} as const;

describe('VerificadorTokenAcessoJwt', () => {
  const verificador = new VerificadorTokenAcessoJwt(
    CONFIGURACAO_TESTE.jwtSegredo,
    new RelogioFixo(),
  );

  it('devolve só o conteudoTokenAcessoSchema, sem iat nem exp, e o instante do exp', () => {
    expect(verificador.verificar(assinarToken(LOJISTA))).toEqual({
      conteudo: LOJISTA,
      expiraEm: new Date((AGORA_SEGUNDOS + 900) * 1000),
    });
  });

  it('RNF08: devolve null ao token sem exp, que não teria fim', () => {
    const semExp = sign(
      { ...LOJISTA, iat: AGORA_SEGUNDOS },
      CONFIGURACAO_TESTE.jwtSegredo,
      { algorithm: 'HS256' },
    );

    expect(verificador.verificar(semExp)).toBeNull();
  });

  it('aceita o token do emissor real com o relógio do sistema', () => {
    const doSistema = new VerificadorTokenAcessoJwt(
      CONFIGURACAO_TESTE.jwtSegredo,
      { agora: () => new Date() },
    );
    const { token } = new EmissorTokenAcessoJwt(
      CONFIGURACAO_TESTE.jwtSegredo,
      900,
    ).emitir(LOJISTA);

    expect(doSistema.verificar(token)?.conteudo).toEqual(LOJISTA);
  });

  it('confere a validade pelo relógio da aplicação', () => {
    expect(
      verificador.verificar(
        assinarToken(LOJISTA, { iat: AGORA_SEGUNDOS - 899 }),
      )?.conteudo,
    ).toEqual(LOJISTA);
    expect(
      verificador.verificar(
        assinarToken(LOJISTA, { iat: AGORA_SEGUNDOS - 900 }),
      ),
    ).toBeNull();
  });

  it.each([
    ['malformado', 'abc'],
    [
      'de outro segredo',
      assinarToken(LOJISTA, { segredo: 'outro-segredo-com-32-caracteres!!' }),
    ],
    [
      'sem tenantId para lojista',
      assinarToken({ sub: LOJISTA.sub, papel: 'lojista' }),
    ],
    ['com papel desconhecido', assinarToken({ ...LOJISTA, papel: 'cliente' })],
    [
      'sem assinatura (alg none)',
      `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ ...LOJISTA, iat: AGORA_SEGUNDOS, exp: AGORA_SEGUNDOS + 900 })).toString('base64url')}.`,
    ],
  ])('devolve null ao token %s', (_caso, token) => {
    expect(verificador.verificar(token)).toBeNull();
  });
});
