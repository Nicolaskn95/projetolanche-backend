import { Controller, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  respostaErroSchema,
  rotaCadastrarLojista,
  rotaEntrar,
} from '../../../../src/contratos';
import { configurarAplicacao } from '../../../../src/compartilhado/configurar-aplicacao';
import { CONTADOR_REQUISICOES } from '../../../../src/compartilhado/limite-requisicoes/contador-requisicoes.porta';
import { Rota } from '../../../../src/compartilhado/rotas/rota.decorator';
import { CONFIGURACAO_TESTE } from '../../../apoio/configuracao-teste';
import { ContadorRequisicoesMemoria } from '../../../apoio/contador-requisicoes.memoria';
import { rotaTestePublica } from '../../../apoio/controlador-acesso-teste';
import { RegistroFalso } from '../../../apoio/registro.falso';
import { RelogioFixo } from '../../../apoio/relogio.fixo';

@Controller()
class ControladorLimiteTeste {
  @Rota(rotaEntrar)
  entrar(): object {
    return { entrou: true };
  }

  @Rota(rotaCadastrarLojista)
  cadastrar(): object {
    return { cadastrou: true };
  }

  // Rota pública cujo contrato não prevê LIMITE_REQUISICOES.
  @Rota(rotaTestePublica)
  semLimite(): object {
    return { publica: true };
  }
}

describe('limite de requisições por IP (HTTP, com contador em memória)', () => {
  let app: INestApplication<App>;
  let relogio: RelogioFixo;

  beforeEach(async () => {
    relogio = new RelogioFixo();
    const modulo = await Test.createTestingModule({
      controllers: [ControladorLimiteTeste],
      providers: [
        {
          provide: CONTADOR_REQUISICOES,
          useValue: new ContadorRequisicoesMemoria(relogio),
        },
      ],
    }).compile();
    app = modulo.createNestApplication<INestApplication<App>>({
      logger: new RegistroFalso(),
    });
    configurarAplicacao(app, CONFIGURACAO_TESTE);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const entrar = () =>
    request(app.getHttpServer()).post('/api/autenticacao/entrar');
  const cadastrar = () =>
    request(app.getHttpServer()).post('/api/autenticacao/cadastro');
  const semLimite = () =>
    request(app.getHttpServer()).get('/api/publico/teste-acesso');

  async function chamarVezes(
    chamar: () => request.Test,
    vezes: number,
  ): Promise<number[]> {
    const status: number[] = [];
    for (let vez = 0; vez < vezes; vez += 1) {
      status.push((await chamar()).status);
    }
    return status;
  }

  it('deixa passar 10 requisições por minuto na mesma rota', async () => {
    expect(await chamarVezes(entrar, 10)).toEqual(Array(10).fill(200));
  });

  it('responde 429 LIMITE_REQUISICOES na 11ª requisição do minuto, no formato de erro', async () => {
    await chamarVezes(entrar, 10);

    const resposta = await entrar();

    expect(resposta.status).toBe(429);
    expect(respostaErroSchema.parse(resposta.body)).toEqual({
      codigo: 'LIMITE_REQUISICOES',
      mensagem:
        'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.',
      detalhes: [],
    });
  });

  it('o limite de uma rota não consome o de outra', async () => {
    await chamarVezes(entrar, 11);

    expect(await chamarVezes(cadastrar, 10)).toEqual(Array(10).fill(201));
    expect((await cadastrar()).status).toBe(429);
  });

  it('continua bloqueando até o fim do minuto e libera quando ele acaba', async () => {
    await chamarVezes(entrar, 11);

    relogio.avancar(59_999);
    expect((await entrar()).status).toBe(429);

    relogio.avancar(1);
    expect((await entrar()).status).toBe(200);
  });

  it('não limita a rota cujo contrato não prevê LIMITE_REQUISICOES', async () => {
    expect(await chamarVezes(semLimite, 11)).toEqual(Array(11).fill(200));
  });
});
