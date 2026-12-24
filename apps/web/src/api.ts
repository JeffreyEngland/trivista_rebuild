export type Employee = {
  id: string;
  fmEmployeeId: string;
  name: string;
  role: string;
  privilegeLevel: string;
};

export type Device = {
  id: string;
  name: string;
  location: string;
  rides_id: string | null;
  embed_ip: string;
  scan_type: "camera" | "linea" | "pro" | "linea pro";
  camera_location: "front" | "back";
  admission_timeout_sec: number;
  mode: "Rides" | "Arcade";
};

const TOKEN_KEY = "neb.session";
const DEVICE_KEY = "neb.deviceId";
const DEVICE_ADMIN_KEY = "neb.deviceAssignedByAdmin";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getStoredDeviceId(): string | null {
  return localStorage.getItem(DEVICE_KEY);
}

export function setStoredDeviceId(id: string | null) {
  if (id) localStorage.setItem(DEVICE_KEY, id);
  else localStorage.removeItem(DEVICE_KEY);
}

export function isDeviceAssignedByAdmin(): boolean {
  return localStorage.getItem(DEVICE_ADMIN_KEY) === "1";
}

export function setDeviceAssignedByAdmin(assigned: boolean) {
  if (assigned) localStorage.setItem(DEVICE_ADMIN_KEY, "1");
  else localStorage.removeItem(DEVICE_ADMIN_KEY);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(path, { ...init, headers });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error || `Request failed (${response.status})`);
  }
  return body as T;
}

export const api = {
  health: () => request<{ ok: boolean; filemakerMock: boolean; embedMock: boolean }>("/api/health"),
  devices: () => request<{ devices: Device[] }>("/api/devices"),
  login: (pin: string, deviceId: string | null) =>
    request<{ token: string; employee: Employee }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ pin, deviceId }),
    }),
  me: () => request<{ employee: Employee }>("/api/auth/me"),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  rides: (params?: { type?: string; category?: string }) => {
    const search = new URLSearchParams();
    if (params?.type) search.set("type", params.type);
    if (params?.category) search.set("category", params.category);
    const query = search.toString();
    return request<{ rides: Array<Record<string, unknown>> }>(`/api/rides${query ? `?${query}` : ""}`);
  },
  rideByGame: (fmGameId: string) => request<{ ride: Record<string, unknown> }>(`/api/rides/by-game/${encodeURIComponent(fmGameId)}`),
  rules: (id: string) => request<{ rules: Array<{ id: string; rule_text: string }> }>(`/api/rides/${id}/rules`),
  shifts: (params?: { date?: string; mine?: boolean; section?: string; period?: string }) => {
    const search = new URLSearchParams();
    if (params?.date) search.set("date", params.date);
    if (params?.mine) search.set("mine", "1");
    if (params?.section) search.set("section", params.section);
    if (params?.period) search.set("period", params.period);
    const query = search.toString();
    return request<{ date: string; shifts: Array<Record<string, string | null>> }>(`/api/shifts${query ? `?${query}` : ""}`);
  },
  previousSessions: () => request<{ sessions: Array<Record<string, unknown>> }>("/api/history/previous-sessions"),
  merges: (limit = 4) => request<{ merges: Array<Record<string, unknown>> }>(`/api/history/merges?limit=${limit}`),
  card: (marking: string, deviceId: string | null) =>
    request<Record<string, unknown>>(
      `/api/cards/${encodeURIComponent(marking)}${deviceId ? `?deviceId=${deviceId}` : ""}`,
    ),
  history: (marking: string, pageRecords: number, deviceId: string | null) =>
    request<Record<string, unknown>>(
      `/api/cards/${encodeURIComponent(marking)}/history?pageRecords=${pageRecords}${deviceId ? `&deviceId=${deviceId}` : ""}`,
    ),
  updateDevice: (id: string, patch: Partial<Device>) =>
    request<{ device: Device }>(`/api/devices/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  syncStatus: () => request<{ filemakerMock: boolean; embedMock: boolean; jobs: Array<Record<string, unknown>> }>("/api/sync/status"),
  sync: (job: "employees" | "shifts" | "rides" | "ride-rules" | "all") =>
    request<Record<string, unknown>>(`/api/sync/${job}`, { method: "POST", body: JSON.stringify({}) }),
  startAdmissionSession: () =>
    request<{ session: { id: string } }>("/api/admissions/sessions", { method: "POST", body: JSON.stringify({}) }),
  admissionSession: (id: string) => request<Record<string, unknown>>(`/api/admissions/sessions/${id}`),
  exitAdmissionSession: (id: string) =>
    request<{ ok: boolean; deleted: boolean }>(`/api/admissions/sessions/${id}/exit`, {
      method: "POST",
      body: JSON.stringify({}),
    }),
  chargeAdmission: (body: { sessionId: string; cardMarking: string; quantity: number }) =>
    request<Record<string, unknown>>("/api/admissions/charge", { method: "POST", body: JSON.stringify(body) }),
  addAdmissionSwipe: (admissionId: string) =>
    request<Record<string, unknown>>(`/api/admissions/${admissionId}/swipe`, {
      method: "POST",
      body: JSON.stringify({}),
    }),
  refundSwipe: (swipeResultId: string) =>
    request<Record<string, unknown>>("/api/refunds/swipe", {
      method: "POST",
      body: JSON.stringify({ swipeResultId }),
    }),
  refundRide: (body: { cardMarking: string; rideGameId: string; quantity: number }) =>
    request<Record<string, unknown>>("/api/refunds/ride", { method: "POST", body: JSON.stringify(body) }),
  refundArcade: (body: { cardMarking: string; rideGameId: string; reason: string }) =>
    request<Record<string, unknown>>("/api/refunds/arcade", { method: "POST", body: JSON.stringify(body) }),
  mergeCards: (body: { sourceCard: string; destinationCard: string }) =>
    request<Record<string, unknown>>("/api/cards/merge", { method: "POST", body: JSON.stringify(body) }),
  dailyStats: (date?: string) =>
    request<{ stats: Array<Record<string, unknown>> }>(`/api/stats/daily${date ? `?date=${date}` : ""}`),
  runDailyStats: (body?: { date?: string; rideGameId?: string }) =>
    request<Record<string, unknown>>("/api/stats/daily", { method: "POST", body: JSON.stringify(body ?? {}) }),
};

export function isManager(employee: Employee | null): boolean {
  const value = (employee?.privilegeLevel ?? "").trim().toLowerCase().replaceAll(" ", "_");
  return ["level_1", "level_2", "level_3"].includes(value);
}
