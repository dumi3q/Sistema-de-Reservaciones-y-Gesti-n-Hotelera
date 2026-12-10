namespace SistemaHotelero.Dominio.EntidadesTipadas;

/* Ocupación de [Desde, Hasta): una "noche" es una habitación durante una fecha.
   Vendibles = habitaciones en servicio x días - noches bloqueadas.
   Ocupadas = noches de reservas Confirmadas, EnCurso o Finalizadas. */
public class TReporteOcupacion
{
    public DateOnly Desde { get; set; }
    public DateOnly Hasta { get; set; }
    public int Dias { get; set; }
    public int Habitaciones { get; set; }
    public int NochesVendibles { get; set; }
    public int NochesOcupadas { get; set; }
    public int NochesBloqueadas { get; set; }
    public decimal PorcentajeOcupacion { get; set; }

    public List<TOcupacionDia> PorDia { get; set; } = new();
    public List<TOcupacionGrupo> PorTipo { get; set; } = new();
    public List<TOcupacionGrupo> PorEdificio { get; set; } = new();
}

public class TOcupacionDia
{
    public DateOnly Fecha { get; set; }
    public int Vendibles { get; set; }
    public int Ocupadas { get; set; }
    public int Bloqueadas { get; set; }
    public decimal Porcentaje { get; set; }
}

public class TOcupacionGrupo
{
    public int Id { get; set; }
    public string Nombre { get; set; } = null!;
    public int Habitaciones { get; set; }
    public int NochesVendibles { get; set; }
    public int NochesOcupadas { get; set; }
    public decimal Porcentaje { get; set; }
}

/* Reservaciones cuya fecha de entrada cae en [Desde, Hasta).
   Noches, ingresos, tarifa y estancia se calculan solo con las efectivas:
   Confirmada, EnCurso o Finalizada (las pendientes todavía no son seguras).
   Ingresos = total de hospedaje con descuento e impuestos. */
public class TReporteReservaciones
{
    public DateOnly Desde { get; set; }
    public DateOnly Hasta { get; set; }
    public int Total { get; set; }
    public int Canceladas { get; set; }
    public decimal TasaCancelacion { get; set; }
    public int NochesVendidas { get; set; }
    public decimal Ingresos { get; set; }

    // Subtotal de hospedaje (antes de descuento e impuestos) / noches vendidas
    public decimal TarifaPromedioNoche { get; set; }
    public decimal EstanciaPromedioNoches { get; set; }

    public List<TCantidadPorEstado> PorEstado { get; set; } = new();
    public List<TReservasPorTipo> PorTipo { get; set; } = new();
}

public class TCantidadPorEstado
{
    public byte Estado { get; set; }
    public string Nombre { get; set; } = null!;
    public int Cantidad { get; set; }
}

public class TReservasPorTipo
{
    public int TipoHabitacionId { get; set; }
    public string Nombre { get; set; } = null!;
    public int Habitaciones { get; set; }   // líneas de reserva
    public int Noches { get; set; }
    public decimal Ingresos { get; set; }
}
