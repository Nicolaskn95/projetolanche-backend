import {
  envioNaoSaiu,
  estadoDaEvolution,
  interpretarNotificacao,
  numeroDaInstancia,
  numeroDoJid,
} from '../../../../../../src/modulos/whatsapp/infraestrutura/saida/conversoes-evolution';

describe('estadoDaEvolution (seção 11.21)', () => {
  it.each([
    ['open', 'aberta'],
    ['connecting', 'conectando'],
    ['close', 'fechada'],
  ])('converte %s em %s', (estado, esperado) => {
    expect(estadoDaEvolution(200, estado)).toBe(esperado);
  });

  it('converte o 404 em inexistente, qualquer que seja o estado', () => {
    expect(estadoDaEvolution(404, undefined)).toBe('inexistente');
    expect(estadoDaEvolution(404, 'open')).toBe('inexistente');
  });

  it.each([undefined, 'refused', ''])(
    'estado %p desconhecido não vira estado: devolve null',
    (estado) => {
      expect(estadoDaEvolution(200, estado)).toBeNull();
    },
  );
});

describe('numeroDoJid', () => {
  it.each([
    ['5511987654321@s.whatsapp.net', '5511987654321'],
    ['5511987654321:12@s.whatsapp.net', '5511987654321'],
    ['5511987654321', '5511987654321'],
  ])('%s vira só dígitos', (jid, esperado) => {
    expect(numeroDoJid(jid)).toBe(esperado);
  });

  it.each([
    undefined,
    null,
    '',
    'abc@s.whatsapp.net',
    42,
    '123@s.whatsapp.net',
  ])('%p não é número conectado: null', (jid) => {
    expect(numeroDoJid(jid)).toBeNull();
  });
});

describe('interpretarNotificacao', () => {
  it('reconhece a notificação de conexão', () => {
    expect(
      interpretarNotificacao({
        event: 'connection.update',
        instance: 'loja-a1',
        data: { state: 'open' },
      }),
    ).toEqual({ tipo: 'conexao', instancia: 'loja-a1' });
  });

  it('reconhece a notificação de QR Code com o código', () => {
    expect(
      interpretarNotificacao({
        event: 'qrcode.updated',
        instance: 'loja-a1',
        data: { qrcode: { code: '2@abc', base64: 'data:image/png;base64,xx' } },
      }),
    ).toEqual({ tipo: 'qr_code', instancia: 'loja-a1', codigoQr: '2@abc' });
  });

  it('aceita o nome do evento em maiúsculas com sublinhado', () => {
    expect(
      interpretarNotificacao({
        event: 'CONNECTION_UPDATE',
        instance: 'loja-a1',
      }),
    ).toEqual({ tipo: 'conexao', instancia: 'loja-a1' });
  });

  it.each([
    ['outro evento', { event: 'messages.upsert', instance: 'loja-a1' }],
    [
      'QR Code sem código (limite atingido)',
      {
        event: 'qrcode.updated',
        instance: 'loja-a1',
        data: { message: 'QR code limit reached' },
      },
    ],
    [
      'QR Code com código vazio',
      {
        event: 'qrcode.updated',
        instance: 'loja-a1',
        data: { qrcode: { code: '' } },
      },
    ],
    ['sem instância', { event: 'connection.update' }],
    ['instância vazia', { event: 'connection.update', instance: '' }],
    ['evento que não é texto', { event: 3, instance: 'loja-a1' }],
    ['QR Code sem data', { event: 'qrcode.updated', instance: 'loja-a1' }],
    [
      'QR Code com data sem qrcode',
      { event: 'qrcode.updated', instance: 'loja-a1', data: {} },
    ],
    [
      'QR Code com qrcode nulo',
      { event: 'qrcode.updated', instance: 'loja-a1', data: { qrcode: null } },
    ],
    ['corpo lista', [{ event: 'connection.update', instance: 'x' }]],
    ['corpo nulo', null],
    ['corpo texto', 'x'],
    ['corpo vazio', {}],
  ])('ignora %s sem lançar', (_caso, corpo) => {
    expect(interpretarNotificacao(corpo)).toEqual({ tipo: 'ignorar' });
  });
});

describe('numeroDaInstancia', () => {
  it('prefere o ownerJid e usa o wuid na falta dele', () => {
    expect(
      numeroDaInstancia({
        ownerJid: '5511911112222@s.whatsapp.net',
        wuid: '5511933334444@s.whatsapp.net',
      }),
    ).toBe('5511911112222');
    expect(numeroDaInstancia({ wuid: '5511933334444@s.whatsapp.net' })).toBe(
      '5511933334444',
    );
    expect(numeroDaInstancia({})).toBeNull();
    expect(numeroDaInstancia(null)).toBeNull();
  });
});

describe('envioNaoSaiu: só a falha antes de conectar garante que o texto não saiu', () => {
  const erroDeRede = (code: string) =>
    new TypeError('fetch failed', {
      cause: Object.assign(new Error(code), { code }),
    });

  it.each([
    'ECONNREFUSED',
    'ENOTFOUND',
    'EAI_AGAIN',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'UND_ERR_CONNECT_TIMEOUT',
  ])('%s: não saiu', (codigo) => {
    expect(envioNaoSaiu(erroDeRede(codigo))).toBe(true);
  });

  it.each([
    ['conexão cortada', erroDeRede('ECONNRESET')],
    ['tempo esgotado, sem causa', new Error('Tempo limite')],
    ['causa sem código', new TypeError('x', { cause: new Error('y') })],
    ['causa que não é erro', new TypeError('x', { cause: 'ECONNREFUSED' })],
    ['valor que não é erro', 'ECONNREFUSED'],
  ])('%s: na dúvida, pode ter saído', (_nome, erro) => {
    expect(envioNaoSaiu(erro)).toBe(false);
  });
});
