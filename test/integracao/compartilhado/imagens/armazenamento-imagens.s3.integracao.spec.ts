import { randomUUID } from 'node:crypto';

import { lerConfiguracao } from '../../../../src/compartilhado/configuracao/configuracao';
import { ArmazenamentoImagensS3 } from '../../../../src/compartilhado/imagens/armazenamento-imagens.s3';

describe('ArmazenamentoImagensS3 (contra o MinIO do docker-compose)', () => {
  const { armazenamento: configuracao } = lerConfiguracao(process.env);
  let armazenamento: ArmazenamentoImagensS3;
  const chave = `teste-integracao/${randomUUID()}.webp`;
  const url = `${configuracao.urlPublica}/${chave}`;

  beforeAll(() => {
    armazenamento = new ArmazenamentoImagensS3(configuracao);
  });

  afterAll(async () => {
    await armazenamento.remover(chave);
    armazenamento.onModuleDestroy();
  });

  it('grava o arquivo, que fica legível sem credencial pela URL pública, como WebP', async () => {
    const conteudo = Buffer.from('conteudo-webp-de-teste');

    await armazenamento.gravar(chave, conteudo);

    const resposta = await fetch(url);
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get('content-type')).toBe('image/webp');
    expect(Buffer.from(await resposta.arrayBuffer())).toEqual(conteudo);
  });

  it('remove o arquivo, e remover de novo não falha', async () => {
    await armazenamento.gravar(chave, Buffer.from('x'));

    await armazenamento.remover(chave);
    await armazenamento.remover(chave);

    expect((await fetch(url)).status).toBe(404);
  });
});
