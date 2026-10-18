// Pure helpers used by app/api/analyze/route.ts. Kept free of Gemini/Next imports so they can be unit tested.

export interface ExistingReport {
  id: string;
  lat: number;
  lon: number;
  category: string;
  createdAt: string;
}

export interface GroundingChunk {
  web?: { uri?: string; title?: string };
}

export interface GroundingSource {
  uri: string;
  title: string;
}

export const DUPLICATE_RADIUS_METERS = 100;

const DEPARTMENT_MAP: Record<string, string> = {
  pothole: "Municipal Roads Department",
  water_leakage: "State Water Board",
  streetlight: "Local Electrical Department",
  waste_management: "Municipal Sanitation",
  other: "General Municipal Corporation",
};

const OFFICIAL_URL_MAP: Record<string, string> = {
  "Municipal Roads Department": "https://morth.nic.in/",
  "State Water Board": "https://jalshakti-ddws.gov.in/",
  "Local Electrical Department": "https://powermin.gov.in/",
  "Municipal Sanitation": "https://sbm.gov.in/",
  "General Municipal Corporation": "https://mohua.gov.in/",
};

/** Great-circle distance in metres. */
export function haversine(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Strips markdown fences / surrounding prose from a model reply and parses the JSON object inside. Throws on invalid JSON. */
export function parseModelJson<T = unknown>(raw: string): T {
  const cleaned = raw
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .replace(/^\s*[\r\n]+/, "")
    .trim();
  const jsonStart = cleaned.indexOf("{");
  const jsonEnd = cleaned.lastIndexOf("}");
  const jsonStr = jsonStart !== -1 && jsonEnd !== -1
    ? cleaned.slice(jsonStart, jsonEnd + 1)
    : cleaned;
  return JSON.parse(jsonStr);
}

/** Same-category reports within DUPLICATE_RADIUS_METERS of (lat, lon), annotated with rounded distance. */
export function findDuplicates(
  reports: ExistingReport[],
  lat: number,
  lon: number,
  category: string
) {
  return reports
    .filter(
      (r) =>
        r.category === category &&
        haversine(lat, lon, r.lat, r.lon) <= DUPLICATE_RADIUS_METERS
    )
    .map((r) => ({
      ...r,
      distanceMeters: Math.round(haversine(lat, lon, r.lat, r.lon)),
    }));
}

export function departmentFor(category: string) {
  return DEPARTMENT_MAP[category] ?? "Municipal Corporation";
}

export function officialUrlFor(department: string) {
  return OFFICIAL_URL_MAP[department] ?? "https://www.india.gov.in";
}

/** Models sometimes repeat the whole "Urgency: …" block; keep only the first copy. */
export function dedupeUrgency(text: string) {
  const urgencyCount = (text.match(/Urgency:/g) || []).length;
  return urgencyCount > 1
    ? "Urgency:" + text.split("Urgency:").filter(Boolean)[0].trimEnd()
    : text;
}

export function extractSources(chunks: GroundingChunk[]): GroundingSource[] {
  return chunks
    .map((c) => c.web)
    .filter((w): w is { uri: string; title?: string } => !!w?.uri)
    .map((w) => ({ uri: w.uri, title: w.title ?? w.uri }));
}

/** Pulls the ResolutionTime and Policy context lines out of the severity text, returning the cleaned prose alongside them. */
export function parseAssessment(text: string) {
  const resolutionMatch = text.match(/ResolutionTime:\s*(.+)/i);
  const resolutionTimeEstimate = resolutionMatch ? resolutionMatch[1].trim() : null;
  let assessment = text.replace(/ResolutionTime:\s*.+/i, "").trim();

  const policyMatch = assessment.match(/Policy context:\s*(.+?)(?=\n|$)/i);
  const policyContext = policyMatch ? policyMatch[1].trim() : null;
  assessment = assessment
    .replace(/Policy context:\s*.+/i, "")
    .replace(/^Assessment:\s*/im, "")
    .trim();

  return { assessment, resolutionTimeEstimate, policyContext };
}

/** Reads the "Urgency: X/5" first line of an assessment; defaults to 3 when missing. */
export function parseUrgency(assessment: string | undefined) {
  const line = assessment?.split("\n")[0] ?? "Urgency: 3/5";
  const score = parseInt(line.match(/(\d)/)?.[1] ?? "3");
  let tone: string;
  if (score >= 5) tone = "URGENT: Immediate action required.";
  else if (score >= 4) tone = "High priority — action needed within 48 hours.";
  else if (score >= 3) tone = "Moderate priority — schedule within one week.";
  else tone = "Routine — address in next maintenance cycle.";
  return { line, score, tone };
}
