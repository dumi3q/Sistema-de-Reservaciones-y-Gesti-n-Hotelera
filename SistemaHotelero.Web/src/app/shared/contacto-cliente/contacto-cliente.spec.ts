import { TestBed } from '@angular/core/testing';
import { ContactoCliente } from './contacto-cliente';

describe('Contacto real del cliente', () => {
  it('forma enlaces de contacto únicamente a partir de los datos recibidos', () => {
    const fixture = TestBed.createComponent(ContactoCliente);
    fixture.componentRef.setInput('phone', '+506 8888-0000');
    fixture.componentRef.setInput('email', 'prueba@example.invalid');
    fixture.componentRef.setInput('reservationCode', 'RES-PRUEBA');
    expect(fixture.componentInstance.phoneLink()).toBe('tel:+50688880000');
    expect(decodeURIComponent(fixture.componentInstance.emailLink())).toContain(
      'prueba@example.invalid?subject=Consulta de reserva RES-PRUEBA',
    );
  });

  it('no inventa teléfono ni correo cuando la ficha está vacía', () => {
    const page = TestBed.createComponent(ContactoCliente).componentInstance;
    expect(page.phoneLink()).toBe('');
    expect(page.emailLink()).toBe('');
  });
});
