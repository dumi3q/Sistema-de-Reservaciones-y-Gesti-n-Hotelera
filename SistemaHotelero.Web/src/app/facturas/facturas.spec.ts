import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PaymentsApiService } from '../core/payments/payments-api.service';
import { Facturas } from './facturas';

describe('Factura consultada en la API', () => {
  it('muestra el documento recibido y distingue su importe y receptor', async () => {
    const api = {
      invoice: vi.fn().mockResolvedValue({
        facturaId: 9,
        cuentaId: 11,
        numero: 'HOT-PRUEBA-9',
        fechaEmisionUtc: '2026-12-12T12:00:00Z',
        estado: 1,
        nombreReceptor: 'Receptor de prueba',
        documentoReceptor: 'PRUEBA-9',
        emailReceptor: 'prueba@example.invalid',
        subtotal: 100,
        descuento: 0,
        impuestos: 13,
        total: 113,
        detalles: [
          {
            cargoCuentaId: 1,
            descripcion: 'Hospedaje de prueba',
            cantidad: 1,
            precioUnitario: 100,
            descuento: 0,
            impuestos: 13,
            total: 113,
          },
        ],
      }),
    };
    const params = convertToParamMap({ id: '9' });
    TestBed.configureTestingModule({
      imports: [Facturas],
      providers: [
        provideRouter([]),
        { provide: PaymentsApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(params),
            snapshot: { paramMap: params, data: { staff: false } },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(Facturas);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.invoice).toHaveBeenCalledWith(9);
    expect(fixture.nativeElement.textContent).toContain('HOT-PRUEBA-9');
    expect(fixture.nativeElement.textContent).toContain('Receptor de prueba');
    expect(fixture.nativeElement.textContent).toContain('113.00');
  });
});
