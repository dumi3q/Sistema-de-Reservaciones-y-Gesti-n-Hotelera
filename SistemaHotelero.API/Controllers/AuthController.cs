using System.Globalization;

using System.IdentityModel.Tokens.Jwt;

using System.Security.Claims;

using Microsoft.AspNetCore.Mvc;

using Microsoft.Extensions.Configuration;

using Microsoft.IdentityModel.Tokens;

using SistemaHotelero.API.Controllers.Servicios;

using SistemaHotelero.Dominio;

namespace SistemaHotelero.API.Controllers;

[ApiController]

[Route("api/[controller]")]

public class AuthController : ControllerBase

{

    private readonly AuthServicio _authServicio;

    private readonly IConfiguration _configuracion;

    public AuthController(AuthServicio authServicio, IConfiguration configuracion)

    {

        _authServicio = authServicio;

        _configuracion = configuracion;

    }
    [Microsoft.AspNetCore.Authorization.Authorize]

    [HttpGet("perfil")]

    public IActionResult Perfil()

    {

        return Ok(new { nombreUsuario = User.Identity?.Name });

    }
    [HttpPost("login")]

    public async Task<IActionResult> Login([FromBody] LoginSolicitud solicitud)

    {

        var usuario = await _authServicio.ValidarUsuario(

            solicitud.NombreUsuario,

            solicitud.Contrasena);

        if (usuario is null)

        {

            return Unauthorized(new { mensaje = "Usuario o contraseña incorrectos" });

        }

        var jwt = _configuracion.GetRequiredSection("Jwt");

        var clave = jwt["Key"]

            ?? throw new InvalidOperationException("Falta configurar Jwt:Key.");

        var emisor = jwt["Issuer"]

            ?? throw new InvalidOperationException("Falta configurar Jwt:Issuer.");

        var audiencia = jwt["Audience"]

            ?? throw new InvalidOperationException("Falta configurar Jwt:Audience.");

        var ahora = DateTimeOffset.UtcNow;

        var expira = ahora.AddMinutes(jwt.GetValue<int>("ExpirationMinutes", 60));

        var claims = new[]

        {

            new Claim(JwtRegisteredClaimNames.Sub, usuario.Id.ToString(CultureInfo.InvariantCulture)),

            new Claim(JwtRegisteredClaimNames.UniqueName, usuario.NombreUsuario),

            new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),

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

        return Ok(new

        {

            mensaje = "Inicio de sesión exitoso",

            id = usuario.Id,

            nombreUsuario = usuario.NombreUsuario,

            email = usuario.Email,

            token = new JwtSecurityTokenHandler().WriteToken(jwtToken),

            expiraUtc = expira

        });

    }

}