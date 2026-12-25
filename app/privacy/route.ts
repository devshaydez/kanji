import { legalResponse, privacyHtml } from "../../lib/legal";

/** Plain privacy page for Google OAuth branding. No product UI. */
export function GET() {
  return legalResponse(privacyHtml());
}
