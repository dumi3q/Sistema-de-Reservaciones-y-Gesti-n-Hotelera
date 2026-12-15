using System.Data;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Dominio.Enumeraciones;
using SistemaHotelero.Dominio.InterfazLN;

namespace SistemaHotelero.API.Controllers.Servicios;

/// <summary>Entrega avisos pendientes y adjunta la factura emitida; nunca regenera sus importes.</summary>
public sealed class NotificacionesCorreoServicio(IServiceScopeFactory alcances, IConfiguration config,
    ILogger<NotificacionesCorreoServicio> logger) : BackgroundService
{
    /// <summary>Procesa la cola en segundo plano sin detener la API por un fallo temporal de correo.</summary>
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!config.GetValue("Correo:Activo", false)) return;
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(20));
        do
        {
            try
            {
                // Un lote corto evita que una factura espere detrás de varios avisos de reserva.
                for (var i = 0; i < 10 && !stoppingToken.IsCancellationRequested; i++)
                    if (!await ProcesarAsync(stoppingToken)) break;
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception ex) { logger.LogError(ex, "No se pudo procesar la cola de correos del hotel."); }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    /// <summary>Bloquea el aviso durante su entrega para que dos instancias no lo envíen al mismo tiempo.</summary>
    private async Task<bool> ProcesarAsync(CancellationToken ct)
    {
        await using var scope = alcances.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<HotelContext>();
        var correo = scope.ServiceProvider.GetRequiredService<ICorreoTransaccional>();
        if (!correo.Disponible) return false;
        var desde = config.GetValue<DateTime?>("Correo:EnviarDesdeUtc");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        var aviso = await db.NotificacionesCorreos
            .FromSqlRaw("SELECT * FROM dbo.NotificacionesCorreo WITH (UPDLOCK, ROWLOCK)")
            .Include(a => a.Reservacion).Include(a => a.Factura).ThenInclude(f => f!.DetalleFacturas)
            .Where(a => a.Estado == (byte)EstadoCorreo.Pendiente && a.Intentos < 3
                && (desde == null || a.FechaCreacionUtc >= desde))
            .OrderBy(a => a.Intentos).ThenBy(a => a.FechaCreacionUtc).ThenBy(a => a.Id).FirstOrDefaultAsync(ct);
        if (aviso is null) return false;
        aviso.Intentos++;
        var (asunto, cuerpo) = Contenido(aviso);
        byte[]? pdf = null;
        if (aviso.Tipo == (byte)TipoNotificacionCorreo.FacturaPagada)
        {
            if (aviso.Factura is null || aviso.Factura.Estado != 1)
            {
                aviso.Estado = (byte)EstadoCorreo.Fallido;
                aviso.UltimoError = "La factura ya no está disponible para envío.";
                await db.SaveChangesAsync(ct);
                await tx.CommitAsync(ct);
                return true;
            }
            pdf = scope.ServiceProvider.GetRequiredService<IGeneradorFacturaPdf>().Generar(aviso.Factura);
        }
        var enviado = await correo.EnviarAsync(new MensajeCorreo(aviso.Destinatario, asunto, cuerpo,
            pdf, pdf is null ? null : "Factura-" + aviso.Factura!.Numero + ".pdf"), ct);
        aviso.Estado = enviado ? (byte)EstadoCorreo.Enviado
            : aviso.Intentos >= 3 ? (byte)EstadoCorreo.Fallido : (byte)EstadoCorreo.Pendiente;
        aviso.FechaEnvioUtc = enviado ? DateTime.UtcNow : null;
        aviso.UltimoError = enviado ? null : "No se pudo entregar el mensaje; revisá la configuración de correo.";
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return true;
    }

    /// <summary>Prepara contenido legible sin incorporar contraseñas, códigos de habitación o datos de tarjeta.</summary>
    private static (string Asunto, string Cuerpo) Contenido(NotificacionesCorreo aviso) => (TipoNotificacionCorreo)aviso.Tipo switch
    {
        TipoNotificacionCorreo.ReservaConfirmada => ("Reservación confirmada en HotelHub",
            $"Tu reservación {aviso.Reservacion?.Codigo ?? aviso.ReservacionId?.ToString()} fue confirmada. Gracias por elegirnos."),
        TipoNotificacionCorreo.Cancelacion => ("Reservación cancelada en HotelHub",
            $"La reservación {aviso.Reservacion?.Codigo ?? aviso.ReservacionId?.ToString()} fue cancelada. Contactá al hotel si necesitás ayuda."),
        TipoNotificacionCorreo.FacturaPagada => ("Tu factura de HotelHub",
            $"Adjuntamos la factura {aviso.Factura?.Numero} en PDF. Gracias por tu visita."),
        _ => ("Actualización de HotelHub", "Hay una actualización disponible en tu cuenta.")
    };
}
