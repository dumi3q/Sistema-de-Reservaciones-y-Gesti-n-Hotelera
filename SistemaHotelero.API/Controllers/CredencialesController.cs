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

namespace SistemaHotelero.API.Controllers;

[ApiController]
[Route("api/Auth")]
[EnableRateLimiting("Credenciales")]
public sealed class CredencialesController(
    HotelContext db, IDataProtectionProvider protection, IConfiguration config,
    ILogger<CredencialesController> logger) : ControllerBase
{
    private const string RespuestaRecuperacion =
        "Si el correo corresponde a una cuenta activa, recibirás un código de recuperación.";

    [HttpPost("RecuperarContrasena")]
    [EndpointSummary("Solicita un código de recuperación de contraseña por correo.")]
    public async Task<IActionResult> Recuperar(RecuperarSolicitud solicitud, CancellationToken ct)
    {
        var email = solicitud.Email.Trim();
        var usuario = await db.Usuarios.AsNoTracking()
            .SingleOrDefaultAsync(u => u.Activo && u.Email == email, ct);
        var correo = config.GetSection("Correo");
        if (usuario is null || !correo.GetValue("Activo", false))
            return Accepted(new { mensaje = RespuestaRecuperacion });

        var servidor = correo["Servidor"];
        if (string.IsNullOrWhiteSpace(servidor) ||
            !MailAddress.TryCreate(correo["Remitente"], out var remitente) ||
            !MailAddress.TryCreate(usuario.Email, out var destino))
            return Accepted(new { mensaje = RespuestaRecuperacion });

        var puerto = correo.GetValue("Puerto", 587);
        if (puerto is < 1 or > 65535)
            return Accepted(new { mensaje = RespuestaRecuperacion });

        var codigo = Protector(usuario).Protect("restablecer", TimeSpan.FromMinutes(20));
        using var mensaje = new MailMessage(remitente, destino)
        {
            Subject = "Recuperación de contraseña del hotel",
            Body = $"Usá este código en la opción de restablecer contraseña. Vence en 20 minutos.\n\n{codigo}"
        };
        using var smtp = new SmtpClient(servidor, puerto)
        {
            EnableSsl = true,
            UseDefaultCredentials = false
        };
        if (!string.IsNullOrWhiteSpace(correo["Usuario"]))
            smtp.Credentials = new NetworkCredential(correo["Usuario"], correo["Contrasena"]);

        using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limite.CancelAfter(TimeSpan.FromSeconds(10));
        try
        {
            await smtp.SendMailAsync(mensaje, limite.Token);
        }
        catch (Exception error) when (!ct.IsCancellationRequested &&
            error is SmtpException or OperationCanceledException)
        {
            logger.LogWarning("No se pudo entregar un correo de recuperación.");
        }
        return Accepted(new { mensaje = RespuestaRecuperacion });
    }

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

    private ITimeLimitedDataProtector Protector(Usuario usuario) => protection
        .CreateProtector("SistemaHotelero.RecuperarContrasena.v1", usuario.Id.ToString(), usuario.PasswordHash)
        .ToTimeLimitedDataProtector();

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

    public sealed record RecuperarSolicitud([Required, EmailAddress, StringLength(150)] string Email);
    public sealed record RestablecerSolicitud(
        [Required, EmailAddress, StringLength(150)] string Email,
        [Required, StringLength(512)] string Codigo,
        [Required, StringLength(128, MinimumLength = 10)] string NuevaContrasena);
    public sealed record CambiarSolicitud(
        [Required, StringLength(128)] string ContrasenaActual,
        [Required, StringLength(128, MinimumLength = 10)] string NuevaContrasena);
}
