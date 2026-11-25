import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { AtualizarConexaoWhatsapp } from '../../../../../../src/modulos/whatsapp/aplicacao/casos-de-uso/atualizar-conexao-whatsapp.caso-de-uso';
import { Indisponivel } from '../../../../../../src/modulos/whatsapp/aplicacao/portas/provedor-whatsapp.porta';
import { ConexaoWhatsappLojaMemoria } from '../../../../../apoio/conexao-whatsapp-loja.memoria';
import { NotificadorWhatsappMemoria } from '../../../../../apoio/notificador-whatsapp.memoria';
import { ProvedorWhatsappFalso } from '../../../../../apoio/provedor-whatsapp.falso';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const INSTANCIA_ANA = `loja-${ANA}`;
const T0 = new Date('2026-11-22T10:00:00.000Z');
const T1 = new Date('2026-11-22T10:05:00.000Z');
const T_ANTES = new Date('2026-11-21T08:00:00.000Z');

describe('AtualizarConexaoWhatsapp (RF30, RNF02; seção 11.23)', () => {
  let lojas: ConexaoWhatsappLojaMemoria;
  let provedor: ProvedorWhatsappFalso;
  let notificador: NotificadorWhatsappMemoria;
  let relogio: RelogioFixo;
  let caso: AtualizarConexaoWhatsapp;

  beforeEach(() => {
    lojas = new ConexaoWhatsappLojaMemoria();
    provedor = new ProvedorWhatsappFalso();
    notificador = new NotificadorWhatsappMemoria();
    relogio = new RelogioFixo(T1);
    caso = new AtualizarConexaoWhatsapp(lojas, provedor, notificador, relogio);
  });

  it('loja inexistente ou sem instância: nada acontece, sem consultar o provedor', async () => {
    await caso.executar(ANA);
    lojas.registrar(ANA, { instancia: null, situacao: 'desconectado' });
    await caso.executar(ANA);

    expect(provedor.chamadas).toEqual([]);
    expect(notificador.avisos).toEqual([]);
  });

  it('conectando -> aberta: grava conectado, numero e conectadoEm, limpa caiuEm e notifica com codigoQr null', async () => {
    lojas.registrar(ANA, {
      instancia: INSTANCIA_ANA,
      situacao: 'conectando',
      numero: '5511900000000',
      caiuEm: T_ANTES,
      atualizadoEm: T0,
    });
    provedor.aoConsultarConexao = () =>
      Promise.resolve({ estado: 'aberta', numero: '5511987654321' });

    await caso.executar(ANA);

    expect(provedor.chamadas).toEqual([
      { operacao: 'consultarConexao', instancia: INSTANCIA_ANA },
    ]);
    expect(lojas.lojas.get(ANA)).toMatchObject({
      instancia: INSTANCIA_ANA,
      situacao: 'conectado',
      numero: '5511987654321',
      conectadoEm: T1,
      caiuEm: null,
      atualizadoEm: T1,
    });
    expect(notificador.avisos).toEqual([
      {
        tenantId: ANA,
        conexao: {
          instancia: INSTANCIA_ANA,
          situacao: 'conectado',
          numero: '5511987654321',
          conectadoEm: T1,
          caiuEm: null,
          atualizadoEm: T1,
        },
        codigoQr: null,
      },
    ]);
  });

  it('conectado -> fechada: grava desconectado com caiuEm, conectadoEm null e notifica', async () => {
    lojas.registrar(ANA, {
      instancia: INSTANCIA_ANA,
      situacao: 'conectado',
      numero: '5511987654321',
      conectadoEm: T0,
      caiuEm: null,
      atualizadoEm: T0,
    });
    provedor.aoConsultarConexao = () =>
      Promise.resolve({ estado: 'fechada', numero: null });

    await caso.executar(ANA);

    expect(lojas.lojas.get(ANA)).toMatchObject({
      instancia: INSTANCIA_ANA,
      situacao: 'desconectado',
      numero: '5511987654321',
      conectadoEm: null,
      caiuEm: T1,
      atualizadoEm: T1,
    });
    expect(notificador.avisos).toEqual([
      {
        tenantId: ANA,
        conexao: expect.objectContaining({
          situacao: 'desconectado',
          caiuEm: T1,
          conectadoEm: null,
        }) as unknown,
        codigoQr: null,
      },
    ]);
  });

  it('conectado -> inexistente: grava desconectado com caiuEm, limpa instância e notifica', async () => {
    lojas.registrar(ANA, {
      instancia: INSTANCIA_ANA,
      situacao: 'conectado',
      numero: '5511987654321',
      conectadoEm: T0,
      atualizadoEm: T0,
    });
    provedor.aoConsultarConexao = () =>
      Promise.resolve({ estado: 'inexistente', numero: null });

    await caso.executar(ANA);

    expect(lojas.lojas.get(ANA)).toMatchObject({
      instancia: null,
      situacao: 'desconectado',
      conectadoEm: null,
      caiuEm: T1,
      atualizadoEm: T1,
    });
    expect(notificador.avisos).toEqual([
      {
        tenantId: ANA,
        conexao: expect.objectContaining({
          instancia: null,
          situacao: 'desconectado',
          caiuEm: T1,
        }) as unknown,
        codigoQr: null,
      },
    ]);
  });

  it('desconectado -> inexistente: só limpa a instância, sem gravar situação nem notificar', async () => {
    lojas.registrar(ANA, {
      instancia: INSTANCIA_ANA,
      situacao: 'desconectado',
      atualizadoEm: T0,
    });
    provedor.aoConsultarConexao = () =>
      Promise.resolve({ estado: 'inexistente', numero: null });

    await caso.executar(ANA);

    expect(lojas.lojas.get(ANA)).toMatchObject({
      instancia: null,
      situacao: 'desconectado',
      atualizadoEm: T0,
    });
    expect(notificador.avisos).toEqual([]);
  });

  it('sem mudança (ex: conectando -> conectando ou conectado com mesmo número): não grava nem notifica', async () => {
    lojas.registrar(ANA, {
      instancia: INSTANCIA_ANA,
      situacao: 'conectado',
      numero: '5511987654321',
      conectadoEm: T0,
      atualizadoEm: T0,
    });
    provedor.aoConsultarConexao = () =>
      Promise.resolve({ estado: 'aberta', numero: '5511987654321' });

    await caso.executar(ANA);

    expect(lojas.lojas.get(ANA)?.atualizadoEm).toBe(T0);
    expect(notificador.avisos).toEqual([]);
  });

  it('Indisponivel na consulta: falha para o BullMQ repetir, sem mudar a situação nem notificar', async () => {
    lojas.registrar(ANA, {
      instancia: INSTANCIA_ANA,
      situacao: 'conectando',
      atualizadoEm: T0,
    });
    provedor.aoConsultarConexao = () => Promise.reject(new Indisponivel());

    await expect(caso.executar(ANA)).rejects.toThrow(Indisponivel);
    expect(lojas.lojas.get(ANA)).toMatchObject({
      situacao: 'conectando',
      atualizadoEm: T0,
    });
    expect(notificador.avisos).toEqual([]);
  });

  it('idempotência e corrida: duas execuções ao mesmo tempo gravam e emitem apenas uma vez', async () => {
    lojas.registrar(ANA, {
      instancia: INSTANCIA_ANA,
      situacao: 'conectando',
      atualizadoEm: T0,
    });
    provedor.aoConsultarConexao = () =>
      Promise.resolve({ estado: 'aberta', numero: '5511987654321' });

    await Promise.all([caso.executar(ANA), caso.executar(ANA)]);

    expect(lojas.lojas.get(ANA)?.situacao).toBe('conectado');
    expect(notificador.avisos).toHaveLength(1);
  });

  it('corrida quando outra execução já mudou o estado com inexistente: não limpa instância nem notifica', async () => {
    lojas.registrar(ANA, {
      instancia: INSTANCIA_ANA,
      situacao: 'conectado',
      atualizadoEm: T0,
    });
    provedor.aoConsultarConexao = async () => {
      await lojas.gravarSituacao(
        ANA,
        T0,
        {
          situacao: 'conectando',
          numero: null,
          conectadoEm: null,
          caiuEm: null,
        },
        T1,
      );
      return { estado: 'inexistente', numero: null };
    };

    await caso.executar(ANA);

    expect(lojas.lojas.get(ANA)).toMatchObject({
      instancia: INSTANCIA_ANA,
      situacao: 'conectando',
      atualizadoEm: T1,
    });
    expect(notificador.avisos).toEqual([]);
  });
});
