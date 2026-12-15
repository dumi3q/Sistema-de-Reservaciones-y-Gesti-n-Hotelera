using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.AccesoDatos.Implementaciones;

/// <summary>Aplica una simulación identificada dentro de SQL; protege propiedad, saldo, expiración y duplicados.</summary>
public sealed class PagoSimuladoRepositorio(HotelContext db, IConfirmacionAnticipoRepositorio confirmacion) : IPagoSimuladoRepositorio
{
    /// <summary>El pago y la confirmación se guardan juntos; una respuesta perdida puede reintentarse con la misma clave.</summary>
    public async Task<Respuesta<ResultadoPagoSimulado>> RegistrarAsync(int usuarioId, SolicitudPagoSimulado solicitud,
        string ultimosCuatro, CancellationToken ct)
    {
        try
        {
            await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var usuario = await db.Usuarios.AsNoTracking().SingleOrDefaultAsync(u => u.Id == usuarioId && u.Activo, ct);
            if (usuario is null) return Fail("La cuenta no está disponible.", CodigosRespuesta.NoPermitido);
            if (await db.Set<VerificacionCorreo>().AnyAsync(v => v.UsuarioId == usuarioId && (!v.Verificada || v.Email != usuario.Email), ct))
                return Fail("Verificá tu correo antes de pagar.", CodigosRespuesta.NoPermitido);
            var reserva = await db.Reservaciones.Include(r => r.Cuenta)
                .SingleOrDefaultAsync(r => r.Id == solicitud.ReservacionId && r.Cliente.PersonaId == usuario.PersonaId, ct);
            if (reserva?.Cuenta is null) return Fail("No se encontró una reserva propia.", CodigosRespuesta.NoEncontrado);
            var referencia = $"SIMULACION:{solicitud.Alcance}:{solicitud.TarjetaPrueba}";
            var existente = await db.Pagos.AsNoTracking().SingleOrDefaultAsync(p => p.ClaveIdempotencia == solicitud.ClaveIdempotencia, ct);
            if (existente is not null)
            {
                if (existente.CuentaId != reserva.Cuenta.Id || existente.UsuarioId != usuarioId || existente.Referencia != referencia)
                    return Fail("La clave corresponde a otra operación. Revisá tus comprobantes.");
                return Respuesta<ResultadoPagoSimulado>.Ok(new(existente.Id, existente.CuentaId, existente.Monto, reserva.Estado, true));
            }
            var ahora = DateTime.UtcNow;
            if (reserva.Estado is not (1 or 2) || reserva.Cuenta.Estado != 1 || reserva.Cuenta.FechaCierreUtc is not null
                || (reserva.Estado == 1 && reserva.FechaExpiracionPendienteUtc < ahora))
                return Fail("La reserva no admite pagos: está vencida, cancelada, en curso o finalizada.");
            // SQL calcula cada reverso por pago; la suma final evita agregados SQL anidados.
            var movimientos = await db.Pagos.Where(p => p.CuentaId == reserva.Cuenta.Id && p.Estado == 1)
                .Select(p => new { p.Monto, Reversos = p.ReversosPagos.Sum(v => (decimal?)v.Monto) ?? 0m })
                .ToListAsync(ct);
            var pagado = movimientos.Sum(p => p.Monto - p.Reversos);
            var monto = decimal.Round((solicitud.Alcance == "total" ? reserva.Total : reserva.AnticipoRequerido) - pagado, 2);
            if (monto <= 0) return Fail("Ese importe ya está cubierto. Actualizá los comprobantes.");
            var pago = new Pago
            {
                CuentaId = reserva.Cuenta.Id, UsuarioId = usuarioId, Monto = monto, MetodoPago = 2,
                UltimosCuatro = ultimosCuatro, Referencia = referencia, ClaveIdempotencia = solicitud.ClaveIdempotencia,
                Estado = 1, FechaPagoUtc = ahora
            };
            db.Pagos.Add(pago);
            await db.SaveChangesAsync(ct);
            var anticipo = await confirmacion.ObtenerAsync(reserva.Cuenta.Id, ct);
            if (anticipo is not null && anticipo.Estado == 1 && anticipo.PagadoNeto >= anticipo.AnticipoRequerido
                && (anticipo.FechaLimiteUtc is null || anticipo.FechaLimiteUtc >= ahora))
                await confirmacion.ConfirmarAsync(anticipo, usuarioId, ahora, ct);
            db.Auditoria.Add(new Auditorium { UsuarioId = usuarioId, Accion = "PAGO_SIMULADO", Entidad = "Pago",
                EntidadId = pago.Id.ToString(), FechaUtc = ahora, Resultado = 1 });
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return Respuesta<ResultadoPagoSimulado>.Ok(new(pago.Id, pago.CuentaId, pago.Monto, reserva.Estado, false));
        }
        catch (Exception ex) when (ex is DbUpdateConcurrencyException || ex is SqlException { Number: 1205 }
            || ex is DbUpdateException { InnerException: SqlException { Number: 1205 or 2601 or 2627 } })
        { return Fail("Hubo otra operación simultánea. Reintentá con la misma clave o revisá tus comprobantes."); }
    }

    private static Respuesta<ResultadoPagoSimulado> Fail(string mensaje, string codigo = CodigosRespuesta.Conflicto) =>
        Respuesta<ResultadoPagoSimulado>.Fail(mensaje, codigo);
}
