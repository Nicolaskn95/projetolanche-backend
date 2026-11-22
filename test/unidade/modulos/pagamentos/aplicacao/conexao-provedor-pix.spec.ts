import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import { ObterProvedorPix } from '../../../../../src/modulos/pagamentos/aplicacao/casos-de-uso/obter-provedor-pix.caso-de-uso';
import {
  CONEXAO_PIX_DE_TESTE,
  RepositorioLojasMemoria,
} from '../../../../apoio/repositorio-lojas.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');

describe('ObterProvedorPix (RF29)', () => {
  let lojas: RepositorioLojasMemoria;
  let caso: ObterProvedorPix;

  beforeEach(() => {
    lojas = new RepositorioLojasMemoria();
    caso = new ObterProvedorPix(lojas);
    lojas.lojas = [ANA, BETO].map((id) => ({ id }) as never);
  });

  it('loja sem conexão: desconectado, sem provedor nem data', async () => {
    expect(await caso.executar(ANA)).toEqual({
      situacao: 'desconectado',
      provedor: null,
      conectadoEm: null,
    });
  });

  it('loja conectada: conectado, com o provedor e a data da conexão', async () => {
    lojas.conectarPix(ANA, CONEXAO_PIX_DE_TESTE);

    expect(await caso.executar(ANA)).toEqual({
      situacao: 'conectado',
      provedor: 'mercado_pago',
      conectadoEm: '2026-11-14T00:00:00.000Z',
    });
  });

  it('credenciais recusadas: reconectar, ainda com o provedor e a data', async () => {
    lojas.conectarPix(ANA, {
      ...CONEXAO_PIX_DE_TESTE,
      credenciaisRecusadasEm: new Date('2026-11-20T00:00:00.000Z'),
    });

    expect(await caso.executar(ANA)).toEqual({
      situacao: 'reconectar',
      provedor: 'mercado_pago',
      conectadoEm: '2026-11-14T00:00:00.000Z',
    });
  });

  it('a conexão de uma loja não aparece para outra (RNF14)', async () => {
    lojas.conectarPix(ANA, CONEXAO_PIX_DE_TESTE);

    expect((await caso.executar(BETO)).situacao).toBe('desconectado');
  });
});
