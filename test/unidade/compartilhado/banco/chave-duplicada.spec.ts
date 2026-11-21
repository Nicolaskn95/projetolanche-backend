import { traduzirChaveDuplicada } from '../../../../src/compartilhado/banco/chave-duplicada';

const erroSlug = new Error('slug repetido');
const erroEmail = new Error('e-mail repetido');
const traducoes = { slug: () => erroSlug, email: () => erroEmail };

function duplicado(campo: string): object {
  return {
    code: 11000,
    keyPattern: { [campo]: 1 },
    keyValue: { [campo]: 'x' },
  };
}

describe('traduzirChaveDuplicada', () => {
  it('troca o erro de índice único pelo erro do campo repetido', () => {
    expect(traduzirChaveDuplicada(duplicado('slug'), traducoes)).toBe(erroSlug);
    expect(traduzirChaveDuplicada(duplicado('email'), traducoes)).toBe(
      erroEmail,
    );
  });

  it('identifica o índice composto pela última chave, não pelo tenantId que o abre', () => {
    const erroZona = new Error('zona repetida');
    const composto = {
      code: 11000,
      keyPattern: { tenantId: 1, cidadeNormalizada: 1, bairroNormalizado: 1 },
    };

    expect(
      traduzirChaveDuplicada(composto, {
        tenantId: () => erroSlug,
        bairroNormalizado: () => erroZona,
      }),
    ).toBe(erroZona);
  });

  it('devolve sem mudança a duplicidade de um campo sem tradução', () => {
    const erro = duplicado('tokenHash');

    expect(traduzirChaveDuplicada(erro, traducoes)).toBe(erro);
  });

  it.each([
    ['outro código', { code: 121, keyPattern: { slug: 1 } }],
    ['sem keyPattern', { code: 11000 }],
    ['keyPattern nulo', { code: 11000, keyPattern: null }],
    ['erro comum', new Error('falha de rede')],
    ['valor nulo', null],
    ['texto', 'falha'],
  ])('devolve sem mudança: %s', (_caso, erro) => {
    expect(traduzirChaveDuplicada(erro, traducoes)).toBe(erro);
  });
});
