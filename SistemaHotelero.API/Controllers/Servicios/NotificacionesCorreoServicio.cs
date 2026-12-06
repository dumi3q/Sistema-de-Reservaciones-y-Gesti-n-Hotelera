using System.Data;

using System.Net;

using System.Net.Mail;

using Microsoft.EntityFrameworkCore;

using SistemaHotelero.AccesoDatos.Contexto;

using SistemaHotelero.Dominio.Entidades;

using SistemaHotelero.Dominio.Enumeraciones;

namespace SistemaHotelero.API.Controllers.Servicios;

public sealed class NotificacionesCorreoServicio : BackgroundService

{

    private const int MaximoIntentos = 3;

    private static readonly TimeSpan Intervalo = TimeSpan.FromSeconds(30);

    private static readonly TimeSpan LimiteEnvio = TimeSpan.FromSeconds(20);

    private readonly IServiceScopeFactory _alcances;

    private readonly IConfiguration _configuracion;

    private readonly ILogger<NotificacionesCorreoServicio> _logger;

    public NotificacionesCorreoServicio(

        IServiceScopeFactory alcances,

        IConfiguration configuracion,

        ILogger<NotificacionesCorreoServicio> logger)

    {

        _alcances = alcances;

        _configuracion = configuracion;

        _logger = logger;

    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)

    {

        var correo = _configuracion.GetSection("Correo");

        if (!correo.GetValue("Activo", false))

            return;

        var servidor = correo["Servidor"]?.Trim();

        var puerto = correo.GetValue("Puerto", 587);

        var usuario = correo["Usuario"];

        var contrasena = correo["Contrasena"];

        if (string.IsNullOrWhiteSpace(servidor) || puerto is < 1 or > 65535

            || !MailAddress.TryCreate(correo["Remitente"], out var remitente)

            || string.IsNullOrWhiteSpace(usuario) != string.IsNullOrWhiteSpace(contrasena))

        {

            _logger.LogWarning("Revisá la configuración SMTP de la sección Correo.");

            return;

        }

        using var temporizador = new PeriodicTimer(Intervalo);

        try

        {

            do

            {

                try

                {

                    await ProcesarPendienteAsync(

                        servidor, puerto, remitente, usuario, contrasena, stoppingToken);

                }

                catch (Exception error) when (!stoppingToken.IsCancellationRequested)

                {

                    _logger.LogError(

                        "Error al procesar la cola de correo: {TipoError}.",

                        error.GetType().Name);

                }

            }

            while (await temporizador.WaitForNextTickAsync(stoppingToken));

        }

        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)

        {

        }

    }

    private async Task ProcesarPendienteAsync(

        string servidor,

        int puerto,

        MailAddress remitente,

        string? usuario,

        string? contrasena,

        CancellationToken cancellationToken)

    {

        await using var alcance = _alcances.CreateAsyncScope();

        var contexto = alcance.ServiceProvider.GetRequiredService<HotelContext>();

        await using var transaccion = await contexto.Database

            .BeginTransactionAsync(IsolationLevel.ReadCommitted, cancellationToken);

        var aviso = await contexto.NotificacionesCorreos

            .FromSqlRaw("SELECT * FROM dbo.NotificacionesCorreo WITH (UPDLOCK, ROWLOCK)")

            .Include(item => item.Reservacion)

            .Include(item => item.Factura)

            .Where(item => item.Estado == (byte)EstadoCorreo.Pendiente

                && item.Intentos < MaximoIntentos)

            .OrderBy(item => item.Intentos)

            .ThenBy(item => item.FechaCreacionUtc)

            .ThenBy(item => item.Id)

            .FirstOrDefaultAsync(cancellationToken);

        if (aviso is null)

            return;

        aviso.Intentos++;

        if (!MailAddress.TryCreate(aviso.Destinatario, out var destinatario))

        {

            aviso.Estado = (byte)EstadoCorreo.Fallido;

            aviso.UltimoError = "La dirección del destinatario no es válida.";

        }

        else

        {

            var (asunto, cuerpo) = CrearContenido(aviso);

            using var mensaje = new MailMessage(remitente, destinatario)

            {

                Subject = asunto,

                Body = cuerpo,

                IsBodyHtml = false

            };

            using var smtp = new SmtpClient(servidor, puerto)

            {

                EnableSsl = true,

                UseDefaultCredentials = false

            };

            if (!string.IsNullOrWhiteSpace(usuario))

                smtp.Credentials = new NetworkCredential(usuario, contrasena);

            using var limite = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);

            limite.CancelAfter(LimiteEnvio);

            try

            {

                await smtp.SendMailAsync(mensaje, limite.Token);

                aviso.Estado = (byte)EstadoCorreo.Enviado;

                aviso.FechaEnvioUtc = DateTime.UtcNow;

                aviso.UltimoError = null;

            }

            catch (Exception error) when (

                !cancellationToken.IsCancellationRequested &&

                error is SmtpException or OperationCanceledException)

            {

                aviso.Estado = aviso.Intentos >= MaximoIntentos

                    ? (byte)EstadoCorreo.Fallido

                    : (byte)EstadoCorreo.Pendiente;

                aviso.UltimoError = error is SmtpException smtpError

                    ? $"Error SMTP ({smtpError.StatusCode})."

                    : "Se agotó el tiempo de espera del envío.";

            }

        }

        await contexto.SaveChangesAsync(cancellationToken);

        await transaccion.CommitAsync(cancellationToken);

    }

    private static (string Asunto, string Cuerpo) CrearContenido(NotificacionesCorreo aviso)

    {

        var codigo = aviso.Reservacion?.Codigo ?? aviso.ReservacionId?.ToString();

        var numeroFactura = aviso.Factura?.Numero ?? aviso.FacturaId?.ToString();

        return (TipoNotificacionCorreo)aviso.Tipo switch

        {

            TipoNotificacionCorreo.ReservaConfirmada => (

                "Reservación confirmada",

                $"Tu reservación {codigo} fue confirmada."),

            TipoNotificacionCorreo.Cancelacion => (

                "Reservación cancelada",

                $"Tu reservación {codigo} fue cancelada."),

            TipoNotificacionCorreo.FacturaPagada => (

                "Factura del hotel",

                $"La factura {numeroFactura} ya está disponible."),

            _ => ("Notificación del hotel", "Tenés una actualización en el sistema del hotel.")

        };

    }

}





