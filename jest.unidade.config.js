// Testes de unidade (npm test e npm run coverage): sem banco, sem Redis, sem Docker.
// Precisa ser rapido, porque o mutator executa npm test uma vez por mutante.
/** @type {import('jest').Config} */
module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  moduleFileExtensions: ['ts', 'js', 'json'],
  // src entra em roots so para o jest enxergar o grafo de imports: o mutator roda
  // `jest --findRelatedTests <arquivo>`, que acha os specs que importam o arquivo mutado.
  // Os specs continuam so em test/unidade (src nao tem *.spec.ts).
  roots: ['<rootDir>/src', '<rootDir>/test/unidade'],
  testRegex: '\\.spec\\.ts$',
  transform: { '^.+\\.ts$': 'ts-jest' },
  // Todo arquivo de src/ entra no relatorio, mesmo sem teste, para aparecer com 0% em vez de sumir.
  collectCoverageFrom: ['src/**/*.ts'],
  coverageDirectory: 'coverage',
  coverageReporters: ['lcov', 'text-summary'],
  // O conferir.sh poe 1 ao rodar o mutator, que ja executa varios npm test em paralelo.
  ...(process.env.MAX_WORKERS_TESTE ? { maxWorkers: Number(process.env.MAX_WORKERS_TESTE) } : {}),
};
