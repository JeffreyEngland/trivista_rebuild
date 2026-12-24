import { describe, expect, it } from "vitest";
import {
  extractDelimitedPayload,
  parseEmployeeRows,
  parseRideRows,
  parseShiftRows,
  splitDelimitedRows,
} from "./parse.js";
import { MOCK_EMPLOYEE_XML, MOCK_RIDES_XML, MOCK_SHIFTS_XML } from "./fixtures.js";

describe("FileMaker XML parsing", () => {
  it("extracts the delimited payload from fmresultset XML", () => {
    const payload = extractDelimitedPayload(MOCK_EMPLOYEE_XML);
    expect(payload).toContain("Alex,Rivera,arivera,1234,Level_4,101");
  });

  it("splits spec pipe rows and live paragraph rows", () => {
    expect(splitDelimitedRows("a,b|c,d")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
    expect(splitDelimitedRows("a,b\nc,d")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
  });

  it("parses employee, shift, and ride rows", () => {
    const employees = parseEmployeeRows(extractDelimitedPayload(MOCK_EMPLOYEE_XML));
    expect(employees[0]).toMatchObject({ firstName: "Alex", pin: "1234", fmEmployeeId: "101" });

    const shifts = parseShiftRows(extractDelimitedPayload(MOCK_SHIFTS_XML));
    expect(shifts[0]?.employeeName).toBe("Alex Rivera");
    expect(shifts).toHaveLength(3);

    const rides = parseRideRows(extractDelimitedPayload(MOCK_RIDES_XML));
    expect(rides.map((ride) => ride.name)).toContain("Himalaya");
  });
});
