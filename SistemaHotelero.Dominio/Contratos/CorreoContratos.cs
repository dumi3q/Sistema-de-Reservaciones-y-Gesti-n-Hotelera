namespace SistemaHotelero.Dominio.Contratos;

/// <summary>Mensaje preparado por el caso de uso; los adjuntos no se guardan en directorios públicos.</summary>
public sealed record MensajeCorreo(string Destinatario, string Asunto, string Cuerpo,
    byte[]? Adjunto = null, string? NombreAdjunto = null);

/// <summary>Datos internos del desafío, separados de las respuestas HTTP.</summary>
public sealed record DesafioCorreo(int UsuarioId, string Email, string Nombre, Guid Desafio,
    byte[]? Hash, DateTime? ExpiraUtc, DateTime? UltimoEnvioUtc, int Intentos,
    bool Verificada, bool UsuarioActivo, byte[] Version);

/// <summary>Resultado público sin el código de verificación.</summary>
public sealed record EnvioVerificacion(bool Enviado, int EsperaSegundos, string Mensaje);
