using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;

namespace SistemaHotelero.API.Controllers.Servicios;

internal static class PermisosHospedaje
{
    public const string Clientes = "CLIENTES.GESTIONAR";
    public const string Habitaciones = "HABITACIONES.GESTIONAR";
    public const string Reservaciones = "RESERVACIONES.GESTIONAR";
    public const string Estadias = "ESTADIAS.GESTIONAR";
    public const string Solicitudes = "SOLICITUDES.GESTIONAR";
    public const string AtenderSolicitudes = "SOLICITUDES.ATENDER";
    public const string Reportes = "REPORTES.VER";

    public static readonly string[] Todos =
        [Clientes, Habitaciones, Reservaciones, Estadias, Solicitudes, AtenderSolicitudes, Reportes];
}

internal sealed record PermisoHospedaje(string Codigo) : IAuthorizationRequirement;

internal sealed class AutorizarHospedaje(HotelContext db, IHttpContextAccessor http)
    : AuthorizationHandler<PermisoHospedaje>
{
    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext context, PermisoHospedaje requirement)
    {
        if (AccesoOperaciones.ObtenerUsuarioId(context.User) is not int id)
            return;

        if (await db.Usuarios.AnyAsync(usuario => usuario.Id == id && usuario.Activo
                && (usuario.BloqueadoHastaUtc == null || usuario.BloqueadoHastaUtc <= DateTime.UtcNow)
                && usuario.Rols.Any(rol => rol.Activo && (rol.Nombre == "Administrador"
                    || rol.Permisos.Any(permiso => permiso.Codigo == requirement.Codigo))),
                http.HttpContext?.RequestAborted ?? CancellationToken.None))
        {
            context.Succeed(requirement);
        }
    }
}
