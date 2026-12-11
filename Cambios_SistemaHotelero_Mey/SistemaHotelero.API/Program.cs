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

                var sesion = contexto.Principal?.FindFirst("sesion_id")?.Value;
                if (sesion is null)
                    return;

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

app.UseHttpsRedirection();

if (origenesClientes.Length > 0)
    app.UseCors();

app.UseAuthentication();

app.UseAuthorization();

app.MapControllers();

app.Run();
