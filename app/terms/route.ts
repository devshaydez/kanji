import { legalResponse, termsHtml } from "../../lib/legal";

/** Plain terms page for Google OAuth branding. No product UI. */
export function GET() {
  return legalResponse(termsHtml());
}
