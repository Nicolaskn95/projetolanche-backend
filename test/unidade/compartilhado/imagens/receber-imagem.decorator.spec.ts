import {
  Controller,
  UploadedFile,
  type INestApplication,
} from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  respostaErroSchema,
  TAMANHO_MAXIMO_IMAGEM_BYTES,
  type DefinicaoRota,
} from '../../../../src/contratos';
import { configurarAplicacao } from '../../../../src/compartilhado/configurar-aplicacao';
import type { ArquivoEnviado } from '../../../../src/compartilhado/imagens/gravacao-imagens';
import { ReceberImagem } from '../../../../src/compartilhado/imagens/receber-imagem.decorator';
import { Rota } from '../../../../src/compartilhado/rotas/rota.decorator';
import { CONFIGURACAO_TESTE } from '../../../apoio/configuracao-teste';

const rotaTesteImagem = {
  metodo: 'PUT',
  caminho: '/api/publico/teste-imagem',
  acesso: 'publico',
  descricao: 'Só para teste: devolve o tamanho do arquivo recebido.',
  entrada: { arquivo: { campo: 'arquivo' } },
  saida: { status: 200 },
  erros: [],
} as const satisfies DefinicaoRota;

@Controller()
class ControladorImagemTeste {
  @Rota(rotaTesteImagem)
  @ReceberImagem(rotaTesteImagem)
  receber(@UploadedFile() arquivo: ArquivoEnviado | undefined): object {
    return { tamanho: arquivo?.buffer.length ?? null };
  }
}

describe('ReceberImagem (multipart/form-data, seção 10)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      controllers: [ControladorImagemTeste],
    }).compile();
    const aplicacao = modulo.createNestApplication<NestExpressApplication>({
      logger: false,
    });
    configurarAplicacao(aplicacao, CONFIGURACAO_TESTE);
    app = aplicacao;
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const enviar = () =>
    request(app.getHttpServer()).put('/api/publico/teste-imagem');

  it('entrega o arquivo do campo `arquivo`, até 10 MB inclusive', async () => {
    const resposta = await enviar().attach(
      'arquivo',
      Buffer.alloc(TAMANHO_MAXIMO_IMAGEM_BYTES),
      'logo.png',
    );

    expect(resposta.status).toBe(200);
    expect(resposta.body).toEqual({ tamanho: TAMANHO_MAXIMO_IMAGEM_BYTES });
  });

  it('recusa um byte acima de 10 MB com 413 IMAGEM_MUITO_GRANDE', async () => {
    const resposta = await enviar().attach(
      'arquivo',
      Buffer.alloc(TAMANHO_MAXIMO_IMAGEM_BYTES + 1),
      'logo.png',
    );

    expect(resposta.status).toBe(413);
    expect(respostaErroSchema.parse(resposta.body).codigo).toBe(
      'IMAGEM_MUITO_GRANDE',
    );
  });

  it('sem arquivo, deixa a decisão para quem recebe (arquivo indefinido)', async () => {
    const resposta = await enviar().field('outro', 'valor');

    expect(resposta.status).toBe(200);
    expect(resposta.body).toEqual({ tamanho: null });
  });

  it('recusa arquivo em outro campo com 400 VALIDACAO', async () => {
    const resposta = await enviar().attach('foto', Buffer.from('x'), 'a.png');

    expect(resposta.status).toBe(400);
    expect(respostaErroSchema.parse(resposta.body).codigo).toBe('VALIDACAO');
  });

  it('falha ao decorar uma rota que não declara entrada.arquivo', () => {
    expect(() => ReceberImagem({ ...rotaTesteImagem, entrada: {} })).toThrow(
      'A rota PUT /api/publico/teste-imagem não declara entrada.arquivo.',
    );
  });
});
