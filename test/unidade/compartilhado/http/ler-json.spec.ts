import { lerJson } from '../../../../src/compartilhado/http/ler-json';

describe('lerJson', () => {
  it('lê o JSON válido', () => {
    expect(lerJson('{"a":[1,null]}')).toEqual({ a: [1, null] });
  });

  it.each(['', '<html>', '{quebrado'])(
    'texto %j que não é JSON: undefined',
    (texto) => {
      expect(lerJson(texto)).toBeUndefined();
    },
  );
});
