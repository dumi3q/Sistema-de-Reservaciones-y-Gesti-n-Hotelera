using System.Net;
using System.Net.Mail;
using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.InterfazLN;

namespace SistemaHotelero.API.Controllers.Servicios;

/// <summary>Entrega mensajes por SMTP STARTTLS o en un buzón privado, disponible solo en Development.</summary>
public sealed class CorreoTransaccional(IConfiguration config, IHostEnvironment environment,
    ILogger<CorreoTransaccional> logger) : ICorreoTransaccional
{
    private bool BuzonPruebas => environment.IsDevelopment() && !string.IsNullOrWhiteSpace(config["Correo:DirectorioPruebas"]);
    public bool Disponible => config.GetValue("Correo:Activo", false)
        && MailAddress.TryCreate(config["Correo:Remitente"], out _)
        && (BuzonPruebas || (!string.IsNullOrWhiteSpace(config["Correo:Servidor"])
            && config.GetValue("Correo:Puerto", 587) is >= 1 and <= 65535
            && (string.IsNullOrWhiteSpace(config["Correo:Usuario"]) || !string.IsNullOrWhiteSpace(config["Correo:Contrasena"]))));

    /// <summary>No registra cuerpos, códigos ni credenciales; el buzón de pruebas jamás se habilita en Production.</summary>
    public async Task<bool> EnviarAsync(MensajeCorreo datos, CancellationToken ct)
    {
        if (!Disponible || !MailAddress.TryCreate(datos.Destinatario, out var destino)) return false;
        if (!BuzonPruebas && destino.Host.EndsWith(".invalid", StringComparison.OrdinalIgnoreCase)) return false;
        using var mensaje = new MailMessage(new MailAddress(config["Correo:Remitente"]!), destino)
        {
            Subject = datos.Asunto,
            Body = datos.Cuerpo,
            IsBodyHtml = false
        };
        if (datos.Adjunto is not null)
            mensaje.Attachments.Add(new Attachment(new MemoryStream(datos.Adjunto), datos.NombreAdjunto ?? "factura.pdf", "application/pdf"));
        using var smtp = new SmtpClient();
        if (BuzonPruebas)
        {
            var directory = Path.GetFullPath(config["Correo:DirectorioPruebas"]!);
            Directory.CreateDirectory(directory);
            smtp.DeliveryMethod = SmtpDeliveryMethod.SpecifiedPickupDirectory;
            smtp.PickupDirectoryLocation = directory;
        }
        else
        {
            smtp.Host = config["Correo:Servidor"]!;
            smtp.Port = config.GetValue("Correo:Puerto", 587);
            smtp.EnableSsl = true;
            smtp.UseDefaultCredentials = false;
            if (!string.IsNullOrWhiteSpace(config["Correo:Usuario"]))
                smtp.Credentials = new NetworkCredential(config["Correo:Usuario"], config["Correo:Contrasena"]);
        }
        using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limite.CancelAfter(TimeSpan.FromSeconds(15));
        try { await smtp.SendMailAsync(mensaje, limite.Token); return true; }
        catch (Exception ex) when (!ct.IsCancellationRequested && ex is SmtpException or OperationCanceledException or IOException)
        { logger.LogWarning("No se pudo entregar un correo transaccional."); return false; }
    }
}
