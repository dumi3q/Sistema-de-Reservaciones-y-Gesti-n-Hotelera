using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using SistemaHotelero.AccesoDatos.Contexto;
using SistemaHotelero.Dominio.Contratos;
using SistemaHotelero.Dominio.Entidades;
using SistemaHotelero.Dominio.InterfazAD;
using SistemaHotelero.Utilitarios;

namespace SistemaHotelero.AccesoDatos.Implementaciones;

/// <summary>Actualiza cada desafío de forma transaccional para impedir verificaciones o reenvíos simultáneos.</summary>
public sealed class VerificacionCorreoRepositorio(HotelContext db) : IVerificacionCorreoRepositorio
{
    /// <summary>Solo encuentra cuentas con un desafío creado por el registro público.</summary>
    public Task<DesafioCorreo?> BuscarAsync(string email, CancellationToken ct) =>
        db.Set<VerificacionCorreo>().AsNoTracking().Where(v => v.Email == email && v.Usuario.Email == v.Email)
            .Select(v => new DesafioCorreo(v.UsuarioId, v.Email, v.Usuario.Persona.Nombres, v.Desafio,
                v.CodigoHash, v.ExpiraUtc, v.UltimoEnvioUtc, v.Intentos, v.Verificada, v.Usuario.Activo, v.Version))
            .SingleOrDefaultAsync(ct);

    /// <summary>Un reenvío invalida el código anterior y admite como máximo un envío por minuto.</summary>
    public async Task<Respuesta<bool>> PrepararAsync(int usuarioId, Guid desafio, byte[] hash, DateTime ahora, CancellationToken ct)
    {
        try
        {
            await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var row = await db.Set<VerificacionCorreo>().Include(v => v.Usuario).SingleOrDefaultAsync(v => v.UsuarioId == usuarioId, ct);
            if (row is null || !row.Usuario.Activo || row.Verificada || row.Usuario.Email != row.Email)
                return Respuesta<bool>.Fail("No se pudo preparar la verificación.", CodigosRespuesta.Validacion);
            if (row.UltimoEnvioUtc > ahora.AddSeconds(-60))
                return Respuesta<bool>.Fail("Esperá un minuto antes de pedir otro código.", CodigosRespuesta.Conflicto);
            row.Desafio = desafio;
            row.CodigoHash = hash;
            row.ExpiraUtc = ahora.AddMinutes(10);
            row.UltimoEnvioUtc = ahora;
            row.Intentos = 0;
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return Respuesta<bool>.Ok(true);
        }
        catch (Exception ex) when (ex is DbUpdateConcurrencyException || ex is SqlException { Number: 1205 }
            || ex is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        { return Respuesta<bool>.Fail("La verificación cambió. Volvé a intentarlo.", CodigosRespuesta.Conflicto); }
    }

    /// <summary>Consume el código una sola vez y cuenta intentos incorrectos sin carreras entre peticiones.</summary>
    public async Task<Respuesta<bool>> ConfirmarAsync(int usuarioId, byte[] version, bool coincide, DateTime ahora, CancellationToken ct)
    {
        try
        {
            await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var row = await db.Set<VerificacionCorreo>().Include(v => v.Usuario).SingleOrDefaultAsync(v => v.UsuarioId == usuarioId, ct);
            if (row is null || !row.Usuario.Activo || row.Verificada || row.Usuario.Email != row.Email
                || row.ExpiraUtc is null || row.ExpiraUtc <= ahora || row.Intentos >= 5)
                return Respuesta<bool>.Fail("El código es inválido o venció. Solicitá uno nuevo.", CodigosRespuesta.Validacion);
            if (!row.Version.SequenceEqual(version))
                return Respuesta<bool>.Fail("Se generó otro código. Usá el más reciente.", CodigosRespuesta.Conflicto);
            row.Intentos++;
            if (coincide)
            {
                row.Verificada = true;
                row.VerificadaUtc = ahora;
                row.CodigoHash = null;
            }
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return coincide ? Respuesta<bool>.Ok(true)
                : Respuesta<bool>.Fail("El código es inválido o venció.", CodigosRespuesta.Validacion);
        }
        catch (Exception ex) when (ex is DbUpdateConcurrencyException || ex is SqlException { Number: 1205 }
            || ex is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        { return Respuesta<bool>.Fail("La verificación cambió. Volvé a consultarla.", CodigosRespuesta.Conflicto); }
    }
}
