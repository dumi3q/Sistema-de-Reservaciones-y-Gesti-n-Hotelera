/** Normaliza la búsqueda visual en español sin cambiar los datos guardados ni la identidad del cliente. */
export function normalizeReceptionSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .trim();
}
