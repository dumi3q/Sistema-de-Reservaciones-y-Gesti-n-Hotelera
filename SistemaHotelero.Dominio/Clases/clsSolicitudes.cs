namespace SistemaHotelero.Dominio.Clases;

// Cuerpo para crear una solicitud (huésped o personal)
public class clsNuevaSolicitud
{
    public int HabitacionId { get; set; }
    public int TipoSolicitudId { get; set; }
    public string Descripcion { get; set; } = null!;

    // 1 Baja, 2 Media, 3 Alta. Si no se envía: Media.
    public byte? Prioridad { get; set; }
    public DateTime? FechaPreferidaUtc { get; set; }
}

// Filtros opcionales de api/Solicitud/Listar
public class clsFiltroSolicitud
{
    public byte? Estado { get; set; }
    public byte? Area { get; set; }
    public byte? Prioridad { get; set; }
    public int? HabitacionId { get; set; }
    public int? AsignadoAUsuarioId { get; set; }
    public bool SoloAbiertas { get; set; }
}

public class clsAsignacionSolicitud
{
    public int AsignadoAUsuarioId { get; set; }
    public string? Comentario { get; set; }
}

public class clsComentarioSolicitud
{
    public string? Comentario { get; set; }
}
