using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Dominio.Enumeraciones;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.AccesoDatos.Implementaciones;

/// <summary>Lee y actualiza el perfil propio con EF; no permite cambiar credenciales ni permisos.</summary>
public sealed class PerfilRepositorio(HotelContext contexto) : IPerfilRepositorio
{
    /// <summary>Proyecta exclusivamente los datos que necesita el cliente autenticado.</summary>
    public Task<PerfilUsuarioDto?> ObtenerAsync(int usuarioId, CancellationToken cancellationToken) =>
        contexto.Usuarios.AsNoTracking().Where(u => u.Id == usuarioId && u.Activo)
            .Select(u => new PerfilUsuarioDto
            {
                Id = u.Id,
                NombreUsuario = u.NombreUsuario,
                Email = u.Email,
                Nombres = u.Persona.Nombres,
                Apellidos = u.Persona.Apellidos,
                EmailContacto = u.Persona.EmailContacto,
                Telefono = u.Persona.Telefono,
                Nacionalidad = u.Persona.Nacionalidad,
                FechaNacimiento = u.Persona.FechaNacimiento,
                TipoDocumentoId = u.Persona.TipoDocumentoId,
                NumeroDocumento = u.Persona.NumeroDocumento,
                Preferencias = u.Persona.Cliente == null ? null : u.Persona.Cliente.Preferencias,
                ClienteId = u.Persona.Cliente != null && u.Persona.Cliente.Activo ? u.Persona.Cliente.Id : null,
                CuentaConsumoId = u.Persona.Cliente == null ? null : u.Persona.Cliente.Cuenta
                    .Where(c => c.Tipo == (byte)TipoCuenta.Consumo && c.Estado == (byte)EstadoCuenta.Abierta && c.FechaCierreUtc == null)
                    .OrderByDescending(c => c.Id).Select(c => (int?)c.Id).FirstOrDefault(),
                Roles = u.Rols.Where(r => r.Activo).Select(r => r.Nombre).OrderBy(n => n).ToArray(),
                Permisos = u.Rols.Where(r => r.Activo).SelectMany(r => r.Permisos)
                    .Select(p => p.Codigo).Distinct().OrderBy(c => c).ToArray()
            }).SingleOrDefaultAsync(cancellationToken);

    /// <summary>Comprueba el catálogo antes de guardar una referencia de documento.</summary>
    public Task<bool> ExisteTipoDocumentoAsync(byte id, CancellationToken cancellationToken) =>
        contexto.TiposDocumento.AnyAsync(t => t.Id == id, cancellationToken);

    /// <summary>Actualiza campos autorizados y registra auditoría dentro de la misma unidad de guardado.</summary>
    public async Task<Respuesta<PerfilUsuarioDto>> ActualizarAsync(
        int usuarioId, ActualizarPerfilSolicitud datos, CancellationToken cancellationToken)
    {
        var usuario = await contexto.Usuarios.Include(u => u.Persona).ThenInclude(p => p.Cliente)
            .SingleOrDefaultAsync(u => u.Id == usuarioId && u.Activo, cancellationToken);
        if (usuario is null)
            return Respuesta<PerfilUsuarioDto>.Fail("La cuenta no está disponible.", CodigosRespuesta.NoEncontrado);

        var persona = usuario.Persona;
        persona.Nombres = datos.Nombres;
        persona.Apellidos = datos.Apellidos;
        persona.EmailContacto = datos.EmailContacto;
        persona.Telefono = datos.Telefono;
        persona.Nacionalidad = datos.Nacionalidad;
        persona.FechaNacimiento = datos.FechaNacimiento;
        persona.TipoDocumentoId = datos.TipoDocumentoId;
        persona.NumeroDocumento = datos.NumeroDocumento;
        if (persona.Cliente is not null)
            persona.Cliente.Preferencias = datos.Preferencias;

        contexto.Auditoria.Add(new Auditorium
        {
            UsuarioId = usuarioId,
            Accion = "ACTUALIZAR_PERFIL_PROPIO",
            Entidad = "Usuario",
            EntidadId = usuarioId.ToString(),
            FechaUtc = DateTime.UtcNow,
            Resultado = 1
        });
        try
        {
            await contexto.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException error) when (error.InnerException is SqlException { Number: 2601 or 2627 })
        {
            contexto.ChangeTracker.Clear();
            return Respuesta<PerfilUsuarioDto>.Fail("El documento ya está asociado a otra persona.", CodigosRespuesta.Conflicto);
        }
        return Respuesta<PerfilUsuarioDto>.Ok((await ObtenerAsync(usuarioId, cancellationToken))!);
    }
}
