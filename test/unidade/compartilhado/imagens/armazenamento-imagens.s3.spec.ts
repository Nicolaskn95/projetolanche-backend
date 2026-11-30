import { ListObjectsV2Command, type S3Client } from '@aws-sdk/client-s3';

import { ArmazenamentoImagensS3 } from '../../../../src/compartilhado/imagens/armazenamento-imagens.s3';

const configuracao = {
  endpoint: 'http://s3.exemplo.test',
  regiao: 'auto',
  bucket: 'imagens',
  chaveAcesso: 'acesso',
  chaveSecreta: 'segredo',
  estiloCaminho: true,
  urlPublica: 'http://s3.exemplo.test/imagens',
};

describe('ArmazenamentoImagensS3.listar', () => {
  it('junta todas as páginas da listagem e ignora entrada sem chave ou sem data', async () => {
    const data = new Date('2026-11-01T10:00:00.000Z');
    const pedidos: (string | undefined)[] = [];
    const paginas = [
      {
        Contents: [
          { Key: 'a/1.webp', LastModified: data },
          { Key: 'sem-data' },
        ],
        NextContinuationToken: 'proxima',
      },
      {
        Contents: [
          { LastModified: data },
          { Key: 'b/2.webp', LastModified: data },
        ],
      },
    ];
    const cliente = {
      send: (comando: ListObjectsV2Command) => {
        pedidos.push(comando.input.ContinuationToken);
        return Promise.resolve(paginas[pedidos.length - 1]);
      },
      destroy: () => undefined,
    } as unknown as Pick<S3Client, 'send' | 'destroy'>;

    const objetos = await new ArmazenamentoImagensS3(
      configuracao,
      cliente,
    ).listar();

    expect(objetos).toEqual([
      { chave: 'a/1.webp', modificadoEm: data },
      { chave: 'b/2.webp', modificadoEm: data },
    ]);
    expect(pedidos).toEqual([undefined, 'proxima']);
  });

  it('bucket vazio (sem Contents) devolve lista vazia', async () => {
    const cliente = {
      send: () => Promise.resolve({}),
      destroy: () => undefined,
    } as unknown as Pick<S3Client, 'send' | 'destroy'>;

    expect(
      await new ArmazenamentoImagensS3(configuracao, cliente).listar(),
    ).toEqual([]);
  });
});
