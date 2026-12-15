"""Prueba local de recepción. Crea únicamente una ficha y una reserva marcadas como prueba."""
import json
import os
import secrets
import ssl
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse

BASE = os.environ.get("HOTEL_TEST_API", "https://localhost:7248/api/")
assert urlparse(BASE).hostname in ("localhost", "127.0.0.1"), "Solo desarrollo local."
PRIVATE = Path.home() / "Documents" / "Codex" / "HotelHub-local"
CONTEXT = ssl._create_unverified_context()  # Solo certificado de desarrollo de localhost.


def call(method, path, data=None, token=None):
    """Envía un contrato sin imprimir tokens, contraseñas ni códigos de acceso."""
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    request = urllib.request.Request(
        BASE + path,
        data=None if data is None else json.dumps(data).encode(),
        headers=headers,
        method=method,
    )
    try:
        with urllib.request.urlopen(request, context=CONTEXT, timeout=30) as response:
            raw = response.read()
            return response.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as error:
        raw = error.read()
        try:
            body = json.loads(raw) if raw else {}
        except (json.JSONDecodeError, UnicodeDecodeError):
            body = {"error": "El servidor devolvió un error sin contrato JSON.",
                    "contentType": error.headers.get("Content-Type", "")}
        return error.code, body


def success(method, path, data=None, token=None):
    """Desenvuelve respuestas conocidas y comunica errores sin volcar cuerpos privados."""
    code, body = call(method, path, data, token)
    if code >= 400 or body.get("success") is False:
        raise AssertionError(path + ": " + str(code) + " " + str(body.get("error") or body.get("mensaje") or "Error de contrato"))
    return body.get("data", body)


def main():
    """Comprueba ingreso, liquidación y salida del caso creado por esta ejecución."""
    accounts = json.loads((PRIVATE / "cuentas-prueba.json").read_text(encoding="utf-8-sig"))
    admin = success("POST", "Auth/login", {"nombreUsuario": "hotel.local.admin", "contrasena": accounts["hotel.local.admin"]})["token"]
    guest = success("POST", "Auth/login", {"nombreUsuario": "hotel.local.huesped", "contrasena": accounts["hotel.local.huesped"]})["token"]
    types = success("GET", "Cliente/TiposDocumento", token=admin)
    assert types, "Falta el catálogo de documentos."
    marker = "PRUEBA-RECEPCION-" + secrets.token_hex(5)
    customer = success("POST", "Cliente/Crear", {
        "nombres": "Prueba Recepción", "apellidos": marker,
        "tipoDocumentoId": types[0]["id"], "numeroDocumento": "RX-" + secrets.token_hex(7),
        "emailContacto": marker.lower() + "@example.invalid", "telefono": "+506 0000-0000",
        "porcentajeDescuento": 0, "activo": True,
    }, admin)
    artifact = {"marker": marker, "clienteId": customer["id"], "payments": []}
    artifact_file = PRIVATE / "prueba-recepcion-actual.json"

    def save():
        """Guarda únicamente identificadores de prueba, nunca accesos o credenciales."""
        artifact_file.write_text(json.dumps(artifact, indent=2), encoding="utf-8")

    save()
    customer["telefono"] = "+506 0000-0001"
    customer = success("PUT", "Cliente/Modificar/" + str(customer["id"]), customer, admin)
    assert customer["telefono"] == "+506 0000-0001"
    today = (datetime.now(timezone.utc) - timedelta(hours=6)).date()
    end = today + timedelta(days=2)
    available = success("GET", f"Disponibilidad/Buscar?fechaInicio={today}&fechaFin={end}&adultos=1")
    ready = success("GET", "Habitacion/Listar?estado=1", token=admin)
    ready_ids = {room["id"] for room in ready}
    room = next((room for room in available if room["habitacionId"] in ready_ids), None)
    assert room, "Se necesita una habitación disponible y lista para este ensayo."
    artifact["habitacionId"] = room["habitacionId"]
    request = {
        "clienteId": customer["id"], "fechaInicio": str(today), "fechaFin": str(end), "observaciones": marker,
        "habitaciones": [{"habitacionId": room["habitacionId"], "adultos": 1, "ninos": 0,
            "huespedes": [{"nombres": customer["nombres"], "apellidos": customer["apellidos"],
                "tipoDocumentoId": customer["tipoDocumentoId"], "numeroDocumento": customer["numeroDocumento"],
                "fechaNacimiento": None, "esTitular": True}]}],
    }
    booking = success("POST", "Reservacion/Crear", request, admin)
    artifact.update({"reservaId": booking["id"], "cuentaId": booking["cuentaId"], "codigo": booking["codigo"]})
    save()
    rid, aid = booking["id"], booking["cuentaId"]
    assert call("GET", f"Reservacion/Obtener/{rid}", token=guest)[0] == 403
    assert call("POST", f"Reservacion/CotizarModificacion/{rid}", request, guest)[0] == 403
    history_before = success("GET", f"Reservacion/Historial/{rid}", token=admin)
    quote = success("POST", f"Reservacion/CotizarModificacion/{rid}", request, admin)
    assert quote["total"] == booking["total"]
    assert len(success("GET", f"Reservacion/Historial/{rid}", token=admin)) == len(history_before)
    booking = success("PUT", f"Reservacion/Modificar/{rid}", request, admin)
    assert booking["habitaciones"][0]["huespedes"][0]["numeroDocumento"] == customer["numeroDocumento"]
    assert call("PATCH", f"Cliente/CambiarActivo/{customer['id']}", {"activo": False}, admin)[0] == 409
    assert call("POST", f"Estadia/CheckIn/{rid}", token=admin)[0] == 409
    print("Cliente, edición sin autocruce, conservación de huésped y restricciones previas: OK.")

    def pay(amount):
        """Registra solo dinero ficticio de esta cuenta de ensayo y conserva el id para revisión."""
        result = success("POST", f"Cuenta/{aid}/Pagos", {
            "monto": amount, "metodoPago": 1, "referencia": marker,
            "claveIdempotencia": str(uuid.uuid4()), "ultimosCuatro": None,
        }, admin)
        artifact["payments"].append({"pagoId": result["pagoId"], "monto": result["monto"]})
        save()

    pay(booking["anticipoRequerido"])
    booking = success("GET", f"Reservacion/Obtener/{rid}", token=admin)
    assert booking["estado"] == 2
    assert call("POST", f"Estadia/CheckIn/{rid}", token=guest)[0] == 403
    entered = success("POST", f"Estadia/CheckIn/{rid}", token=admin)
    assert entered["accesos"] and all(len(a["codigoAcceso"]) == 6 and a["codigoAcceso"].isdigit() for a in entered["accesos"])
    artifact["estadiasIds"] = [a["estadiaId"] for a in entered["accesos"]]
    del entered
    save()
    assert call("POST", f"Estadia/CheckIn/{rid}", token=admin)[0] == 409
    balance = success("GET", f"Cuenta/Saldo/{aid}", token=admin)
    assert balance["saldo"] > 0
    listing = success("GET", f"Reservacion/Listar?clienteId={customer['id']}", token=admin)
    listed = next(b for b in listing if b["id"] == rid)
    assert listed["saldo"] == balance["saldo"] and listed["montoPagado"] == balance["pagosNetos"]
    assert call("POST", f"Estadia/CheckOut/{rid}", token=admin)[0] == 409
    pay(balance["saldo"])
    out = success("POST", f"Estadia/CheckOut/{rid}", token=admin)
    assert out["habitacionesEnLimpieza"]
    assert success("GET", f"Reservacion/Obtener/{rid}", token=admin)["estado"] == 4
    assert not any(s["reservacionId"] == rid for s in success("GET", "Estadia/Activas", token=admin))
    print("Anticipo, ingreso único, saldo real, rechazo de salida con deuda y check-out saldado: OK.")

    invoice = success("POST", f"Factura/Cuenta/{aid}/Emitir", token=admin)
    artifact["facturaId"] = invoice["facturaId"]
    artifact["facturaNumero"] = invoice["numero"]
    save()
    assert invoice["total"] == booking["total"]
    assert success("GET", f"Factura/{invoice['facturaId']}", token=admin)["cuentaId"] == aid
    assert call("GET", f"Factura/{invoice['facturaId']}", token=guest)[0] == 404
    assert success("POST", f"Factura/Cuenta/{aid}/Emitir", token=admin)["facturaId"] == invoice["facturaId"]
    assert success("GET", f"Cuenta/Saldo/{aid}", token=admin)["saldo"] == 0
    assert success("PATCH", f"Cliente/CambiarActivo/{customer['id']}", {"activo": False}, admin)["activo"] is False
    assert success("PATCH", f"Cliente/CambiarActivo/{customer['id']}", {"activo": True}, admin)["activo"] is True
    success("PATCH", f"Cliente/CambiarActivo/{customer['id']}", {"activo": False}, admin)
    # Restaurar únicamente la habitación de este caso, que ya no tiene estadía activa.
    assert call("GET", f"Estadia/ActivaPorHabitacion/{room['habitacionId']}", token=admin)[0] == 404
    success("PATCH", f"Habitacion/CambiarEstado/{room['habitacionId']}", {"estadoNuevo": 1, "motivo": "Restauración de la habitación usada en " + marker}, admin)
    artifact["finalizada"] = True
    save()
    print("Factura interna, autorización, emisión sin duplicar, cuenta saldada y ficha de prueba cerrada: OK.")
    print("Caso de prueba:", rid, "· Factura:", artifact["facturaNumero"])
    print("Los códigos de acceso no se imprimieron ni se guardaron. Los movimientos quedan identificados como prueba.")


if __name__ == "__main__":
    main()
