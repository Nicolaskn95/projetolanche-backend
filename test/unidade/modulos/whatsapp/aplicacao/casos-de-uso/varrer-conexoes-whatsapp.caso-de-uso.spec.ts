import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { VarrerConexoesWhatsapp } from '../../../../../../src/modulos/whatsapp/aplicacao/casos-de-uso/varrer-conexoes-whatsapp.caso-de-uso';
import { ConexaoWhatsappLojaMemoria } from '../../../../../apoio/conexao-whatsapp-loja.memoria';
import { FilaConexoesWhatsappMemoria } from '../../../../../apoio/fila-conexoes-whatsapp.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const CAIO = tenantIdDe('cccccccccccccccccccccccc');

describe('VarrerConexoesWhatsapp (RF30; seção 11.23)', () => {
  let lojas: ConexaoWhatsappLojaMemoria;
  let fila: FilaConexoesWhatsappMemoria;
  let caso: VarrerConexoesWhatsapp;

  beforeEach(() => {
    lojas = new ConexaoWhatsappLojaMemoria();
    fila = new FilaConexoesWhatsappMemoria();
    caso = new VarrerConexoesWhatsapp(lojas, fila);
  });

  it('enfileira atualizar-conexao só para lojas conectado e conectando', async () => {
    lojas.registrar(ANA, { situacao: 'conectado' });
    lojas.registrar(BETO, { situacao: 'conectando' });
    lojas.registrar(CAIO, { situacao: 'desconectado' });

    const quantidade = await caso.executar();

    expect(quantidade).toBe(2);
    expect(fila.jobs).toEqual([
      { tipo: 'atualizar-conexao', tenantId: ANA },
      { tipo: 'atualizar-conexao', tenantId: BETO },
    ]);
  });

  it('sem lojas conectado ou conectando: nada é enfileirado', async () => {
    lojas.registrar(CAIO, { situacao: 'desconectado' });

    expect(await caso.executar()).toBe(0);
    expect(fila.jobs).toEqual([]);
  });

  it('falha na fila propaga para o job varrer-conexoes ser repetido', async () => {
    lojas.registrar(ANA, { situacao: 'conectado' });
    fila.falhar = new Error('Redis fora');

    await expect(caso.executar()).rejects.toThrow('Redis fora');
  });
});
