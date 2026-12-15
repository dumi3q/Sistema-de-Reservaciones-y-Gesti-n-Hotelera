using SistemaHotelero.Dominio.Entidades;

namespace SistemaHotelero.Dominio.InterfazLN;

/// <summary>Genera el documento de la factura ya emitida, sin volver a calcular sus importes.</summary>
public interface IGeneradorFacturaPdf
{
    byte[] Generar(Factura factura);
}
