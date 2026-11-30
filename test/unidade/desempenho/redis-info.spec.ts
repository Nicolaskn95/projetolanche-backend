import { lerInfoRedis, avaliarConexoes } from '../../desempenho/redis-info';

const clients = '# Clients\r\nconnected_clients:27\r\nblocked_clients:3\r\n';
const memory =
  '# Memory\r\nused_memory:1048576\r\nused_memory_peak:2097152\r\nmaxmemory:31457280\r\n';
const stats =
  '# Stats\r\ntotal_connections_received:412\r\nrejected_connections:2\r\n';

describe('lerInfoRedis', () => {
  it('extrai conexoes, memoria e conexoes recusadas', () => {
    expect(lerInfoRedis(`${clients}${memory}${stats}`)).toEqual({
      conexoes: 27,
      conexoesRecusadas: 2,
      memoriaUsadaBytes: 1048576,
      memoriaPicoBytes: 2097152,
      memoriaMaximaBytes: 31457280,
    });
  });

  it('maxmemory 0 (sem limite) vira null', () => {
    const r = lerInfoRedis(
      'connected_clients:1\r\nused_memory:5\r\nused_memory_peak:6\r\nmaxmemory:0\r\nrejected_connections:0\r\n',
    );
    expect(r.memoriaMaximaBytes).toBeNull();
  });

  it('campo ausente e erro explicito, nao zero', () => {
    expect(() => lerInfoRedis('connected_clients:1\r\n')).toThrow(
      'INFO do Redis sem o campo maxmemory',
    );
  });
});

describe('avaliarConexoes', () => {
  it('avisa quando as conexoes passam do limite do plano gratis menos a folga', () => {
    expect(avaliarConexoes(27, 30)).toBe('27 de 30 conexoes (restam 3)');
    expect(avaliarConexoes(31, 30)).toBe('31 de 30 conexoes: ACIMA DO LIMITE');
  });
});
