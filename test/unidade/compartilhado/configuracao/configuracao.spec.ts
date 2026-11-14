import { lerConfiguracao } from '../../../../src/compartilhado/configuracao/configuracao';

const ambienteValido = {
  NODE_ENV: 'development',
  PORTA: '3001',
  URL_FRONTEND: 'http://localhost:3000',
  MONGODB_URL: 'mongodb://localhost:27018/projetolanche?replicaSet=rs0',
  REDIS_URL: 'redis://localhost:6379',
};

describe('lerConfiguracao', () => {
  it('converte as variáveis de ambiente na configuração da aplicação', () => {
    expect(lerConfiguracao(ambienteValido)).toEqual({
      ambiente: 'development',
      porta: 3001,
      urlFrontend: 'http://localhost:3000',
      mongodbUrl: 'mongodb://localhost:27018/projetolanche?replicaSet=rs0',
      redisUrl: 'redis://localhost:6379',
    });
  });

  it('recusa a subida dizendo qual variável obrigatória falta', () => {
    const { MONGODB_URL: _ausente, ...semMongo } = ambienteValido;

    expect(() => lerConfiguracao(semMongo)).toThrow(/MONGODB_URL/);
  });

  it('lista todas as variáveis com problema de uma vez', () => {
    expect(() =>
      lerConfiguracao({ ...ambienteValido, PORTA: 'tres mil', REDIS_URL: '' }),
    ).toThrow(/PORTA[\s\S]*REDIS_URL/);
  });

  it.each([
    ['NODE_ENV', 'homologacao'],
    ['PORTA', '0'],
    ['PORTA', '65536'],
    ['PORTA', '3001.5'],
    ['URL_FRONTEND', 'localhost:3000'],
    ['MONGODB_URL', 'http://localhost:27018'],
    ['REDIS_URL', 'mongodb://localhost:6379'],
  ])('recusa %s com o valor %p', (variavel, valor) => {
    expect(() =>
      lerConfiguracao({ ...ambienteValido, [variavel]: valor }),
    ).toThrow(new RegExp(variavel));
  });

  it.each([
    ['PORTA', '1'],
    ['PORTA', '65535'],
    [
      'MONGODB_URL',
      'mongodb+srv://usuario:senha@cluster.exemplo.net/projetolanche',
    ],
    ['REDIS_URL', 'rediss://usuario:senha@redis.exemplo.net:6380/2'],
  ])('aceita %s com o valor %p', (variavel, valor) => {
    expect(() =>
      lerConfiguracao({ ...ambienteValido, [variavel]: valor }),
    ).not.toThrow();
  });
});
