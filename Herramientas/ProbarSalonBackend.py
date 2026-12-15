"""Ensayo local de reserva, llegada, comanda, caja y liberación de mesa con datos marcados."""
import json
import secrets
import time
import uuid
from datetime import datetime,timedelta,timezone
from urllib.parse import urlencode
import ProbarPedidosBackend as test


def main():
    """Comprueba el salón usando únicamente las cuentas de ensayo y conserva los IDs fuera del repositorio."""
    a=json.loads((test.PRIVATE/'cuentas-prueba.json').read_text(encoding='utf-8-sig'))
    tokens={r:test.ok('POST','Auth/login',{'nombreUsuario':'hotel.local.'+r,'contrasena':a['hotel.local.'+r]})['token'] for r in ['admin','huesped','mesero','camarista']}
    admin,guest,waiter,other=(tokens[r] for r in ['admin','huesped','mesero','camarista'])
    profile=test.ok('GET','Auth/perfil',token=guest)
    dish=next(d for d in test.ok('GET','Platillo/Listar') if d['disponible'] and d['precio']>0)
    line={'platilloId':dish['id'],'cantidad':1,'instrucciones':'Ensayo del salón'}
    quote=test.ok('POST','PedidoRestaurante/Cotizar',{'detalles':[line]},waiter)
    now=datetime.now(timezone.utc);start=now+timedelta(seconds=8);end=start+timedelta(minutes=60)
    params=urlencode({'inicio':start.isoformat(),'fin':end.isoformat(),'personas':1})
    available=test.ok('GET','Mesa/Disponibles?'+params)
    board=test.ok('GET','Mesa/Mapa',token=waiter)
    free={m['id'] for m in board['mesas'] if m['estado']=='Libre'}
    table=next(t for t in available if t['id'] in free)
    marker='PRUEBA-SALON-'+secrets.token_hex(5)
    request={'mesaId':table['id'],'clienteId':profile['clienteId'],'fechaInicioUtc':start.isoformat(),'fechaFinUtc':end.isoformat(),'cantidadPersonas':1,'observaciones':marker}
    booking=test.ok('POST','ReservacionMesa/Crear',request,guest);rid=booking['reservacionMesaId']
    artifact={'marker':marker,'reservaMesaId':rid,'mesaId':table['id']}
    def save(): (test.PRIVATE/'prueba-salon-actual.json').write_text(json.dumps(artifact,indent=2),encoding='utf-8')
    save()
    assert test.transport.call('POST','ReservacionMesa/Crear',request,guest)[0]==409
    assert test.transport.call('GET','Mesa/Mapa',token=guest)[0]==403
    assert test.transport.call('GET','Mesa/Mapa',token=other)[0]==403
    assert not any(t['id']==table['id'] for t in test.ok('GET','Mesa/Disponibles?'+params))
    other_bookings=test.ok('GET','ReservacionMesa/Listar?propios=true',token=other)
    assert not any(b['reservacionMesaId']==rid for b in other_bookings)
    assert any(b['reservacionMesaId']==rid for b in test.ok('GET','ReservacionMesa/Listar',token=waiter))
    assert test.transport.call('POST',f'PedidoRestaurante/CrearMesa/{rid}',{'detalles':[line],'totalEsperado':quote['total']},waiter)[0]==409
    time.sleep(max(0,(start-datetime.now(timezone.utc)).total_seconds())+.1)
    assert next(m for m in test.ok('GET','Mesa/Mapa',token=waiter)['mesas'] if m['id']==table['id'])['estado']=='Reservada'
    assert test.transport.call('PATCH',f'ReservacionMesa/Servicio/{rid}',{'estado':2,'estadoEsperado':1},guest)[0]==403
    test.ok('PATCH',f'ReservacionMesa/Servicio/{rid}',{'estado':2,'estadoEsperado':1},waiter)
    assert test.transport.call('PATCH',f'ReservacionMesa/Servicio/{rid}',{'estado':2,'estadoEsperado':1},waiter)[0]==409
    assert next(m for m in test.ok('GET','Mesa/Mapa',token=waiter)['mesas'] if m['id']==table['id'])['estado']=='Por tomar orden'
    order=test.ok('POST',f'PedidoRestaurante/CrearMesa/{rid}',{'detalles':[line],'totalEsperado':quote['total'],'instrucciones':marker},waiter)
    oid,account=order['id'],order['cuentaId'];artifact.update({'pedidoId':oid,'cuentaId':account});save()
    assert test.transport.call('POST',f'PedidoRestaurante/CrearMesa/{rid}',{'detalles':[line]},guest)[0]==403
    assert test.transport.call('PATCH',f'ReservacionMesa/Servicio/{rid}',{'estado':4,'estadoEsperado':2},waiter)[0]==409
    own=test.ok('GET',f'PedidoRestaurante/Listar?modalidad=2&reservacionMesaId={rid}',token=waiter)
    assert [o['id'] for o in own]==[oid]
    for old,new in [(1,2),(2,3),(3,4),(4,6)]:
        test.ok('PATCH',f'PedidoRestaurante/CambiarEstado/{oid}?estado={new}&estadoEsperado={old}',token=waiter)
        if new==3: assert next(m for m in test.ok('GET','Mesa/Mapa',token=waiter)['mesas'] if m['id']==table['id'])['estado']=='En preparación'
        if new==4: assert next(m for m in test.ok('GET','Mesa/Mapa',token=waiter)['mesas'] if m['id']==table['id'])['estado']=='Listo para servir'
    live=next(m for m in test.ok('GET','Mesa/Mapa',token=waiter)['mesas'] if m['id']==table['id'])
    assert live['estado']=='Por cobrar' and account in live['cuentaIds'] and live['saldo']>=quote['total']
    assert test.transport.call('PATCH',f'ReservacionMesa/Servicio/{rid}',{'estado':4,'estadoEsperado':2},waiter)[0]==409
    balance=test.ok('GET',f'Cuenta/Saldo/{account}',token=admin)
    assert balance['saldo']==quote['total'], 'El ensayo no debe pagar consumos ajenos.'
    payment=test.ok('POST',f'Cuenta/{account}/Pagos',{'monto':balance['saldo'],'metodoPago':1,'referencia':marker,'claveIdempotencia':str(uuid.uuid4())},admin)
    artifact['pagoId']=payment['pagoId'];save()
    assert next(m for m in test.ok('GET','Mesa/Mapa',token=waiter)['mesas'] if m['id']==table['id'])['estado']=='Atendida'
    test.ok('PATCH',f'ReservacionMesa/Servicio/{rid}',{'estado':4,'estadoEsperado':2},waiter)
    assert next(m for m in test.ok('GET','Mesa/Mapa',token=waiter)['mesas'] if m['id']==table['id'])['estado']=='Libre'
    assert test.transport.call('POST',f'PedidoRestaurante/CrearMesa/{rid}',{'detalles':[line]},waiter)[0]==409
    invoice=test.invoice_and_restore(guest,admin,profile,account,marker);artifact['facturaId']=invoice['facturaId']
    assert test.ok('GET',f'Cuenta/Saldo/{account}',token=admin)['saldo']==0
    artifact['finalizada']=True;save()
    print('Disponibilidad anónima, aislamiento, solapamiento, llegada, comanda del mesero y estados reales: OK.')
    print('Cierre bloqueado por cocina/deuda, pago, factura de consumo y mesa liberada: OK. Visita de ensayo:',rid)

if __name__=='__main__':main()
