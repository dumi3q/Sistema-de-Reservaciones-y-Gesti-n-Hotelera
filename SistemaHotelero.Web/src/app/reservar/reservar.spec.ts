import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { HospedajeApiService } from '../core/hospedaje/hospedaje-api.service';
import { Reservar } from './reservar';

const catalog = {
  edificios: [{ id: 1, codigo: 'A', nombre: 'Edificio A', cantidadPisos: 2, descripcion: null }],
  habitaciones: [1, 2].map((id) => ({
    id,
    edificioId: 1,
    edificioCodigo: 'A',
    numero: String(100 + id),
    piso: id,
    tipo: 'Doble',
    descripcion: '',
    adultos: 2,
    ninos: 1,
    capacidad: 3,
    precioBase: 60,
    amenidades: [],
    fotos: [],
  })),
};
describe('Disponibilidad desde la API', () => {
  const api = { catalog: vi.fn(), search: vi.fn() };
  beforeEach(() => {
    api.catalog.mockResolvedValue(catalog);
    api.search.mockResolvedValue([{ habitacionId: 1, precioPromedioNoche: 75 }]);
    TestBed.configureTestingModule({
      imports: [Reservar],
      providers: [provideRouter([]), { provide: HospedajeApiService, useValue: api }],
    });
  });

  it('usa pisos del catálogo y cuenta solo habitaciones disponibles según el servidor', async () => {
    const page = TestBed.createComponent(Reservar).componentInstance;
    await page.ngOnInit();
    expect(page.floors()).toEqual([1, 2]);
    expect(page.totalAvailable()).toBe(1);
    expect(page.floorAvailable(1)).toBe(1);
    expect(page.floorAvailable(2)).toBe(0);
    expect(page.rooms()[0].price).toBe(75);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    page.selectForReservation(page.rooms()[1]);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('actualiza los pisos después de que la plantilla leyó el catálogo vacío', async () => {
    const fixture = TestBed.createComponent(Reservar);
    const page = fixture.componentInstance;
    // La vista se pinta antes de que llegue el catálogo del servidor.
    expect(page.currentBuilding().floors).toBe(0);
    expect(page.floors()).toEqual([]);
    fixture.detectChanges();
    await vi.waitFor(() => expect(page.loading()).toBe(false));
    fixture.detectChanges();
    expect(page.floors()).toEqual([1, 2]);
    const buttons = fixture.nativeElement.querySelectorAll(
      '.floor-button',
    ) as NodeListOf<HTMLButtonElement>;
    expect(buttons.length).toBe(2);
    buttons[1].click();
    fixture.detectChanges();
    expect(page.floor()).toBe(2);
    expect(page.floorRooms().map((room) => room.id)).toEqual(['2']);
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
  });

  it('no consulta fechas inválidas y retira disponibilidad si falla una búsqueda nueva', async () => {
    const page = TestBed.createComponent(Reservar).componentInstance;
    await page.ngOnInit();
    const applied = page.dates();
    page.filterForm.patchValue({ start: '2026-12-15', end: '2026-12-10' });
    await page.search();
    expect(page.dates()).toEqual(applied);
    expect(page.error()).not.toBe('');
    page.filterForm.setValue(applied);
    api.search.mockRejectedValueOnce({ status: 0 });
    await page.search();
    expect(page.totalAvailable()).toBe(0);
    expect(page.error()).toContain('conectar');
  });
});
