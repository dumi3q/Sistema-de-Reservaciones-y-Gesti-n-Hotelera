using System.Globalization;
using System.Text;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Dominio.InterfazLN;

namespace SistemaHotelero.API.Controllers.Servicios;

/// <summary>Produce un PDF paginado con tipografía estándar y los importes históricos de la factura.</summary>
public sealed class GeneradorFacturaPdf : IGeneradorFacturaPdf
{
    /// <summary>Escapa el contenido como texto PDF; no interpreta HTML, enlaces o instrucciones del cliente.</summary>
    private static string Texto(string value) => value.Replace("\\", "\\\\").Replace("(", "\\(")
        .Replace(")", "\\)").Replace("\r", " ").Replace("\n", " ");
    /// <summary>Conserva la moneda utilizada por el sistema y un formato independiente del servidor.</summary>
    private static string Dinero(decimal value) => value.ToString("N2", CultureInfo.InvariantCulture) + " USD";

    /// <summary>Divide textos largos en renglones para conservar la legibilidad de conceptos y nombres.</summary>
    private static IEnumerable<string> Lineas(string texto, int ancho = 86)
    {
        var resto = texto.Replace("\r", " ").Replace("\n", " ");
        while (resto.Length > ancho)
        {
            var corte = resto.LastIndexOf(' ', ancho);
            if (corte < ancho / 2) corte = ancho;
            yield return resto[..corte];
            resto = resto[corte..].TrimStart();
        }
        yield return resto;
    }

    /// <summary>Construye páginas y referencias PDF a partir del documento emitido, sin recalcular precios.</summary>
    public byte[] Generar(Factura factura)
    {
        var rows = new List<string>
        {
            "Factura " + factura.Numero,
            "Emitida: " + DateTime.SpecifyKind(factura.FechaEmisionUtc, DateTimeKind.Utc).AddHours(-6).ToString("dd/MM/yyyy HH:mm"),
            "Cliente: " + factura.NombreReceptor,
            "Documento: " + factura.DocumentoReceptor,
            "Correo: " + factura.EmailReceptor,
            "",
            "DETALLE DE CONSUMOS",
            ""
        };
        foreach (var item in factura.DetalleFacturas.OrderBy(d => d.Id))
        {
            rows.AddRange(Lineas(item.Descripcion));
            rows.Add($"Cantidad: {item.Cantidad:0.##}   Precio: {Dinero(item.PrecioUnitario)}   Total: {Dinero(item.Total)}");
            rows.Add("");
        }
        rows.AddRange(new[] { "", "Subtotal: " + Dinero(factura.Subtotal), "Descuento: " + Dinero(factura.Descuento),
            "Impuestos: " + Dinero(factura.Impuestos), "TOTAL: " + Dinero(factura.Total), "", "Gracias por elegir HotelHub." });
        rows = rows.SelectMany(row => Lineas(row)).ToList();
        var pages = rows.Chunk(43).ToArray();
        var objects = new List<byte[]> { Array.Empty<byte>(), Array.Empty<byte>() };
        var font = 3;
        objects.Add(Encoding.Latin1.GetBytes("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
        var kids = new List<int>();
        for (var i = 0; i < pages.Length; i++)
        {
            var content = new StringBuilder("q 0.188 0.294 0.239 rg 0 744 612 48 re f Q\nBT /F1 20 Tf 1 1 1 rg 40 760 Td (HOTELHUB) Tj ET\n");
            content.Append("BT /F1 10 Tf 0.15 0.20 0.17 rg 14 TL 40 720 Td\n");
            foreach (var line in pages[i]) content.Append('(').Append(Texto(line)).Append(") Tj T*\n");
            content.Append("ET\nBT /F1 9 Tf 0.4 0.4 0.4 rg 40 32 Td (Documento interno del hotel - Página ")
                .Append(i + 1).Append(" de ").Append(pages.Length).Append(") Tj ET\n");
            var bytes = Encoding.Latin1.GetBytes(content.ToString());
            var pageId = objects.Count + 1;
            var streamId = pageId + 1;
            kids.Add(pageId);
            objects.Add(Encoding.Latin1.GetBytes($"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 {font} 0 R >> >> /Contents {streamId} 0 R >>"));
            objects.Add(Encoding.Latin1.GetBytes($"<< /Length {bytes.Length} >>\nstream\n").Concat(bytes)
                .Concat(Encoding.ASCII.GetBytes("endstream")).ToArray());
        }
        objects[0] = Encoding.ASCII.GetBytes("<< /Type /Catalog /Pages 2 0 R >>");
        objects[1] = Encoding.ASCII.GetBytes($"<< /Type /Pages /Count {kids.Count} /Kids [{string.Join(" ", kids.Select(k => $"{k} 0 R"))}] >>");
        using var output = new MemoryStream();
        void Put(string text) => output.Write(Encoding.Latin1.GetBytes(text));
        Put("%PDF-1.4\n");
        var offsets = new List<long> { 0 };
        for (var i = 0; i < objects.Count; i++)
        {
            offsets.Add(output.Position);
            Put($"{i + 1} 0 obj\n");
            output.Write(objects[i]);
            Put("\nendobj\n");
        }
        var xref = output.Position;
        Put($"xref\n0 {offsets.Count}\n0000000000 65535 f \n");
        foreach (var offset in offsets.Skip(1)) Put(offset.ToString("D10", CultureInfo.InvariantCulture) + " 00000 n \n");
        Put($"trailer\n<< /Size {offsets.Count} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n");
        return output.ToArray();
    }
}
