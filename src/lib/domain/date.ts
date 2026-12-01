const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function formatIsoDate(isoDate: string): string {
  const match = ISO_DATE_PATTERN.exec(isoDate);
  if (!match) {
    throw new RangeError(`Fecha con formato no válido: ${isoDate}`);
  }
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

export const BUSINESS_TIME_ZONE = "Europe/Madrid";

export function isoDateInTimeZone(instant: Date, timeZone: string): string {
  if (Number.isNaN(instant.getTime())) {
    throw new RangeError("isoDateInTimeZone: instante no válido.");
  }

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);

  const part = (type: "year" | "month" | "day") =>
    parts.find((candidate) => candidate.type === type)?.value ?? "";

  return `${part("year").padStart(4, "0")}-${part("month")}-${part("day")}`;
}

const MIN_YEAR = 1;
const MAX_YEAR = 9999;

type IsoDateParts = { year: number; month: number; day: number };

function utcMidnight({ year, month, day }: IsoDateParts): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

function partsOf(date: Date): IsoDateParts {
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

function toIsoDate({ year, month, day }: IsoDateParts): string {
  const pad = (value: number, length: number) => String(value).padStart(length, "0");
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

function parseIsoDate(isoDate: string): IsoDateParts | null {
  const match = ISO_DATE_PATTERN.exec(isoDate);
  if (!match) return null;
  const parts = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  if (parts.year < MIN_YEAR) return null;
  return toIsoDate(partsOf(utcMidnight(parts))) === isoDate ? parts : null;
}

export function isValidIsoDate(value: string): boolean {
  return parseIsoDate(value) !== null;
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const parts = parseIsoDate(isoDate);
  if (parts === null) {
    throw new RangeError(`addDaysToIsoDate: fecha no válida: ${JSON.stringify(isoDate)}`);
  }
  if (!Number.isSafeInteger(days)) {
    throw new RangeError(`addDaysToIsoDate: el número de días debe ser entero: ${days}`);
  }

  const result = partsOf(utcMidnight({ ...parts, day: parts.day + days }));
  if (!(result.year >= MIN_YEAR && result.year <= MAX_YEAR)) {
    throw new RangeError("addDaysToIsoDate: el resultado sale del rango de años 0001–9999.");
  }
  return toIsoDate(result);
}

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

export function formatMonthAndYear(isoDate: string): string {
  const parts = parseIsoDate(isoDate);
  if (parts === null) {
    throw new RangeError(`formatMonthAndYear: fecha no válida: ${JSON.stringify(isoDate)}`);
  }
  return `${MONTH_NAMES[parts.month - 1]} de ${String(parts.year).padStart(4, "0")}`;
}
