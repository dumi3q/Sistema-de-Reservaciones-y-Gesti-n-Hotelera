import { describe, expect, it } from 'vitest';
import { apiTransportHeaders } from '../../../../../ContratosFrontend/api-transport';

/** Aísla la cabecera de ngrok para que no se envíe a servicios externos o dominios parecidos. */
describe('Transporte ngrok', () => {
  it('habilita las consultas de navegador al dominio fijo', () => {
    expect(apiTransportHeaders('https://hydrant-atonable-broiling.ngrok-free.dev/api')).toEqual({
      'ngrok-skip-browser-warning': '1',
    });
  });
  it.each([
    '/api',
    'https://api.example.com/api',
    'http://hotel.ngrok-free.dev/api',
    'https://hotel.ngrok-free.dev.attacker.example/api',
    'https://fakengrok-free.dev/api',
  ])('no agrega cabeceras para %s', (base) => {
    expect(apiTransportHeaders(base)).toEqual({});
  });
});
