/// <reference lib="webworker" />
import { parseOverpassJson, type OsmParsedTile, type OverpassResponse } from './osmService';
import type { OsmLoadSource, OsmZoneMeta } from './types';

export interface OsmWorkerRequest {
  id: number;
  raw: OverpassResponse;
  zone: OsmZoneMeta;
  source: OsmLoadSource;
}

export interface OsmWorkerResponse {
  id: number;
  tile?: OsmParsedTile;
  error?: string;
}

/**
 * Dedicated Web Worker that parses raw Overpass API / GeoJSON OpenStreetMap payloads
 * into 1:1 local-metric ENU building footprints, roads, piazze, parks, and POIs
 * completely off the main UI/WebGL thread to prevent frame stutters (>100ms).
 */
self.onmessage = (event: MessageEvent<OsmWorkerRequest>) => {
  const { id, raw, zone, source } = event.data;
  try {
    const tile = parseOverpassJson(raw, zone, source);
    const resp: OsmWorkerResponse = { id, tile };
    self.postMessage(resp);
  } catch (err) {
    const resp: OsmWorkerResponse = {
      id,
      error: err instanceof Error ? err.message : 'OSM worker parse failure',
    };
    self.postMessage(resp);
  }
};
