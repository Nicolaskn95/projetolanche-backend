import mongoose, { type Connection } from 'mongoose';

import { VerificadorMongodb } from '../../../../../../src/modulos/saude/infraestrutura/saida/verificador-componente.mongodb';

describe('VerificadorMongodb', () => {
  let conexao: Connection | undefined;

  afterEach(async () => {
    await conexao?.close(true);
    conexao = undefined;
  });

  it('resolve quando o MongoDB responde', async () => {
    conexao = await mongoose
      .createConnection(process.env.MONGODB_URL ?? '')
      .asPromise();

    await expect(
      new VerificadorMongodb(conexao).verificar(),
    ).resolves.toBeUndefined();
  });

  it('rejeita quando o MongoDB não está acessível', async () => {
    conexao = mongoose.createConnection('mongodb://127.0.0.1:1/inexistente', {
      serverSelectionTimeoutMS: 300,
    });
    conexao.on('error', () => undefined);

    await expect(new VerificadorMongodb(conexao).verificar()).rejects.toThrow();
  });
});
