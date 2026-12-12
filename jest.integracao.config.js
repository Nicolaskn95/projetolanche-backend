// Testes de integracao (npm run test:integracao): usam o MongoDB e o Redis do docker-compose,
// sempre pelas variaveis MONGODB_URL_TESTE e REDIS_URL_TESTE (ver test/integracao/preparar-ambiente.ts).
/** @type {import('jest').Config} */
module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  // A limpeza de globais do Jest 30 entra em recursao infinita quando algo de uma suite ja encerrada
  // escreve num objeto limpo (`Maximum call stack size exceeded` em Reflect.set).
  testEnvironmentOptions: { globalsCleanup: 'off' },
  moduleFileExtensions: ['ts', 'js', 'json'],
  roots: ['<rootDir>/test/integracao'],
  testRegex: '\\.integracao\\.spec\\.ts$',
  transform: { '^.+\\.ts$': 'ts-jest' },
  setupFiles: ['<rootDir>/test/integracao/preparar-ambiente.ts'],
  setupFilesAfterEnv: ['<rootDir>/test/integracao/zerar-limite-requisicoes.ts'],
  testTimeout: 20000,
};
