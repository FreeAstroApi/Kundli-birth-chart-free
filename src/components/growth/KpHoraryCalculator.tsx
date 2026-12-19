"use client";

import { Dices, LoaderCircle, Search } from "lucide-react";
import { FormEvent, KeyboardEvent, useEffect, useId, useState } from "react";

import {
  formatArcsecInSign,
  formatSignDegree,
  HORARY_NUMBER_COUNT,
  HORARY_TOPICS,
  horaryDivision,
  readTopic,
  type TopicReading,
} from "@/lib/kp-horary";

type CityResult = {
  name: string;
  country: string;
  state: string | null;
  district: string | null;
  lat: number;
  lng: number;
  timezone: string;
};

type KpPoint = {
  name?: string;
  house?: number;
  sign: string;
  degree_in_sign: number;
  sign_lord: string;
  star_lord: string;
  sub_lord: string;
  is_retrograde?: boolean;
  nakshatra?: string;
};

type CuspRow = {
  house: number;
  cusp_degree: number;
  sign: string;
  sign_lord: string;
  star_lord: string;
  sub_lord: string;
};

type PlanetSignificator = {
  planet: string;
  significator_houses: number[];
};

type HouseSignificator = {
  house: number;
  significators: string[];
};

type ActivePeriod = {
  level: string;
  lord: string;
  start: string;
  end: string;
};

type HoraryResult = {
  horary: {
    number: number;
    ascendant_point: "start" | "mid";
    ascendant_degree: number;
  };
  question: { local_datetime: string; timezone_used: string };
  ascendant: KpPoint;
  planets: KpPoint[];
  cusps: CuspRow[];
  planet_significators: PlanetSignificator[];
  house_significators: HouseSignificator[];
  ruling_planets: {
    day_lord: string;
    day_start?: string | null;
    components: { role: string; planet: string }[];
    ordered_unique: string[];
  };
  dasha: { active_periods?: ActivePeriod[] };
};

const summaryCopy: Record<TopicReading["summary"], { label: string; tone: string }> = {
  supporting: { label: "Leans toward yes", tone: "border-[#4f7a3a] bg-[#f3f8ee] text-[#2f5222]" },
  mixed: { label: "Mixed indications", tone: "border-[#b8862b] bg-[#fff7e3] text-[#6d4a0c]" },
  obstructing: { label: "Leans toward no", tone: "border-[#a53b21] bg-[#fdf1ec] text-[#7a2914]" },
  neutral: { label: "No clear indication", tone: "border-stone-400 bg-stone-50 text-stone-700" },
};

const roleLabels: Record<string, string> = {
  ascendant_sub_lord: "Ascendant sub lord",
  ascendant_star_lord: "Ascendant star lord",
  ascendant_sign_lord: "Ascendant sign lord",
  moon_sub_lord: "Moon sub lord",
  moon_star_lord: "Moon star lord",
  moon_sign_lord: "Moon sign lord",
  day_lord: "Day lord",
};

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function nowDateTime() {
  const now = new Date();
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
  };
}

export default function KpHoraryCalculator() {
  const numberId = useId();
  const numberHelpId = useId();
  const dateId = useId();
  const timeId = useId();
  const cityInputId = useId();
  const cityListId = useId();
  const cityHelpId = useId();
  const pointId = useId();
  const resultHeadingId = useId();

  const [numberInput, setNumberInput] = useState("");
  const [questionDate, setQuestionDate] = useState("");
  const [questionTime, setQuestionTime] = useState("");
  const [cityQuery, setCityQuery] = useState("");
  const [city, setCity] = useState<CityResult | null>(null);
  const [cityResults, setCityResults] = useState<CityResult[]>([]);
  const [cityLoading, setCityLoading] = useState(false);
  const [cityError, setCityError] = useState("");
  const [lastCitySearch, setLastCitySearch] = useState("");
  const [cityListOpen, setCityListOpen] = useState(false);
  const [activeCityIndex, setActiveCityIndex] = useState(-1);
  const [ascendantPoint, setAscendantPoint] = useState<"start" | "mid">("start");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [result, setResult] = useState<HoraryResult | null>(null);

  const horaryNumber = /^\d{1,3}$/.test(numberInput.trim()) ? Number(numberInput.trim()) : NaN;
  const division = horaryDivision(horaryNumber);
  const selectedCityLabel = city ? cityDisplayName(city) : "";

  // Default the question moment to "now" after mount, so server and client
  // render the same empty form first.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const now = nowDateTime();
      setQuestionDate((current) => current || now.date);
      setQuestionTime((current) => current || now.time);
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const query = cityQuery.trim();
    if (query.length < 2 || (city && query === selectedCityLabel)) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setCityLoading(true);
      setCityError("");

      try {
        const response = await fetch(
          `/api/geo/search?q=${encodeURIComponent(query)}&limit=8`,
          { signal: controller.signal },
        );
        const payload: unknown = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(readError(payload) || "City search could not be completed.");
        }

        const cities = readCities(payload);
        setCityResults(cities);
        setLastCitySearch(query);
        setActiveCityIndex(cities.length > 0 ? 0 : -1);
        setCityListOpen(cities.length > 0);
      } catch (error) {
        if (!controller.signal.aborted) {
          setCityResults([]);
          setActiveCityIndex(-1);
          setCityListOpen(false);
          setCityError(
            error instanceof Error ? error.message : "City search could not be completed.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setCityLoading(false);
      }
    }, 300);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [city, cityQuery, selectedCityLabel]);

  function selectCity(nextCity: CityResult) {
    setCity(nextCity);
    setCityQuery(cityDisplayName(nextCity));
    setCityResults([]);
    setCityListOpen(false);
    setActiveCityIndex(-1);
    setCityError("");
    setCityLoading(false);
  }

  function handleCityKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setCityListOpen(false);
      setActiveCityIndex(-1);
      return;
    }

    if (cityResults.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setCityListOpen(true);
      setActiveCityIndex((current) => (current < cityResults.length - 1 ? current + 1 : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setCityListOpen(true);
      setActiveCityIndex((current) => (current > 0 ? current - 1 : cityResults.length - 1));
    } else if (event.key === "Enter" && cityListOpen && activeCityIndex >= 0) {
      event.preventDefault();
      selectCity(cityResults[activeCityIndex]);
    }
  }

  function pickRandomNumber() {
    const values = new Uint32Array(1);
    window.crypto.getRandomValues(values);
    setNumberInput(String((values[0] % HORARY_NUMBER_COUNT) + 1));
    setSubmitError("");
  }

  function setMomentToNow() {
    const now = nowDateTime();
    setQuestionDate(now.date);
    setQuestionTime(now.time);
    setSubmitError("");
  }

  async function submitHorary(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");

    if (!division) {
      setSubmitError(`Enter a horary number from 1 to ${HORARY_NUMBER_COUNT}.`);
      return;
    }
    const moment = parseMoment(questionDate, questionTime);
    if (!moment) {
      setSubmitError("Enter a valid question date and time.");
      return;
    }
    if (!city) {
      setSubmitError("Select a city from the verified search results.");
      return;
    }

    setSubmitting(true);
    setResult(null);

    try {
      const response = await fetch("/api/kp-horary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          horary_number: division.number,
          ...moment,
          city: city.name,
          lat: city.lat,
          lng: city.lng,
          tz_str: city.timezone,
          ascendant_point: ascendantPoint,
        }),
      });
      const payload: unknown = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(readError(payload) || "The KP horary chart could not be calculated.");
      }
      const nextResult = readHoraryResult(payload);
      if (!nextResult) {
        throw new Error("The KP horary service returned an unreadable response.");
      }
      setResult(nextResult);
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "The KP horary chart could not be calculated.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
      <form className="self-start rounded border border-[#e1c878] bg-white" onSubmit={submitHorary}>
        <div className="border-b border-[#f0dfae] p-4">
          <h2 className="text-lg font-semibold text-[#681414]">Cast a KP horary chart</h2>
          <p className="mt-2 text-sm leading-6 text-stone-600">
            Think of your question, choose a number from 1 to 249, and record when and where
            you asked it.
          </p>
        </div>

        <div className="space-y-6 p-4">
          <fieldset>
            <legend className="mb-3 text-sm font-semibold text-[#681414]">Horary number</legend>
            <label htmlFor={numberId}>
              <span className="field-label">Number (1–249)</span>
            </label>
            <div className="flex gap-2">
              <input
                id={numberId}
                className="field-input"
                type="number"
                inputMode="numeric"
                min={1}
                max={HORARY_NUMBER_COUNT}
                step={1}
                placeholder="e.g. 108"
                aria-describedby={numberHelpId}
                value={numberInput}
                onChange={(event) => {
                  setNumberInput(event.target.value);
                  setSubmitError("");
                }}
                required
              />
              <button
                type="button"
                className="flex shrink-0 items-center gap-2 rounded border border-[#d8bd72] bg-[#fffdf7] px-3 text-sm font-semibold text-[#681414] hover:bg-[#fff3cf]"
                onClick={pickRandomNumber}
              >
                <Dices aria-hidden="true" size={16} />
                Random
              </button>
            </div>
            <p id={numberHelpId} className="mt-2 text-xs leading-5 text-stone-600" aria-live="polite">
              {division
                ? `Ascendant: ${division.sign} ${formatArcsecInSign(division.startArcsec)} · ${division.nakshatra} · star ${division.starLord}, sub ${division.subLord}`
                : "Each number fixes the Ascendant at one KP sub of the zodiac."}
            </p>
          </fieldset>

          <fieldset className="border-t border-[#f0dfae] pt-5">
            <legend className="mb-3 text-sm font-semibold text-[#681414]">When and where asked</legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <label htmlFor={dateId}>
                <span className="field-label">Question date</span>
                <input
                  id={dateId}
                  className="field-input"
                  type="date"
                  value={questionDate}
                  onChange={(event) => {
                    setQuestionDate(event.target.value);
                    setSubmitError("");
                  }}
                  required
                />
              </label>
              <label htmlFor={timeId}>
                <span className="field-label">Question time</span>
                <input
                  id={timeId}
                  className="field-input"
                  type="time"
                  value={questionTime}
                  onChange={(event) => {
                    setQuestionTime(event.target.value);
                    setSubmitError("");
                  }}
                  required
                />
              </label>
            </div>
            <button
              type="button"
              className="mt-2 text-xs font-semibold text-[#8d1f1f] underline underline-offset-2 hover:text-[#681414]"
              onClick={setMomentToNow}
            >
              Use the current time
            </button>

            <div
              className="relative mt-3"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                  setCityListOpen(false);
                  setActiveCityIndex(-1);
                }
              }}
            >
              <label className="field-label" htmlFor={cityInputId}>
                City where the question was asked
              </label>
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
                  size={16}
                />
                <input
                  id={cityInputId}
                  className="field-input field-input-with-icon pr-10"
                  type="text"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-controls={cityListId}
                  aria-expanded={cityListOpen && cityResults.length > 0}
                  aria-activedescendant={
                    cityListOpen && activeCityIndex >= 0 ? `${cityListId}-${activeCityIndex}` : undefined
                  }
                  aria-describedby={cityHelpId}
                  autoComplete="off"
                  placeholder="Search city or locality"
                  value={cityQuery}
                  onChange={(event) => {
                    const nextQuery = event.target.value;
                    setCityQuery(nextQuery);
                    setCity(null);
                    setCityError("");
                    setLastCitySearch("");
                    setSubmitError("");
                    setActiveCityIndex(-1);
                    setCityListOpen(nextQuery.trim().length >= 2);
                    if (nextQuery.trim().length < 2) {
                      setCityResults([]);
                      setCityLoading(false);
                    }
                  }}
                  onFocus={() => setCityListOpen(cityResults.length > 0)}
                  onKeyDown={handleCityKeyDown}
                  required
                />
                {cityLoading ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-[#8d1f1f]"
                    size={16}
                  />
                ) : null}
              </div>

              {cityListOpen && cityResults.length > 0 ? (
                <div
                  id={cityListId}
                  role="listbox"
                  aria-label="Matching cities"
                  className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded border border-[#d8bd72] bg-white shadow-lg"
                >
                  {cityResults.map((option, index) => (
                    <button
                      id={`${cityListId}-${index}`}
                      key={`${option.name}-${option.state ?? ""}-${option.country}-${option.lat}-${option.lng}`}
                      type="button"
                      role="option"
                      aria-selected={activeCityIndex === index}
                      className={`block w-full border-b border-[#f0dfae] px-3 py-3 text-left last:border-b-0 ${
                        activeCityIndex === index ? "bg-[#fff3cf]" : "bg-white hover:bg-[#fffaf0]"
                      }`}
                      onClick={() => selectCity(option)}
                      onMouseEnter={() => setActiveCityIndex(index)}
                    >
                      <span className="block text-sm font-semibold text-stone-900">{option.name}</span>
                      <span className="mt-1 block text-xs text-stone-600">
                        {[option.district, option.state, option.country].filter(Boolean).join(" · ")}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}

              <p id={cityHelpId} className="mt-2 text-xs leading-5 text-stone-600">
                {city
                  ? `${city.name}, ${city.country} · time is read in ${city.timezone}`
                  : "Type at least two characters, then select a verified result."}
              </p>
              <p className="sr-only" role="status" aria-live="polite">
                {cityLoading ? "Searching for cities." : ""}
              </p>
              {cityError ? (
                <p role="alert" className="mt-2 text-xs leading-5 text-[#a53b21]">
                  {cityError}
                </p>
              ) : null}
              {!cityLoading &&
              !cityError &&
              cityQuery.trim().length >= 2 &&
              lastCitySearch === cityQuery.trim() &&
              cityResults.length === 0 &&
              !city ? (
                <p role="status" className="mt-2 text-xs leading-5 text-stone-600">
                  No matching cities found. Try a nearby city or a broader spelling.
                </p>
              ) : null}
            </div>
          </fieldset>

          <fieldset className="border-t border-[#f0dfae] pt-5">
            <legend className="mb-3 text-sm font-semibold text-[#681414]">Settings</legend>
            <label htmlFor={pointId}>
              <span className="field-label">Ascendant position in the sub</span>
              <select
                id={pointId}
                className="field-input"
                value={ascendantPoint}
                onChange={(event) => setAscendantPoint(event.target.value === "mid" ? "mid" : "start")}
              >
                <option value="start">Start of the sub (common)</option>
                <option value="mid">Middle of the sub</option>
              </select>
            </label>
            <p className="mt-2 text-xs leading-5 text-stone-600">
              KP ayanamsha and Placidus houses, as KP horary requires.
            </p>
          </fieldset>
        </div>

        <div className="border-t border-[#f0dfae] p-4">
          <button
            type="submit"
            className="flex h-12 w-full items-center justify-center gap-2 rounded bg-[#8d1f1f] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#711818] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#681414] disabled:cursor-not-allowed disabled:bg-stone-400"
            disabled={submitting}
          >
            {submitting ? <LoaderCircle aria-hidden="true" className="animate-spin" size={18} /> : null}
            {submitting ? "Casting chart…" : "Cast horary chart"}
          </button>
          {submitError ? (
            <p role="alert" className="mt-3 text-sm leading-6 text-[#a53b21]">
              {submitError}
            </p>
          ) : null}
        </div>
      </form>

      <section className="min-w-0" aria-labelledby={resultHeadingId} aria-busy={submitting}>
        {submitting ? (
          <div className="grid min-h-80 place-items-center border-y border-[#e1c878] bg-white p-8 text-center">
            <div>
              <LoaderCircle aria-hidden="true" className="mx-auto animate-spin text-[#8d1f1f]" size={28} />
              <h2 id={resultHeadingId} className="mt-4 text-xl font-semibold text-[#681414]">
                Casting the horary chart
              </h2>
              <p role="status" className="mt-2 text-sm leading-6 text-stone-600">
                Placing the Ascendant from your number and the planets at the moment of the question.
              </p>
            </div>
          </div>
        ) : result ? (
          <HoraryResults result={result} headingId={resultHeadingId} />
        ) : (
          <div className="grid min-h-80 place-items-center border-y border-[#e1c878] bg-white p-8 text-center">
            <div className="max-w-lg">
              <h2 id={resultHeadingId} className="text-xl font-semibold text-[#681414]">
                Your KP horary chart will appear here
              </h2>
              <p className="mt-3 text-sm leading-6 text-stone-600">
                Enter a number from 1 to 249 and the place where the question was asked. The
                result shows cuspal sub lords, significators and ruling planets, with a guide for
                common questions.
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function HoraryResults({ result, headingId }: { result: HoraryResult; headingId: string }) {
  const [topicId, setTopicId] = useState(HORARY_TOPICS[0].id);
  const topic = HORARY_TOPICS.find((item) => item.id === topicId) ?? HORARY_TOPICS[0];
  const cusp = result.cusps.find((row) => row.house === topic.cusp);
  const significatorHouses = (planet: string) =>
    result.planet_significators.find((row) => row.planet === planet)?.significator_houses ?? [];
  const reading = cusp
    ? readTopic(topic, cusp.sub_lord, significatorHouses(cusp.sub_lord), result.ruling_planets.ordered_unique)
    : null;
  const asc = result.ascendant;
  const periods = result.dasha.active_periods ?? [];

  return (
    <div className="space-y-5">
      <div className="border-y border-[#e1c878] bg-white px-4 py-4 sm:px-6">
        <h2 id={headingId} className="text-xl font-semibold text-[#681414]">
          Horary number {result.horary.number}
        </h2>
        <p className="mt-2 text-sm leading-6 text-stone-600" role="status">
          Ascendant {asc.sign} {formatSignDegree(asc.degree_in_sign)} · {asc.nakshatra} · sign{" "}
          {asc.sign_lord}, star {asc.star_lord}, sub {asc.sub_lord}. Asked{" "}
          {formatLocal(result.question.local_datetime)} ({result.question.timezone_used}).
        </p>
      </div>

      <section className="rounded border border-[#e1c878] bg-white">
        <div className="border-b border-[#f0dfae] px-4 py-3">
          <h3 className="text-sm font-semibold text-[#681414]">Question guide</h3>
          <p className="mt-1 text-xs leading-5 text-stone-600">
            In KP, the sub lord of the relevant cusp decides the matter through the houses it
            signifies.
          </p>
        </div>
        <div className="p-4">
          <label className="field-label" htmlFor={`${headingId}-topic`}>
            Your question is about
          </label>
          <select
            id={`${headingId}-topic`}
            className="field-input"
            value={topicId}
            onChange={(event) => setTopicId(event.target.value)}
          >
            {HORARY_TOPICS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>

          {reading ? (
            <div className="mt-4 space-y-3">
              <p
                className={`rounded border-l-4 px-3 py-2 text-sm font-semibold ${summaryCopy[reading.summary].tone}`}
              >
                {summaryCopy[reading.summary].label}
              </p>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <GuideItem label="Cusp judged" value={`House ${topic.cusp} — sub lord ${reading.subLord}`} />
                <GuideItem
                  label={`${reading.subLord} signifies houses`}
                  value={reading.signifies.length ? reading.signifies.join(", ") : "none"}
                />
                <GuideItem
                  label={`Supporting (${topic.supporting.join(", ")})`}
                  value={reading.supporting.length ? reading.supporting.join(", ") : "none signified"}
                />
                <GuideItem
                  label={`Obstructing (${topic.obstructing.join(", ")})`}
                  value={reading.obstructing.length ? reading.obstructing.join(", ") : "none signified"}
                />
              </dl>
              <p className="text-xs leading-5 text-stone-600">
                {reading.inRulingPlanets
                  ? `${reading.subLord} is also a ruling planet at the moment of the question, which KP practitioners read as confirmation.`
                  : `${reading.subLord} is not among the ruling planets at the moment of the question.`}{" "}
                This guide applies one common rule; a full judgement also weighs the star lord,
                the dasha and the practitioner&apos;s school.
              </p>
            </div>
          ) : null}
        </div>
      </section>

      <DataTable
        title="Cuspal sub lords"
        headers={["House", "Sign", "Degree", "Sign lord", "Star lord", "Sub lord"]}
        rows={result.cusps.map((row) => [
          String(row.house),
          row.sign,
          formatSignDegree(row.cusp_degree % 30),
          row.sign_lord,
          row.star_lord,
          row.sub_lord,
        ])}
        highlightRow={result.cusps.findIndex((row) => row.house === topic.cusp)}
      />

      <DataTable
        title="Planets"
        headers={["Planet", "Sign", "Degree", "House", "Star lord", "Sub lord", "Signifies"]}
        rows={result.planets.map((planet) => [
          `${planet.name ?? ""}${planet.is_retrograde ? " ℞" : ""}`,
          planet.sign,
          formatSignDegree(planet.degree_in_sign),
          String(planet.house ?? ""),
          planet.star_lord,
          planet.sub_lord,
          significatorHouses(planet.name ?? "").join(", "),
        ])}
      />

      <DataTable
        title="House significators"
        headers={["House", "Significators (strongest first)"]}
        rows={result.house_significators.map((row) => [String(row.house), row.significators.join(", ") || "—"])}
      />

      <section className="rounded border border-[#e1c878] bg-[#fffdf7]">
        <h3 className="border-b border-[#f0dfae] px-4 py-3 text-sm font-semibold text-[#681414]">
          Ruling planets
        </h3>
        <div className="space-y-3 p-4 text-sm text-stone-800">
          <p>
            <span className="font-semibold">{result.ruling_planets.ordered_unique.join(", ")}</span>
          </p>
          <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
            {result.ruling_planets.components.map((component) => (
              <li key={component.role} className="flex justify-between gap-3 border-b border-[#f0dfae] py-1">
                <span className="text-stone-600">{roleLabels[component.role] ?? component.role}</span>
                <span className="font-medium">{component.planet}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs leading-5 text-stone-600">
            The day lord follows the Vedic day, which begins at local sunrise
            {result.ruling_planets.day_start ? ` (${formatLocal(result.ruling_planets.day_start)})` : ""}.
          </p>
        </div>
      </section>

      {periods.length > 0 ? (
        <section className="rounded border border-[#e1c878] bg-white">
          <h3 className="border-b border-[#f0dfae] px-4 py-3 text-sm font-semibold text-[#681414]">
            Running dasha at the question
          </h3>
          <dl className="grid sm:grid-cols-3">
            {periods.map((period) => (
              <div key={period.level} className="border-b border-[#f0dfae] px-4 py-3 sm:border-b-0 sm:border-r last:border-r-0">
                <dt className="text-xs font-semibold uppercase tracking-wide text-stone-500">{period.level}</dt>
                <dd className="mt-1 text-sm text-stone-900">
                  {period.lord} <span className="text-stone-500">until {period.end}</span>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  );
}

function GuideItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-[#f0dfae] pb-2">
      <dt className="text-xs font-semibold uppercase tracking-wide text-stone-500">{label}</dt>
      <dd className="mt-1 text-stone-900">{value}</dd>
    </div>
  );
}

function DataTable({
  title,
  headers,
  rows,
  highlightRow = -1,
}: {
  title: string;
  headers: string[];
  rows: string[][];
  highlightRow?: number;
}) {
  return (
    <section className="rounded border border-[#e1c878] bg-white">
      <h3 className="border-b border-[#f0dfae] px-4 py-3 text-sm font-semibold text-[#681414]">{title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="bg-[#fffaf0] text-xs uppercase tracking-wide text-stone-500">
            <tr>
              {headers.map((header) => (
                <th key={header} scope="col" className="px-3 py-2 font-semibold">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr
                key={`${title}-${index}`}
                className={`border-t border-[#f0dfae] ${index === highlightRow ? "bg-[#fff3cf]" : ""}`}
              >
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className={`px-3 py-2 ${cellIndex === 0 ? "font-semibold text-stone-900" : "text-stone-700"}`}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// "2026-12-19T10:30:00+05:30" -> "19 Dec 2026, 10:30" without converting
// to the viewer's timezone: the moment is local to the question place.
function formatLocal(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!match) return value;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${Number(match[3])} ${months[Number(match[2]) - 1]} ${match[1]}, ${match[4]}:${match[5]}`;
}

function parseMoment(date: string, time: string) {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeMatch = /^(\d{2}):(\d{2})/.exec(time);
  if (!dateMatch || !timeMatch) return null;
  return {
    year: Number(dateMatch[1]),
    month: Number(dateMatch[2]),
    day: Number(dateMatch[3]),
    hour: Number(timeMatch[1]),
    minute: Number(timeMatch[2]),
  };
}

function readHoraryResult(payload: unknown): HoraryResult | null {
  if (!isRecord(payload)) return null;
  const required = ["horary", "question", "ascendant", "ruling_planets", "dasha"];
  const lists = ["planets", "cusps", "planet_significators", "house_significators"];
  if (!required.every((key) => isRecord(payload[key]))) return null;
  if (!lists.every((key) => Array.isArray(payload[key]))) return null;
  const ruling = payload.ruling_planets as Record<string, unknown>;
  if (!Array.isArray(ruling.components) || !Array.isArray(ruling.ordered_unique)) return null;
  return payload as unknown as HoraryResult;
}

function readCities(payload: unknown): CityResult[] {
  if (!isRecord(payload) || !Array.isArray(payload.results)) return [];

  return payload.results.flatMap((value) => {
    if (!isRecord(value)) return [];
    const name = stringValue(value.name);
    const country = stringValue(value.country);
    const timezone = stringValue(value.timezone);
    const lat = finiteNumber(value.lat);
    const lng = finiteNumber(value.lng);

    if (!name || !country || !timezone || lat === null || lng === null) return [];

    return [
      {
        name,
        country,
        timezone,
        lat,
        lng,
        state: nullableString(value.state),
        district: nullableString(value.district),
      },
    ];
  });
}

function readError(payload: unknown) {
  if (!isRecord(payload)) return "";
  return stringValue(payload.error) || stringValue(payload.message) || stringValue(payload.detail);
}

function cityDisplayName(city: CityResult) {
  return [city.name, city.state, city.country].filter(Boolean).join(", ");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function nullableString(value: unknown) {
  const text = stringValue(value);
  return text || null;
}

function finiteNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
