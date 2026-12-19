// KP horary helpers shared by the calculator UI.
//
// The 249 horary numbers are the 243 Vimshottari subs of the zodiac, with the
// six subs that cross a sign boundary split in two. Everything is computed in
// whole arcseconds: a nakshatra is 48,000″ and a sub is (dasha years × 400)″,
// so the table is exact and matches the FreeAstro API table.

export const VIMSHOTTARI_LORDS = [
  "Ketu",
  "Venus",
  "Sun",
  "Moon",
  "Mars",
  "Rahu",
  "Jupiter",
  "Saturn",
  "Mercury",
] as const;

const DASHA_YEARS = [7, 20, 6, 10, 7, 18, 16, 19, 17] as const;

export const SIGNS = [
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
] as const;

const SIGN_LORDS = [
  "Mars",
  "Venus",
  "Mercury",
  "Moon",
  "Sun",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
  "Saturn",
  "Jupiter",
] as const;

const NAKSHATRAS = [
  "Ashwini",
  "Bharani",
  "Krittika",
  "Rohini",
  "Mrigashira",
  "Ardra",
  "Punarvasu",
  "Pushya",
  "Ashlesha",
  "Magha",
  "Purva Phalguni",
  "Uttara Phalguni",
  "Hasta",
  "Chitra",
  "Swati",
  "Vishakha",
  "Anuradha",
  "Jyeshtha",
  "Mula",
  "Purva Ashadha",
  "Uttara Ashadha",
  "Shravana",
  "Dhanishta",
  "Shatabhisha",
  "Purva Bhadrapada",
  "Uttara Bhadrapada",
  "Revati",
] as const;

const NAKSHATRA_ARCSEC = 48_000;
const SIGN_ARCSEC = 108_000;

export const HORARY_NUMBER_COUNT = 249;

export type HoraryDivision = {
  number: number;
  startArcsec: number;
  endArcsec: number;
  sign: string;
  signLord: string;
  nakshatra: string;
  starLord: string;
  subLord: string;
};

function buildHoraryTable(): HoraryDivision[] {
  const rows: HoraryDivision[] = [];

  for (let nakshatra = 0; nakshatra < NAKSHATRAS.length; nakshatra += 1) {
    const starLordIndex = nakshatra % VIMSHOTTARI_LORDS.length;
    let cursor = nakshatra * NAKSHATRA_ARCSEC;

    for (let step = 0; step < VIMSHOTTARI_LORDS.length; step += 1) {
      const subLordIndex = (starLordIndex + step) % VIMSHOTTARI_LORDS.length;
      const end = cursor + DASHA_YEARS[subLordIndex] * 400;
      const signBoundary = (Math.floor(cursor / SIGN_ARCSEC) + 1) * SIGN_ARCSEC;
      const pieces = signBoundary < end
        ? [[cursor, signBoundary], [signBoundary, end]]
        : [[cursor, end]];

      for (const [start, pieceEnd] of pieces) {
        const signIndex = Math.floor(start / SIGN_ARCSEC);
        rows.push({
          number: rows.length + 1,
          startArcsec: start,
          endArcsec: pieceEnd,
          sign: SIGNS[signIndex],
          signLord: SIGN_LORDS[signIndex],
          nakshatra: NAKSHATRAS[nakshatra],
          starLord: VIMSHOTTARI_LORDS[starLordIndex],
          subLord: VIMSHOTTARI_LORDS[subLordIndex],
        });
      }
      cursor = end;
    }
  }

  return rows;
}

export const HORARY_TABLE: readonly HoraryDivision[] = buildHoraryTable();

export function horaryDivision(number: number): HoraryDivision | null {
  return Number.isInteger(number) && number >= 1 && number <= HORARY_NUMBER_COUNT
    ? HORARY_TABLE[number - 1]
    : null;
}

/** Degrees within the sign as D°MM′SS″. */
export function formatSignDegree(degreeInSign: number): string {
  const totalSeconds = Math.round(degreeInSign * 3600);
  const degrees = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${degrees}°${String(minutes).padStart(2, "0")}′${String(seconds).padStart(2, "0")}″`;
}

export function formatArcsecInSign(arcsec: number): string {
  return formatSignDegree((arcsec % SIGN_ARCSEC) / 3600);
}

// Topic guide: which cusp to judge, and the houses that traditionally support
// or obstruct a "yes" in KP horary. The groupings follow common KP practice;
// teachers differ on some of them, so the UI presents this as a guide only.
export type HoraryTopic = {
  id: string;
  label: string;
  question: string;
  cusp: number;
  supporting: readonly number[];
  obstructing: readonly number[];
};

export const HORARY_TOPICS: readonly HoraryTopic[] = [
  {
    id: "marriage",
    label: "Marriage or partnership",
    question: "Will the marriage or partnership happen?",
    cusp: 7,
    supporting: [2, 7, 11],
    obstructing: [1, 6, 10],
  },
  {
    id: "job",
    label: "Job or promotion",
    question: "Will I get the job or promotion?",
    cusp: 10,
    supporting: [2, 6, 10, 11],
    obstructing: [1, 5, 9],
  },
  {
    id: "money",
    label: "Money or payment",
    question: "Will the money come in?",
    cusp: 2,
    supporting: [2, 6, 11],
    obstructing: [5, 8, 12],
  },
  {
    id: "property",
    label: "Property or vehicle",
    question: "Will I buy the property or vehicle?",
    cusp: 4,
    supporting: [4, 11, 12],
    obstructing: [3, 5, 10],
  },
  {
    id: "children",
    label: "Childbirth",
    question: "Will a child be born?",
    cusp: 5,
    supporting: [2, 5, 11],
    obstructing: [1, 4, 10],
  },
  {
    id: "travel",
    label: "Foreign travel or settlement",
    question: "Will I travel or settle abroad?",
    cusp: 12,
    supporting: [3, 9, 12],
    obstructing: [2, 4, 11],
  },
  {
    id: "health",
    label: "Recovery from illness",
    question: "Will the person recover?",
    cusp: 1,
    supporting: [1, 5, 11],
    obstructing: [6, 8, 12],
  },
];

export type TopicReading = {
  topic: HoraryTopic;
  subLord: string;
  signifies: number[];
  supporting: number[];
  obstructing: number[];
  inRulingPlanets: boolean;
  summary: "supporting" | "mixed" | "obstructing" | "neutral";
};

export function readTopic(
  topic: HoraryTopic,
  cuspSubLord: string,
  significatorHouses: readonly number[],
  rulingPlanets: readonly string[],
): TopicReading {
  const signifies = [...new Set(significatorHouses)].sort((a, b) => a - b);
  const supporting = signifies.filter((house) => topic.supporting.includes(house));
  const obstructing = signifies.filter((house) => topic.obstructing.includes(house));
  const summary = supporting.length > 0 && obstructing.length === 0
    ? "supporting"
    : supporting.length > 0
      ? "mixed"
      : obstructing.length > 0
        ? "obstructing"
        : "neutral";

  return {
    topic,
    subLord: cuspSubLord,
    signifies,
    supporting,
    obstructing,
    inRulingPlanets: rulingPlanets.includes(cuspSubLord),
    summary,
  };
}
