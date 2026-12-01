export const FEST_EVENTS = [
  { slug: "hackathon", minTeam: 2, maxTeam: 4, name: "Hackathon", number: "01", accent: "#43dff4", description: "Build and present a working solution.", whatsappLink: "https://chat.whatsapp.com/CikVU3IG174BHui2MWCXof" },
  { slug: "ctf", minTeam: 2, maxTeam: 4, name: "CTF", number: "02", accent: "#ff9a6b", description: "Jeopardy-style security challenges.", whatsappLink: null },
  { slug: "circuit-breaker", minTeam: 2, maxTeam: 2, name: "Circuit Breaker", number: "03", accent: "#d8ef62", description: "Hands-on circuit and engineering challenge.", whatsappLink: "https://chat.whatsapp.com/DbJdX6a9a2c8U6AtXlgoym" },
  { slug: "crack-the-code", minTeam: 2, maxTeam: 2, name: "Crack the Code", number: "04", accent: "#b89cff", description: "Timed collaborative problem solving.", whatsappLink: "https://chat.whatsapp.com/FtmAW6x5v0W4FZJ42FKoio" },
  { slug: "e-sports", minTeam: 2, maxTeam: 4, name: "E-sports", number: "05", accent: "#ff67ae", description: "Competitive team gaming arena.", whatsappLink: "https://chat.whatsapp.com/K6V8U1suULKENHAQo5bsk2" },
] as const;

export type FestEventSlug = (typeof FEST_EVENTS)[number]["slug"];

export function findFestEvent(slug: string) {
  return FEST_EVENTS.find((event) => event.slug === slug);
}

export function displayedTeamCount(slug: string, count: number) {
  return slug === "hackathon" ? Math.max(0, count - 15) : count;
}

/** Team-size limits per event, mirroring the public site's registration rules. */
export function teamSizeLimits(slug: string | null | undefined) {
  const e = findFestEvent(slug ?? "");
  return { min: e?.minTeam ?? 2, max: e?.maxTeam ?? 4 };
}
