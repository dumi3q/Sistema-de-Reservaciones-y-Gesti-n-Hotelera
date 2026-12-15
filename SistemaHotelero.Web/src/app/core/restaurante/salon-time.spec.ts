import { tableInterval } from '../../../../../ContratosFrontend/salon.models';
describe('Horarios del restaurante', () => {
  it('convierte Costa Rica a UTC aunque el teléfono esté en otra zona', () => {
    expect(tableInterval('2027-01-02', '18:30', 90)).toEqual({
      start: '2027-01-03T00:30:00.000Z',
      end: '2027-01-03T02:00:00.000Z',
    });
  });
  it('rechaza fechas inexistentes, duraciones inválidas y horas fuera de rango', () => {
    expect(tableInterval('2027-02-30', '18:00', 90)).toBeNull();
    expect(tableInterval('2027-01-01', '25:00', 90)).toBeNull();
    expect(tableInterval('2027-01-01', '18:00', NaN)).toBeNull();
  });
});
