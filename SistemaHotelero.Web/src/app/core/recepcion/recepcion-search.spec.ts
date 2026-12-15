import { normalizeReceptionSearch } from './recepcion-search';

describe('Búsqueda visual de recepción', () => {
  it('encuentra nombres escritos con o sin tildes y conserva los datos originales', () => {
    const name = '  JOSÉ PÉREZ  ';
    expect(normalizeReceptionSearch(name)).toBe('jose perez');
    expect(name).toBe('  JOSÉ PÉREZ  ');
  });
});
