import { CifradorAesGcm } from '../../../../../src/compartilhado/criptografia/cifrador.aes-gcm';
import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import {
  CredenciaisRecusadas,
  ProvedorIndisponivel,
} from '../../../../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';
import { ServicoCredenciaisPix } from '../../../../../src/modulos/pagamentos/aplicacao/servico-credenciais-pix';
import { CONFIGURACAO_TESTE } from '../../../../apoio/configuracao-teste';
import { catalogoCom } from '../../../../apoio/catalogo-provedores-pix';
import { ProvedorPixFalso } from '../../../../apoio/provedor-pix.falso';
import { RelogioFixo } from '../../../../apoio/relogio.fixo';
import { RepositorioLojasMemoria } from '../../../../apoio/repositorio-lojas.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const HORA = 3_600_000;

describe('ServicoCredenciaisPix (seção 11.15)', () => {
  let lojas: RepositorioLojasMemoria;
  let provedor: ProvedorPixFalso;
  let relogio: RelogioFixo;
  let cifrador: CifradorAesGcm;
  let servico: ServicoCredenciaisPix;

  /** Grava a conexão da Ana com tokens cifrados que vencem daqui a `horas`. */
  function conectar(horas: number, extra: object = {}): void {
    lojas.conectarPix(ANA, {
      provedor: 'mercado_pago',
      idConta: 'conta-1',
      tokenAcessoCifrado: cifrador.cifrar('acesso-1'),
      tokenRenovacaoCifrado: cifrador.cifrar('renovacao-1'),
      expiraEm: new Date(relogio.agora().getTime() + horas * HORA),
      conectadoEm: new Date('2026-11-01T00:00:00.000Z'),
      credenciaisRecusadasEm: null,
      ...extra,
    });
  }
  const gravada = async () => (await lojas.obter(ANA))!;

  beforeEach(() => {
    lojas = new RepositorioLojasMemoria();
    lojas.lojas = [{ id: ANA } as never];
    provedor = new ProvedorPixFalso();
    relogio = new RelogioFixo();
    cifrador = new CifradorAesGcm(
      CONFIGURACAO_TESTE.criptografiaChaveCredenciais,
    );
    servico = new ServicoCredenciaisPix(
      lojas,
      catalogoCom(provedor),
      cifrador,
      relogio,
    );
    let renovadas = 0;
    provedor.aoRenovar = () => {
      renovadas += 1;
      return Promise.resolve({
        tokenAcesso: `acesso-r${renovadas}`,
        tokenRenovacao: `renovacao-r${renovadas}`,
        expiraEm: new Date(relogio.agora().getTime() + 180 * 24 * HORA),
      });
    };
  });

  it('seção 11.15, item 5: conta do pagamento diferente da conectada: sem_conexao, mesmo com credenciais vencidas', async () => {
    conectar(1);

    expect(
      await servico.obter(ANA, {
        provedor: 'mercado_pago',
        idConta: 'conta-9',
      }),
    ).toEqual({
      tipo: 'sem_conexao',
    });
    expect(provedor.renovacoes).toBe(0);
  });

  it('seção 11.15, item 5: a mesma conta serve ao pagamento', async () => {
    conectar(100);

    expect(
      (
        await servico.obter(ANA, {
          provedor: 'mercado_pago',
          idConta: 'conta-1',
        })
      ).tipo,
    ).toBe('validas');
  });

  it('loja sem conexão: sem_conexao', async () => {
    expect(await servico.obter(ANA)).toEqual({ tipo: 'sem_conexao' });
  });

  it('com mais de 24 horas de validade: devolve os tokens decifrados sem chamar o provedor', async () => {
    conectar(25);

    const resultado = await servico.obter(ANA);

    expect(resultado).toEqual({
      tipo: 'validas',
      provedor: 'mercado_pago',
      credenciais: {
        idConta: 'conta-1',
        tokenAcesso: 'acesso-1',
        tokenRenovacao: 'renovacao-1',
        expiraEm: new Date(relogio.agora().getTime() + 25 * HORA),
      },
    });
    expect(provedor.renovacoes).toBe(0);
  });

  it('com menos de 24 horas: renova uma vez, grava as novas cifradas e devolve as novas', async () => {
    conectar(23);

    const resultado = await servico.obter(ANA);

    expect(resultado).toMatchObject({
      tipo: 'validas',
      credenciais: {
        idConta: 'conta-1',
        tokenAcesso: 'acesso-r1',
        tokenRenovacao: 'renovacao-r1',
      },
    });
    expect(provedor.renovacoes).toBe(1);
    const conexao = await gravada();
    expect(JSON.stringify(conexao)).not.toContain('acesso-r1');
    expect(cifrador.decifrar(conexao.tokenAcessoCifrado)).toBe('acesso-r1');
    expect(cifrador.decifrar(conexao.tokenRenovacaoCifrado)).toBe(
      'renovacao-r1',
    );
    expect(conexao.expiraEm.getTime()).toBeGreaterThan(
      relogio.agora().getTime() + 24 * HORA,
    );
    await servico.obter(ANA);
    expect(provedor.renovacoes).toBe(1);
  });

  it('usa o token de renovação gravado na chamada ao provedor', async () => {
    conectar(1);
    const recebidos: string[] = [];
    provedor.aoRenovar = (token) => {
      recebidos.push(token);
      return Promise.resolve({
        tokenAcesso: 'a',
        tokenRenovacao: 'r',
        expiraEm: new Date('2027-01-01'),
      });
    };

    await servico.obter(ANA);

    expect(recebidos).toEqual(['renovacao-1']);
  });

  it('duas renovações ao mesmo tempo: uma só gravação e as duas chamadas recebem credenciais válidas, as gravadas', async () => {
    conectar(1);

    const [primeira, segunda] = await Promise.all([
      servico.obter(ANA),
      servico.obter(ANA),
    ]);

    const conexao = await gravada();
    const gravadas = cifrador.decifrar(conexao.tokenAcessoCifrado);
    expect(primeira).toMatchObject({
      tipo: 'validas',
      credenciais: { tokenAcesso: gravadas },
    });
    expect(segunda).toEqual(primeira);
  });

  it('token de renovação de uso único: a chamada que perde a corrida e é recusada usa as credenciais já gravadas', async () => {
    conectar(1);
    let chamadas = 0;
    provedor.aoRenovar = () => {
      chamadas += 1;
      return chamadas === 1
        ? Promise.resolve({
            tokenAcesso: 'acesso-r',
            tokenRenovacao: 'renovacao-r',
            expiraEm: new Date('2027-05-01'),
          })
        : Promise.reject(new CredenciaisRecusadas());
    };

    const [primeira, segunda] = await Promise.all([
      servico.obter(ANA),
      servico.obter(ANA),
    ]);

    expect(primeira).toMatchObject({
      tipo: 'validas',
      credenciais: { tokenAcesso: 'acesso-r' },
    });
    expect(segunda).toEqual(primeira);
    expect((await gravada()).credenciaisRecusadasEm).toBeNull();
  });

  it('renovação recusada com nada mudado: grava credenciaisRecusadasEm e a situação vira reconectar', async () => {
    conectar(1);
    provedor.aoRenovar = () => Promise.reject(new CredenciaisRecusadas());

    expect(await servico.obter(ANA)).toEqual({ tipo: 'credenciais_recusadas' });

    expect((await gravada()).credenciaisRecusadasEm).toEqual(relogio.agora());
  });

  it('conexão já marcada como recusada: credenciais_recusadas sem chamar o provedor', async () => {
    conectar(1, {
      credenciaisRecusadasEm: new Date('2026-11-20T00:00:00.000Z'),
    });

    expect(await servico.obter(ANA)).toEqual({ tipo: 'credenciais_recusadas' });
    expect(provedor.renovacoes).toBe(0);
  });

  it('provedor fora do ar na renovação: indisponivel, sem marcar nem trocar nada', async () => {
    conectar(1);
    const antes = await gravada();
    provedor.aoRenovar = () => Promise.reject(new ProvedorIndisponivel());

    expect(await servico.obter(ANA)).toEqual({ tipo: 'indisponivel' });
    expect(await gravada()).toEqual(antes);
  });

  it('falha que não é do provedor segue como está', async () => {
    conectar(1);
    const defeito = new Error('defeito');
    provedor.aoRenovar = () => Promise.reject(defeito);

    await expect(servico.obter(ANA)).rejects.toBe(defeito);
  });

  it('loja desconectada no meio da renovação: sem_conexao', async () => {
    conectar(1);
    provedor.aoRenovar = () => {
      lojas.conectarPix(ANA, null);
      return Promise.resolve({
        tokenAcesso: 'a',
        tokenRenovacao: 'r',
        expiraEm: new Date('2027-05-01'),
      });
    };

    expect(await servico.obter(ANA)).toEqual({ tipo: 'sem_conexao' });
  });

  it('renovação recusada com a loja desconectada no meio: sem_conexao, sem marcar', async () => {
    conectar(1);
    provedor.aoRenovar = () => {
      lojas.conectarPix(ANA, null);
      return Promise.reject(new CredenciaisRecusadas());
    };

    expect(await servico.obter(ANA)).toEqual({ tipo: 'sem_conexao' });
  });
});
