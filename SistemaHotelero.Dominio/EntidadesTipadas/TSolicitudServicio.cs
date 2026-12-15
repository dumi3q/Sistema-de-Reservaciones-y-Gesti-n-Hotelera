namespace SistemaHotelero.Dominio.EntidadesTipadas;

public class TSolicitudServicio
{
    public int Id { get; set; }
    /// <summary>Versión opaca de SQL Server para detectar cambios hechos desde otra pantalla.</summary>
    public string Version { get; set; } = string.Empty;
    public int HabitacionId { get; set; }
    public string? Habitacion { get; set; }          // "A-101"
    public int? EstadiaId { get; set; }
    public int TipoSolicitudId { get; set; }
    public string? TipoSolicitudNombre { get; set; }

    // Ver Enumeraciones.AreaSolicitud
    public byte Area { get; set; }
    public string? AreaNombre { get; set; }

    public string Descripcion { get; set; } = null!;

    // Ver Enumeraciones.PrioridadSolicitud y EstadoSolicitud
    public byte Prioridad { get; set; }
    public byte Estado { get; set; }
    public string? EstadoNombre { get; set; }

    public int SolicitadoPorUsuarioId { get; set; }
    public string? SolicitadoPor { get; set; }
    public int? AsignadoAUsuarioId { get; set; }
    public string? AsignadoA { get; set; }

    public DateTime FechaSolicitudUtc { get; set; }
    public DateTime? FechaPreferidaUtc { get; set; }
    public DateTime? FechaAsignacionUtc { get; set; }
    public DateTime? FechaInicioUtc { get; set; }
    public DateTime? FechaCompletadaUtc { get; set; }
    public string? ComentarioCierre { get; set; }

    // Pasó el tiempo objetivo del tipo y todavía no se completa ni se canceló
    public bool Atrasada { get; set; }

    public List<THistorialSolicitud> Historial { get; set; } = new();
}

public class THistorialSolicitud
{
    public int Id { get; set; }
    public int UsuarioId { get; set; }
    public byte? EstadoAnterior { get; set; }
    public byte EstadoNuevo { get; set; }
    public DateTime FechaUtc { get; set; }
    public string? Comentario { get; set; }
}

public class TTipoSolicitud
{
    public int Id { get; set; }
    public string Nombre { get; set; } = null!;
    public string? Descripcion { get; set; }
    public byte Area { get; set; }
    public short TiempoObjetivoMinutos { get; set; }
    public bool Activo { get; set; }
}
