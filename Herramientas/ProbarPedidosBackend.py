"""Ensayo local real: crea una reserva propia y pedidos marcados, liquida y restaura la habitación."""
import json
import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse
import ProbarRecepcionBackend as transport

BASE = os.environ.get("HOTEL_TEST_API", "https://localhost:7248/api/")
assert urlparse(BASE).hostname in ("localhost", "127.0.0.1"), "Solo desarrollo local."
transport.BASE = BASE
PRIVATE = Path.home() / "Documents/Codex/HotelHub-local"


def ok(method, path, body=None, token=None):
    """Verifica contratos sin mostrar credenciales, códigos ni cuerpos privados."""
    status, result = transport.call(method, path, body, token)
    if status >= 400 or isinstance(result, dict) and result.get("success") is False:
        message = result.get("error") or result.get("mensaje") if isinstance(result, dict) else ""
        raise AssertionError(f"{path}: {status} {message}")
    return result.get("data", result) if isinstance(result, dict) else result


def invoice_and_restore(guest, admin, profile, account, marker):
    """Completa temporalmente la ficha de la cuenta de ensayo y restaura todos sus campos editables."""
    fields = ["nombres", "apellidos", "emailContacto", "telefono", "nacionalidad", "fechaNacimiento", "tipoDocumentoId", "numeroDocumento", "preferencias"]
    original = {key: profile.get(key) for key in fields}
    updated = dict(original)
    if not updated["tipoDocumentoId"] or not updated["numeroDocumento"]:
        updated["tipoDocumentoId"] = ok("GET", "Cliente/TiposDocumento", token=admin)[0]["id"]
        updated["numeroDocumento"] = marker[:30]
    if not updated["emailContacto"]: updated["emailContacto"] = "pedidos-ensayo@example.invalid"
    if updated != original: ok("PUT", "Auth/perfil", updated, guest)
    try: return ok("POST", f"Factura/Cuenta/{account}/Emitir", token=admin)
    finally:
        if updated != original: ok("PUT", "Auth/perfil", original, guest)


def main():
    """Comprueba propiedad, precios, edición, cancelación, entrega y cargo único en una cuenta de ensayo."""
    accounts = json.loads((PRIVATE / "cuentas-prueba.json").read_text(encoding="utf-8-sig"))
    tokens = {role: ok("POST", "Auth/login", {"nombreUsuario": "hotel.local." + role, "contrasena": accounts["hotel.local." + role]})["token"] for role in ["admin", "huesped", "mesero", "camarista"]}
    admin, guest, waiter, other = (tokens[r] for r in ["admin", "huesped", "mesero", "camarista"])
    profile = ok("GET", "Auth/perfil", token=guest)
    assert profile["clienteId"], "La cuenta local de huésped necesita ficha."
    menu = ok("GET", "Platillo/Listar")
    dish = next(d for d in menu if d["disponible"] and d["precio"] > 0)
    line = {"platilloId": dish["id"], "cantidad": 1, "instrucciones": "Sin sal: prueba de integración"}
    quote = ok("POST", "PedidoRestaurante/Cotizar", {"detalles": [line]}, guest)
    assert quote["total"] >= quote["subtotal"] > 0
    assert transport.call("POST", "PedidoRestaurante/Cotizar", {"detalles": []}, guest)[0] == 400
    assert transport.call("POST", "PedidoRestaurante/Cotizar", {"detalles": [line, line]}, guest)[0] == 400
    assert transport.call("GET", "PedidoRestaurante/MisEstadias")[0] == 401
    marker = "PRUEBA-PEDIDOS-" + secrets.token_hex(5)
    today = (datetime.now(timezone.utc) - timedelta(hours=6)).date()
    available = ok("GET", f"Disponibilidad/Buscar?fechaInicio={today}&fechaFin={today+timedelta(days=1)}&adultos=1")
    ready = {r["id"] for r in ok("GET", "Habitacion/Listar?estado=1", token=admin)}
    room = next(r for r in available if r["habitacionId"] in ready)
    booking = ok("POST", "Reservacion/Crear", {"clienteId": profile["clienteId"], "fechaInicio": str(today), "fechaFin": str(today+timedelta(days=1)), "observaciones": marker, "habitaciones": [{"habitacionId": room["habitacionId"], "adultos": 1, "ninos": 0}]}, guest)
    rid, account = booking["id"], booking["cuentaId"]
    artifact = {"marker": marker, "reservaId": rid, "cuentaId": account, "habitacionId": room["habitacionId"], "pedidos": [], "pagos": []}
    def save():
        (PRIVATE / "prueba-pedidos-actual.json").write_text(json.dumps(artifact, indent=2), encoding="utf-8")
    def pay(amount):
        result = ok("POST", f"Cuenta/{account}/Pagos", {"monto": amount, "metodoPago": 1, "referencia": marker, "claveIdempotencia": str(uuid.uuid4())}, admin)
        artifact["pagos"].append(result["pagoId"]); save()
    save()
    pay(booking["anticipoRequerido"])
    entered = ok("POST", f"Estadia/CheckIn/{rid}", token=admin)
    stay_id = entered["accesos"][0]["estadiaId"]
    del entered  # Los códigos no se imprimen ni se guardan.
    stays = ok("GET", "PedidoRestaurante/MisEstadias", token=guest)
    stay = next(s for s in stays if s["estadiaId"] == stay_id)
    assert stay["cuentaId"] == account and stay["clienteId"] == profile["clienteId"]
    assert all(s["estadiaId"] != stay_id for s in ok("GET", "PedidoRestaurante/MisEstadias", token=other))
    request = {"clienteId": stay["clienteId"], "cuentaId": account, "estadiaId": stay_id, "modalidad": 1, "ubicacionEntrega": "Habitación " + stay["habitacion"], "instrucciones": marker, "detalles": [line], "totalEsperado": quote["total"]}
    assert transport.call("POST", "PedidoRestaurante/Crear", {**request, "totalEsperado": quote["total"]+1}, guest)[0] == 409
    assert transport.call("POST", "PedidoRestaurante/Crear", request, other)[0] == 404
    before = ok("GET", f"Cuenta/{account}/Cargos", token=guest)["cargos"]
    cancelled = ok("POST", "PedidoRestaurante/Crear", request, guest)
    artifact["pedidos"].append(cancelled["id"]); save()
    ok("PATCH", f"PedidoRestaurante/Cancelar/{cancelled['id']}", {"motivo": marker}, guest)
    assert len(ok("GET", f"Cuenta/{account}/Cargos", token=guest)["cargos"]) == len(before)
    order = ok("POST", "PedidoRestaurante/Crear", request, guest)
    oid = order["id"]; artifact["pedidos"].append(oid); save()
    assert transport.call("GET", f"PedidoRestaurante/Consultar/{oid}", token=other)[0] == 404
    edited_line = {**line, "cantidad": 2}
    quote = ok("POST", f"PedidoRestaurante/Cotizar?pedidoId={oid}", {"detalles": [edited_line]}, guest)
    ok("PUT", f"PedidoRestaurante/Editar/{oid}", {"detalles": [edited_line], "instrucciones": marker, "totalEsperado": quote["total"]}, guest)
    detail = ok("GET", f"PedidoRestaurante/Consultar/{oid}", token=guest)
    assert detail["detalles"][0]["cantidad"] == 2 and detail["total"] == quote["total"]
    assert detail["detalles"][0]["instrucciones"] == line["instrucciones"]
    assert transport.call("PATCH", f"PedidoRestaurante/CambiarEstado/{oid}?estado=2&estadoEsperado=1", token=guest)[0] == 403
    assert transport.call("PATCH", f"PedidoRestaurante/CambiarEstado/{oid}?estado=2&estadoEsperado=2", token=waiter)[0] == 409
    for previous, target in [(1,2),(2,3),(3,4),(4,5),(5,6)]:
        ok("PATCH", f"PedidoRestaurante/CambiarEstado/{oid}?estado={target}&estadoEsperado={previous}", token=waiter)
        if target == 3:
            assert transport.call("PATCH", f"PedidoRestaurante/Cancelar/{oid}", {"motivo": marker}, guest)[0] == 409
            assert transport.call("PUT", f"PedidoRestaurante/Editar/{oid}", {"detalles": [line]}, guest)[0] == 409
    ok("PATCH", f"PedidoRestaurante/CambiarEstado/{oid}?estado=6&estadoEsperado=6", token=waiter)
    charges = ok("GET", f"Cuenta/{account}/Cargos", token=guest)["cargos"]
    assert len(charges) == len(before)+1
    assert next(c for c in charges if c["concepto"] == f"Pedido de restaurante #{oid}")["total"] == quote["total"]
    history = ok("GET", f"PedidoRestaurante/Consultar/{oid}", token=guest)["historial"]
    assert [h["estadoNuevo"] for h in history] == [2,3,4,5,6]
    own = ok("GET", "PedidoRestaurante/Listar?modalidad=1&propios=true", token=guest)
    assert any(o["id"] == oid for o in own)
    print("Destinos propios, cotización, edición, cancelación, permisos y entrega con cargo único: OK.")
    assert transport.call("POST", f"Estadia/CheckOut/{rid}", token=admin)[0] == 409
    balance = ok("GET", f"Cuenta/Saldo/{account}", token=admin)
    pay(balance["saldo"])
    ok("POST", f"Estadia/CheckOut/{rid}", token=admin)
    assert all(s["estadiaId"] != stay_id for s in ok("GET", "PedidoRestaurante/MisEstadias", token=guest))
    assert transport.call("POST", "PedidoRestaurante/Crear", {**request, "totalEsperado": None}, guest)[0] in (400,404)
    invoice = invoice_and_restore(guest, admin, profile, account, marker)
    artifact["facturaId"] = invoice["facturaId"]
    assert abs(invoice["total"] - booking["total"] - quote["total"]) < .01
    assert ok("GET", f"Cuenta/Saldo/{account}", token=admin)["saldo"] == 0
    assert transport.call("GET", f"Estadia/ActivaPorHabitacion/{room['habitacionId']}", token=admin)[0] == 404
    ok("PATCH", f"Habitacion/CambiarEstado/{room['habitacionId']}", {"estadoNuevo": 1, "motivo": "Restauración de " + marker}, admin)
    artifact["finalizada"] = True; save()
    print("Salida saldada, factura con consumo y habitación restaurada: OK. Reserva de ensayo:", rid)
    print("Se conservaron únicamente movimientos de prueba; no se guardaron códigos ni credenciales.")

if __name__ == "__main__": main()
