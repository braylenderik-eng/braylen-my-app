// The iPhone app serves the game from capacitor://localhost and Android from https://localhost,
// so the site's API routes must let those origins call them. Nobody else gets CORS headers.
export const APP_ORIGINS = ["capacitor://localhost", "https://localhost"];

export function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin || !APP_ORIGINS.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}
