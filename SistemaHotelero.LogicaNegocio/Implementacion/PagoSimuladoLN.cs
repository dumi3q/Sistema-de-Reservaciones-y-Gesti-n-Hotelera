using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.LogicaNegocio.Implementacion;

/// <summary>Opera únicamente con tarjetas ficticias conocidas y nunca convierte un pago de prueba en cobro real.</summary>
public sealed class PagoSimuladoLN(IPagoSimuladoRepositorio repositorio) : IPagoSimuladoLN
{
    /// <summary>El importe no llega del navegador: lo calcula el repositorio desde la reserva y sus pagos netos.</summary>
    public Task<Respuesta<ResultadoPagoSimulado>> PagarAsync(int usuarioId, SolicitudPagoSimulado solicitud, CancellationToken ct)
    {
        if (solicitud.ReservacionId <= 0 || solicitud.ClaveIdempotencia == Guid.Empty
            || solicitud.Alcance is not ("anticipo" or "total"))
            return Task.FromResult(Respuesta<ResultadoPagoSimulado>.Fail("Revisá los datos del pago.", CodigosRespuesta.Validacion));
        if (solicitud.TarjetaPrueba == "visa-rechazada")
            return Task.FromResult(Respuesta<ResultadoPagoSimulado>.Fail("La tarjeta de prueba fue rechazada. No se registró ningún pago.", "PAGO_RECHAZADO"));
        var ultimos = solicitud.TarjetaPrueba switch
        {
            "visa-aprobada" => "4242",
            "mastercard-aprobada" => "4444",
            "amex-aprobada" => "0005",
            _ => null
        };
        if (ultimos is null)
            return Task.FromResult(Respuesta<ResultadoPagoSimulado>.Fail("Solo se admiten las tarjetas ficticias indicadas en la pantalla.", CodigosRespuesta.Validacion));
        return repositorio.RegistrarAsync(usuarioId, solicitud, ultimos, ct);
    }
}
