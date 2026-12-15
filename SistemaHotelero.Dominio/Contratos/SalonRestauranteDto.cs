namespace SistemaHotelero.Dominio.Contratos;

/// <summary>Mesa sin datos personales, apta para búsquedas públicas de disponibilidad.</summary>
public sealed record MesaDisponibleDto(int Id, string Numero, byte Capacidad, byte Ubicacion);
/// <summary>Reserva operativa y estados de pedidos que la lógica utiliza para construir el mapa.</summary>
public sealed record ServicioMesaDatos(int ReservacionMesaId, int MesaId, byte Estado, byte Personas,
    DateTime InicioUtc, string ClienteNombre, List<byte> EstadosPedidos, List<int> CuentaIds);
/// <summary>Datos de persistencia agrupados para evitar una consulta por mesa.</summary>
public sealed record SalonDatos(List<MesaDisponibleDto> Mesas, List<ServicioMesaDatos> Servicios, Dictionary<int, decimal> Saldos);
/// <summary>Estado calculado del salón; los identificadores son reales y no posiciones del plano.</summary>
public sealed record MesaSalonDto(int Id, string Numero, byte Capacidad, byte Ubicacion, string Estado,
    int? ReservacionMesaId, string? ClienteNombre, int Personas, int Minutos, List<int> CuentaIds, decimal Saldo);
