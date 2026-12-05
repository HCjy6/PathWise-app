"""Secure server-side OpenRouteService walking directions for the PathWise demo.

Returns *geographic walking directions*, not machine-learning safety scores.
The provider API key remains on the Flask server.
"""

import json
import math
import os
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from urllib.parse import urlencode

from flask import Blueprint, jsonify, request

walking_routes_bp = Blueprint("walking_routes", __name__)
GEOCODE_ENDPOINT = "https://api.heigit.org/pelias/v1/search"
ORS_ENDPOINT = (
    "https://api.heigit.org/openrouteservice/v2/directions/foot-walking/geojson"
)


def valid_lng_lat(value):
    """Convert a [longitude, latitude] array to valid finite floats."""
    if not isinstance(value, list) or len(value) != 2:
        return None
    if isinstance(value[0], bool) or isinstance(value[1], bool):
        return None
    try:
        lng, lat = (float(v) for v in value)
    except (TypeError, ValueError, OverflowError):
        return None
    if not all(map(math.isfinite, (lng, lat))):
        return None
    if not (-180 <= lng <= 180 and -90 <= lat <= 90):
        return None
    return [lng, lat]


@walking_routes_bp.post("/api/walking-route")
def walking_route():
    """Proxy a walking-directions request without exposing the provider key."""
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify(error="Send JSON with start and end coordinates."), 400

    start = valid_lng_lat(body.get("start"))
    end = valid_lng_lat(body.get("end"))
    if start is None or end is None or start == end:
        return jsonify(error="Select two different valid map points."), 400

    api_key = os.getenv("ORS_API_KEY", "").strip()
    if not api_key:
        return jsonify(error="Walking routing is not configured: missing ORS_API_KEY."), 503

    data = json.dumps({"coordinates": [start, end], "instructions": False}).encode("utf-8")
    outbound = Request(
        ORS_ENDPOINT,
        data=data,
        headers={
            "Authorization": api_key,
            "Content-Type": "application/json",
            "Accept": "application/geo+json",
        },
        method="POST",
    )
    try:
        with urlopen(outbound, timeout=18) as response:
            result = json.load(response)
    except HTTPError as error:
        if error.code == 429:
            return jsonify(error="Routing provider rate limit reached. Try again later."), 429
        if error.code in (400, 404):
            return jsonify(error="No suitable walking route found between these points."), 422
        return jsonify(error="Walking routing service is unavailable or refused the request."), 503
    except (URLError, TimeoutError, OSError):
        return jsonify(error="Walking routing service timed out or is unreachable."), 503
    except (ValueError, json.JSONDecodeError, UnicodeError):
        return jsonify(error="Routing provider returned invalid route data."), 503

    if not isinstance(result, dict) or not result.get("features"):
        return jsonify(error="No walking route was returned for those points."), 422
    first = result["features"][0]
    if (not isinstance(first, dict)
            or first.get("geometry", {}).get("type") != "LineString"
            or not isinstance(first.get("properties", {}).get("summary"), dict)):
        return jsonify(error="Routing provider returned an unexpected route format."), 503

    # Return only the first actual route; there is no synthetic safety rating.
    return jsonify(type="FeatureCollection", features=[first])


@walking_routes_bp.get("/api/geocode")
def geocode():
    """Search place names via Pelias; return candidate labels and coordinates.

    The API key stays server-side. An explicit search is used instead of
    autocomplete to reduce unnecessary API calls from the classroom demo.
    """
    query = request.args.get("q", "").strip()
    if not 3 <= len(query) <= 160:
        return jsonify(error="Enter a location containing 3 to 160 characters."), 400

    api_key = os.getenv("ORS_API_KEY", "").strip()
    if not api_key:
        return jsonify(error="Address search is not configured: missing ORS_API_KEY."), 503

    params = urlencode({
        "text": query,
        "size": 5,
        # Prefer locations near New York City; don't restrict results to NYC.
        "focus.point.lat": 40.7308,
        "focus.point.lon": -73.9973,
    })
    outbound = Request(
        f"{GEOCODE_ENDPOINT}?{params}",
        headers={"Authorization": api_key, "Accept": "application/json"},
        method="GET",
    )
    try:
        with urlopen(outbound, timeout=12) as response:
            result = json.load(response)
    except HTTPError as error:
        if error.code == 429:
            return jsonify(error="Address-search rate limit reached. Try later."), 429
        return jsonify(error="Address-search provider could not complete the request."), 503
    except (URLError, TimeoutError, OSError):
        return jsonify(error="Address search timed out or could not connect."), 503
    except (ValueError, json.JSONDecodeError, UnicodeError):
        return jsonify(error="Address-search provider sent an invalid response."), 503

    if not isinstance(result, dict) or not isinstance(result.get("features"), list):
        return jsonify(error="Address-search provider returned an unexpected response."), 503

    matches = []
    for feature in result["features"][:5]:
        if not isinstance(feature, dict):
            continue
        geometry = feature.get("geometry") or {}
        properties = feature.get("properties") or {}
        if geometry.get("type") != "Point":
            continue
        coords = valid_lng_lat(geometry.get("coordinates"))
        label = properties.get("label") or properties.get("name")
        if coords is None or not isinstance(label, str) or not label.strip():
            continue
        matches.append({"label": label[:240], "coordinates": coords})

    return jsonify(matches=matches)
