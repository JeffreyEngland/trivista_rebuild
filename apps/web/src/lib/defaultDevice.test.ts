import { describe, expect, it } from "vitest";
import type { Device } from "../api";
import { findFrontCounterDevice, resolveAttendantDevice } from "./defaultDevice";

const devices: Device[] = [
  {
    id: "bar",
    name: "Bar iPad",
    location: "Bar",
    rides_id: "bar",
    embed_ip: "192.168.1.89",
    scan_type: "camera",
    camera_location: "back",
    admission_timeout_sec: 90,
    mode: "Arcade",
  },
  {
    id: "front",
    name: "Front Counter iPad",
    location: "Front Counter",
    rides_id: "front-counter",
    embed_ip: "192.168.1.99",
    scan_type: "camera",
    camera_location: "back",
    admission_timeout_sec: 90,
    mode: "Rides",
  },
];

describe("attendant device default", () => {
  it("defaults to Front Counter embed IP 192.168.1.99", () => {
    expect(findFrontCounterDevice(devices)?.id).toBe("front");
    expect(resolveAttendantDevice(devices, "bar", false)?.embed_ip).toBe("192.168.1.99");
  });

  it("keeps an admin-assigned device", () => {
    expect(resolveAttendantDevice(devices, "bar", true)?.location).toBe("Bar");
  });
});
