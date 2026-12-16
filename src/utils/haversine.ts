export interface Coordinates {
  lat: number;
  lng: number;
}

export class GeoDistanceCalculator {
  private static readonly EARTH_RADIUS_METERS = 6_371_000;

  public static isValidCoordinates(coords: Coordinates): boolean {
    return (
      Number.isFinite(coords.lat) &&
      Number.isFinite(coords.lng) &&
      coords.lat >= -90 &&
      coords.lat <= 90 &&
      coords.lng >= -180 &&
      coords.lng <= 180
    );
  }

  private toRadians(degrees: number): number {
    return (degrees * Math.PI) / 180;
  }

  public calculateMeters(from: Coordinates, to: Coordinates): number {
    if (
      !GeoDistanceCalculator.isValidCoordinates(from) ||
      !GeoDistanceCalculator.isValidCoordinates(to)
    ) {
      throw new RangeError('Coordinates must be valid latitude (-90..90) and longitude (-180..180).');
    }

    const dLat = this.toRadians(to.lat - from.lat);
    const dLng = this.toRadians(to.lng - from.lng);
    const fromLatRad = this.toRadians(from.lat);
    const toLatRad = this.toRadians(to.lat);

    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(fromLatRad) * Math.cos(toLatRad) * Math.sin(dLng / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return Math.round(GeoDistanceCalculator.EARTH_RADIUS_METERS * c * 100) / 100;
  }
}

export const geoDistanceCalculator = new GeoDistanceCalculator();
