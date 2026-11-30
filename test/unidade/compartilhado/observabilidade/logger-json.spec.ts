import { Logger } from '@nestjs/common';

import {
  comCampos,
  type CamposRegistro,
} from '../../../../src/compartilhado/observabilidade/campos-registro';
import { LoggerJson } from '../../../../src/compartilhado/observabilidade/logger-json';
import { registrarErrosDoProcesso } from '../../../../src/compartilhado/observabilidade/erros-do-processo';
import { registrarErro } from '../../../../src/compartilhado/observabilidade/registrar-erro';
import { reduzirErro } from '../../../../src/compartilhado/observabilidade/reduzir-erro';

interface LinhaLida {
  contexto: string;
  mensagem: string;
  erro: { pilha: string };
}

function ler(linha: string | undefined): LinhaLida {
  return JSON.parse(linha ?? '') as LinhaLida;
}

const INSTANTE = new Date('2026-11-29T22:00:00.000Z');

function criar(producao = false) {
  const linhas: string[] = [];
  const logger = new LoggerJson({ agora: () => INSTANTE }, producao, (l) =>
    linhas.push(l),
  );
  return { linhas, logger };
}

describe('LoggerJson', () => {
  it('escreve uma linha JSON com instante, nivel, contexto e mensagem', () => {
    const { linhas, logger } = criar();
    logger.log('Aplicação iniciada.', 'NestApplication');
    expect(linhas).toEqual([
      '{"instante":"2026-11-29T22:00:00.000Z","nivel":"info","contexto":"NestApplication","mensagem":"Aplicação iniciada."}',
    ]);
  });

  it.each([
    ['warn', 'aviso'],
    ['error', 'erro'],
    ['fatal', 'erro'],
    ['debug', 'depuracao'],
    ['verbose', 'depuracao'],
  ] as const)('traduz %s para o nivel %s', (metodo, nivel) => {
    const { linhas, logger } = criar();
    logger[metodo]('x', 'C');
    expect(ler(linhas[0])).toMatchObject({ nivel });
  });

  it('não escreve depuracao em produção, mas escreve os demais níveis', () => {
    const { linhas, logger } = criar(true);
    logger.debug('a', 'C');
    logger.verbose('b', 'C');
    logger.warn('c', 'C');
    expect(linhas).toHaveLength(1);
  });

  it('usa contexto padrão quando o Nest não informa um', () => {
    const { linhas, logger } = criar();
    logger.log('sem contexto');
    expect(ler(linhas[0]).contexto).toBe('Aplicacao');
  });

  it('põe tenantId e numeroPedido como campos, na ordem do contrato', () => {
    const { linhas, logger } = criar();
    logger.error(
      comCampos('Pagamento divergente.', {
        numeroPedido: 7,
        tenantId: 'loja-1',
        fila: 'webhooks-pix',
        job: 'j1',
        superAdminId: 'adm',
        clienteId: 'cli-1',
      }),
      'ConsumidorX',
    );
    expect(Object.keys(ler(linhas[0]))).toEqual([
      'instante',
      'nivel',
      'contexto',
      'mensagem',
      'tenantId',
      'numeroPedido',
      'superAdminId',
      'clienteId',
      'fila',
      'job',
    ]);
    expect(ler(linhas[0])).toMatchObject({
      tenantId: 'loja-1',
      numeroPedido: 7,
    });
  });

  it('reduz um Error recebido como mensagem', () => {
    const { linhas, logger } = criar();
    logger.error(new Error('falhou'), 'C');
    const linha = ler(linhas[0]);
    expect(linha.mensagem).toBe('Erro registrado.');
    expect(linha.erro.pilha).toContain('falhou');
  });

  it('cada linha é um JSON de uma só linha mesmo com quebra na mensagem', () => {
    const { linhas, logger } = criar();
    logger.log('a\nb', 'C');
    expect(linhas[0]).not.toContain('\n');
  });
});

describe('reduzirErro', () => {
  it('Error comum leva nome, mensagem e pilha', () => {
    const erro = new TypeError('quebrou');
    expect(reduzirErro(erro)).toEqual({
      nome: 'TypeError',
      mensagem: 'quebrou',
      pilha: erro.stack,
    });
  });

  it('chave duplicada de clientes vira só nome e código, sem o número (RNF09)', () => {
    const erro = Object.assign(
      new Error('E11000 dup key: { tenantId: "a", whatsapp: "5511900000000" }'),
      {
        name: 'MongoServerError',
        code: 11000,
        keyValue: { tenantId: 'a', whatsapp: '5511900000000' },
      },
    );
    const reduzido = reduzirErro(erro);
    expect(reduzido).toEqual({ nome: 'MongoServerError', codigo: 11000 });
    expect(JSON.stringify(reduzido)).not.toContain('5511900000000');
  });

  it('erro do Mongo sem código numérico leva só o nome', () => {
    const erro = Object.assign(new Error('x'), { name: 'MongoNetworkError' });
    expect(reduzirErro(erro)).toEqual({ nome: 'MongoNetworkError' });
  });

  it('valor que não é Error não vaza o conteúdo', () => {
    expect(
      JSON.stringify(reduzirErro({ whatsapp: '5511900000000' })),
    ).not.toContain('5511900000000');
  });

  it('pilha ausente vira texto vazio', () => {
    const erro = new Error('x');
    erro.stack = undefined;
    expect(reduzirErro(erro)).toMatchObject({ pilha: '' });
  });
});

describe('CamposRegistro', () => {
  it('não aceita campo fora da lista', () => {
    // @ts-expect-error nome do cliente não é campo de log
    const campos: CamposRegistro = { nomeCliente: 'Ana' };
    expect(campos).toBeDefined();
  });
});

describe('registrarErro', () => {
  it('registra nivel erro com o erro reduzido e os campos', () => {
    const { linhas, logger } = criar();
    const registro = new Logger('Teste');
    Logger.overrideLogger(logger);
    registrarErro(registro, 'Falha.', new Error('x'), { tenantId: 'a' });
    Logger.overrideLogger(['error']);
    const linha = ler(linhas[0]);
    expect(linha).toMatchObject({
      nivel: 'erro',
      contexto: 'Teste',
      mensagem: 'Falha.',
      tenantId: 'a',
      erro: { nome: 'Error', mensagem: 'x' },
    });
    expect(linha.erro.pilha).toContain('Error: x');
  });
});

describe('registrarErrosDoProcesso', () => {
  function ligar() {
    const ouvintes = new Map<string, (arg: unknown) => void>();
    const erros: unknown[] = [];
    const codigos: number[] = [];
    registrarErrosDoProcesso(
      {
        on: ((e: string, f: (arg: unknown) => void) =>
          ouvintes.set(e, f)) as never,
      },
      { error: (m: unknown) => erros.push(m) },
      (c) => codigos.push(c),
    );
    return { ouvintes, erros, codigos };
  }

  it.each(['unhandledRejection', 'uncaughtException'])(
    '%s registra o erro e encerra com código 1',
    (evento) => {
      const { ouvintes, erros, codigos } = ligar();
      ouvintes.get(evento)!(new Error('boom'));
      expect(erros).toEqual([
        expect.objectContaining({
          erro: expect.objectContaining({ mensagem: 'boom' }) as unknown,
        }) as unknown,
      ]);
      expect(codigos).toEqual([1]);
    },
  );
});
