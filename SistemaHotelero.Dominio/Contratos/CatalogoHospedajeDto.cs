namespace SistemaHotelero.Dominio.Contratos;

/// <summary>Catálogo público; excluye ocupantes, bloqueos, historial y datos de operación.</summary>
public sealed class CatalogoHospedajeDto
{
    public List<EdificioPublicoDto> Edificios { get; init; } = [];
    public List<HabitacionPublicaDto> Habitaciones { get; init; } = [];
}

/// <summary>Edificio activo y cantidad de pisos configurada en SQL Server.</summary>
public sealed record EdificioPublicoDto(int Id, string Codigo, string Nombre, byte CantidadPisos, string? Descripcion);

/// <summary>Características comerciales de una habitación, sin afirmar disponibilidad.</summary>
public sealed class HabitacionPublicaDto
{
    public int Id { get; init; }
    public int EdificioId { get; init; }
    public string EdificioCodigo { get; init; } = "";
    public string Numero { get; init; } = "";
    public byte Piso { get; init; }
    public string Tipo { get; init; } = "";
    public string Descripcion { get; init; } = "";
    public byte Adultos { get; init; }
    public byte Ninos { get; init; }
    public byte Capacidad { get; init; }
    public decimal PrecioBase { get; init; }
    public List<string> Amenidades { get; init; } = [];
    public List<string> Fotos { get; init; } = [];
}
