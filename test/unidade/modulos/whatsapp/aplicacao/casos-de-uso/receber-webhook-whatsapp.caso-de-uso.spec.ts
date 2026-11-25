import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { hashTokenWebhook } from '../../../../../../src/modulos/whatsapp/aplicacao/conexao-whatsapp';
import { ReceberWebhookWhatsapp } from '../../../../../../src/modulos/whatsapp/aplicacao/casos-de-uso/receber-webhook-whatsapp.caso-de-uso';
import type { NotificacaoWhatsapp } from '../../../../../../src/modulos/whatsapp/aplicacao/portas/provedor-whatsapp.porta';
import { ConexaoWhatsappLojaMemoria } from '../../../../../apoio/conexao-whatsapp-loja.memoria';
import { FilaConexoesWhatsappMemoria } from '../../../../../apoio/fila-conexoes-whatsapp.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const TOKEN_ANA = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const TOKEN_OUTRO = 'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz';
const INSTANCIA_ANA = `loja-${ANA}`;

describe('ReceberWebhookWhatsapp (RF30, RNF02, RNF08, RNF14; seção 11.23)', () => {
  let lojas: ConexaoWhatsappLojaMemoria;
  let fila: FilaConexoesWhatsappMemoria;
  let corposInterpretados: unknown[];
  let respostaProvedor: NotificacaoWhatsapp;
  let caso: ReceberWebhookWhatsapp;

  beforeEach(() => {
    lojas = new ConexaoWhatsappLojaMemoria();
    lojas.registrar(ANA, {
      instancia: INSTANCIA_ANA,
      tokenWebhookHash: hashTokenWebhook(TOKEN_ANA),
    });
    lojas.registrar(BETO, {
      instancia: `loja-${BETO}`,
      tokenWebhookHash: hashTokenWebhook(
        'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      ),
    });
    fila = new FilaConexoesWhatsappMemoria();
    corposInterpretados = [];
    respostaProvedor = { tipo: 'conexao', instancia: INSTANCIA_ANA };
    caso = new ReceberWebhookWhatsapp(
      lojas,
      {
        interpretarNotificacao: (corpo: unknown) => {
          corposInterpretados.push(corpo);
          return respostaProvedor;
        },
      },
      fila,
    );
  });

  it('RNF08: token inexistente responde token_invalido sem interpretar o corpo nem enfileirar', async () => {
    const corpo = { event: 'CONNECTION_UPDATE', instance: INSTANCIA_ANA };

    const resultado = await caso.executar(TOKEN_OUTRO, corpo);

    expect(resultado).toBe('token_invalido');
    expect(corposInterpretados).toEqual([]);
    expect(fila.jobs).toEqual([]);
  });

  it('RNF08: token anterior substituído por um novo também é recusado', async () => {
    await lojas.gravarToken(ANA, hashTokenWebhook(TOKEN_OUTRO));

    expect(await caso.executar(TOKEN_ANA, { event: 'CONNECTION_UPDATE' })).toBe(
      'token_invalido',
    );
    expect(corposInterpretados).toEqual([]);
    expect(fila.jobs).toEqual([]);
  });

  it('notificação ignorada pelo provedor: recebida sem enfileirar', async () => {
    respostaProvedor = { tipo: 'ignorar' };

    expect(await caso.executar(TOKEN_ANA, { event: 'MESSAGES_UPSERT' })).toBe(
      'recebida',
    );
    expect(corposInterpretados).toHaveLength(1);
    expect(fila.jobs).toEqual([]);
  });

  it('instância diferente da gravada na loja (ou loja sem instância): recebida sem enfileirar', async () => {
    respostaProvedor = { tipo: 'conexao', instancia: `loja-${BETO}` };

    expect(await caso.executar(TOKEN_ANA, {})).toBe('recebida');
    expect(fila.jobs).toEqual([]);

    await lojas.gravarInstancia(ANA, null);
    respostaProvedor = { tipo: 'conexao', instancia: INSTANCIA_ANA };
    expect(await caso.executar(TOKEN_ANA, {})).toBe('recebida');
    expect(fila.jobs).toEqual([]);
  });

  it('notificação de conexão da instância da loja: enfileira atualizar-conexao com o tenantId da loja', async () => {
    const corpo = { event: 'connection.update', instance: INSTANCIA_ANA };
    respostaProvedor = { tipo: 'conexao', instancia: INSTANCIA_ANA };

    const resultado = await caso.executar(TOKEN_ANA, corpo);

    expect(resultado).toBe('recebida');
    expect(corposInterpretados).toEqual([corpo]);
    expect(fila.jobs).toEqual([{ tipo: 'atualizar-conexao', tenantId: ANA }]);
  });

  it('notificação de QR Code da instância da loja: enfileira qr-code com tenantId e codigoQr', async () => {
    respostaProvedor = {
      tipo: 'qr_code',
      instancia: INSTANCIA_ANA,
      codigoQr: '2@qr-novo',
    };

    const resultado = await caso.executar(TOKEN_ANA, { qualquer: 'coisa' });

    expect(resultado).toBe('recebida');
    expect(fila.jobs).toEqual([
      { tipo: 'qr-code', tenantId: ANA, codigoQr: '2@qr-novo' },
    ]);
  });

  it('falha ao enfileirar propaga erro para o controlador devolver ERRO_INTERNO', async () => {
    fila.falhar = new Error('Redis fora');

    await expect(caso.executar(TOKEN_ANA, {})).rejects.toThrow('Redis fora');
  });
});
