import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import { ServicoEnvioWhatsapp } from '../../../../../src/modulos/whatsapp/aplicacao/servico-envio-whatsapp';
import {
  EnvioSemConfirmacao,
  Indisponivel,
  InstanciaDesconectada,
  InstanciaInexistente,
  NumeroInvalido,
} from '../../../../../src/modulos/whatsapp/aplicacao/portas/provedor-whatsapp.porta';
import { ConexaoWhatsappLojaMemoria } from '../../../../apoio/conexao-whatsapp-loja.memoria';
import { NumerosSemWhatsappMemoria } from '../../../../apoio/numeros-sem-whatsapp.memoria';
import { ProvedorWhatsappFalso } from '../../../../apoio/provedor-whatsapp.falso';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');

describe('ServicoEnvioWhatsapp (RF07, RF30, RNF04; seção 11.24)', () => {
  let lojas: ConexaoWhatsappLojaMemoria;
  let provedor: ProvedorWhatsappFalso;
  let semWhatsapp: NumerosSemWhatsappMemoria;
  let envio: ServicoEnvioWhatsapp;

  beforeEach(() => {
    lojas = new ConexaoWhatsappLojaMemoria();
    provedor = new ProvedorWhatsappFalso();
    semWhatsapp = new NumerosSemWhatsappMemoria();
    envio = new ServicoEnvioWhatsapp(
      lojas,
      provedor,
      semWhatsapp,
      ({ minimo, maximo }) => (minimo + maximo) / 2,
    );
    lojas.registrar(ANA, { situacao: 'conectado', instancia: 'loja-ana' });
    lojas.registrar(BETO, { situacao: 'conectado', instancia: 'loja-beto' });
  });

  it('envia o texto pela instância da loja, com 55 no número e o "digitando" sorteado de 1 a 3 s', async () => {
    expect(await envio.enviar(ANA, '13999990000', 'oi')).toBe('enviada');
    expect(provedor.chamadas).toEqual([
      {
        operacao: 'enviarTexto',
        instancia: 'loja-ana',
        numero: '5513999990000',
        texto: 'oi',
        digitandoMs: 2000,
      },
    ]);
  });

  it('usa só a instância do tenant informado (RNF14)', async () => {
    await envio.enviar(BETO, '13999990000', 'oi');
    expect(provedor.chamadas[0].instancia).toBe('loja-beto');
  });

  it.each(['desconectado', 'conectando'] as const)(
    'loja %s: sem_conexao e sem chamar o provedor (RF30)',
    async (situacao) => {
      lojas.registrar(ANA, { situacao, instancia: 'loja-ana' });
      expect(await envio.enviar(ANA, '13999990000', 'oi')).toBe('sem_conexao');
      expect(provedor.chamadas).toEqual([]);
    },
  );

  it('loja conectada sem instância: sem_conexao', async () => {
    lojas.registrar(ANA, { situacao: 'conectado', instancia: null });
    expect(await envio.enviar(ANA, '13999990000', 'oi')).toBe('sem_conexao');
    expect(provedor.chamadas).toEqual([]);
  });

  it('loja inexistente: sem_conexao', async () => {
    expect(
      await envio.enviar(
        tenantIdDe('cccccccccccccccccccccccc'),
        '13999990000',
        'oi',
      ),
    ).toBe('sem_conexao');
  });

  it('telefone que não é brasileiro: numero_invalido, sem chamar o provedor', async () => {
    expect(await envio.enviar(ANA, '123', 'oi')).toBe('numero_invalido');
    expect(provedor.chamadas).toEqual([]);
  });

  it.each([
    ['NumeroInvalido', () => new NumeroInvalido(), 'numero_invalido'],
    ['InstanciaDesconectada', () => new InstanciaDesconectada(), 'sem_conexao'],
    ['InstanciaInexistente', () => new InstanciaInexistente(), 'sem_conexao'],
    ['Indisponivel', () => new Indisponivel(), 'indisponivel'],
    ['EnvioSemConfirmacao', () => new EnvioSemConfirmacao(), 'sem_confirmacao'],
  ])('%s do provedor vira %s', async (_nome, erro, esperado) => {
    provedor.aoEnviarTexto = () => Promise.reject(erro());
    expect(await envio.enviar(ANA, '13999990000', 'oi')).toBe(esperado);
  });

  it('número sem WhatsApp: o envio seguinte nem chama o provedor (RNF04)', async () => {
    provedor.aoEnviarTexto = () => Promise.reject(new NumeroInvalido());
    await envio.enviar(ANA, '13999990000', 'oi');

    expect(await envio.enviar(BETO, '13999990000', 'oi')).toBe(
      'numero_invalido',
    );
    expect(provedor.chamadas).toHaveLength(1);
  });

  it('outra falha do provedor não marca o número como sem WhatsApp', async () => {
    provedor.aoEnviarTexto = () => Promise.reject(new Indisponivel());
    await envio.enviar(ANA, '13999990000', 'oi');

    expect(semWhatsapp.numeros.size).toBe(0);
  });

  it('erro inesperado do provedor não é engolido', async () => {
    provedor.aoEnviarTexto = () => Promise.reject(new TypeError('bug'));
    await expect(envio.enviar(ANA, '13999990000', 'oi')).rejects.toThrow('bug');
  });
});
