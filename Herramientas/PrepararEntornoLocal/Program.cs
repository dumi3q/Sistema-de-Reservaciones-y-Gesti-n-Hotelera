using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.Dominio.Entidades;

// Herramienta explícita de desarrollo. Nunca se ejecuta al arrancar la API ni publica credenciales.
var servidor = Argumento("--servidor") ?? @"localhost\SQLEXPRESS01";
var baseDatos = Argumento("--base") ?? "HotelDB";
if (!servidor.Split('\\', ',')[0].Equals("localhost", StringComparison.OrdinalIgnoreCase) || baseDatos != "HotelDB")
    throw new InvalidOperationException("Esta herramienta solo prepara HotelDB en una instancia localhost.");
if (!args.Contains("--usuarios-prueba"))
    throw new InvalidOperationException("Indica --usuarios-prueba para confirmar la preparación local.");

var conexion = new Microsoft.Data.SqlClient.SqlConnectionStringBuilder
{
    DataSource = servidor,
    InitialCatalog = baseDatos,
    IntegratedSecurity = true,
    TrustServerCertificate = true,
    Encrypt = false
}.ConnectionString;
var carpetaSecretos = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
    "Microsoft", "UserSecrets", "477f2486-9687-4fcb-a49c-11ec3c4e9210");
Directory.CreateDirectory(carpetaSecretos);
var archivoSecretos = Path.Combine(carpetaSecretos, "secrets.json");
var secretos = File.Exists(archivoSecretos)
    ? JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(await File.ReadAllTextAsync(archivoSecretos))!
    : new Dictionary<string, JsonElement>();
secretos["ConnectionStrings:HotelDB"] = JsonSerializer.SerializeToElement(conexion);
if (!secretos.TryGetValue("Jwt:Key", out var clave) || string.IsNullOrWhiteSpace(clave.GetString()))
    secretos["Jwt:Key"] = JsonSerializer.SerializeToElement(Convert.ToBase64String(RandomNumberGenerator.GetBytes(64)));
await File.WriteAllTextAsync(archivoSecretos, JsonSerializer.Serialize(secretos, new JsonSerializerOptions { WriteIndented = true }));

var opciones = new DbContextOptionsBuilder<HotelContext>().UseSqlServer(conexion).Options;
await using var db = new HotelContext(opciones);
await using var transaccion = await db.Database.BeginTransactionAsync();
var permisos = new Dictionary<string, string>
{
    ["CLIENTES.GESTIONAR"] = "Administrar clientes",
    ["HABITACIONES.GESTIONAR"] = "Administrar habitaciones y tarifas",
    ["RESERVACIONES.GESTIONAR"] = "Administrar reservaciones",
    ["ESTADIAS.GESTIONAR"] = "Gestionar check-in y check-out",
    ["SOLICITUDES.GESTIONAR"] = "Gestionar solicitudes de servicio",
    ["SOLICITUDES.ATENDER"] = "Atender solicitudes asignadas",
    ["REPORTES.VER"] = "Consultar reportes",
    ["PEDIDOS.GESTIONAR"] = "Gestionar pedidos del restaurante"
};
foreach (var (codigo, descripcion) in permisos)
    if (!await db.Permisos.AnyAsync(p => p.Codigo == codigo))
        db.Permisos.Add(new Permiso { Codigo = codigo, Descripcion = descripcion });
await db.SaveChangesAsync();

var cuentas = new[]
{
    (Usuario: "hotel.local.admin", Rol: "Administrador", Nombre: "Administración", Permisos: Array.Empty<string>()),
    (Usuario: "hotel.local.huesped", Rol: "Huesped", Nombre: "Huésped", Permisos: Array.Empty<string>()),
    (Usuario: "hotel.local.mesero", Rol: "Restaurante", Nombre: "Mesero", Permisos: new[] { "PEDIDOS.GESTIONAR" }),
    (Usuario: "hotel.local.camarista", Rol: "Servicios", Nombre: "Camarista", Permisos: new[] { "SOLICITUDES.ATENDER" })
};
var carpetaPrivada = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Codex", "HotelHub-local");
Directory.CreateDirectory(carpetaPrivada);
var archivoCuentas = Path.Combine(carpetaPrivada, "cuentas-prueba.json");
var credenciales = File.Exists(archivoCuentas)
    ? JsonSerializer.Deserialize<Dictionary<string, string>>(await File.ReadAllTextAsync(archivoCuentas))!
    : new Dictionary<string, string>();
foreach (var cuenta in cuentas)
{
    var rol = await db.Roles.Include(r => r.Permisos).SingleAsync(r => r.Nombre == cuenta.Rol && r.Activo);
    foreach (var codigo in cuenta.Permisos)
    {
        var permiso = await db.Permisos.SingleAsync(p => p.Codigo == codigo);
        if (!rol.Permisos.Any(p => p.Id == permiso.Id))
            rol.Permisos.Add(permiso);
    }
    var email = cuenta.Usuario + "@example.invalid";
    var usuario = await db.Usuarios.SingleOrDefaultAsync(u => u.NombreUsuario == cuenta.Usuario);
    if (usuario is not null)
    {
        if (usuario.Email != email)
            throw new InvalidOperationException("Ya existe una cuenta con ese identificador que no pertenece a esta preparación local.");
        continue;
    }
    var contrasena = Convert.ToHexString(RandomNumberGenerator.GetBytes(18)) + "!a7";
    var persona = new Persona { Nombres = cuenta.Nombre, Apellidos = "Prueba local", EmailContacto = email };
    usuario = new Usuario
    {
        Persona = persona,
        NombreUsuario = cuenta.Usuario,
        Email = email,
        Activo = true, FechaCreacionUtc = DateTime.UtcNow, Rols = new List<Role> { rol }
    };
    usuario.PasswordHash = new PasswordHasher<Usuario>().HashPassword(usuario, contrasena);
    db.Usuarios.Add(usuario);
    if (cuenta.Rol == "Huesped")
        db.Clientes.Add(new Cliente { Persona = persona, Activo = true, FechaRegistroUtc = DateTime.UtcNow });
    credenciales[cuenta.Usuario] = contrasena;
}
await db.SaveChangesAsync();
await transaccion.CommitAsync();
await File.WriteAllTextAsync(archivoCuentas, JsonSerializer.Serialize(credenciales, new JsonSerializerOptions { WriteIndented = true }));
Console.WriteLine("Entorno local preparado. No se modificaron contraseñas de usuarios existentes.");
Console.WriteLine("Conexión y JWT guardados en User Secrets de la API.");
Console.WriteLine("Credenciales de prueba guardadas fuera del repositorio: " + archivoCuentas);

/// <summary>Lee argumentos sencillos de la herramienta sin registrar valores sensibles.</summary>
string? Argumento(string nombre)
{
    var indice = Array.IndexOf(args, nombre);
    return indice >= 0 && indice + 1 < args.Length ? args[indice + 1] : null;
}
