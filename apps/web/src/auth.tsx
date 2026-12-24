import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  api,
  getStoredDeviceId,
  getToken,
  isDeviceAssignedByAdmin,
  setDeviceAssignedByAdmin,
  setStoredDeviceId,
  setToken,
  type Device,
  type Employee,
} from "./api";
import { resolveAttendantDevice } from "./lib/defaultDevice";

type AuthState = {
  ready: boolean;
  employee: Employee | null;
  device: Device | null;
  devices: Device[];
  login: (pin: string) => Promise<void>;
  logout: () => Promise<void>;
  selectDevice: (device: Device, assignedByAdmin?: boolean) => void;
  refreshDevices: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [device, setDevice] = useState<Device | null>(null);

  async function refreshDevices() {
    const result = await api.devices();
    setDevices(result.devices);
    const match = resolveAttendantDevice(result.devices, getStoredDeviceId(), isDeviceAssignedByAdmin());
    setDevice(match);
    if (match) setStoredDeviceId(match.id);
  }

  useEffect(() => {
    (async () => {
      try {
        await refreshDevices();
        if (getToken()) {
          const me = await api.me();
          setEmployee(me.employee);
        }
      } catch {
        setToken(null);
        setEmployee(null);
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      ready,
      employee,
      device,
      devices,
      refreshDevices,
      selectDevice(next, assignedByAdmin = false) {
        setDevice(next);
        setStoredDeviceId(next.id);
        if (assignedByAdmin) setDeviceAssignedByAdmin(true);
      },
      async login(pin: string) {
        const result = await api.login(pin, device?.id ?? null);
        setToken(result.token);
        setEmployee(result.employee);
      },
      async logout() {
        try {
          await api.logout();
        } catch {
          // Session may already be gone.
        }
        setToken(null);
        setEmployee(null);
      },
    }),
    [ready, employee, device, devices],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("AuthProvider missing");
  return value;
}
