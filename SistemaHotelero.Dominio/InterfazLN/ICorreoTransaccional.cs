using SistemaHotelero.Dominio.Contratos;

namespace SistemaHotelero.Dominio.InterfazLN;

/// <summary>Abstrae SMTP y el buzón privado de pruebas; no permite publicar secretos en HTTP.</summary>
public interface ICorreoTransaccional
{
    bool Disponible { get; }
    Task<bool> EnviarAsync(MensajeCorreo mensaje, CancellationToken ct);
}

/// <summary>Genera códigos y deriva sus huellas con una clave que permanece en el servidor.</summary>
public interface ICodigosCorreo
{
    string Crear();
    byte[] Huella(Guid desafio, string email, string codigo);
    bool Coincide(byte[]? almacenada, byte[] calculada);
}
