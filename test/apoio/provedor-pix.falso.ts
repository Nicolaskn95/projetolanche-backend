import type { ProvedorPix as NomeProvedorPix } from '../../src/contratos';
import type {
  Cobranca,
  CredenciaisProvedor,
  CredenciaisRenovadas,
  NotificacaoValidada,
  NovaCobranca,
  PagamentoConsultado,
  ProvedorPix,
  RequisicaoNotificacao,
} from '../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';

/**
 * Provedor PIX falso para os casos de uso, com o nome que o teste escolher (`mercado_pago` ou
 * `pagbank`); cada instância registra as próprias chamadas. A conexão OAuth: a conexão OAuth e a renovação respondem o que o teste
 * põe em `aoTrocarCodigo` e `aoRenovar`; a cobrança, o que ele põe em `aoCobrar`, guardando cada
 * pedido de cobrança com o token usado. A consulta e a validação da notificação respondem o que o teste põe em `aoConsultar` e `aoValidar`.
 */
export class ProvedorPixFalso implements ProvedorPix {
  constructor(
    readonly nome: NomeProvedorPix = 'mercado_pago',
    public exigeCpfPagador: boolean = false,
  ) {}

  readonly codigosTrocados: { codigo: string; urlRetorno: string }[] = [];
  renovacoes = 0;
  readonly cobrancas: { tokenAcesso: string; cobranca: NovaCobranca }[] = [];
  aoCobrar: (cobranca: NovaCobranca) => Promise<Cobranca> = (cobranca) =>
    Promise.resolve({
      idExterno: `pix-${this.cobrancas.length}`,
      copiaECola: `copia-e-cola-${cobranca.chaveIdempotencia}`,
    });
  aoTrocarCodigo: (codigo: string) => Promise<CredenciaisProvedor> = () =>
    Promise.resolve({
      idConta: 'conta-1',
      tokenAcesso: 'acesso-novo',
      tokenRenovacao: 'renovacao-nova',
      expiraEm: new Date('2027-05-20T00:00:00.000Z'),
    });
  aoRenovar: (tokenRenovacao: string) => Promise<CredenciaisRenovadas> = () =>
    Promise.reject(new Error('renovação não prevista'));

  readonly estadosAutorizados: string[] = [];

  montarUrlAutorizacao(estado: string, urlRetorno: string): string {
    this.estadosAutorizados.push(estado);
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

  criarCobranca(
    tokenAcesso: string,
    cobranca: NovaCobranca,
  ): Promise<Cobranca> {
    this.cobrancas.push({ tokenAcesso, cobranca });
    return this.aoCobrar(cobranca);
  }

  readonly consultas: { tokenAcesso: string; idExterno: string }[] = [];
  aoConsultar: () => Promise<PagamentoConsultado> = () =>
    Promise.reject(new Error('consulta não prevista'));

  consultarPagamento(
    tokenAcesso: string,
    idExterno: string,
  ): Promise<PagamentoConsultado> {
    this.consultas.push({ tokenAcesso, idExterno });
    return this.aoConsultar();
  }

  readonly estornos: {
    tokenAcesso: string;
    idExterno: string;
    chaveIdempotencia: string;
  }[] = [];
  aoEstornar: () => Promise<void> = () => Promise.resolve();

  estornar(
    tokenAcesso: string,
    idExterno: string,
    chaveIdempotencia: string,
  ): Promise<void> {
    this.estornos.push({ tokenAcesso, idExterno, chaveIdempotencia });
    return this.aoEstornar();
  }

  readonly notificacoes: RequisicaoNotificacao[] = [];
  aoValidar: () => NotificacaoValidada = () => ({ tipo: 'invalida' });

  validarNotificacao(
    requisicao: RequisicaoNotificacao,
  ): Promise<NotificacaoValidada> {
    this.notificacoes.push(requisicao);
    return Promise.resolve(this.aoValidar());
  }
}
