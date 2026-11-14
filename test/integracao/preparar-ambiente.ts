// Executado pelo Jest antes de cada arquivo de integração (jest.integracao.config.js).
// Aponta a aplicação para o banco e o Redis de teste, para nunca tocar nos dados de desenvolvimento.
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

// O Jest dá a cada arquivo de teste uma cópia de process.env; por isso o .env é lido e copiado
// aqui, e não com process.loadEnvFile, que escreve no process.env real. Variáveis já definidas
// no ambiente têm prioridade.
if (existsSync('.env')) {
  const doArquivo = parseEnv(readFileSync('.env', 'utf8'));
  for (const [nome, valor] of Object.entries(doArquivo)) {
    process.env[nome] ??= valor;
  }
}

const mongodbTeste = process.env.MONGODB_URL_TESTE;
const redisTeste = process.env.REDIS_URL_TESTE;
if (!mongodbTeste || !redisTeste) {
  throw new Error(
    'Defina MONGODB_URL_TESTE e REDIS_URL_TESTE (veja .env.exemplo) e suba o ambiente com docker compose up -d.',
  );
}

process.env.NODE_ENV = 'test';
process.env.MONGODB_URL = mongodbTeste;
process.env.REDIS_URL = redisTeste;
