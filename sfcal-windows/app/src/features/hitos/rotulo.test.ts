import { describe, expect, test } from "vitest";
import { trackingRotulo } from "./rotulo";

describe("tracking del rótulo del nivel (A-10.6, M8c-2)", () => {
  test("SF Mono (33,38 pt los seis caracteres, medido en el Mac) usa el 0,5 del original", () => {
    expect(trackingRotulo(33.380859375 / 6)).toBe("0.5px");
  });
  test("Consolas (0,55 em), Cascadia Mono, Courier New o sin canvas conservan 1,2 px", () => {
    for (const avance of [0.55 * 9, 5.27, 32.4052734375 / 6, 0]) expect(trackingRotulo(avance)).toBe("1.2px");
  });
});
