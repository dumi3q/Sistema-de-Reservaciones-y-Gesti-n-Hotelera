/** Conserva las fotos del catálogo; reemplaza solo las ilustraciones antiguas o la galería vacía. */
export function catalogPhotos(
  photos: readonly string[] | null | undefined,
): string[] {
  return (photos ?? []).filter(
    (url) =>
      !!url &&
      !/\.svg(?:[?#]|$)/i.test(url) &&
      !url.startsWith("data:image/svg"),
  );
}

/** Fotografías sintéticas de referencia; las amenidades se agregan únicamente si están asignadas. */
export function referenceRoomPhotos(
  type: string,
  amenities: readonly string[],
  base: string,
): string[] {
  const normalized = type
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const room = /suite|king|presidencial/.test(normalized)
    ? "room-suite"
    : /doble|twin|familiar/.test(normalized)
      ? "room-double"
      : "room-simple";
  const photos = [base + room + ".webp"];
  if (amenities.some((a) => /jacuzzi/i.test(a)))
    photos.push(base + "amenity-jacuzzi.webp");
  if (amenities.some((a) => /minibar/i.test(a)))
    photos.push(base + "amenity-minibar.webp");
  return photos;
}
