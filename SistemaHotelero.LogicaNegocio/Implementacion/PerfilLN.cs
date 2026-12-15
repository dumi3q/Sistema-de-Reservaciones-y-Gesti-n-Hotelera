using System.Net.Mail;
using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.LogicaNegocio.Implementacion;

/// <summary>Valida los cambios de contacto e identidad antes de delegarlos al repositorio.</summary>
public sealed class PerfilLN(IPerfilRepositorio repositorio) : IPerfilLN
{
    /// <summary>Consulta únicamente el perfil asociado al usuario autenticado.</summary>
    public async Task<Respuesta<PerfilUsuarioDto>> ObtenerAsync(int usuarioId, CancellationToken cancellationToken)
    {
        var perfil = await repositorio.ObtenerAsync(usuarioId, cancellationToken);
        return perfil is null
            ? Respuesta<PerfilUsuarioDto>.Fail("La cuenta no está disponible.", CodigosRespuesta.NoEncontrado)
            : Respuesta<PerfilUsuarioDto>.Ok(perfil);
    }

    /// <summary>Normaliza campos y conserva la cuenta de acceso y los permisos fuera de la edición personal.</summary>
    public async Task<Respuesta<PerfilUsuarioDto>> ActualizarAsync(
        int usuarioId, ActualizarPerfilSolicitud datos, CancellationToken cancellationToken)
    {
        datos.Nombres = datos.Nombres.Trim();
        datos.Apellidos = datos.Apellidos.Trim();
        datos.EmailContacto = Opcional(datos.EmailContacto);
        datos.Telefono = Opcional(datos.Telefono);
        datos.Nacionalidad = Opcional(datos.Nacionalidad);
        datos.NumeroDocumento = Opcional(datos.NumeroDocumento);
        datos.Preferencias = Opcional(datos.Preferencias);

        if (datos.Nombres.Length is < 1 or > 100 || datos.Apellidos.Length is < 1 or > 100)
            return Invalido("Escribe nombres y apellidos válidos.");
        if (datos.EmailContacto is not null && !MailAddress.TryCreate(datos.EmailContacto, out _))
            return Invalido("Revisa el correo de contacto.");
        if (datos.FechaNacimiento > DateOnly.FromDateTime(DateTime.Today))
            return Invalido("La fecha de nacimiento no puede estar en el futuro.");
        if ((datos.TipoDocumentoId is null) != (datos.NumeroDocumento is null))
            return Invalido("Indica juntos el tipo y el número de documento, o deja ambos vacíos.");
        if (datos.TipoDocumentoId is byte tipo && !await repositorio.ExisteTipoDocumentoAsync(tipo, cancellationToken))
            return Invalido("El tipo de documento no existe.");

        return await repositorio.ActualizarAsync(usuarioId, datos, cancellationToken);
    }

    /// <summary>Representa un campo opcional vacío como nulo en la persistencia.</summary>
    private static string? Opcional(string? valor) => string.IsNullOrWhiteSpace(valor) ? null : valor.Trim();

    /// <summary>Mantiene el formato común de validación de los módulos de hospedaje.</summary>
    private static Respuesta<PerfilUsuarioDto> Invalido(string mensaje) =>
        Respuesta<PerfilUsuarioDto>.Fail(mensaje, CodigosRespuesta.Validacion);
}
