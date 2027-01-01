import { z } from "zod";
import { getBearerAuthorization } from "@/lib/agui-server";
import {
  buildVietnamCorridorWaypoints,
  buildVietnamDomesticPath,
  isLeafletPolylineInVietnam,
  isPointInVietnamCorridor,
  leafletGeometry,
  needsVietnamCoastalCorridor,
} from "@/features/transport/utils/route-draft";

const pointSchema = z.tuple([
  z.number().finite().min(-90).max(90),
  z.number().finite().min(-180).max(180),
]);

const geometryRequestSchema = z.object({
  points: z.array(pointSchema).min(2).max(40),
});

type LatLng = [number, number];

function resolveOsrmBaseUrl(): string {
  const configured = process.env.OSRM_BASE_URL?.trim();
  return (configured && configured.length > 0
    ? configured
    : "https://router.project-osrm.org"
  ).replace(/\/+$/, "");
}

async function fetchOsrmPolyline(
  pts: readonly LatLng[],
  baseUrl: string
): Promise<LatLng[] | null> {
  if (pts.length < 2) return null;
  const coords = pts.map(([lat, lng]) => `${lng},${lat}`).join(";");
  const url = `${baseUrl}/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=false`;
  try {
    const response = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(4_500),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      routes?: Array<{ geometry?: { coordinates?: [number, number][] } }>;
    };
    const rawCoords = data?.routes?.[0]?.geometry?.coordinates;
    if (!Array.isArray(rawCoords) || rawCoords.length < 2) return null;
    return leafletGeometry(rawCoords);
  } catch {
    return null;
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!getBearerAuthorization(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = geometryRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Invalid route points" },
      { status: 400 }
    );
  }

  const points: LatLng[] = parsed.data.points;
  const baseUrl = resolveOsrmBaseUrl();

  const allInVietnam = points.every(([lat, lng]) =>
    isPointInVietnamCorridor(lat, lng)
  );
  const anyCrossRegion = points.some((point, index) => {
    if (index === points.length - 1) return false;
    const next = points[index + 1]!;
    return needsVietnamCoastalCorridor(point[0], point[1], next[0], next[1]);
  });

  if (!anyCrossRegion) {
    const direct = await fetchOsrmPolyline(points, baseUrl);
    if (
      direct &&
      direct.length >= 2 &&
      (!allInVietnam || isLeafletPolylineInVietnam(direct))
    ) {
      return Response.json({ path: direct, isRoadGeometry: true });
    }
  }

  const merged: LatLng[] = [];
  let anyOsrmSucceeded = false;

  for (let idx = 0; idx < points.length - 1; idx += 1) {
    const [startLat, startLng] = points[idx]!;
    const [endLat, endLng] = points[idx + 1]!;
    const waypoints = buildVietnamCorridorWaypoints(
      startLat,
      startLng,
      endLat,
      endLng
    );
    const legOsrm = await fetchOsrmPolyline(waypoints, baseUrl);

    let legPath: LatLng[];
    if (
      legOsrm &&
      legOsrm.length >= 2 &&
      (!allInVietnam || isLeafletPolylineInVietnam(legOsrm))
    ) {
      legPath = legOsrm;
      anyOsrmSucceeded = true;
    } else {
      legPath = waypoints;
    }

    if (merged.length > 0 && legPath.length > 0) {
      merged.push(...legPath.slice(1));
    } else {
      merged.push(...legPath);
    }
  }

  if (anyOsrmSucceeded && merged.length >= 2) {
    return Response.json({ path: merged, isRoadGeometry: true });
  }

  return Response.json({
    path: buildVietnamDomesticPath(points),
    isRoadGeometry: false,
  });
}
