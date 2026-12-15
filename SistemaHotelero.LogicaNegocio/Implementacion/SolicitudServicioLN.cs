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
    public class SolicitudServicioLN : BaseLN<SolicitudServicioLN>, ISolicitudServicioLN
    {
        private static readonly List<string> IncludesListado = new()
        {
            "Habitacion.Edificio",
            "TipoSolicitud",
            "SolicitadoPorUsuario.Persona",
            "AsignadoAusuario.Persona"
        };

        private static readonly List<string> IncludesDetalle = new(IncludesListado) { "HistorialSolicitudes" };

        public SolicitudServicioLN(
            IUnidadTrabajoEF unidadTrabajo,
            ILogger<SolicitudServicioLN> logger,
            IMapper mapper)
            : base(unidadTrabajo, mapper, logger)
        {
        }

        #region Consultas

        public async Task<Respuesta<IEnumerable<TTipoSolicitud>>> ListarTiposAsync()
        {
            try
            {
                var respuesta = await _unidadDeTrabajo.TTipoSolicitud.BuscarAsync(x => x.Activo);
                if (!respuesta.Success)
                    return Falla<IEnumerable<TTipoSolicitud>, IEnumerable<TiposSolicitud>>(respuesta);

                return Respuesta<IEnumerable<TTipoSolicitud>>.Ok(
                    _mapper.Map<IEnumerable<TTipoSolicitud>>(respuesta.Data).OrderBy(x => x.Area).ThenBy(x => x.Nombre));
            }
            catch (Exception ex)
            {
                return Excepcion<IEnumerable<TTipoSolicitud>>(ex, "Error al listar tipos de solicitud.");
            }
        }

        public async Task<Respuesta<IEnumerable<TSolicitudServicio>>> ListarAsync(clsFiltroSolicitud filtro)
        {
            var completada = (byte)EstadoSolicitud.Completada;

            return await BuscarAsync(
                x => (filtro.Estado == null || x.Estado == filtro.Estado)
                  && (filtro.Area == null || x.TipoSolicitud.Area == filtro.Area)
                  && (filtro.Prioridad == null || x.Prioridad == filtro.Prioridad)
                  && (filtro.HabitacionId == null || x.HabitacionId == filtro.HabitacionId)
                  && (filtro.AsignadoAUsuarioId == null || x.AsignadoAusuarioId == filtro.AsignadoAUsuarioId)
                  && (!filtro.SoloAbiertas || x.Estado < completada),
                "Error al listar solicitudes.");
        }

        public async Task<Respuesta<IEnumerable<TSolicitudServicio>>> ListarAsignadasAsync(int usuarioId, bool incluirCerradas = false)
        {
            var asignada = (byte)EstadoSolicitud.Asignada;
            var enProceso = (byte)EstadoSolicitud.EnProceso;

            return await BuscarAsync(
                x => x.AsignadoAusuarioId == usuarioId && (incluirCerradas || x.Estado == asignada || x.Estado == enProceso),
                "Error al listar las solicitudes asignadas.");
        }

        public async Task<Respuesta<IEnumerable<TSolicitudServicio>>> ListarPropiasAsync(int usuarioId)
            => await BuscarAsync(x => x.SolicitadoPorUsuarioId == usuarioId, "Error al listar sus solicitudes.");

        public async Task<Respuesta<TSolicitudServicio>> ObtenerAsync(int solicitudId)
        {
            try
            {
                var respuesta = await _unidadDeTrabajo.TSolicitudServicio.ObtenerEntidadAsync(
                    x => x.Id == solicitudId, IncludesDetalle);

                if (!respuesta.Success)
                    return Falla<TSolicitudServicio, SolicitudesServicio>(respuesta);

                if (respuesta.Data == null)
                    return Falla<TSolicitudServicio>("Solicitud no encontrada.", CodigosRespuesta.NoEncontrado);

                return Respuesta<TSolicitudServicio>.Ok(Mapear(respuesta.Data));
            }
            catch (Exception ex)
            {
                return Excepcion<TSolicitudServicio>(ex, $"Error al obtener la solicitud {solicitudId}.");
            }
        }

        private async Task<Respuesta<IEnumerable<TSolicitudServicio>>> BuscarAsync(
            System.Linq.Expressions.Expression<Func<SolicitudesServicio, bool>> predicado, string mensajeError)
        {
            try
            {
                var respuesta = await _unidadDeTrabajo.TSolicitudServicio.BuscarAsync(predicado, IncludesListado);
                if (!respuesta.Success)
                    return Falla<IEnumerable<TSolicitudServicio>, IEnumerable<SolicitudesServicio>>(respuesta);

                // Primero las urgentes y, dentro de cada prioridad, las más antiguas
                var datos = respuesta.Data!
                    .Select(Mapear)
                    .OrderByDescending(x => x.Prioridad)
                    .ThenBy(x => x.FechaSolicitudUtc)
                    .ToList();

                return Respuesta<IEnumerable<TSolicitudServicio>>.Ok(datos);
            }
            catch (Exception ex)
            {
                return Excepcion<IEnumerable<TSolicitudServicio>>(ex, mensajeError);
            }
        }

        #endregion

        #region Crear

        // El huésped solo pide servicio para la habitación donde tiene una estadía activa
        public async Task<Respuesta<TSolicitudServicio>> CrearPropiaAsync(clsNuevaSolicitud datos, int usuarioId)
        {
            try
            {
                var estadia = await BuscarEstadiaActivaAsync(datos.HabitacionId);
                if (!estadia.Success)
                    return Falla<TSolicitudServicio, Estadia?>(estadia);

                if (estadia.Data == null)
                    return Falla<TSolicitudServicio>(
                        "Solo puede pedir servicio para la habitación donde está hospedado.", CodigosRespuesta.NoPermitido);

                var usuario = await _unidadDeTrabajo.TUsuario.ObtenerEntidadAsync(x => x.Id == usuarioId && x.Activo);
                if (!usuario.Success)
                    return Falla<TSolicitudServicio, Usuario>(usuario);

                // Propiedad: la persona del usuario debe ser el cliente de esa reserva
                var cliente = estadia.Data.ReservacionHabitacion.Reservacion.Cliente;
                if (usuario.Data == null || cliente == null || cliente.PersonaId != usuario.Data.PersonaId)
                    return Falla<TSolicitudServicio>(
                        "Solo puede pedir servicio para la habitación donde está hospedado.", CodigosRespuesta.NoPermitido);

                return await CrearAsync(datos, usuarioId, estadia.Data.Id);
            }
            catch (Exception ex)
            {
                return Excepcion<TSolicitudServicio>(ex, "Error al crear la solicitud.");
            }
        }

        // El personal puede crear solicitudes sin estadía (por ejemplo, mantenimiento preventivo)
        public async Task<Respuesta<TSolicitudServicio>> CrearPorPersonalAsync(clsNuevaSolicitud datos, int usuarioId)
        {
            try
            {
                var estadia = await BuscarEstadiaActivaAsync(datos.HabitacionId);
                if (!estadia.Success)
                    return Falla<TSolicitudServicio, Estadia?>(estadia);

                return await CrearAsync(datos, usuarioId, estadia.Data?.Id);
            }
            catch (Exception ex)
            {
                return Excepcion<TSolicitudServicio>(ex, "Error al crear la solicitud.");
            }
        }

        private async Task<Respuesta<TSolicitudServicio>> CrearAsync(clsNuevaSolicitud datos, int usuarioId, int? estadiaId)
        {
            var descripcion = datos.Descripcion?.Trim() ?? string.Empty;
            if (descripcion.Length == 0 || descripcion.Length > 500)
                return Falla<TSolicitudServicio>("Describa lo que necesita (máximo 500 caracteres).");

            var prioridad = datos.Prioridad ?? (byte)PrioridadSolicitud.Media;
            if (!Enum.IsDefined(typeof(PrioridadSolicitud), prioridad))
                return Falla<TSolicitudServicio>("La prioridad debe ser 1 (Baja), 2 (Media) o 3 (Alta).");

            var ahora = DateTime.UtcNow;
            if (datos.FechaPreferidaUtc != null && datos.FechaPreferidaUtc < ahora.AddMinutes(-5))
                return Falla<TSolicitudServicio>("La fecha preferida no puede estar en el pasado.");

            var tipo = await _unidadDeTrabajo.TTipoSolicitud.ObtenerEntidadAsync(x => x.Id == datos.TipoSolicitudId);
            if (!tipo.Success)
                return Falla<TSolicitudServicio, TiposSolicitud>(tipo);
            if (tipo.Data == null || !tipo.Data.Activo)
                return Falla<TSolicitudServicio>("El tipo de solicitud no existe o está inactivo.");

            var habitacion = await _unidadDeTrabajo.THabitacion.ContarAsync(x => x.Id == datos.HabitacionId);
            if (!habitacion.Success)
                return Falla<TSolicitudServicio, int?>(habitacion);
            if (habitacion.Data == 0)
                return Falla<TSolicitudServicio>("Habitación no encontrada.", CodigosRespuesta.NoEncontrado);

            var solicitud = new SolicitudesServicio
            {
                HabitacionId = datos.HabitacionId,
                EstadiaId = estadiaId,
                TipoSolicitudId = datos.TipoSolicitudId,
                Descripcion = descripcion,
                Prioridad = prioridad,
                Estado = (byte)EstadoSolicitud.Pendiente,
                SolicitadoPorUsuarioId = usuarioId,
                FechaSolicitudUtc = ahora,
                FechaPreferidaUtc = datos.FechaPreferidaUtc
            };

            solicitud.HistorialSolicitudes.Add(new HistorialSolicitude
            {
                UsuarioId = usuarioId,
                EstadoAnterior = null,
                EstadoNuevo = (byte)EstadoSolicitud.Pendiente,
                FechaUtc = ahora,
                Comentario = "Solicitud creada"
            });

            var creada = await _unidadDeTrabajo.TSolicitudServicio.InsertarAsync(solicitud);
            if (!creada.Success)
                return Falla<TSolicitudServicio, SolicitudesServicio>(creada);

            return await ObtenerAsync(solicitud.Id);
        }

        private async Task<Respuesta<Estadia?>> BuscarEstadiaActivaAsync(int habitacionId)
        {
            var activa = (byte)EstadoEstadia.Activa;
            var respuesta = await _unidadDeTrabajo.TEstadia.ObtenerEntidadAsync(
                x => x.Estado == activa && x.CheckOutRealUtc == null && x.ReservacionHabitacion.HabitacionId == habitacionId,
                new List<string> { "ReservacionHabitacion.Reservacion.Cliente" });

            return respuesta.Success
                ? Respuesta<Estadia?>.Ok(respuesta.Data)
                : Falla<Estadia?, Estadia>(respuesta);
        }

        #endregion

        #region Cambios de estado

        public async Task<Respuesta<TSolicitudServicio>> AsignarAsync(int solicitudId, clsAsignacionSolicitud datos, int usuarioId)
        {
            try
            {
                var actual = await CargarAsync(solicitudId);
                if (!actual.Success)
                    return actual.Error!;

                var solicitud = actual.Data!;
                if (!VersionCoincide(solicitud, datos.VersionEsperada))
                    return Falla<TSolicitudServicio>("La solicitud cambió. Actualizá antes de continuar.", CodigosRespuesta.Conflicto);

                var estado = (EstadoSolicitud)solicitud.Estado;

                if (estado is not (EstadoSolicitud.Pendiente or EstadoSolicitud.Asignada))
                    return Falla<TSolicitudServicio>(
                        $"Solo se asignan solicitudes pendientes o ya asignadas (estado actual: {estado}).",
                        CodigosRespuesta.Conflicto);

                var asignado = await _unidadDeTrabajo.TUsuario.ObtenerEntidadAsync(x => x.Id == datos.AsignadoAUsuarioId && x.Activo
                    && x.Rols.Any(r => r.Activo && (r.Nombre == "Administrador"
                        || r.Permisos.Any(p => p.Codigo == "SOLICITUDES.ATENDER"))));
                if (!asignado.Success)
                    return Falla<TSolicitudServicio, Usuario>(asignado);
                if (asignado.Data == null || !asignado.Data.Activo)
                    return Falla<TSolicitudServicio>("Elegí personal activo con permiso para atender solicitudes.");

                if (solicitud.AsignadoAusuarioId == datos.AsignadoAUsuarioId)
                    return Falla<TSolicitudServicio>("La solicitud ya está asignada a ese usuario.");

                solicitud.AsignadoAusuarioId = datos.AsignadoAUsuarioId;
                solicitud.FechaAsignacionUtc = DateTime.UtcNow;

                var comentario = Limpiar(datos.Comentario)
                                 ?? $"{(estado == EstadoSolicitud.Asignada ? "Reasignada" : "Asignada")} a {asignado.Data.NombreUsuario}";

                return await GuardarCambioAsync(solicitud, EstadoSolicitud.Asignada, usuarioId, comentario);
            }
            catch (Exception ex)
            {
                return Excepcion<TSolicitudServicio>(ex, $"Error al asignar la solicitud {solicitudId}.");
            }
        }

        public async Task<Respuesta<TSolicitudServicio>> IniciarAsync(int solicitudId, int usuarioId, string? versionEsperada = null)
        {
            try
            {
                var actual = await CargarAsync(solicitudId);
                if (!actual.Success)
                    return actual.Error!;

                var solicitud = actual.Data!;
                if (!VersionCoincide(solicitud, versionEsperada))
                    return Falla<TSolicitudServicio>("La solicitud cambió. Actualizá antes de continuar.", CodigosRespuesta.Conflicto);


                if (solicitud.Estado != (byte)EstadoSolicitud.Asignada)
                    return Falla<TSolicitudServicio>(
                        $"Solo se inician solicitudes asignadas (estado actual: {(EstadoSolicitud)solicitud.Estado}).",
                        CodigosRespuesta.Conflicto);

                if (solicitud.AsignadoAusuarioId != usuarioId)
                    return Falla<TSolicitudServicio>("Esta solicitud está asignada a otra persona.", CodigosRespuesta.NoPermitido);

                solicitud.FechaInicioUtc = DateTime.UtcNow;

                return await GuardarCambioAsync(solicitud, EstadoSolicitud.EnProceso, usuarioId, "En proceso");
            }
            catch (Exception ex)
            {
                return Excepcion<TSolicitudServicio>(ex, $"Error al iniciar la solicitud {solicitudId}.");
            }
        }

        public async Task<Respuesta<TSolicitudServicio>> CompletarAsync(int solicitudId, string? comentario, int usuarioId, string? versionEsperada = null)
        {
            try
            {
                comentario = Limpiar(comentario);
                if (comentario != null && comentario.Length > 500)
                    return Falla<TSolicitudServicio>("El comentario admite máximo 500 caracteres.");

                var actual = await CargarAsync(solicitudId);
                if (!actual.Success)
                    return actual.Error!;

                var solicitud = actual.Data!;
                if (!VersionCoincide(solicitud, versionEsperada))
                    return Falla<TSolicitudServicio>("La solicitud cambió. Actualizá antes de continuar.", CodigosRespuesta.Conflicto);


                if (solicitud.Estado != (byte)EstadoSolicitud.EnProceso)
                    return Falla<TSolicitudServicio>(
                        $"Solo se completan solicitudes en proceso (estado actual: {(EstadoSolicitud)solicitud.Estado}).",
                        CodigosRespuesta.Conflicto);

                if (solicitud.AsignadoAusuarioId != usuarioId)
                    return Falla<TSolicitudServicio>("Esta solicitud está asignada a otra persona.", CodigosRespuesta.NoPermitido);

                solicitud.FechaCompletadaUtc = DateTime.UtcNow;
                solicitud.ComentarioCierre = comentario;

                return await GuardarCambioAsync(solicitud, EstadoSolicitud.Completada, usuarioId, comentario ?? "Completada");
            }
            catch (Exception ex)
            {
                return Excepcion<TSolicitudServicio>(ex, $"Error al completar la solicitud {solicitudId}.");
            }
        }

        public async Task<Respuesta<TSolicitudServicio>> CancelarAsync(int solicitudId, string? motivo, int usuarioId, bool esPersonal, string? versionEsperada = null)
        {
            try
            {
                motivo = Limpiar(motivo);
                if (motivo == null || motivo.Length > 500)
                    return Falla<TSolicitudServicio>("Indique el motivo de la cancelación (máximo 500 caracteres).");

                var actual = await CargarAsync(solicitudId);
                if (!actual.Success)
                    return actual.Error!;

                var solicitud = actual.Data!;
                if (!VersionCoincide(solicitud, versionEsperada))
                    return Falla<TSolicitudServicio>("La solicitud cambió. Actualizá antes de continuar.", CodigosRespuesta.Conflicto);

                var estado = (EstadoSolicitud)solicitud.Estado;

                if (!esPersonal && solicitud.SolicitadoPorUsuarioId != usuarioId)
                    return Falla<TSolicitudServicio>("Solo puede cancelar sus propias solicitudes.", CodigosRespuesta.NoPermitido);

                var permitido = esPersonal
                    ? estado is EstadoSolicitud.Pendiente or EstadoSolicitud.Asignada or EstadoSolicitud.EnProceso
                    : estado is EstadoSolicitud.Pendiente or EstadoSolicitud.Asignada;

                if (!permitido)
                    return Falla<TSolicitudServicio>($"No se puede cancelar una solicitud en estado {estado}.", CodigosRespuesta.Conflicto);

                solicitud.ComentarioCierre = motivo;

                return await GuardarCambioAsync(solicitud, EstadoSolicitud.Cancelada, usuarioId, motivo);
            }
            catch (Exception ex)
            {
                return Excepcion<TSolicitudServicio>(ex, $"Error al cancelar la solicitud {solicitudId}.");
            }
        }

        // Carga la solicitud para modificarla. Si falla, Error trae la respuesta lista para devolver.
        private async Task<(bool Success, SolicitudesServicio? Data, Respuesta<TSolicitudServicio>? Error)> CargarAsync(int solicitudId)
        {
            var respuesta = await _unidadDeTrabajo.TSolicitudServicio.ObtenerEntidadAsync(x => x.Id == solicitudId);

            if (!respuesta.Success)
                return (false, null, Falla<TSolicitudServicio, SolicitudesServicio>(respuesta));

            if (respuesta.Data == null)
                return (false, null, Falla<TSolicitudServicio>("Solicitud no encontrada.", CodigosRespuesta.NoEncontrado));

            return (true, respuesta.Data, null);
        }

        // El cambio de la solicitud y su historial se guardan en el mismo SaveChanges
        private async Task<Respuesta<TSolicitudServicio>> GuardarCambioAsync(
            SolicitudesServicio solicitud, EstadoSolicitud nuevo, int usuarioId, string? comentario)
        {
            var anterior = solicitud.Estado;
            solicitud.Estado = (byte)nuevo;

            var historial = await _unidadDeTrabajo.THistorialSolicitud.InsertarAsync(new HistorialSolicitude
            {
                SolicitudId = solicitud.Id,
                UsuarioId = usuarioId,
                EstadoAnterior = anterior,
                EstadoNuevo = (byte)nuevo,
                FechaUtc = DateTime.UtcNow,
                Comentario = comentario != null && comentario.Length > 300 ? comentario[..300] : comentario
            });

            if (!historial.Success)
                return Falla<TSolicitudServicio, HistorialSolicitude>(historial);

            return await ObtenerAsync(solicitud.Id);
        }

        /// <summary>Compara la versión que vio la pantalla con la fila actual antes de cambiar su estado.</summary>
        private static bool VersionCoincide(SolicitudesServicio solicitud, string? version)
            => version == null || version == Convert.ToBase64String(solicitud.RowVersion);

        private static string? Limpiar(string? texto)
            => string.IsNullOrWhiteSpace(texto) ? null : texto.Trim();

        #endregion

        #region Mapeo

        private static TSolicitudServicio Mapear(SolicitudesServicio s)
        {
            var estado = (EstadoSolicitud)s.Estado;
            var abierta = estado is EstadoSolicitud.Pendiente or EstadoSolicitud.Asignada or EstadoSolicitud.EnProceso;
            var minutosObjetivo = s.TipoSolicitud?.TiempoObjetivoMinutos ?? 0;

            return new TSolicitudServicio
            {
                Id = s.Id,
                Version = Convert.ToBase64String(s.RowVersion),
                HabitacionId = s.HabitacionId,
                Habitacion = s.Habitacion != null ? $"{s.Habitacion.Edificio?.Codigo}-{s.Habitacion.Numero}" : null,
                EstadiaId = s.EstadiaId,
                TipoSolicitudId = s.TipoSolicitudId,
                TipoSolicitudNombre = s.TipoSolicitud?.Nombre,
                Area = s.TipoSolicitud?.Area ?? 0,
                AreaNombre = s.TipoSolicitud != null ? ((AreaSolicitud)s.TipoSolicitud.Area).ToString() : null,
                Descripcion = s.Descripcion,
                Prioridad = s.Prioridad,
                Estado = s.Estado,
                EstadoNombre = estado.ToString(),
                SolicitadoPorUsuarioId = s.SolicitadoPorUsuarioId,
                SolicitadoPor = NombreUsuario(s.SolicitadoPorUsuario),
                AsignadoAUsuarioId = s.AsignadoAusuarioId,
                AsignadoA = NombreUsuario(s.AsignadoAusuario),
                FechaSolicitudUtc = s.FechaSolicitudUtc,
                FechaPreferidaUtc = s.FechaPreferidaUtc,
                FechaAsignacionUtc = s.FechaAsignacionUtc,
                FechaInicioUtc = s.FechaInicioUtc,
                FechaCompletadaUtc = s.FechaCompletadaUtc,
                ComentarioCierre = s.ComentarioCierre,
                Atrasada = abierta && minutosObjetivo > 0 && DateTime.UtcNow > s.FechaSolicitudUtc.AddMinutes(minutosObjetivo),
                Historial = s.HistorialSolicitudes
                    .OrderBy(h => h.FechaUtc).ThenBy(h => h.Id)
                    .Select(h => new THistorialSolicitud
                    {
                        Id = h.Id,
                        UsuarioId = h.UsuarioId,
                        EstadoAnterior = h.EstadoAnterior,
                        EstadoNuevo = h.EstadoNuevo,
                        FechaUtc = h.FechaUtc,
                        Comentario = h.Comentario
                    }).ToList()
            };
        }

        private static string? NombreUsuario(Usuario? usuario)
        {
            if (usuario == null)
                return null;

            return usuario.Persona != null
                ? $"{usuario.Persona.Nombres} {usuario.Persona.Apellidos}"
                : usuario.NombreUsuario;
        }

        #endregion
    }
}
