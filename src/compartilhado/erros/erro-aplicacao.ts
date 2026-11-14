import type { CodigoErro, DetalheErro } from '../../contratos';

/**
 * Erro esperado da aplicação: regra de negócio violada, recurso inexistente, acesso negado.
 * Nasce no domínio ou no caso de uso; o filtro global o converte em respostaErroSchema
 * com o status de STATUS_HTTP_POR_CODIGO_ERRO.
 */
export class ErroAplicacao extends Error {
  constructor(
    readonly codigo: CodigoErro,
    mensagem: string,
    readonly detalhes: readonly DetalheErro[] = [],
  ) {
    super(mensagem);
    this.name = 'ErroAplicacao';
  }
}
