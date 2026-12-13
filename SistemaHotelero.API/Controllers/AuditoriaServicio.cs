using System.Globalization;

using System.Security.Claims;

using SistemaHotelero.AccesoDatos.Contexto;

using SistemaHotelero.Dominio.Entidades;

namespace SistemaHotelero.API.Controllers.Servicios;

internal static class AuditoriaServicio

{

    private const byte ResultadoExitoso = 1;

    internal static void RegistrarExito(

        HotelContext contexto,

        ClaimsPrincipal actor,

        string accion,

        string entidad,

        int entidadId,

        string? datosNoSensibles = null)

    {

        var idDelToken = actor.FindFirstValue(ClaimTypes.NameIdentifier)

            ?? actor.FindFirstValue("sub");

        if (!int.TryParse(idDelToken, out var usuarioId))

        {

            throw new InvalidOperationException(

                "No se pudo identificar al usuario de la operación.");

        }

        contexto.Auditoria.Add(new Auditorium

        {

            UsuarioId = usuarioId,

            Accion = accion,

            Entidad = entidad,

            EntidadId = entidadId.ToString(CultureInfo.InvariantCulture),

            FechaUtc = DateTime.UtcNow,

            DatosNoSensibles = datosNoSensibles,

            Resultado = ResultadoExitoso

        });

    }

}
