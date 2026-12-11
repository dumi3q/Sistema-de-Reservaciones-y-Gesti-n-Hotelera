using Microsoft.EntityFrameworkCore;

using SistemaHotelero.AccesoDatos.Contexto;

using SistemaHotelero.Dominio.Entidades;

using Microsoft.AspNetCore.Identity;

namespace SistemaHotelero.API.Controllers.Servicios

{

    public class AuthServicio

    {

        private readonly HotelContext _context;

        public AuthServicio(HotelContext context)

        {

            _context = context;

        }

        public async Task<Usuario?> ValidarUsuario(

            string nombreUsuario, string password, CancellationToken cancellationToken)

        {

            var identificador = nombreUsuario.Trim();
            var usuario = await _context.Usuarios
                .Include(u => u.Rols)
                .FirstOrDefaultAsync(u => u.NombreUsuario == identificador && u.Activo, cancellationToken);

            if (usuario is null && identificador.Contains('@'))
            {
                usuario = await _context.Usuarios.Include(u => u.Rols)
                    .SingleOrDefaultAsync(u => u.Email == identificador && u.Activo, cancellationToken);
            }

            if (usuario == null)

                return null;

            if (usuario.BloqueadoHastaUtc > DateTime.UtcNow)

                return null;

            var hasher = new PasswordHasher<Usuario>();

            var resultado = hasher.VerifyHashedPassword(

                usuario,

                usuario.PasswordHash,

                password);

            if (resultado == PasswordVerificationResult.Failed)

                return null;

            usuario.UltimoAccesoUtc = DateTime.UtcNow;

            await _context.SaveChangesAsync(cancellationToken);

            return usuario;

        }

    }

}