using Microsoft.AspNetCore.Mvc;
using SistemaHotelero.Utilitarios;
using SistemaHotelero.API.Controllers.Servicios;

namespace SistemaHotelero.API.Extensiones;

public static class RespuestaHttpExtensiones
{
    // Convierte la Respuesta de la LN en el código HTTP que corresponde
    public static IActionResult Responder<T>(this ControllerBase controlador, Respuesta<T> resultado)
    {
        if (resultado.Success)
            return controlador.Ok(resultado);

        return resultado.Codigo switch
        {
            CodigosRespuesta.NoEncontrado => controlador.NotFound(resultado),
            CodigosRespuesta.Conflicto => controlador.Conflict(resultado),
            CodigosRespuesta.NoPermitido => controlador.StatusCode(StatusCodes.Status403Forbidden, resultado),
            CodigosRespuesta.Error => controlador.StatusCode(StatusCodes.Status500InternalServerError, resultado),
            _ => controlador.BadRequest(resultado)
        };
    }

    public static int? ObtenerUsuarioId(this ControllerBase controlador)
        => AccesoOperaciones.ObtenerUsuarioId(controlador.User);

    public static IActionResult SinUsuario(this ControllerBase controlador)
        => controlador.Unauthorized(Respuesta<object>.Fail("No se identificó al usuario.", CodigosRespuesta.NoPermitido));
}
