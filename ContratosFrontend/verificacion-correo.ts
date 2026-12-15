import { ApiFailure } from "./api-error";

/** Señala un registro pendiente sin conservar ni volver a enviar su contraseña. */
export class EmailVerificationRequired extends ApiFailure {
  constructor(
    public readonly email: string,
    message: string,
  ) {
    super(403, message);
    this.name = "EmailVerificationRequired";
  }
}
