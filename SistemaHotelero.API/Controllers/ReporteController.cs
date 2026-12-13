using Microsoft.AspNetCore.Authorization;
using SistemaHotelero.API.Controllers.Servicios;
using Microsoft.AspNetCore.Mvc;
using SistemaHotelero.API.Extensiones;
using SistemaHotelero.Dominio.Clases;
using SistemaHotelero.Dominio.InterfazLN;

namespace SistemaHotelero.API.Controllers;

// Reportes de hospedaje. Con el JWT del compañero 3 llevan la política Reportes.Ver.
[Route("api/[controller]")]
[ApiController]
[Authorize(Policy = PermisosHospedaje.Reportes)]
public class ReporteController : ControllerBase
{
    private readonly IReporteHospedajeLN _reporteLN;

    public ReporteController(IReporteHospedajeLN reporteLN)
    {
        _reporteLN = reporteLN;
    }

    // GET api/Reporte/Ocupacion?desde=2026-12-01&hasta=2027-01-01&edificioId=1&tipoHabitacionId=2
    [HttpGet("Ocupacion")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Ocupacion([FromQuery] clsFiltroReporte filtro)
        => this.Responder(await _reporteLN.OcupacionAsync(filtro));

    // GET api/Reporte/Reservaciones?desde=2026-12-01&hasta=2027-01-01
    [HttpGet("Reservaciones")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Reservaciones([FromQuery] clsFiltroReporte filtro)
        => this.Responder(await _reporteLN.ReservacionesAsync(filtro));
}
