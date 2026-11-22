import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import { DesconectarProvedorPix } from '../../../../../src/modulos/pagamentos/aplicacao/casos-de-uso/desconectar-provedor-pix.caso-de-uso';
import type { ConexaoPix } from '../../../../../src/modulos/lojas/dominio/conexao-pix';
import { RepositorioLojasMemoria } from '../../../../apoio/repositorio-lojas.memoria';
import { RepositorioPagamentosMemoria } from '../../../../apoio/repositorio-pagamentos.memoria';
import { UnidadeTrabalhoFalsa } from '../../../../apoio/unidade-trabalho.falsa';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const CONEXAO: ConexaoPix = {
  provedor: 'mercado_pago',
  idConta: 'conta-1',
  tokenAcessoCifrado: 'v1.a',
  tokenRenovacaoCifrado: 'v1.r',
  expiraEm: new Date('2027-01-01T00:00:00.000Z'),
  conectadoEm: new Date('2026-11-01T00:00:00.000Z'),
  credenciaisRecusadasEm: null,
};

describe('DesconectarProvedorPix (RF29, E3-6 (b))', () => {
  let lojas: RepositorioLojasMemoria;
  let pagamentos: RepositorioPagamentosMemoria;
  let unidade: UnidadeTrabalhoFalsa;
  let caso: DesconectarProvedorPix;

  const guardar = (tenantId: typeof ANA, situacao: string, n: string) =>
    pagamentos.pagamentos.push({
      id: n,
      tenantId,
      situacao,
    } as never);

  beforeEach(() => {
    lojas = new RepositorioLojasMemoria();
    lojas.lojas = [{ id: ANA } as never, { id: BETO } as never];
    lojas.conectarPix(ANA, CONEXAO);
    lojas.conectarPix(BETO, CONEXAO);
    pagamentos = new RepositorioPagamentosMemoria();
    unidade = new UnidadeTrabalhoFalsa();
    caso = new DesconectarProvedorPix(unidade, pagamentos, lojas);
  });

  it('sem pagamento pendente: apaga a conexão', async () => {
    await caso.executar(ANA);

    expect(await lojas.obter(ANA)).toBeNull();
  });

  it('com pagamento pendente: PEDIDOS_PIX_AGUARDANDO_PAGAMENTO e a conexão não muda', async () => {
    guardar(ANA, 'pendente', 'p1');

    await expect(caso.executar(ANA)).rejects.toMatchObject({
      codigo: 'PEDIDOS_PIX_AGUARDANDO_PAGAMENTO',
    });
    expect(await lojas.obter(ANA)).toEqual(CONEXAO);
  });

  it.each([
    'aprovado',
    'estorno_pendente',
    'estornado',
    'estorno_falhou',
    'expirado',
    'cancelado',
  ])('pagamento %s não impede', async (situacao) => {
    guardar(ANA, situacao, 'p1');

    await caso.executar(ANA);

    expect(await lojas.obter(ANA)).toBeNull();
  });

  it('RNF14: pendente de outra loja não impede e a outra loja continua conectada', async () => {
    guardar(BETO, 'pendente', 'p1');

    await caso.executar(ANA);

    expect(await lojas.obter(ANA)).toBeNull();
    expect(await lojas.obter(BETO)).toEqual(CONEXAO);
  });

  it('loja já desconectada: termina sem erro', async () => {
    lojas.conectarPix(ANA, null);

    await caso.executar(ANA);

    expect(await lojas.obter(ANA)).toBeNull();
  });

  it('situação reconectar também desconecta', async () => {
    lojas.conectarPix(ANA, { ...CONEXAO, credenciaisRecusadasEm: new Date() });

    await caso.executar(ANA);

    expect(await lojas.obter(ANA)).toBeNull();
  });

  it('contagem e remoção ficam na mesma unidade de trabalho', async () => {
    const dentro: boolean[] = [];
    lojas.aoGravar = () => dentro.push(unidade.emAndamento);

    await caso.executar(ANA);

    expect(dentro).toEqual([true]);
  });
});
