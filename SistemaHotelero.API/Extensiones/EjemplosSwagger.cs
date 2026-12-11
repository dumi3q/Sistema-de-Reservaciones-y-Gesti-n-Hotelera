using System.Text.Json.Nodes;
using Microsoft.OpenApi;
using SistemaHotelero.API.Controllers;
using Swashbuckle.AspNetCore.SwaggerGen;

namespace SistemaHotelero.API.Extensiones;

internal sealed class EjemplosSwagger : IOperationFilter
{
    public void Apply(OpenApiOperation operation, OperationFilterContext context)
    {
        var ejemplo = (context.MethodInfo.DeclaringType, context.MethodInfo.Name) switch
        {
            (var tipo, nameof(AuthController.Login)) when tipo == typeof(AuthController) =>
                """{"nombreUsuario":"huesped@example.com","contrasena":"CONTRASENA_DE_PRUEBA"}""",
            (var tipo, nameof(CredencialesController.Recuperar)) when tipo == typeof(CredencialesController) =>
                """{"email":"huesped@example.com"}""",
            (var tipo, nameof(CredencialesController.Restablecer)) when tipo == typeof(CredencialesController) =>
                """{"email":"huesped@example.com","codigo":"CODIGO_DEL_CORREO","nuevaContrasena":"CONTRASENA_NUEVA"}""",
            (var tipo, nameof(CredencialesController.Cambiar)) when tipo == typeof(CredencialesController) =>
                """{"contrasenaActual":"CONTRASENA_ACTUAL","nuevaContrasena":"CONTRASENA_NUEVA"}""",
            (var tipo, nameof(CuentaController.RegistrarPago)) when tipo == typeof(CuentaController) =>
                """{"monto":1000,"metodoPago":1,"claveIdempotencia":"c8a5bed0-c5a6-4c08-aba3-0ac64f5b0d11"}""",
            (var tipo, nameof(PedidoRestauranteController.Cancelar)) when tipo == typeof(PedidoRestauranteController) =>
                """{"motivo":"El huésped solicitó cancelar el pedido."}""",
            (var tipo, nameof(FacturaController.Anular)) when tipo == typeof(FacturaController) =>
                """{"motivo":"Se emitió con datos incorrectos del receptor."}""",
            _ => null
        };

        if (ejemplo is not null && operation.RequestBody is OpenApiRequestBody { Content: not null } body
            && body.Content.TryGetValue("application/json", out var json))
            json.Example = JsonNode.Parse(ejemplo);
    }
}
