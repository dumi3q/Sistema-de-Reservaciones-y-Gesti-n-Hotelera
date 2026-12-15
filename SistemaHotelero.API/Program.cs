using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.RateLimiting;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;

using Microsoft.EntityFrameworkCore;

using Microsoft.IdentityModel.Tokens;

using SistemaHotelero.AccesoDatos.Contexto;

using SistemaHotelero.AccesoDatos.Implementaciones;

using SistemaHotelero.API.Controllers.Servicios;

using SistemaHotelero.API.Extensiones;

using SistemaHotelero.Dominio.DTO;

using SistemaHotelero.Dominio.InterfazAD;

using Microsoft.OpenApi;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddHttpContextAccessor();
// Conserva las claves entre reinicios de IIS; la carpeta se configura fuera del código.
var proteccion = builder.Services.AddDataProtection().SetApplicationName("HotelHub");
var carpetaClaves = builder.Configuration["DataProtection:KeysPath"];
if (!string.IsNullOrWhiteSpace(carpetaClaves))
{
    if (!OperatingSystem.IsWindows())
        throw new InvalidOperationException("La persistencia DPAPI configurada requiere Windows.");
    proteccion.PersistKeysToFileSystem(new DirectoryInfo(carpetaClaves))
        .ProtectKeysWithDpapi(protectToLocalMachine: true);
}
builder.Services.AddScoped<IAuthorizationHandler, AutorizarHospedaje>();
builder.Services.AddAuthorization(options =>
{
    foreach (var permiso in PermisosHospedaje.Todos)
        options.AddPolicy(permiso, policy => policy.RequireAuthenticatedUser()
            .AddRequirements(new PermisoHospedaje(permiso)));
});
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("Credenciales", contexto => RateLimitPartition.GetFixedWindowLimiter(
        contexto.Connection.RemoteIpAddress?.ToString() ?? "desconocida",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 12,
            Window = TimeSpan.FromMinutes(1)
        }));
});

var origenesClientes = builder.Configuration.GetSection("Clientes:Origenes").Get<string[]>() ?? [];
if (origenesClientes.Length > 0)
{
    builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
        policy.WithOrigins(origenesClientes).AllowAnyHeader().AllowAnyMethod()));
}

builder.Services.AddOpenApi();

builder.Services.AddEndpointsApiExplorer();

builder.Services.AddSwaggerGen(options =>

{

    options.OperationFilter<EjemplosSwagger>();

    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme

    {

        Type = SecuritySchemeType.Http,

        Scheme = "bearer",

        BearerFormat = "JWT"

    });

    options.AddSecurityRequirement(document => new OpenApiSecurityRequirement

    {

        [new OpenApiSecuritySchemeReference("Bearer", document)] = []

    });

});

// Base de datos y acceso a datos compartido por los módulos.

builder.Services.AddDbContext<HotelContext>(options =>

    options.UseSqlServer(

        builder.Configuration.GetConnectionString("HotelDB")));

builder.Services.AddScoped<IUnidadTrabajoEF, UnidadTrabajoEF>();

// Registra los perfiles de AutoMapper del ensamblado de Dominio.

builder.Services.AddAutoMapper(

    cfg => { },

    typeof(MapeoHospedajeProfile).Assembly);

builder.Services.AgregarModulosHospedaje();

builder.Services.AddScoped<AuthServicio>();

builder.Services.AddHostedService<NotificacionesCorreoServicio>();

// Configuración para validar los tokens del inicio de sesión.

var jwtSettings = builder.Configuration.GetRequiredSection("Jwt");

var jwtKeyBase64 = jwtSettings["Key"]

    ?? throw new InvalidOperationException("Falta configurar Jwt:Key.");

var jwtIssuer = jwtSettings["Issuer"]

    ?? throw new InvalidOperationException("Falta configurar Jwt:Issuer.");

var jwtAudience = jwtSettings["Audience"]

    ?? throw new InvalidOperationException("Falta configurar Jwt:Audience.");

builder.Services

    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)

    .AddJwtBearer(options =>

    {

        options.Events = new JwtBearerEvents
        {
            OnTokenValidated = async contexto =>
            {
                var usuarioId = contexto.Principal is null
                    ? null
                    : AccesoOperaciones.ObtenerUsuarioId(contexto.Principal);

                if (usuarioId is null)
                {
                    contexto.Fail("El token no identifica a un usuario.");
                    return;
                }

                var hotel = contexto.HttpContext.RequestServices.GetRequiredService<HotelContext>();
                var ahora = DateTime.UtcNow;
                var activo = await hotel.Usuarios.AnyAsync(usuario =>
                    usuario.Id == usuarioId.Value && usuario.Activo
                        && (usuario.BloqueadoHastaUtc == null || usuario.BloqueadoHastaUtc <= ahora),
                    contexto.HttpContext.RequestAborted);

                if (!activo)
                {
                    contexto.Fail("La cuenta no está disponible.");
                    return;
                }

                if (await hotel.Set<SistemaHotelero.Dominio.Entidades.VerificacionCorreo>()
                    .AnyAsync(v => v.UsuarioId == usuarioId.Value && (!v.Verificada || v.Email != v.Usuario.Email), contexto.HttpContext.RequestAborted))
                {
                    contexto.Fail("El correo de la cuenta no está verificado.");
                    return;
                }

                var sesion = contexto.Principal?.FindFirst("sesion_id")?.Value;
                if (!Guid.TryParse(sesion, out var familiaId)
                    || !await hotel.RefreshTokens.AnyAsync(refresh =>
                        refresh.UsuarioId == usuarioId.Value && refresh.FamiliaId == familiaId
                            && refresh.FechaRevocacionUtc == null && refresh.FechaUsoUtc == null
                            && refresh.FechaExpiracionUtc > ahora,
                        contexto.HttpContext.RequestAborted))
                    contexto.Fail("La sesión ya no está disponible.");
            }
        };

        options.TokenValidationParameters = new TokenValidationParameters

        {

            ValidateIssuerSigningKey = true,

            IssuerSigningKey = new SymmetricSecurityKey(

                Convert.FromBase64String(jwtKeyBase64)),

            ValidAlgorithms = new[] { SecurityAlgorithms.HmacSha256 },

            ValidateIssuer = true,

            ValidIssuer = jwtIssuer,

            ValidateAudience = true,

            ValidAudience = jwtAudience,

            ValidateLifetime = true

        };

    });

var app = builder.Build();

if (app.Environment.IsDevelopment())

{

    app.MapOpenApi();

    app.UseSwagger();

    app.UseSwaggerUI();

}

// En publicación el cliente recibe un problema genérico y nunca una traza del servidor.
if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler(handler => handler.Run(context =>
        Results.Problem(title: "No se pudo completar la operación.", statusCode: 500).ExecuteAsync(context)));
    app.UseHsts();
}

app.UseHttpsRedirection();

app.UseRouting();

if (origenesClientes.Length > 0)
    app.UseCors();
app.UseRateLimiter();
app.UseAuthentication();

app.UseAuthorization();

// Comprueba el proceso sin revelar versión, configuración ni datos del hotel.
app.MapGet("/health/live", () => Results.Ok(new { estado = "activo" })).AllowAnonymous();
app.MapControllers();

app.Run();
