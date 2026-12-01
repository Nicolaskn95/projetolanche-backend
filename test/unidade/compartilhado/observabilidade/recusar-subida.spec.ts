import { recusarSubida } from '../../../../src/compartilhado/observabilidade/recusar-subida';

describe('recusarSubida', () => {
  it('escreve uma única linha JSON com a variável errada e sai com 1', () => {
    const linhas: string[] = [];
    const saidas: number[] = [];
    recusarSubida(
      new Error('Configuração inválida: COOKIE_SEGURO deve ser verdadeiro.'),
      (linha) => linhas.push(linha),
      (codigo) => saidas.push(codigo),
      new Date('2026-12-01T10:00:00.000Z'),
    );
    expect(saidas).toEqual([1]);
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).not.toContain('\n');
    expect(linhas[0]).not.toContain('\u001b');
    const objeto = JSON.parse(linhas[0]) as Record<string, unknown>;
    expect(objeto).toMatchObject({
      instante: '2026-12-01T10:00:00.000Z',
      nivel: 'erro',
      contexto: 'Subida',
      mensagem: 'A API não subiu: configuração inválida.',
      erro: { nome: 'Error' },
    });
    expect(JSON.stringify(objeto['erro'])).toContain('COOKIE_SEGURO');
  });
});
