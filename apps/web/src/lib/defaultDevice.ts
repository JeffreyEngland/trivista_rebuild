import type { Device } from "../api";

export const FRONT_COUNTER_EMBED_IP = "192.168.1.99";

export function findFrontCounterDevice(devices: Device[]): Device | null {
  return (
    devices.find((device) => device.embed_ip === FRONT_COUNTER_EMBED_IP) ??
    devices.find((device) => device.location === "Front Counter") ??
    devices[0] ??
    null
  );
}

export function resolveAttendantDevice(
  devices: Device[],
  storedDeviceId: string | null,
  assignedByAdmin: boolean,
): Device | null {
  if (assignedByAdmin && storedDeviceId) {
    return devices.find((device) => device.id === storedDeviceId) ?? findFrontCounterDevice(devices);
  }
  return findFrontCounterDevice(devices);
}
