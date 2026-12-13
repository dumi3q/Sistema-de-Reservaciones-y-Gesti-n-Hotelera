using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;

namespace SistemaHotelero.API.Controllers.Servicios;

internal sealed record UsuarioOperacion(int PersonaId, bool EsAdministrador, bool GestionaPedidos);

internal static class AccesoOperaciones
{
    internal const string GestionarPedidos = "PEDIDOS.GESTIONAR";

    internal static int? ObtenerUsuarioId(ClaimsPrincipal usuario)
    {
        var valor = usuario.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? usuario.FindFirstValue("sub");

        return int.TryParse(valor, out var id) && id > 0 ? id : null;
    }

    internal static Task<UsuarioOperacion?> ObtenerAsync(
        HotelContext contexto, int usuarioId, CancellationToken cancellationToken)
    {
        var ahora = DateTime.UtcNow;
        return contexto.Usuarios
            .Where(usuario => usuario.Id == usuarioId && usuario.Activo
                && (usuario.BloqueadoHastaUtc == null || usuario.BloqueadoHastaUtc <= ahora))
            .Select(usuario => new UsuarioOperacion(
                usuario.PersonaId,
                usuario.Rols.Any(rol => rol.Activo && rol.Nombre == "Administrador"),
                usuario.Rols.Any(rol => rol.Activo &&
                    rol.Permisos.Any(permiso => permiso.Codigo == GestionarPedidos))))
            .SingleOrDefaultAsync(cancellationToken);
    }

    internal static TimeZoneInfo ZonaHotel()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("America/Costa_Rica");
        }
        catch (TimeZoneNotFoundException)
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Central America Standard Time");
        }
    }

    internal static DateOnly HoyHotel()
    {
        return DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ZonaHotel()));
    }
}
