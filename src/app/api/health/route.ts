/**
 * Lightweight application health endpoint.
 * This app processes images locally and does not require a database.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({
    ok: true,
    service: "photo-collage-studio",
  });
}
