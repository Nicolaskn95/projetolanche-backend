import {
  BadRequestException,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { z } from 'zod';

import { respostaErroSchema } from '../../../../src/contratos';
import { converterErro } from '../../../../src/compartilhado/erros/converter-erro';
import { ErroAplicacao } from '../../../../src/compartilhado/erros/erro-aplicacao';

function erroZod(esquema: z.ZodType, valor: unknown): z.ZodError {
  const resultado = esquema.safeParse(valor);
  if (resultado.success) throw new Error('o valor deveria ser recusado');
  return resultado.error;
}

describe('converterErro', () => {
  it('usa o código, a mensagem e os detalhes de um erro da aplicação, com o status do código', () => {
    const erro = new ErroAplicacao(
      'SLUG_INDISPONIVEL',
      'Este endereço já está em uso.',
      [{ campo: 'slug', mensagem: 'Escolha outro.' }],
    );

    expect(converterErro(erro)).toEqual({
      status: 409,
      corpo: {
        codigo: 'SLUG_INDISPONIVEL',
        mensagem: 'Este endereço já está em uso.',
        detalhes: [{ campo: 'slug', mensagem: 'Escolha outro.' }],
      },
    });
  });

  it('dá lista de detalhes vazia ao erro da aplicação sem detalhes', () => {
    const { corpo } = converterErro(
      new ErroAplicacao('ORDEM_INVALIDA', 'Ordem inválida.'),
    );

    expect(corpo.detalhes).toEqual([]);
  });

  it('converte erro de validação Zod em VALIDACAO, com um detalhe por problema', () => {
    const esquema = z.object({
      nome: z.string().min(1, 'Informe o nome.'),
      horarios: z.array(
        z.object({
          fechamento: z.string().regex(/^\d\d:\d\d$/, 'Hora inválida.'),
        }),
      ),
    });
    const erro = erroZod(esquema, {
      nome: '',
      horarios: [{ fechamento: '25h' }],
    });

    expect(converterErro(erro)).toEqual({
      status: 400,
      corpo: {
        codigo: 'VALIDACAO',
        mensagem: 'Confira os campos informados.',
        detalhes: [
          { campo: 'nome', mensagem: 'Informe o nome.' },
          { campo: 'horarios.0.fechamento', mensagem: 'Hora inválida.' },
        ],
      },
    });
  });

  it('usa campo vazio quando o problema de validação é do corpo inteiro', () => {
    const erro = erroZod(z.object({}), 'texto');

    expect(converterErro(erro).corpo.detalhes[0]?.campo).toBe('');
  });

  it('converte a requisição ilegível recusada pelo Nest (ex: JSON malformado) em VALIDACAO', () => {
    expect(
      converterErro(new BadRequestException('Unexpected token in JSON')),
    ).toEqual({
      status: 400,
      corpo: {
        codigo: 'VALIDACAO',
        mensagem: 'Confira os campos informados.',
        detalhes: [],
      },
    });
  });

  it('converte o arquivo acima do limite, recusado na leitura do multipart, em IMAGEM_MUITO_GRANDE', () => {
    expect(
      converterErro(new PayloadTooLargeException('File too large')),
    ).toEqual({
      status: 413,
      corpo: {
        codigo: 'IMAGEM_MUITO_GRANDE',
        mensagem: 'A imagem deve ter no máximo 10 MB.',
        detalhes: [],
      },
    });
  });

  it('converte a rota inexistente do Nest em ROTA_NAO_ENCONTRADA', () => {
    expect(
      converterErro(new NotFoundException('Cannot GET /api/nada')),
    ).toEqual({
      status: 404,
      corpo: {
        codigo: 'ROTA_NAO_ENCONTRADA',
        mensagem: 'Rota não encontrada.',
        detalhes: [],
      },
    });
  });

  it.each([
    new Error('conexão recusada em 10.0.0.5'),
    'texto lançado',
    undefined,
  ])(
    'converte erro desconhecido (%p) em ERRO_INTERNO sem revelar o detalhe técnico',
    (erro) => {
      expect(converterErro(erro)).toEqual({
        status: 500,
        corpo: {
          codigo: 'ERRO_INTERNO',
          mensagem: 'Ocorreu um erro inesperado. Tente novamente em instantes.',
          detalhes: [],
        },
      });
    },
  );

  it('sempre produz um corpo no formato do contrato', () => {
    const erros = [
      new ErroAplicacao('VALIDACAO', 'x'),
      erroZod(z.string(), 1),
      new NotFoundException(),
      new Error('x'),
    ];

    for (const erro of erros) {
      expect(
        respostaErroSchema.safeParse(converterErro(erro).corpo).success,
      ).toBe(true);
    }
  });
});
