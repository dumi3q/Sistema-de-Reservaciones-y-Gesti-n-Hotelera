using System.Security.Cryptography;
using System.Text;
using SistemaHotelero.Dominio.InterfazLN;

namespace SistemaHotelero.API.Controllers.Servicios;

/// <summary>Deriva una clave separada del secreto del servidor y protege las huellas de códigos cortos.</summary>
public sealed class CodigosCorreo(IConfiguration config) : ICodigosCorreo
{
    public string Crear() => RandomNumberGenerator.GetInt32(1000000).ToString("D6");

    /// <summary>Incluye el desafío y el destinatario para que un código no sirva para otra cuenta o reenvío.</summary>
    public byte[] Huella(Guid desafio, string email, string codigo)
    {
        var key = Convert.FromBase64String(config["Jwt:Key"] ?? throw new InvalidOperationException("Falta la clave del servidor."));
        var derivada = HMACSHA256.HashData(key, Encoding.UTF8.GetBytes("HotelHub.VerificacionCorreo.v1"));
        return HMACSHA256.HashData(derivada, Encoding.UTF8.GetBytes($"{desafio:N}:{email.ToUpperInvariant()}:{codigo}"));
    }

    public bool Coincide(byte[]? almacenada, byte[] calculada) =>
        almacenada is not null && CryptographicOperations.FixedTimeEquals(almacenada, calculada);
}
