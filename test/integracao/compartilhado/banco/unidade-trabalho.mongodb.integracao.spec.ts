import { getModelToken, MongooseModule } from '@nestjs/mongoose';
import { Test, type TestingModule } from '@nestjs/testing';
import { Schema, type Model } from 'mongoose';

import { BancoModule } from '../../../../src/compartilhado/banco/banco.module';
import {
  UNIDADE_TRABALHO,
  type UnidadeTrabalho,
} from '../../../../src/compartilhado/banco/unidade-trabalho.porta';
import { ConfiguracaoModule } from '../../../../src/compartilhado/configuracao/configuracao.module';

interface Anotacao {
  texto: string;
}

const NOME_MODELO = 'TesteUnidadeTrabalho';

describe('UnidadeTrabalhoMongodb (transação real no MongoDB de teste)', () => {
  let modulo: TestingModule;
  let unidade: UnidadeTrabalho;
  let anotacoes: Model<Anotacao>;

  beforeAll(async () => {
    modulo = await Test.createTestingModule({
      imports: [
        ConfiguracaoModule,
        BancoModule,
        MongooseModule.forFeature([
          {
            name: NOME_MODELO,
            schema: new Schema<Anotacao>({ texto: String }),
            collection: 'teste_unidade_trabalho',
          },
        ]),
      ],
    }).compile();
    unidade = modulo.get(UNIDADE_TRABALHO);
    anotacoes = modulo.get(getModelToken(NOME_MODELO));
    await anotacoes.init();
  });

  beforeEach(async () => {
    await anotacoes.deleteMany({});
  });

  afterAll(async () => {
    await modulo.close();
  });

  it('confirma juntas as gravações do trabalho e devolve o resultado dele', async () => {
    const resultado = await unidade.executar(async () => {
      await anotacoes.create({ texto: 'primeira' });
      await anotacoes.create({ texto: 'segunda' });
      return 'feito';
    });

    expect(resultado).toBe('feito');
    expect(await anotacoes.countDocuments()).toBe(2);
  });

  it('desfaz todas as gravações quando o trabalho falha no meio, e repassa o erro', async () => {
    const falha = new Error('falha no meio');

    await expect(
      unidade.executar(async () => {
        await anotacoes.create({ texto: 'antes da falha' });
        throw falha;
      }),
    ).rejects.toBe(falha);

    expect(await anotacoes.countDocuments()).toBe(0);
  });
});
