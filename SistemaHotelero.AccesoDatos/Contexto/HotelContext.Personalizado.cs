using Microsoft.EntityFrameworkCore;
using SistemaHotelero.Dominio.Entidades;

namespace SistemaHotelero.AccesoDatos.Contexto;

/// <summary>Configuración manual que se conserva al regenerar las entidades con scaffold.</summary>
public partial class HotelContext
{
    /// <summary>Conserva lecturas de avisos y usa SQL compatible con el trigger real de reservas y RowVersion.</summary>
    partial void OnModelCreatingPartial(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<VerificacionCorreo>(entity =>
        {
            entity.ToTable("VerificacionesCorreo");
            entity.HasKey(v => v.UsuarioId);
            entity.Property(v => v.Email).HasMaxLength(150);
            entity.Property(v => v.CodigoHash).HasMaxLength(32);
            entity.Property(v => v.Version).IsRowVersion();
            entity.HasOne(v => v.Usuario).WithOne().HasForeignKey<VerificacionCorreo>(v => v.UsuarioId)
                .OnDelete(DeleteBehavior.Restrict);
        });
        modelBuilder.Entity<LecturaNotificacion>(entity =>
        {
            entity.ToTable("LecturasNotificaciones");
            entity.HasKey(l => new { l.UsuarioId, l.Clave });
            entity.Property(l => l.Clave).HasMaxLength(120).IsUnicode(false);
            entity.Property(l => l.LeidaUtc).HasPrecision(0);
            entity.HasOne<Usuario>().WithMany().HasForeignKey(l => l.UsuarioId).OnDelete(DeleteBehavior.Restrict);
        });
        modelBuilder.Entity<Reservacione>().ToTable("Reservaciones", tabla =>
        {
            tabla.HasTrigger("TR_Reservaciones_Amenidades");
            tabla.UseSqlOutputClause(false);
        });
    }
}
