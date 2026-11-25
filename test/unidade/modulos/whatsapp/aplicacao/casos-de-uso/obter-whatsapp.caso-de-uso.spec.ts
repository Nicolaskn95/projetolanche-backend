import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ObterWhatsapp } from '../../../../../../src/modulos/whatsapp/aplicacao/casos-de-uso/obter-whatsapp.caso-de-uso';
import { ConexaoWhatsappLojaMemoria } from '../../../../../apoio/conexao-whatsapp-loja.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const T1 = new Date('2026-11-22T10:00:00.000Z');
const T2 = new Date('2026-11-22T12:00:00.000Z');

describe('ObterWhatsapp (RF30, seção 11.22)', () => {
  let lojas: ConexaoWhatsappLojaMemoria;
  let caso: ObterWhatsapp;

  beforeEach(() => {
    lojas = new ConexaoWhatsappLojaMemoria();
    lojas.registrar(ANA);
    lojas.registrar(BETO);
    caso = new ObterWhatsapp(lojas);
  });

  it('loja sem conexão devolve desconectado com campos nulos', async () => {
    expect(await caso.executar(ANA)).toEqual({
      situacao: 'desconectado',
      numero: null,
      conectadoEm: null,
      caiuEm: null,
    });
  });

  it('loja conectada devolve número e conectadoEm em ISO UTC', async () => {
    lojas.registrar(ANA, {
      instancia: `loja-${ANA}`,
      situacao: 'conectado',
      numero: '5511987654321',
      conectadoEm: T1,
      caiuEm: null,
      atualizadoEm: T1,
    });

    expect(await caso.executar(ANA)).toEqual({
      situacao: 'conectado',
      numero: '5511987654321',
      conectadoEm: T1.toISOString(),
      caiuEm: null,
    });
  });

  it('loja que caiu mantém numero e caiuEm', async () => {
    lojas.registrar(ANA, {
      instancia: `loja-${ANA}`,
      situacao: 'desconectado',
      numero: '5511987654321',
      conectadoEm: null,
      caiuEm: T2,
      atualizadoEm: T2,
    });

    expect(await caso.executar(ANA)).toEqual({
      situacao: 'desconectado',
      numero: '5511987654321',
      conectadoEm: null,
      caiuEm: T2.toISOString(),
    });
  });

  it('isolamento (RNF14): conexão de uma loja não aparece para outra', async () => {
    lojas.registrar(ANA, {
      situacao: 'conectado',
      numero: '5511987654321',
      conectadoEm: T1,
    });

    expect(await caso.executar(BETO)).toEqual({
      situacao: 'desconectado',
      numero: null,
      conectadoEm: null,
      caiuEm: null,
    });
  });

  it('loja inexistente lança NAO_AUTENTICADO (seção 5.2)', async () => {
    const inexistente = tenantIdDe('cccccccccccccccccccccccc');

    const erro = await caso.executar(inexistente).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroAplicacao);
    expect(erro).toMatchObject({ codigo: 'NAO_AUTENTICADO' });
  });
});
