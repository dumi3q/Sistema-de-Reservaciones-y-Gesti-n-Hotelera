using AutoMapper;
using Microsoft.Extensions.Logging;
using SistemaHotelero.Dominio.Clases;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Dominio.EntidadesTipadas;
using SistemaHotelero.Dominio.Enumeraciones;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Dominio.InterfazLN;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.LogicaNegocio.Implementacion
{
    public class ReporteHospedajeLN : BaseHospedajeLN<ReporteHospedajeLN>, IReporteHospedajeLN
    {
        private const int MaximoDiasReporte = 366;

        // List y no arreglo: en .NET 10, arreglo.Contains dentro de una consulta EF puede resolverse a Span
        private static readonly List<byte> EstadosEfectivos = new()
        {
            (byte)EstadoReservacion.Confirmada,
            (byte)EstadoReservacion.EnCurso,
            (byte)EstadoReservacion.Finalizada
        };

        public ReporteHospedajeLN(
            IUnidadTrabajoEF unidadTrabajo,
            ILogger<ReporteHospedajeLN> logger,
            IMapper mapper)
            : base(unidadTrabajo, mapper, logger)
        {
        }

        private static string? ValidarRango(clsFiltroReporte filtro)
        {
            if (filtro.Desde == default || filtro.Hasta == default)
                return "Indique las fechas desde y hasta.";

            if (filtro.Desde >= filtro.Hasta)
                return "La fecha hasta debe ser posterior a la fecha desde.";

            if (filtro.Hasta.DayNumber - filtro.Desde.DayNumber > MaximoDiasReporte)
                return $"El rango puede tener como máximo {MaximoDiasReporte} días.";

            return null;
        }

        private static decimal Porcentaje(int parte, int total)
            => total <= 0 ? 0 : Redondear(parte * 100m / total);

        #region Ocupación

        public async Task<Respuesta<TReporteOcupacion>> OcupacionAsync(clsFiltroReporte filtro)
        {
            try
            {
                var error = ValidarRango(filtro);
                if (error != null)
                    return Falla<TReporteOcupacion>(error);

                var desde = filtro.Desde;
                var hasta = filtro.Hasta;
                var fueraDeServicio = (byte)EstadoHabitacion.FueraDeServicio;

                // Inventario: habitaciones en servicio (con los filtros opcionales)
                var habitaciones = await _unidadDeTrabajo.THabitacion.BuscarAsync(
                    x => x.Estado != fueraDeServicio
                      && (filtro.EdificioId == null || x.EdificioId == filtro.EdificioId)
                      && (filtro.TipoHabitacionId == null || x.TipoHabitacionId == filtro.TipoHabitacionId),
                    new List<string> { "Edificio", "TipoHabitacion" });

                if (!habitaciones.Success)
                    return Falla<TReporteOcupacion, IEnumerable<Habitacione>>(habitaciones);

                var listaHabitaciones = habitaciones.Data!.ToList();
                var ids = listaHabitaciones.Select(x => x.Id).ToList();

                var noches = await _unidadDeTrabajo.TReservacionNoche.BuscarAsync(
                    x => x.Activa
                      && x.Fecha >= desde && x.Fecha < hasta
                      && ids.Contains(x.HabitacionId)
                      && EstadosEfectivos.Contains(x.ReservacionHabitacion.Reservacion.Estado));
                if (!noches.Success)
                    return Falla<TReporteOcupacion, IEnumerable<ReservacionNoch>>(noches);

                var bloqueos = await _unidadDeTrabajo.TBloqueoHabitacion.BuscarAsync(
                    x => x.Activo && x.FechaInicio < hasta && desde < x.FechaFin && ids.Contains(x.HabitacionId));
                if (!bloqueos.Success)
                    return Falla<TReporteOcupacion, IEnumerable<BloqueosHabitacion>>(bloqueos);

                var ocupadas = noches.Data!.Select(x => (x.HabitacionId, x.Fecha)).ToHashSet();

                // Una noche bloqueada que además está ocupada cuenta como ocupada
                var bloqueadas = new HashSet<(int, DateOnly)>();
                foreach (var bloqueo in bloqueos.Data!)
                {
                    var inicio = bloqueo.FechaInicio > desde ? bloqueo.FechaInicio : desde;
                    var fin = bloqueo.FechaFin < hasta ? bloqueo.FechaFin : hasta;

                    for (var fecha = inicio; fecha < fin; fecha = fecha.AddDays(1))
                        if (!ocupadas.Contains((bloqueo.HabitacionId, fecha)))
                            bloqueadas.Add((bloqueo.HabitacionId, fecha));
                }

                var reporte = new TReporteOcupacion
                {
                    Desde = desde,
                    Hasta = hasta,
                    Dias = hasta.DayNumber - desde.DayNumber,
                    Habitaciones = listaHabitaciones.Count
                };

                // Acumuladores por tipo y por edificio: (vendibles, ocupadas)
                var porTipo = new Dictionary<int, (int Vendibles, int Ocupadas)>();
                var porEdificio = new Dictionary<int, (int Vendibles, int Ocupadas)>();

                for (var fecha = desde; fecha < hasta; fecha = fecha.AddDays(1))
                {
                    var dia = new TOcupacionDia { Fecha = fecha };

                    foreach (var habitacion in listaHabitaciones)
                    {
                        var clave = (habitacion.Id, fecha);
                        var estaBloqueada = bloqueadas.Contains(clave);
                        var estaOcupada = ocupadas.Contains(clave);

                        if (estaBloqueada)
                        {
                            dia.Bloqueadas++;
                            continue;
                        }

                        dia.Vendibles++;
                        if (estaOcupada)
                            dia.Ocupadas++;

                        Sumar(porTipo, habitacion.TipoHabitacionId, estaOcupada);
                        Sumar(porEdificio, habitacion.EdificioId, estaOcupada);
                    }

                    dia.Porcentaje = Porcentaje(dia.Ocupadas, dia.Vendibles);
                    reporte.PorDia.Add(dia);
                }

                reporte.NochesVendibles = reporte.PorDia.Sum(x => x.Vendibles);
                reporte.NochesOcupadas = reporte.PorDia.Sum(x => x.Ocupadas);
                reporte.NochesBloqueadas = reporte.PorDia.Sum(x => x.Bloqueadas);
                reporte.PorcentajeOcupacion = Porcentaje(reporte.NochesOcupadas, reporte.NochesVendibles);

                reporte.PorTipo = listaHabitaciones
                    .GroupBy(x => x.TipoHabitacionId)
                    .Select(g => Grupo(g.Key, g.First().TipoHabitacion.Nombre, g.Count(), porTipo))
                    .OrderByDescending(x => x.Porcentaje)
                    .ToList();

                reporte.PorEdificio = listaHabitaciones
                    .GroupBy(x => x.EdificioId)
                    .Select(g => Grupo(g.Key, g.First().Edificio.Nombre, g.Count(), porEdificio))
                    .OrderBy(x => x.Nombre)
                    .ToList();

                return Respuesta<TReporteOcupacion>.Ok(reporte);
            }
            catch (Exception ex)
            {
                return Excepcion<TReporteOcupacion>(ex, "Error al generar el reporte de ocupación.");
            }
        }

        private static void Sumar(Dictionary<int, (int Vendibles, int Ocupadas)> acumulado, int clave, bool ocupada)
        {
            acumulado.TryGetValue(clave, out var actual);
            acumulado[clave] = (actual.Vendibles + 1, actual.Ocupadas + (ocupada ? 1 : 0));
        }

        private static TOcupacionGrupo Grupo(
            int id, string nombre, int habitaciones, Dictionary<int, (int Vendibles, int Ocupadas)> acumulado)
        {
            acumulado.TryGetValue(id, out var valores);

            return new TOcupacionGrupo
            {
                Id = id,
                Nombre = nombre,
                Habitaciones = habitaciones,
                NochesVendibles = valores.Vendibles,
                NochesOcupadas = valores.Ocupadas,
                Porcentaje = Porcentaje(valores.Ocupadas, valores.Vendibles)
            };
        }

        #endregion

        #region Reservaciones

        public async Task<Respuesta<TReporteReservaciones>> ReservacionesAsync(clsFiltroReporte filtro)
        {
            try
            {
                var error = ValidarRango(filtro);
                if (error != null)
                    return Falla<TReporteReservaciones>(error);

                var desde = filtro.Desde;
                var hasta = filtro.Hasta;

                var respuesta = await _unidadDeTrabajo.TReservacion.BuscarAsync(
                    x => x.FechaInicio >= desde && x.FechaInicio < hasta,
                    new List<string> { "ReservacionHabitaciones.Habitacion.TipoHabitacion" });

                if (!respuesta.Success)
                    return Falla<TReporteReservaciones, IEnumerable<Reservacione>>(respuesta);

                // Con filtro de edificio o tipo solo cuentan las líneas (habitaciones) que coinciden
                bool Coincide(ReservacionHabitacione linea) =>
                    (filtro.EdificioId == null || linea.Habitacion.EdificioId == filtro.EdificioId)
                    && (filtro.TipoHabitacionId == null || linea.Habitacion.TipoHabitacionId == filtro.TipoHabitacionId);

                var reservas = respuesta.Data!
                    .Select(r => new { Reserva = r, Lineas = r.ReservacionHabitaciones.Where(Coincide).ToList() })
                    .Where(x => x.Lineas.Count > 0)
                    .ToList();

                var efectivas = reservas.Where(x => EstadosEfectivos.Contains(x.Reserva.Estado)).ToList();
                var lineasEfectivas = efectivas.SelectMany(x => x.Lineas).ToList();

                static int Noches(ReservacionHabitacione l) => l.FechaFin.DayNumber - l.FechaInicio.DayNumber;

                var reporte = new TReporteReservaciones
                {
                    Desde = desde,
                    Hasta = hasta,
                    Total = reservas.Count,
                    Canceladas = reservas.Count(x => x.Reserva.Estado == (byte)EstadoReservacion.Cancelada),
                    NochesVendidas = lineasEfectivas.Sum(Noches),
                    Ingresos = lineasEfectivas.Sum(x => x.Total)
                };

                reporte.TasaCancelacion = Porcentaje(reporte.Canceladas, reporte.Total);

                reporte.TarifaPromedioNoche = reporte.NochesVendidas == 0
                    ? 0
                    : Redondear(lineasEfectivas.Sum(x => x.Subtotal) / reporte.NochesVendidas);

                reporte.EstanciaPromedioNoches = efectivas.Count == 0
                    ? 0
                    : Redondear((decimal)efectivas.Average(x => x.Reserva.FechaFin.DayNumber - x.Reserva.FechaInicio.DayNumber));

                reporte.PorEstado = Enum.GetValues<EstadoReservacion>()
                    .Select(e => new TCantidadPorEstado
                    {
                        Estado = (byte)e,
                        Nombre = e.ToString(),
                        Cantidad = reservas.Count(x => x.Reserva.Estado == (byte)e)
                    })
                    .ToList();

                reporte.PorTipo = lineasEfectivas
                    .GroupBy(x => x.Habitacion.TipoHabitacionId)
                    .Select(g => new TReservasPorTipo
                    {
                        TipoHabitacionId = g.Key,
                        Nombre = g.First().Habitacion.TipoHabitacion.Nombre,
                        Habitaciones = g.Count(),
                        Noches = g.Sum(Noches),
                        Ingresos = g.Sum(x => x.Total)
                    })
                    .OrderByDescending(x => x.Ingresos)
                    .ToList();

                return Respuesta<TReporteReservaciones>.Ok(reporte);
            }
            catch (Exception ex)
            {
                return Excepcion<TReporteReservaciones>(ex, "Error al generar el reporte de reservaciones.");
            }
        }

        #endregion
    }
}
