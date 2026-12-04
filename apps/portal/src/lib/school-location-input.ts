export type SchoolPoint = { latitude: string; longitude: string };

export function parseSchoolPoint(
  latitude: unknown,
  longitude: unknown,
): SchoolPoint | null {
  function coordinate(value: unknown, limit: number) {
    if (
      typeof value !== 'number' &&
      (typeof value !== 'string' ||
        !/^-?\d{1,3}(?:\.\d{1,16})?$/.test(value.trim()))
    )
      return null;
    const number = Number(value);
    return Number.isFinite(number) && Math.abs(number) <= limit
      ? String(Number(number.toFixed(7)))
      : null;
  }
  const lat = coordinate(latitude, 85);
  const lon = coordinate(longitude, 180);
  return lat === null || lon === null
    ? null
    : { latitude: lat, longitude: lon };
}

export function pointFromMapLink(value: string) {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port)
    return null;
  if (
    url.hostname === 'www.openstreetmap.org' ||
    url.hostname === 'openstreetmap.org'
  ) {
    const latitude = url.searchParams.get('mlat');
    const longitude = url.searchParams.get('mlon');
    if (latitude !== null || longitude !== null)
      return parseSchoolPoint(latitude, longitude);
    const center = /^#map=\d{1,2}\/([^/]+)\/([^/&/]+)$/.exec(url.hash);
    return center ? parseSchoolPoint(center[1], center[2]) : null;
  }
  if (
    ['www.google.com', 'www.google.com.br', 'maps.google.com'].includes(
      url.hostname,
    ) &&
    (url.pathname.startsWith('/maps') || url.hostname === 'maps.google.com')
  ) {
    const coordinate =
      url.searchParams.get('query') ||
      url.searchParams.get('q') ||
      url.searchParams.get('destination');
    const embedded = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)(?:!|$)/.exec(
      url.pathname,
    );
    const pair = coordinate?.split(',');
    if (pair?.length === 2) return parseSchoolPoint(pair[0], pair[1]);
    return embedded ? parseSchoolPoint(embedded[1], embedded[2]) : null;
  }
  return null;
}

export type SchoolLocationResult = SchoolPoint & { label: string };

export function readSchoolLocationResults(
  value: unknown,
): SchoolLocationResult[] {
  if (
    !value ||
    typeof value !== 'object' ||
    !('results' in value) ||
    !Array.isArray(value.results)
  )
    return [];
  return value.results.slice(0, 5).flatMap((item: unknown) => {
    if (
      !item ||
      typeof item !== 'object' ||
      !('formatted' in item) ||
      typeof item.formatted !== 'string' ||
      !item.formatted.trim() ||
      !('lat' in item) ||
      !('lon' in item)
    )
      return [];
    const point = parseSchoolPoint(item.lat, item.lon);
    return point ? [{ ...point, label: item.formatted.slice(0, 220) }] : [];
  });
}
