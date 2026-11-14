import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ZodError } from 'zod';

import {
  STATUS_HTTP_POR_CODIGO_ERRO,
  type CodigoErro,
  type RespostaErro,
} from '../../contratos';
import { ErroAplicacao } from './erro-aplicacao';

const MENSAGEM_VALIDACAO = 'Confira os campos informados.';

export interface RespostaErroHttp {
  readonly status: number;
  readonly corpo: RespostaErro;
}

function resposta(
  codigo: CodigoErro,
  mensagem: string,
  detalhes: RespostaErro['detalhes'] = [],
): RespostaErroHttp {
  return {
    status: STATUS_HTTP_POR_CODIGO_ERRO[codigo],
    corpo: { codigo, mensagem, detalhes },
  };
}

/**
 * Único lugar que decide o corpo e o status de uma resposta de erro (ARQUITETURA.md, seção 6).
 * Erro desconhecido vira ERRO_INTERNO com mensagem genérica; o detalhe técnico fica só no log.
 */
export function converterErro(erro: unknown): RespostaErroHttp {
  if (erro instanceof ErroAplicacao) {
    return resposta(erro.codigo, erro.message, [...erro.detalhes]);
  }
  if (erro instanceof ZodError) {
    const detalhes = erro.issues.map((problema) => ({
      campo: problema.path.map(String).join('.'),
      mensagem: problema.message,
    }));
    return resposta('VALIDACAO', MENSAGEM_VALIDACAO, detalhes);
  }
  // Requisição que o Nest recusa antes da rota, como corpo JSON malformado.
  if (erro instanceof BadRequestException) {
    return resposta('VALIDACAO', MENSAGEM_VALIDACAO);
  }
  if (erro instanceof NotFoundException) {
    return resposta('ROTA_NAO_ENCONTRADA', 'Rota não encontrada.');
  }
  return resposta(
    'ERRO_INTERNO',
    'Ocorreu um erro inesperado. Tente novamente em instantes.',
  );
}
