import { NextRequest, NextResponse } from "next/server";
import { freeAstroFetch } from "../freeastro";

const API_BASE = process.env.FREEASTRO_API_BASE ?? "https://api.freeastroapi.com";

const ascendantPoints = ["start", "mid"] as const;
type AscendantPoint = (typeof ascendantPoints)[number];

type HoraryInput = {
  horary_number: number;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  city: string;
  lat: number;
  lng: number;
  tz_str: string;
  ascendant_point: AscendantPoint;
};

export async function POST(request: NextRequest) {
  const apiKey = process.env.FREEASTRO_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Set FREEASTRO_API_KEY in .env.local before casting a KP horary chart." },
      { status: 500 },
    );
  }

  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = parseHoraryInput(rawBody);
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const payload = {
    ...parsed.input,
    second: 0,
    ayanamsha: "kp",
    house_system: "placidus",
    node_type: "mean",
    dasha_levels: 3,
  };

  try {
    const response = await freeAstroFetch(new URL("/api/v2/vedic/kp/horary", API_BASE), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    }, 30_000);
    const data: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      return NextResponse.json(
        { error: horaryError(data, response.status) },
        { status: response.status },
      );
    }
    if (!isRecord(data)) {
      return NextResponse.json(
        { error: "FreeAstro KP horary returned an invalid response." },
        { status: 502 },
      );
    }

    return NextResponse.json(trimHoraryResponse(data));
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error && error.name === "TimeoutError"
          ? "FreeAstro KP horary request timed out."
          : "FreeAstro KP horary request failed.",
      },
      { status: 502 },
    );
  }
}

// Keep only what the page renders: the full API response carries sub-sub
// segments and nakshatra progress for every point, which the page never shows.
function trimHoraryResponse(data: Record<string, unknown>) {
  const point = (value: unknown) => {
    if (!isRecord(value)) return null;
    return pick(value, [
      "name",
      "house",
      "absolute_degree",
      "sign",
      "degree_in_sign",
      "sign_lord",
      "star_lord",
      "sub_lord",
      "is_retrograde",
    ]);
  };
  const nakshatraName = (value: unknown) =>
    isRecord(value) && isRecord(value.nakshatra) ? value.nakshatra.name : undefined;

  const planets = Array.isArray(data.planets)
    ? data.planets.map((planet) => ({ ...point(planet), nakshatra: nakshatraName(planet) }))
    : [];
  const dasha = isRecord(data.dasha) ? data.dasha : {};
  const ruling = isRecord(data.ruling_planets) ? data.ruling_planets : {};

  return {
    horary: data.horary,
    question: data.question,
    ayanamsha: data.ayanamsha,
    ascendant: { ...point(data.ascendant), nakshatra: nakshatraName(data.ascendant) },
    planets,
    cusps: data.cuspal_sub_lord_table,
    planet_significators: data.planet_significators,
    house_significators: data.house_significators,
    ruling_planets: pick(ruling, [
      "moment",
      "timezone_used",
      "day_lord",
      "day_start",
      "day_lord_policy",
      "components",
      "ordered_unique",
    ]),
    dasha: { active_periods: dasha.active_periods },
  };
}

function pick(value: Record<string, unknown>, keys: readonly string[]) {
  return Object.fromEntries(keys.filter((key) => key in value).map((key) => [key, value[key]]));
}

function parseHoraryInput(value: unknown): { input: HoraryInput } | { error: string } {
  if (!isRecord(value)) return { error: "Missing KP horary request payload." };

  if (!isIntegerInRange(value.horary_number, 1, 249)) {
    return { error: "Horary number must be a whole number from 1 to 249." };
  }
  if (!isIntegerInRange(value.year, 1000, 9999)) return { error: "Question year must use four digits." };
  if (!isIntegerInRange(value.month, 1, 12)) return { error: "Question month must be between 1 and 12." };
  if (!isIntegerInRange(value.day, 1, 31)) return { error: "Question day must be between 1 and 31." };
  if (!isCalendarDate(value.year, value.month, value.day)) {
    return { error: "Question date is not a valid calendar date." };
  }
  if (!isIntegerInRange(value.hour, 0, 23)) return { error: "Question hour must be between 0 and 23." };
  if (!isIntegerInRange(value.minute, 0, 59)) return { error: "Question minute must be between 0 and 59." };
  if (!isTrimmedString(value.city, 200)) return { error: "Question city is required." };
  if (!isCoordinate(value.lat, -90, 90)) return { error: "Latitude must be between -90 and 90." };
  if (!isCoordinate(value.lng, -180, 180)) return { error: "Longitude must be between -180 and 180." };
  if (!isTrimmedString(value.tz_str, 100)) return { error: "Timezone is required." };

  const ascendantPoint = value.ascendant_point ?? "start";
  if (!ascendantPoints.some((option) => option === ascendantPoint)) {
    return { error: "Ascendant point must be start or mid." };
  }

  return {
    input: {
      horary_number: value.horary_number,
      year: value.year,
      month: value.month,
      day: value.day,
      hour: value.hour,
      minute: value.minute,
      city: value.city.trim(),
      lat: value.lat,
      lng: value.lng,
      tz_str: value.tz_str.trim(),
      ascendant_point: ascendantPoint as AscendantPoint,
    },
  };
}

function horaryError(data: unknown, status: number) {
  if (status === 422 && isRecord(data) && isRecord(data.detail)
    && data.detail.error === "house_calculation_unavailable") {
    return "Placidus houses cannot be calculated this close to the polar circle. Choose a place below about 66° latitude.";
  }
  return readableError(data) || `KP horary request failed with status ${status}.`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIntegerInRange(value: unknown, minimum: number, maximum: number): value is number {
  return Number.isInteger(value) && (value as number) >= minimum && (value as number) <= maximum;
}

function isCalendarDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function isTrimmedString(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= maxLength;
}

function isCoordinate(value: unknown, minimum: number, maximum: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= minimum && value <= maximum;
}

function readableError(value: unknown): string {
  if (typeof value === "string") return value.trim().slice(0, 500);
  if (Array.isArray(value)) {
    return value.map(readableError).filter(Boolean).join("; ").slice(0, 500);
  }
  if (!isRecord(value)) return "";

  for (const key of ["error", "message", "detail", "msg"]) {
    const message = readableError(value[key]);
    if (message) return message;
  }
  return "";
}
