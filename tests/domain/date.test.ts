import { describe, expect, it } from "vitest";

import {
  BUSINESS_TIME_ZONE,
  addDaysToIsoDate,
  formatIsoDate,
  formatMonthAndYear,
  isValidIsoDate,
  isoDateInTimeZone,
} from "@/lib/domain/date";

describe("formatIsoDate", () => {
  it("convierte AAAA-MM-DD en DD/MM/AAAA", () => {
    expect(formatIsoDate("2026-11-27")).toBe("27/11/2026");
  });

  it("conserva los ceros a la izquierda", () => {
    expect(formatIsoDate("2026-01-05")).toBe("05/01/2026");
  });

  it("no depende de la zona horaria en los límites del año", () => {
    expect(formatIsoDate("2025-12-31")).toBe("31/12/2025");
    expect(formatIsoDate("2026-01-01")).toBe("01/01/2026");
  });

  it.each(["", "27/11/2026", "2026-11-27T10:00:00Z", "2026-1-5", "texto"])(
    "rechaza un formato no válido: %j",
    (value) => {
      expect(() => formatIsoDate(value)).toThrow(RangeError);
    },
  );
});

describe("isoDateInTimeZone", () => {
  it("usa Europe/Madrid como zona del negocio", () => {
    expect(BUSINESS_TIME_ZONE).toBe("Europe/Madrid");
  });

  it("a mediodía UTC coincide con la fecha UTC", () => {
    expect(isoDateInTimeZone(new Date("2026-11-27T12:00:00Z"), BUSINESS_TIME_ZONE)).toBe("2026-11-27");
  });

  it("en invierno (UTC+1), las 23:30 UTC ya son el día siguiente en Madrid", () => {
    expect(isoDateInTimeZone(new Date("2026-01-14T23:30:00Z"), BUSINESS_TIME_ZONE)).toBe("2026-01-15");
    expect(isoDateInTimeZone(new Date("2026-01-14T22:59:59Z"), BUSINESS_TIME_ZONE)).toBe("2026-01-14");
  });

  it("en verano (UTC+2), las 22:00 UTC ya son el día siguiente en Madrid", () => {
    expect(isoDateInTimeZone(new Date("2026-07-31T22:00:00Z"), BUSINESS_TIME_ZONE)).toBe("2026-08-01");
    expect(isoDateInTimeZone(new Date("2026-07-31T21:59:59Z"), BUSINESS_TIME_ZONE)).toBe("2026-07-31");
  });

  it("cambia de año en Nochevieja", () => {
    expect(isoDateInTimeZone(new Date("2026-12-31T23:00:00Z"), BUSINESS_TIME_ZONE)).toBe("2027-01-01");
  });

  it("respeta otras zonas (no depende de la del proceso)", () => {
    const instant = new Date("2026-03-01T03:00:00Z");
    expect(isoDateInTimeZone(instant, "UTC")).toBe("2026-03-01");
    expect(isoDateInTimeZone(instant, "America/New_York")).toBe("2026-02-28");
  });

  it("lanza RangeError con un instante o una zona no válidos", () => {
    expect(() => isoDateInTimeZone(new Date("no es fecha"), BUSINESS_TIME_ZONE)).toThrow(RangeError);
    expect(() => isoDateInTimeZone(new Date(), "Zona/Inventada")).toThrow(RangeError);
  });
});

describe("isValidIsoDate", () => {
  it.each(["2026-11-30", "2028-02-29", "2000-02-29", "0001-01-01", "9999-12-31"])(
    "acepta una fecha real: %s",
    (value) => {
      expect(isValidIsoDate(value)).toBe(true);
    },
  );

  it.each([
    "",
    "2026-02-29",
    "1900-02-29",
    "2026-02-30",
    "2026-13-01",
    "2026-00-10",
    "2026-04-31",
    "0000-01-01",
    "2026-1-5",
    "30/11/2026",
    "2026-11-30T00:00:00Z",
    " 2026-11-30",
  ])("rechaza %j", (value) => {
    expect(isValidIsoDate(value)).toBe(false);
  });
});

describe("addDaysToIsoDate", () => {
  it("suma días dentro del mes", () => {
    expect(addDaysToIsoDate("2026-11-01", 15)).toBe("2026-11-16");
  });

  it("con 0 días devuelve la misma fecha", () => {
    expect(addDaysToIsoDate("2026-11-30", 0)).toBe("2026-11-30");
  });

  it("admite días negativos", () => {
    expect(addDaysToIsoDate("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("cruza el fin de mes", () => {
    expect(addDaysToIsoDate("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDaysToIsoDate("2026-04-30", 1)).toBe("2026-05-01");
    expect(addDaysToIsoDate("2026-01-31", 30)).toBe("2026-03-02");
  });

  it("cruza el fin de año", () => {
    expect(addDaysToIsoDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysToIsoDate("2026-12-15", 30)).toBe("2027-01-14");
    expect(addDaysToIsoDate("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("respeta los años bisiestos", () => {
    expect(addDaysToIsoDate("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDaysToIsoDate("2028-02-29", 1)).toBe("2028-03-01");
    expect(addDaysToIsoDate("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDaysToIsoDate("2100-02-28", 1)).toBe("2100-03-01");
    expect(addDaysToIsoDate("2028-01-31", 30)).toBe("2028-03-01");
  });

  // En Europe/Madrid el día del cambio de hora dura 23 o 25 horas; en UTC no.
  it("no se ve afectada por el cambio de hora de marzo (29/03/2026)", () => {
    expect(addDaysToIsoDate("2026-03-28", 1)).toBe("2026-03-29");
    expect(addDaysToIsoDate("2026-03-29", 1)).toBe("2026-03-30");
    expect(addDaysToIsoDate("2026-03-15", 30)).toBe("2026-04-14");
  });

  it("no se ve afectada por el cambio de hora de octubre (25/10/2026)", () => {
    expect(addDaysToIsoDate("2026-10-24", 1)).toBe("2026-10-25");
    expect(addDaysToIsoDate("2026-10-25", 1)).toBe("2026-10-26");
    expect(addDaysToIsoDate("2026-10-01", 30)).toBe("2026-10-31");
  });

  it("también en el cambio de hora de EE. UU. (08/03/2026 y 01/11/2026)", () => {
    expect(addDaysToIsoDate("2026-03-08", 1)).toBe("2026-03-09");
    expect(addDaysToIsoDate("2026-11-01", 1)).toBe("2026-11-02");
  });

  it("funciona con años de menos de 4 cifras sin confundirlos con 19xx", () => {
    expect(addDaysToIsoDate("0050-12-31", 1)).toBe("0051-01-01");
  });

  it.each(["", "2026-02-30", "2026-13-01", "30/11/2026", "2026-11-30T10:00:00Z", "abc"])(
    "lanza RangeError con una fecha no válida: %j",
    (value) => {
      expect(() => addDaysToIsoDate(value, 1)).toThrow(RangeError);
    },
  );

  it.each([1.5, -0.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])(
    "lanza RangeError con un número de días no entero o fuera de rango: %s",
    (days) => {
      expect(() => addDaysToIsoDate("2026-11-30", days)).toThrow(RangeError);
    },
  );

  it("lanza RangeError si el resultado sale del rango 0001–9999", () => {
    expect(() => addDaysToIsoDate("9999-12-31", 1)).toThrow(RangeError);
    expect(() => addDaysToIsoDate("0001-01-01", -1)).toThrow(RangeError);
    expect(() => addDaysToIsoDate("2026-11-30", 1e12)).toThrow(RangeError);
  });
});

describe("formatMonthAndYear", () => {
  it("devuelve el mes en español con mayúscula inicial y el año", () => {
    expect(formatMonthAndYear("2026-12-01")).toBe("Diciembre de 2026");
  });

  it.each([
    ["2026-01-31", "Enero de 2026"],
    ["2026-02-28", "Febrero de 2026"],
    ["2026-03-15", "Marzo de 2026"],
    ["2026-04-30", "Abril de 2026"],
    ["2026-05-01", "Mayo de 2026"],
    ["2026-06-15", "Junio de 2026"],
    ["2026-07-15", "Julio de 2026"],
    ["2026-08-15", "Agosto de 2026"],
    ["2026-09-15", "Septiembre de 2026"],
    ["2026-10-25", "Octubre de 2026"],
    ["2026-11-30", "Noviembre de 2026"],
    ["2026-12-31", "Diciembre de 2026"],
  ])("%s → %s", (isoDate, expected) => {
    expect(formatMonthAndYear(isoDate)).toBe(expected);
  });

  it("acepta el 29 de febrero de un año bisiesto", () => {
    expect(formatMonthAndYear("2028-02-29")).toBe("Febrero de 2028");
  });

  it("conserva las 4 cifras en años pequeños", () => {
    expect(formatMonthAndYear("0050-07-01")).toBe("Julio de 0050");
  });

  it.each(["", "2026-02-29", "2026-13-01", "2026-00-10", "01/12/2026", "2026-12-01T00:00:00Z"])(
    "lanza RangeError con una fecha no válida: %j",
    (value) => {
      expect(() => formatMonthAndYear(value)).toThrow(RangeError);
    },
  );
});
