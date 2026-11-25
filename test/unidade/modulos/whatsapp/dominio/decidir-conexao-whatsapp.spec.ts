import {
  decidirConexaoWhatsapp,
  type ConexaoAtualWhatsapp,
} from '../../../../../src/modulos/whatsapp/dominio/decidir-conexao-whatsapp';

const ANTES = new Date('2026-11-20T10:00:00.000Z');
const AGORA = new Date('2026-11-22T12:00:00.000Z');
const CAIU = new Date('2026-11-21T08:00:00.000Z');

function atual(
  situacao: ConexaoAtualWhatsapp['situacao'],
  extras: Partial<ConexaoAtualWhatsapp> = {},
): ConexaoAtualWhatsapp {
  return {
    situacao,
    numero: '5511900000000',
    conectadoEm: situacao === 'conectado' ? ANTES : null,
    caiuEm: null,
    ...extras,
  };
}

const aberta = (numero: string | null = '5511987654321') =>
  ({ estado: 'aberta', numero }) as const;
const outro = (estado: 'conectando' | 'fechada' | 'inexistente') =>
  ({ estado, numero: null }) as const;

describe('decidirConexaoWhatsapp (seção 11.23, RF30)', () => {
  describe('conectado', () => {
    it('aberta com o mesmo número: nada', () => {
      expect(
        decidirConexaoWhatsapp(
          atual('conectado'),
          aberta('5511900000000'),
          AGORA,
        ),
      ).toEqual({ nova: null, limparInstancia: false });
    });

    it('aberta com outro número: só atualiza o número', () => {
      expect(
        decidirConexaoWhatsapp(atual('conectado'), aberta(), AGORA),
      ).toEqual({
        nova: {
          situacao: 'conectado',
          numero: '5511987654321',
          conectadoEm: ANTES,
          caiuEm: null,
        },
        limparInstancia: false,
      });
    });

    it('aberta sem número informado: nada', () => {
      expect(
        decidirConexaoWhatsapp(atual('conectado'), aberta(null), AGORA),
      ).toEqual({ nova: null, limparInstancia: false });
    });

    it('conectando: nada', () => {
      expect(
        decidirConexaoWhatsapp(atual('conectado'), outro('conectando'), AGORA),
      ).toEqual({ nova: null, limparInstancia: false });
    });

    it('fechada: desconectado, caiuEm agora, conectadoEm nulo, número mantido', () => {
      expect(
        decidirConexaoWhatsapp(atual('conectado'), outro('fechada'), AGORA),
      ).toEqual({
        nova: {
          situacao: 'desconectado',
          numero: '5511900000000',
          conectadoEm: null,
          caiuEm: AGORA,
        },
        limparInstancia: false,
      });
    });

    it('inexistente: como fechada, e limpa a instância', () => {
      const decisao = decidirConexaoWhatsapp(
        atual('conectado'),
        outro('inexistente'),
        AGORA,
      );

      expect(decisao.nova).toMatchObject({
        situacao: 'desconectado',
        caiuEm: AGORA,
        conectadoEm: null,
      });
      expect(decisao.limparInstancia).toBe(true);
    });
  });

  describe.each(['conectando', 'desconectado'] as const)('%s', (situacao) => {
    it('aberta: conectado, número, conectadoEm agora e caiuEm nulo', () => {
      expect(
        decidirConexaoWhatsapp(
          atual(situacao, { caiuEm: CAIU }),
          aberta(),
          AGORA,
        ),
      ).toEqual({
        nova: {
          situacao: 'conectado',
          numero: '5511987654321',
          conectadoEm: AGORA,
          caiuEm: null,
        },
        limparInstancia: false,
      });
    });

    it('aberta sem número informado: mantém o último número', () => {
      expect(
        decidirConexaoWhatsapp(atual(situacao), aberta(null), AGORA).nova,
      ).toMatchObject({ situacao: 'conectado', numero: '5511900000000' });
    });

    it('conectando: nada', () => {
      expect(
        decidirConexaoWhatsapp(atual(situacao), outro('conectando'), AGORA),
      ).toEqual({ nova: null, limparInstancia: false });
    });
  });

  describe('conectando', () => {
    it('fechada: desconectado (QR vencido), caiuEm não muda', () => {
      expect(
        decidirConexaoWhatsapp(
          atual('conectando', { caiuEm: CAIU }),
          outro('fechada'),
          AGORA,
        ),
      ).toEqual({
        nova: {
          situacao: 'desconectado',
          numero: '5511900000000',
          conectadoEm: null,
          caiuEm: CAIU,
        },
        limparInstancia: false,
      });
    });

    it('inexistente: como fechada, e limpa a instância', () => {
      const decisao = decidirConexaoWhatsapp(
        atual('conectando'),
        outro('inexistente'),
        AGORA,
      );

      expect(decisao.nova).toMatchObject({
        situacao: 'desconectado',
        caiuEm: null,
      });
      expect(decisao.limparInstancia).toBe(true);
    });
  });

  describe('desconectado', () => {
    it('fechada: nada', () => {
      expect(
        decidirConexaoWhatsapp(atual('desconectado'), outro('fechada'), AGORA),
      ).toEqual({ nova: null, limparInstancia: false });
    });

    it('inexistente: só limpa a instância', () => {
      expect(
        decidirConexaoWhatsapp(
          atual('desconectado'),
          outro('inexistente'),
          AGORA,
        ),
      ).toEqual({ nova: null, limparInstancia: true });
    });
  });
});
