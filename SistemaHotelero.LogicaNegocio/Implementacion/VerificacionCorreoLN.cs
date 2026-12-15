using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.LogicaNegocio.Implementacion;

/// <summary>Aplica vencimiento y mensajes públicos; delega persistencia y SMTP mediante interfaces del dominio.</summary>
public sealed class VerificacionCorreoLN(IVerificacionCorreoRepositorio repositorio,
    ICodigosCorreo codigos, ICorreoTransaccional correo) : IVerificacionCorreoLN
{
    /// <summary>El código viaja solo al destinatario y nunca forma parte de la respuesta HTTP.</summary>
    public async Task<Respuesta<EnvioVerificacion>> EnviarAsync(string email, CancellationToken ct)
    {
        if (!correo.Disponible)
            return Respuesta<EnvioVerificacion>.Fail("El envío de correo no está disponible. Contactá al hotel.", CodigosRespuesta.Conflicto);
        var row = await repositorio.BuscarAsync(email.Trim(), ct);
        if (row is null || row.Verificada || !row.UsuarioActivo)
            return Respuesta<EnvioVerificacion>.Ok(new(false, 60, "Si hay una cuenta pendiente, recibirás un código."));
        var codigo = codigos.Crear();
        var desafio = Guid.NewGuid();
        var preparada = await repositorio.PrepararAsync(row.UsuarioId, desafio, codigos.Huella(desafio, row.Email, codigo), DateTime.UtcNow, ct);
        if (!preparada.Success) return Respuesta<EnvioVerificacion>.Fail(preparada.Error, preparada.Codigo!);
        var enviado = await correo.EnviarAsync(new(row.Email, "Verificá tu correo en HotelHub",
            $"Tu código de verificación es: {codigo}\n\nVence en 10 minutos. No compartás este código."), ct);
        return Respuesta<EnvioVerificacion>.Ok(new(enviado, 60, enviado
            ? "Enviamos un código a tu correo. Revisá también la carpeta de spam."
            : "La cuenta está creada, pero no se pudo entregar el correo. Podés pedir otro código en un minuto."));
    }

    /// <summary>Compara la huella en tiempo constante y entrega al repositorio la versión revisada.</summary>
    public async Task<Respuesta<bool>> ConfirmarAsync(string email, string codigo, CancellationToken ct)
    {
        var row = await repositorio.BuscarAsync(email.Trim(), ct);
        if (row is null) return Respuesta<bool>.Fail("El código es inválido o venció.", CodigosRespuesta.Validacion);
        return await repositorio.ConfirmarAsync(row.UsuarioId, row.Version,
            codigos.Coincide(row.Hash, codigos.Huella(row.Desafio, row.Email, codigo.Trim())), DateTime.UtcNow, ct);
    }
}
