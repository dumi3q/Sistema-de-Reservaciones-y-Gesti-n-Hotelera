import { afterEach, describe, expect, it } from 'vitest';
import { deploymentApiUrl } from '../../../../../ContratosFrontend/deployment-config';

const runtime = globalThis as typeof globalThis & { HOTELHUB_CONFIG?: { apiBaseUrl?: unknown } };
/** Verifica que la configuración pública no acepte protocolos inseguros o credenciales. */
describe('URL de publicación', () => {
  afterEach(() => {
    delete runtime.HOTELHUB_CONFIG;
  });
  it('conserva el proxy cuando no se configuró una publicación', () => {
    expect(deploymentApiUrl('/api')).toBe('/api');
  });
  it('usa la misma API HTTPS para web y Android', () => {
    runtime.HOTELHUB_CONFIG = { apiBaseUrl: 'https://api.example.com/api/' };
    expect(deploymentApiUrl('/api')).toBe('https://api.example.com/api');
  });
  it.each([
    'http://api.example.com/api',
    'https://user:password@api.example.com/api',
    'https://api.example.com/api?token=secreto',
    'https://api.example.com/api#token',
    '/api',
    'https://api.example.com/otro',
    42,
  ])('rechaza una dirección inválida: %s', (apiBaseUrl) => {
    runtime.HOTELHUB_CONFIG = { apiBaseUrl };
    expect(() => deploymentApiUrl('/api')).toThrow();
  });
});
