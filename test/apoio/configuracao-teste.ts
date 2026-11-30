import type { Configuracao } from '../../src/compartilhado/configuracao/configuracao';

/** Configuração dos testes de unidade que sobem a camada HTTP sem banco nem Redis. */
export const CONFIGURACAO_TESTE: Configuracao = {
  ambiente: 'test',
  porta: 0,
  urlFrontend: 'http://localhost:3000',
  quantidadeProxiesConfiaveis: 0,
  mongodbUrl: 'mongodb://nao-usado:27018/teste',
  redisUrl: 'redis://nao-usado:6379',
  jwtSegredo: 'segredo-de-teste-com-32-caracteres',
  jwtValidadeSegundos: 900,
  sessaoValidadeDias: 30,
  cookieDominio: null,
  cookieSeguro: false,
  smtp: { host: 'nao-usado', porta: 1025, seguro: false, credenciais: null },
  emailRemetente: 'nao-responda@projetolanche.local',
  armazenamento: {
    endpoint: 'http://nao-usado:9000',
    regiao: 'auto',
    bucket: 'projetolanche',
    chaveAcesso: 'nao-usado',
    chaveSecreta: 'nao-usado',
    estiloCaminho: true,
    urlPublica: 'http://imagens.teste/projetolanche',
  },
  viacepUrl: 'http://nao-usado/ws',
  urlApiPublica: 'http://api.teste',
  criptografiaChaveCredenciais: Buffer.alloc(32, 7).toString('base64'),
  mercadoPago: {
    idCliente: 'id-cliente',
    segredoCliente: 'segredo-cliente',
    segredoWebhook: 'segredo-webhook',
    urlApi: 'http://nao-usado-mp',
    urlAutorizacao: 'http://nao-usado-mp/autorizacao',
    emailPagador: 'pagador@projetolanche.local',
    nomePagador: null,
  },
  mercadoPagoAssinatura: {
    tokenAcesso: 'token-assinatura',
    segredoWebhook: 'segredo-webhook-assinatura',
  },
  evolution: {
    url: 'http://nao-usado-evolution',
    chaveApi: 'chave-evolution-teste',
    urlRetorno: 'http://api.teste',
  },
  registroErrosDsn: null,
};
