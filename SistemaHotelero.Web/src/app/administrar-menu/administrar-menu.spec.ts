import { TestBed } from '@angular/core/testing';
import { AdministrarMenu } from './administrar-menu';
import { RestauranteApiService } from '../core/restaurante/restaurante-api.service';

describe('Catálogo real del restaurante', () => {
  const api = { menu: vi.fn(), categories: vi.fn(), saveDish: vi.fn() };
  beforeEach(() => {
    Object.values(api).forEach((m) => m.mockReset());
    api.menu.mockResolvedValue([]);
    api.categories.mockResolvedValue([{ id: 41, nombre: 'Categoría real' }]);
    api.saveDish.mockResolvedValue({ id: 99 });
    TestBed.configureTestingModule({
      providers: [{ provide: RestauranteApiService, useValue: api }],
    });
  });
  async function page() {
    const p = TestBed.runInInjectionContext(() => new AdministrarMenu());
    await p.load();
    p.edit();
    p.form.setValue({
      name: 'Sopa de ensayo',
      description: 'Descripción real',
      category: 41,
      price: 12.35,
      minutes: 15,
      available: false,
    });
    return p;
  }
  it('guarda el ID real y la disponibilidad en una sola operación', async () => {
    const p = await page();
    await p.save();
    expect(api.saveDish).toHaveBeenCalledExactlyOnceWith(
      {
        categoriaId: 41,
        nombre: 'Sopa de ensayo',
        descripcion: 'Descripción real',
        precio: 12.35,
        tiempoPreparacionMinutos: 15,
        disponible: false,
      },
      undefined,
    );
  });
  it('rechaza importes con más de dos decimales antes de escribir', async () => {
    const p = await page();
    p.form.controls.price.setValue(10.333);
    await p.save();
    expect(api.saveDish).not.toHaveBeenCalled();
    expect(p.error()).toContain('decimales');
  });
  it('conserva el éxito si falla el refresco y no deja repetir un alta accidentalmente', async () => {
    const p = await page();
    api.menu.mockRejectedValue({ status: 0 });
    await p.save();
    expect(p.notice()).toContain('guardado');
    expect(p.creating()).toBe(false);
    await p.save();
    expect(api.saveDish).toHaveBeenCalledTimes(1);
  });
  it('bloquea reintentos automáticos al perder la respuesta', async () => {
    const p = await page();
    api.saveDish.mockRejectedValue({ status: 0 });
    await p.save();
    await p.save();
    expect(api.saveDish).toHaveBeenCalledTimes(1);
    expect(p.uncertain()).toBe(true);
    expect(p.form.disabled).toBe(true);
  });
});
