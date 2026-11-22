import type {
  Cobranca,
  CredenciaisProvedor,
  CredenciaisRenovadas,
  NotificacaoValidada,
  PagamentoConsultado,
  ProvedorPix,
} from '../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';

/**
 * Provedor PIX falso para os casos de uso: a conexão OAuth e a renovação respondem o que o teste
 * põe em `aoTrocarCodigo` e `aoRenovar`. As demais operações não são usadas na fatia B22.
 */
export class ProvedorPixFalso implements ProvedorPix {
  readonly nome = 'mercado_pago';
  readonly codigosTrocados: { codigo: string; urlRetorno: string }[] = [];
  renovacoes = 0;
  aoTrocarCodigo: (codigo: string) => Promise<CredenciaisProvedor> = () =>
    Promise.resolve({
      idConta: 'conta-1',
      tokenAcesso: 'acesso-novo',
      tokenRenovacao: 'renovacao-nova',
      expiraEm: new Date('2027-05-20T00:00:00.000Z'),
    });
  aoRenovar: (tokenRenovacao: string) => Promise<CredenciaisRenovadas> = () =>
    Promise.reject(new Error('renovação não prevista'));

  montarUrlAutorizacao(estado: string, urlRetorno: string): string {
    const url = new URL('https://auth.provedor.teste/autorizar');
    url.searchParams.set('state', estado);
    url.searchParams.set('redirect_uri', urlRetorno);
    return url.toString();
  }

  trocarCodigo(
    codigo: string,
    urlRetorno: string,
  ): Promise<CredenciaisProvedor> {
    this.codigosTrocados.push({ codigo, urlRetorno });
    return this.aoTrocarCodigo(codigo);
  }

  renovarCredenciais(tokenRenovacao: string): Promise<CredenciaisRenovadas> {
    this.renovacoes += 1;
    return this.aoRenovar(tokenRenovacao);
  }

  criarCobranca(): Promise<Cobranca> {
    return Promise.reject(new Error('não usado na B22'));
  }

  consultarPagamento(): Promise<PagamentoConsultado> {
    return Promise.reject(new Error('não usado na B22'));
  }

  estornar(): Promise<void> {
    return Promise.reject(new Error('não usado na B22'));
  }

  validarNotificacao(): NotificacaoValidada {
    return { tipo: 'invalida' };
  }
}
