import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonButton, IonContent, IonHeader, IonTitle, IonToolbar } from '@ionic/angular';
import { SesionApi } from '../api/sesion-api';

interface Perfil {
  clienteId: number | null;
  cuentaConsumoId: number | null;
}

interface Platillo {
  id: number;
  nombre: string;
  descripcion: string | null;
  precio: number;
  disponible: boolean;
}

interface Pedido {
  id: number;
  estadoPedido: number;
  total: number;
}

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [CurrencyPipe, FormsModule, IonButton, IonContent, IonHeader, IonTitle, IonToolbar],
})
export class HomePage {
  private readonly api = inject(SesionApi);
  readonly sesion = this.api.sesion;
  readonly menu = signal<Platillo[]>([]);
  readonly pedidos = signal<Pedido[]>([]);
  readonly cantidades = signal<Record<number, number>>({});
  readonly cuenta = signal<{ saldo: number } | null>(null);
  readonly perfil = signal<Perfil | null>(null);
  readonly ocupado = signal(false);
  readonly mensaje = signal('');
  readonly estados: Record<number, string> = {
    1: 'Creado',
    2: 'Confirmado',
    3: 'En preparación',
    4: 'Listo',
    5: 'En camino',
    6: 'Entregado',
    7: 'Cancelado',
  };
  readonly detalles = computed(() =>
    this.menu()
      .filter((item) => item.disponible && this.cantidades()[item.id] > 0)
      .map((item) => ({ platilloId: item.id, cantidad: this.cantidades()[item.id] })),
  );
  usuario = '';
  contrasena = '';

  async ngOnInit() {
    if (this.sesion()) await this.actualizar();
  }

  async ingresar() {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    this.mensaje.set('');
    try {
      await this.api.login(this.usuario.trim(), this.contrasena);
      this.contrasena = '';
      await this.cargar();
    } catch (error) {
      this.mostrarError(error);
    } finally {
      this.ocupado.set(false);
    }
  }

  async cerrar() {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    this.mensaje.set('');
    try {
      await this.api.logout();
    } catch (error) {
      this.mostrarError(error);
    } finally {
      this.perfil.set(null);
      this.menu.set([]);
      this.pedidos.set([]);
      this.cantidades.set({});
      this.cuenta.set(null);
      this.ocupado.set(false);
    }
  }

  cambiarCantidad(id: number, valor: string) {
    const cantidad = Number(valor);
    this.cantidades.update((estado) => ({
      ...estado,
      [id]: Number.isInteger(cantidad) && cantidad > 0 && cantidad <= 32767 ? cantidad : 0,
    }));
  }

  async crearPedido() {
    const clienteId = this.perfil()?.clienteId;
    if (!clienteId || !this.detalles().length || this.ocupado()) return;
    this.ocupado.set(true);
    this.mensaje.set('');
    try {
      const cuenta = await this.api.consultar<{ cuentaId: number }>('Cuenta/Consumo/' + clienteId, this.api.post());
      const pedido = await this.api.consultar<Pedido>(
        'PedidoRestaurante/Crear',
        this.api.post({
          clienteId,
          cuentaId: cuenta.cuentaId,
          modalidad: 3,
          detalles: this.detalles(),
        }),
      );
      this.cantidades.set({});
      this.mensaje.set('Pedido ' + pedido.id + ' registrado.');
      await this.cargar();
    } catch (error) {
      this.mostrarError(error);
    } finally {
      this.ocupado.set(false);
    }
  }

  async actualizar() {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    this.mensaje.set('');
    try {
      await this.cargar();
    } catch (error) {
      this.mostrarError(error);
    } finally {
      this.ocupado.set(false);
    }
  }

  private async cargar() {
    const perfil = await this.api.consultar<Perfil>('Auth/perfil');
    this.perfil.set(perfil);
    if (!perfil.clienteId) return;
    const [menu, pedidos, saldo] = await Promise.all([
      this.api.consultar<Platillo[]>('Platillo/Listar'),
      this.api.consultar<Pedido[]>('PedidoRestaurante/Listar'),
      perfil.cuentaConsumoId ? this.api.consultar<{ saldo: number }>('Cuenta/Saldo/' + perfil.cuentaConsumoId) : null,
    ]);
    this.menu.set(menu);
    this.pedidos.set(pedidos);
    this.cuenta.set(saldo);
  }

  private mostrarError(error: unknown) {
    this.mensaje.set(error instanceof Error ? error.message : 'No se pudo completar la operación.');
  }
}
