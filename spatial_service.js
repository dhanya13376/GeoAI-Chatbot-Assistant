
const BASE_URL =
    "https://services.arcgis.com/LG9Yn2oFqZi5PnO5/ArcGIS/rest/services/Karnataka/FeatureServer";

const LAYERS = {
    71: "Civic Amenities",
    80: "Parks and Recreation",
    84: "Religious Sites",
    85: "Roads and Streets"
};

const layerIds = [71, 80, 84, 85];


// Execute ArcGIS query

async function queryGIS(layerId, params) {

    if (!layerIds.includes(layerId)) {
        throw new Error("Invalid GIS layer");
    }

    const url = `${BASE_URL}/${layerId}/query?` +
        new URLSearchParams({
            ...params,
            f: "json"
        });

    const response = await fetch(url, {
        signal: AbortSignal.timeout(15000)
    });

    const data = await response.json();

    if (!response.ok || data.error) {
        throw new Error("ArcGIS query failed");
    }

    if (data.exceededTransferLimit) {
        throw new Error("Too many GIS results. Narrow your search.");
    }

    return data;
}


// Generate safe SQL condition

function nameCondition(name) {

    if (
        typeof name !== "string" ||
        !name.trim() ||
        name.length > 150 ||
        /[%_\u0000-\u001f]/.test(name)
    ) {
        throw new Error("Invalid landmark name");
    }

    const safeName = name.trim()
        .replace(/\bschools\b/gi, "school")
        .replace(/\bcolleges\b/gi, "college")
        .replace(/\bhospitals\b/gi, "hospital")
        .toUpperCase()
        .replace(/'/g, "''");

    return `UPPER(TEXTSTRING) LIKE '%${safeName}%'`;
}


// Retrieve features and coordinates

async function getLayerFeatures(layerId, name = null) {

    const data = await queryGIS(layerId, {

        where: name === null
            ? "1=1"
            : nameCondition(name),

        outFields: "OBJECTID,TEXTSTRING,LAYER",

        returnGeometry: "true",

        outSR: "4326",

        orderByFields: "OBJECTID ASC"

    });

    if (!Array.isArray(data.features)) {
        throw new Error("Invalid feature response");
    }

    return data.features.map(feature => {

        const attributes = feature.attributes || {};

        const geometry = feature.geometry || {};

        return {

            objectId: attributes.OBJECTID,

            name: attributes.TEXTSTRING ||
                "Unnamed feature",

            layerId: layerId,

            layerName: LAYERS[layerId],

            category: attributes.LAYER ?? null,

            longitude: Number.isFinite(geometry.x)
                ? geometry.x
                : null,

            latitude: Number.isFinite(geometry.y)
                ? geometry.y
                : null,

            geometry: geometry

        };

    });

}


// Search landmark across GIS layers

async function findLandmark(name, layerId = null) {

    nameCondition(name);

    const ids = layerId === null
        ? layerIds
        : [layerId];

    let results = (

        await Promise.all(

            ids.map(id =>
                getLayerFeatures(id, name)
            )

        )

    ).flat();

    // AVK fallback

    if (
        results.length === 0 &&
        name.toUpperCase().includes("AVK")
    ) {

        results = (

            await Promise.all(

                ids.map(id =>
                    getLayerFeatures(id, "AVK")
                )

            )

        ).flat();

    }

    return results;
}


// Resolve one unique landmark

async function resolveLandmark(name, layerId = null) {

    const results = await findLandmark(name, layerId);

    if (!results.length) {
        throw new Error(`Landmark not found: ${name}`);
    }

    const exactMatches = results.filter(feature =>

        feature.name.trim().toLowerCase() ===
        name.trim().toLowerCase()

    );

    if (exactMatches.length === 1) {
        return exactMatches[0];
    }

    if (results.length !== 1) {

        throw new Error(

            "Multiple landmarks found: " +

            results.map(feature =>
                `${feature.name} (${feature.layerName}, ID ${feature.objectId})`
            ).join(", ") +

            ". Please specify a unique landmark."

        );

    }

    return results[0];

}


// Validate geographical coordinates

function validatePoint(feature) {

    if (
        !Number.isFinite(feature.latitude) ||
        !Number.isFinite(feature.longitude) ||
        Math.abs(feature.latitude) > 90 ||
        Math.abs(feature.longitude) > 180
    ) {

        throw new Error(
            `${feature.name} does not have valid point coordinates.`
        );

    }

}


// Calculate straight-line distance in metres

function calculateDistance(point1, point2) {

    validatePoint(point1);
    validatePoint(point2);

    const R = 6371000;

    const radians = degree =>
        degree * Math.PI / 180;

    const lat1 = radians(point1.latitude);

    const lat2 = radians(point2.latitude);

    const dLat = radians(
        point2.latitude - point1.latitude
    );

    const dLon = radians(
        point2.longitude - point1.longitude
    );

    const a =

        Math.sin(dLat / 2) ** 2 +

        Math.cos(lat1) *
        Math.cos(lat2) *
        Math.sin(dLon / 2) ** 2;

    return R * 2 * Math.asin(
        Math.sqrt(Math.min(1, a))
    );

}


// Rank features by distance

async function rankByDistance(
    referenceName,
    targetLayerId,
    targetFilter = null
) {

    const reference = await resolveLandmark(
        referenceName
    );

    validatePoint(reference);

    const features = await getLayerFeatures(
        targetLayerId,
        targetFilter
    );

    const ranked = features

        .filter(feature =>

            !(
                feature.layerId === reference.layerId &&
                feature.objectId === reference.objectId
            )

        )

        .map(feature => ({

            ...feature,

            distance: calculateDistance(
                reference,
                feature
            )

        }))

        .sort((a, b) =>
            a.distance - b.distance
        );

    return {
        reference,
        ranked
    };

}


// Find nearby features

async function findNearby(
    referenceName,
    targetLayerId,
    radius = 500,
    targetFilter = null
) {

    if (
        !Number.isFinite(radius) ||
        radius <= 0 ||
        radius > 50000
    ) {
        throw new Error("Invalid search radius");
    }

    const { reference, ranked } =
        await rankByDistance(
            referenceName,
            targetLayerId,
            targetFilter
        );

    const matches = ranked.filter(feature =>
        feature.distance <= radius
    );

    return {
        reference,
        radius,
        matches
    };

}


// Find nearest feature

async function findNearest(
    referenceName,
    targetLayerId,
    targetFilter = null
) {

    const { reference, ranked } =
        await rankByDistance(
            referenceName,
            targetLayerId,
            targetFilter
        );

    return {
        reference,
        nearest: ranked[0] || null
    };

}


// Distance between two landmarks

async function distanceBetween(name1, name2) {

    const [first, second] = await Promise.all([

        resolveLandmark(name1),

        resolveLandmark(name2)

    ]);

    return {

        first,

        second,

        distance: calculateDistance(first, second)

    };

}


module.exports = {

    queryGIS,

    nameCondition,

    getLayerFeatures,

    findLandmark,

    resolveLandmark,

    calculateDistance,

    findNearby,

    findNearest,

    distanceBetween

};
