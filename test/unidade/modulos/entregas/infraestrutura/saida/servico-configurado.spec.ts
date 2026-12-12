import { Logger } from '@nestjs/common';

import { servicoConfigurado } from '../../../../../../src/modulos/entregas/infraestrutura/saida/servico-configurado';

describe('serviço de mapas configurado', () => {
  let avisos: jest.SpyInstance;
  beforeEach(() => {
    avisos = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  it('com URL e chave devolve os dois, sem aviso', () => {
    expect(
      servicoConfigurado('Rotas', { url: 'https://a.test', chave: 'k' }),
    ).toEqual({
      url: 'https://a.test',
      chave: 'k',
    });
    expect(avisos).not.toHaveBeenCalled();
  });

  it.each([
    [null, 'k'],
    ['https://a.test', null],
    [null, null],
  ])(
    'URL %s e chave %s: indisponível, com aviso que não traz a chave',
    (url, chave) => {
      expect(servicoConfigurado('Rotas', { url, chave })).toBeNull();
      expect(avisos).toHaveBeenCalledWith(
        'Rotas: URL ou chave não configurada; o serviço de mapas fica indisponível.',
      );
    },
  );
});
