/**
 * The time right now in a zone the person named, before anything is saved.
 *
 * The account only reports the current time for the zone it holds or
 * suggests. A person in a country with several zones names a city instead,
 * and has to be shown the time there before they can say yes to it. This
 * reads the clock for that zone and changes nothing; the API stays the
 * judge of the name when the zone is saved.
 */
export type ZonePreview = {
  /** The zone's name, as it was given: the API judges it when the zone is saved. */
  readonly time_zone: string;
  /** Wall-clock `YYYY-MM-DDTHH:MM` there. */
  readonly local_time_now: string;
  /** `-05:00`, `+05:30`, `+00:00`. */
  readonly utc_offset: string;
};

/** The preview, or nothing when the name is not a zone. */
export function zonePreview(
  timeZone: string,
  now: Date = new Date(),
): ZonePreview | undefined {
  const name = timeZone.trim();
  // An IANA name is an area and a place; a bare abbreviation ("EST") names
  // an offset, not where a person is, and the API refuses most of them.
  if (!name.includes("/") && name !== "UTC") return undefined;
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone: name,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "longOffset",
    });
  } catch {
    return undefined;
  }
  const parts = Object.fromEntries(
    format.formatToParts(now).map((part) => [part.type, part.value]),
  );
  // "GMT-05:00", or a bare "GMT" at no offset.
  const offset = /([+-]\d{2}:\d{2})/.exec(parts.timeZoneName ?? "")?.[1];
  return {
    // As given, not as this runtime would rename it: some spell Kolkata
    // "Calcutta", and the person has to recognise the place.
    time_zone: name,
    local_time_now: `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`,
    utc_offset: offset ?? "+00:00",
  };
}
