using Microsoft.AspNetCore.RateLimiting;
using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Globalization;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.API.Controllers.Servicios;
using SistemaHotelero.Dominio;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Dominio.Enumeraciones;

namespace SistemaHotelero.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class AuthController : ControllerBase
{
    private const int DiasSesion = 7;

    private readonly AuthServicio _authServicio;
    private readonly IConfiguration _configuracion;
    private readonly HotelContext _contexto;

    public AuthController(
        AuthServicio authServicio,
        IConfiguration configuracion,
        HotelContext contexto)
    {
        _authServicio = authServicio;
        _configuracion = configuracion;
        _contexto = contexto;
    }

    [Authorize]
    [HttpGet("perfil")]
    public async Task<IActionResult> Perfil(CancellationToken cancellationToken)
    {
        if (AccesoOperaciones.ObtenerUsuarioId(User) is not int usuarioId)
            return Unauthorized();

        var perfil = await _contexto.Usuarios.AsNoTracking()
            .Where(usuario => usuario.Id == usuarioId && usuario.Activo)
            .Select(usuario => new
            {
                usuario.NombreUsuario,
                usuario.Email,
                roles = usuario.Rols.Where(rol => rol.Activo).Select(rol => rol.Nombre)
                    .OrderBy(nombre => nombre).ToList(),
                permisos = usuario.Rols.Where(rol => rol.Activo).SelectMany(rol => rol.Permisos)
                    .Select(permiso => permiso.Codigo).Distinct().OrderBy(codigo => codigo).ToList(),
                clienteId = usuario.Persona.Cliente != null && usuario.Persona.Cliente.Activo
                    ? (int?)usuario.Persona.Cliente.Id : null,
                cuentaConsumoId = usuario.Persona.Cliente == null ? null : usuario.Persona.Cliente.Cuenta
                    .Where(cuenta => cuenta.Tipo == (byte)TipoCuenta.Consumo
                        && cuenta.Estado == (byte)EstadoCuenta.Abierta && cuenta.FechaCierreUtc == null)
                    .OrderByDescending(cuenta => cuenta.Id)
                    .Select(cuenta => (int?)cuenta.Id)
                    .FirstOrDefault()
            })
            .SingleOrDefaultAsync(cancellationToken);

        return perfil is null ? Unauthorized() : Ok(perfil);
    }

    [HttpPost("registro")]
    public async Task<IActionResult> Registrar(
        [FromBody] RegistroHuespedSolicitud solicitud, CancellationToken cancellationToken)
    {
        var nombreUsuario = solicitud.NombreUsuario.Trim();
        var email = solicitud.Email.Trim();
        var ahora = DateTime.UtcNow;
        var persona = new Persona
        {
            Nombres = solicitud.Nombres.Trim(),
            Apellidos = solicitud.Apellidos.Trim(),
            EmailContacto = email
        };
        var usuario = new Usuario
        {
            Persona = persona,
            NombreUsuario = nombreUsuario,
            Email = email,
            Activo = true,
            FechaCreacionUtc = ahora
        };
        usuario.PasswordHash = new PasswordHasher<Usuario>().HashPassword(usuario, solicitud.Contrasena);
        _contexto.Usuarios.Add(usuario);
        _contexto.Clientes.Add(new Cliente { Persona = persona, Activo = true, FechaRegistroUtc = ahora });

        try
        {
            await _contexto.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException error) when (error.InnerException is SqlException { Number: 2601 or 2627 })
        {
            return Conflict(new { mensaje = "El usuario o correo ya está en uso." });
        }

        return StatusCode(201, new { usuario.Id, usuario.NombreUsuario });
    }

    [EnableRateLimiting("Credenciales")]
    [HttpPost("login")]
    [EndpointSummary("Inicia sesión con nombreUsuario o correo en el campo nombreUsuario.")]
    public async Task<IActionResult> Login(
        [FromBody] LoginSolicitud solicitud,
        CancellationToken cancellationToken)
    {
        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.RepeatableRead, cancellationToken);
            var usuario = await _authServicio.ValidarUsuario(
                solicitud.NombreUsuario, solicitud.Contrasena, cancellationToken);

            if (usuario is null)
                return Unauthorized(new { mensaje = "Usuario o contraseña incorrectos" });

            var ahora = DateTimeOffset.UtcNow;
            var expiraSesion = ahora.AddDays(DiasSesion).UtcDateTime;
            var (valor, refresh) = CrearRefreshToken(usuario.Id, Guid.NewGuid(),
                ahora.UtcDateTime, expiraSesion);

            var respuesta = CrearRespuesta(
                usuario, "Inicio de sesión exitoso", valor, refresh.FamiliaId, ahora, expiraSesion);

            _contexto.RefreshTokens.Add(refresh);
            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);
            return Ok(respuesta);
        }
        catch (Exception error) when (EsInterbloqueo(error))
        {
            return Conflict(new { mensaje = "Hubo otra operación de sesión simultánea." });
        }
    }

    [HttpPost("refresh")]
    public async Task<IActionResult> Renovar(
        [FromBody] RefreshSolicitud solicitud,
        CancellationToken cancellationToken)
    {
        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var hash = CalcularHash(solicitud.RefreshToken);
            var actual = await _contexto.RefreshTokens
                .Include(token => token.Usuario)
                .ThenInclude(usuario => usuario.Rols)
                .SingleOrDefaultAsync(token => token.TokenHash == hash, cancellationToken);

            var ahora = DateTimeOffset.FromUnixTimeSeconds(
                DateTimeOffset.UtcNow.ToUnixTimeSeconds());

            if (actual is null || actual.FechaRevocacionUtc is not null
                || actual.FechaExpiracionUtc <= ahora.UtcDateTime)
                return CredencialInvalida();

            if (actual.FechaUsoUtc is not null)
            {
                await RevocarFamiliaAsync(actual, "Reutilización del token", cancellationToken);
                await transaccion.CommitAsync(cancellationToken);
                return CredencialInvalida();
            }

            if (!actual.Usuario.Activo || actual.Usuario.BloqueadoHastaUtc > ahora.UtcDateTime)
                return CredencialInvalida();

            var (valor, reemplazo) = CrearRefreshToken(
                actual.UsuarioId, actual.FamiliaId, ahora.UtcDateTime, actual.FechaExpiracionUtc);

            var respuesta = CrearRespuesta(
                actual.Usuario, "Sesión renovada", valor, actual.FamiliaId, ahora, actual.FechaExpiracionUtc);

            _contexto.RefreshTokens.Add(reemplazo);
            actual.FechaUsoUtc = ahora.UtcDateTime;
            actual.ReemplazadoPor = reemplazo;

            await _contexto.SaveChangesAsync(cancellationToken);
            await transaccion.CommitAsync(cancellationToken);

            return Ok(respuesta);
        }
        catch (Exception error) when (EsInterbloqueo(error))
        {
            return Conflict(new { mensaje = "Hubo otra operación de sesión simultánea." });
        }
    }

    [HttpPost("logout")]
    public async Task<IActionResult> CerrarSesion(
        [FromBody] RefreshSolicitud solicitud,
        CancellationToken cancellationToken)
    {
        try
        {
            await using var transaccion = await _contexto.Database
                .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

            var hash = CalcularHash(solicitud.RefreshToken);
            var actual = await _contexto.RefreshTokens
                .AsNoTracking()
                .SingleOrDefaultAsync(token => token.TokenHash == hash, cancellationToken);

            if (actual is not null)
                await RevocarFamiliaAsync(actual, "Cierre de sesión", cancellationToken);

            await transaccion.CommitAsync(cancellationToken);
            return NoContent();
        }
        catch (Exception error) when (EsInterbloqueo(error))
        {
            return Conflict(new { mensaje = "Hubo otra operación de sesión simultánea." });
        }
    }

    private Task<int> RevocarFamiliaAsync(
        RefreshToken actual,
        string motivo,
        CancellationToken cancellationToken)
    {
        var ahora = DateTime.UtcNow;

        return _contexto.RefreshTokens
            .Where(token => token.UsuarioId == actual.UsuarioId
                && token.FamiliaId == actual.FamiliaId
                && token.FechaRevocacionUtc == null)
            .ExecuteUpdateAsync(cambios => cambios
                .SetProperty(token => token.FechaRevocacionUtc, ahora)
                .SetProperty(token => token.MotivoRevocacion, motivo),
                cancellationToken);
    }

    private IActionResult CredencialInvalida()
    {
        return Unauthorized(new { mensaje = "La sesión venció o ya no es válida." });
    }

    private static bool EsInterbloqueo(Exception error)
    {
        return error is SqlException { Number: 1205 }
            || error is DbUpdateException { InnerException: SqlException { Number: 1205 } };
    }

    private static (string Valor, RefreshToken Registro) CrearRefreshToken(
        int usuarioId,
        Guid familiaId,
        DateTime ahora,
        DateTime expira)
    {
        var valor = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));

        return (valor, new RefreshToken
        {
            UsuarioId = usuarioId,
            FamiliaId = familiaId,
            TokenHash = CalcularHash(valor),
            FechaCreacionUtc = ahora,
            FechaExpiracionUtc = expira
        });
    }

    private static string CalcularHash(string valor)
    {
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(valor)));
    }

    private object CrearRespuesta(
        Usuario usuario,
        string mensaje,
        string refreshToken,
        Guid familiaId,
        DateTimeOffset ahora,
        DateTime expiraSesion)
    {
        var jwt = _configuracion.GetRequiredSection("Jwt");
        var clave = jwt["Key"]
            ?? throw new InvalidOperationException("Falta configurar Jwt:Key.");
        var emisor = jwt["Issuer"]
            ?? throw new InvalidOperationException("Falta configurar Jwt:Issuer.");
        var audiencia = jwt["Audience"]
            ?? throw new InvalidOperationException("Falta configurar Jwt:Audience.");

        var expira = ahora.AddMinutes(jwt.GetValue<int>("ExpirationMinutes", 60));
        var expiraRefresh = new DateTimeOffset(expiraSesion, TimeSpan.Zero);

        if (expira > expiraRefresh)
            expira = expiraRefresh;

        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, usuario.Id.ToString(CultureInfo.InvariantCulture)),
            new Claim(JwtRegisteredClaimNames.UniqueName, usuario.NombreUsuario),
            new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
            new Claim("sesion_id", familiaId.ToString("D")),
            new Claim(
                JwtRegisteredClaimNames.Iat,
                ahora.ToUnixTimeSeconds().ToString(CultureInfo.InvariantCulture),
                ClaimValueTypes.Integer64)
        };

        var firma = new SigningCredentials(
            new SymmetricSecurityKey(Convert.FromBase64String(clave)),
            SecurityAlgorithms.HmacSha256);

        var jwtToken = new JwtSecurityToken(
            issuer: emisor,
            audience: audiencia,
            claims: claims,
            expires: expira.UtcDateTime,
            signingCredentials: firma);

        return new
        {
            mensaje,
            id = usuario.Id,
            nombreUsuario = usuario.NombreUsuario,
            email = usuario.Email,
            esAdministrador = usuario.Rols.Any(rol => rol.Activo && rol.Nombre == "Administrador"),
            token = new JwtSecurityTokenHandler().WriteToken(jwtToken),
            expiraUtc = expira,
            refreshToken,
            refreshExpiraUtc = expiraRefresh
        };
    }

    public sealed class RegistroHuespedSolicitud
    {
        [Required, StringLength(100)]
        public string Nombres { get; init; } = string.Empty;

        [Required, StringLength(100)]
        public string Apellidos { get; init; } = string.Empty;

        [Required, StringLength(50)]
        public string NombreUsuario { get; init; } = string.Empty;

        [Required, EmailAddress, StringLength(150)]
        public string Email { get; init; } = string.Empty;

        [Required, StringLength(128, MinimumLength = 8)]
        public string Contrasena { get; init; } = string.Empty;
    }

    public sealed class RefreshSolicitud
    {
        [Required]
        [StringLength(64, MinimumLength = 64)]
        public string RefreshToken { get; set; } = string.Empty;
    }
}