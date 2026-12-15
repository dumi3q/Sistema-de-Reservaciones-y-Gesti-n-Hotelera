using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Net;
using System.Net.Mail;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.API.Controllers.Servicios;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.API.Extensiones;

namespace SistemaHotelero.API.Controllers;

/// <summary>Gestiona verificación y recuperación de correo; usa protección temporal y revoca las sesiones al cambiar la contraseña.</summary>
[ApiController]
[Route("api/Auth")]
[EnableRateLimiting("Credenciales")]
public sealed class CredencialesController(
    HotelContext db, IDataProtectionProvider protection,
    ICorreoTransaccional correoTransaccional, IVerificacionCorreoLN verificacion) : ControllerBase
{
    private const string RespuestaRecuperacion =
        "Si el correo corresponde a una cuenta activa, recibirás un código de recuperación.";

    /// <summary>Genera un código temporal sin revelar si el correo pertenece a una cuenta.</summary>
    [HttpPost("RecuperarContrasena")]
    [EndpointSummary("Solicita un código de recuperación de contraseña por correo.")]
    public async Task<IActionResult> Recuperar(RecuperarSolicitud solicitud, CancellationToken ct)
    {
        var email = solicitud.Email.Trim();
        var usuario = await db.Usuarios.AsNoTracking()
            .SingleOrDefaultAsync(u => u.Activo && u.Email == email, ct);
        if (usuario is not null && correoTransaccional.Disponible)
        {
            var codigo = Protector(usuario).Protect("restablecer", TimeSpan.FromMinutes(20));
            await correoTransaccional.EnviarAsync(new MensajeCorreo(usuario.Email,
                "Recuperación de contraseña de HotelHub",
                $"Usá este código para restablecer tu contraseña. Vence en 20 minutos.\n\n{codigo}"), ct);
        }
        return Accepted(new { mensaje = RespuestaRecuperacion });
    }

    /// <summary>Confirma el desafío de correo sin iniciar sesión ni devolver credenciales.</summary>
    /// <summary>Consume el código de seis dígitos a través de la lógica de verificación.</summary>
    [HttpPost("VerificarCorreo")]
    public async Task<IActionResult> VerificarCorreo(VerificarCorreoSolicitud solicitud, CancellationToken ct) =>
        this.Responder(await verificacion.ConfirmarAsync(solicitud.Email, solicitud.Codigo, ct));

    /// <summary>La misma respuesta pública evita revelar qué correos tienen cuentas pendientes.</summary>
    /// <summary>Solicita un nuevo desafío sin exponer el estado de otras cuentas.</summary>
    [HttpPost("ReenviarVerificacion")]
    public async Task<IActionResult> ReenviarVerificacion(RecuperarSolicitud solicitud, CancellationToken ct)
    {
        if (!correoTransaccional.Disponible)
            return StatusCode(503, new { mensaje = "El envío de correo no está disponible. Contactá al hotel." });
        await verificacion.EnviarAsync(solicitud.Email, ct);
        return Accepted(new { mensaje = "Si hay una cuenta pendiente, recibirás un código. Revisá spam y esperá un minuto antes de reenviar.", esperaSegundos = 60 });
    }

    /// <summary>Comprueba el código temporal y cambia la contraseña una sola vez.</summary>
    [HttpPost("RestablecerContrasena")]
    [EndpointSummary("Usa un código de correo para establecer una contraseña nueva.")]
    public async Task<IActionResult> Restablecer(RestablecerSolicitud solicitud, CancellationToken ct)
    {
        var email = solicitud.Email.Trim();
        var usuario = await db.Usuarios.AsNoTracking()
            .SingleOrDefaultAsync(u => u.Activo && u.Email == email, ct);

        if (usuario is null || !CodigoValido(usuario, solicitud.Codigo))
            return BadRequest(new { mensaje = "El código es inválido o venció." });

        return await GuardarAsync(usuario, solicitud.NuevaContrasena, ct)
            ? NoContent()
            : Conflict(new { mensaje = "La contraseña cambió. Solicitá un código nuevo." });
    }

    /// <summary>Exige la contraseña actual para cambiarla desde una sesión autorizada.</summary>
    [Authorize]
    [HttpPost("CambiarContrasena")]
    [EndpointSummary("Cambia la contraseña del usuario conectado y revoca sus sesiones.")]
    public async Task<IActionResult> Cambiar(CambiarSolicitud solicitud, CancellationToken ct)
    {
        var id = AccesoOperaciones.ObtenerUsuarioId(User);
        var usuario = await db.Usuarios.AsNoTracking()
            .SingleOrDefaultAsync(u => u.Id == id && u.Activo, ct);
        if (usuario is null)
            return Unauthorized();

        if (new PasswordHasher<Usuario>().VerifyHashedPassword(usuario, usuario.PasswordHash,
                solicitud.ContrasenaActual) == PasswordVerificationResult.Failed)
            return BadRequest(new { mensaje = "La contraseña actual es incorrecta." });

        return await GuardarAsync(usuario, solicitud.NuevaContrasena, ct)
            ? NoContent()
            : Conflict(new { mensaje = "La contraseña cambió durante la operación." });
    }

    /// <summary>Vincula el código con la contraseña vigente para invalidarlo después del cambio.</summary>
    private ITimeLimitedDataProtector Protector(Usuario usuario) => protection
        .CreateProtector("SistemaHotelero.RecuperarContrasena.v1", usuario.Id.ToString(), usuario.PasswordHash)
        .ToTimeLimitedDataProtector();

    /// <summary>Descarta códigos alterados, vencidos o asociados a otra contraseña.</summary>
    private bool CodigoValido(Usuario usuario, string codigo)
    {
        try
        {
            return Protector(usuario).Unprotect(codigo.Trim()) == "restablecer";
        }
        catch (CryptographicException)
        {
            return false;
        }
    }

    /// <summary>Actualiza la contraseña y revoca todas las familias de sesión en la misma transacción.</summary>
    private async Task<bool> GuardarAsync(Usuario usuario, string nueva, CancellationToken ct)
    {
        var hash = new PasswordHasher<Usuario>().HashPassword(usuario, nueva);
        var ahora = DateTime.UtcNow;
        await using var transaccion = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        var cambios = await db.Usuarios
            .Where(u => u.Id == usuario.Id && u.Activo && u.PasswordHash == usuario.PasswordHash)
            .ExecuteUpdateAsync(actualizar => actualizar.SetProperty(u => u.PasswordHash, hash), ct);
        if (cambios == 0)
            return false;

        await db.RefreshTokens.Where(t => t.UsuarioId == usuario.Id && t.FechaRevocacionUtc == null)
            .ExecuteUpdateAsync(actualizar => actualizar
                .SetProperty(t => t.FechaRevocacionUtc, ahora)
                .SetProperty(t => t.MotivoRevocacion, "Cambio de contraseña"), ct);

        db.Auditoria.Add(new Auditorium
        {
            UsuarioId = usuario.Id,
            Accion = "CAMBIAR_CONTRASENA",
            Entidad = "Usuario",
            EntidadId = usuario.Id.ToString(),
            FechaUtc = ahora,
            Resultado = 1
        });
        await db.SaveChangesAsync(ct);
        await transaccion.CommitAsync(ct);
        return true;
    }

    public sealed record VerificarCorreoSolicitud(
        [Required, EmailAddress, StringLength(150)] string Email,
        [Required, RegularExpression(@"^\d{6}$")] string Codigo);

    public sealed record RecuperarSolicitud([Required, EmailAddress, StringLength(150)] string Email);
    public sealed record RestablecerSolicitud(
        [Required, EmailAddress, StringLength(150)] string Email,
        [Required, StringLength(512)] string Codigo,
        [Required, StringLength(128, MinimumLength = 10)] string NuevaContrasena);
    public sealed record CambiarSolicitud(
        [Required, StringLength(128)] string ContrasenaActual,
        [Required, StringLength(128, MinimumLength = 10)] string NuevaContrasena);
}
