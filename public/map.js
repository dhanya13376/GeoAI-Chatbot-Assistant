
console.log("map.js loaded successfully");

let highlightHandles = [];

let lastSearch = null;


// GIS layer configuration

const layerInfo = [

    { id: 71, title: "Civic Amenities" },

    { id: 80, title: "Parks and Recreation" },

    { id: 84, title: "Religious Sites" },

    { id: 85, title: "Roads and Streets" }

];

const allowedLayerIds = [71, 80, 84, 85];


// Initialize ArcGIS map

const mapReady = new Promise((resolve, reject) => {

    require([

        "esri/Map",

        "esri/views/MapView",

        "esri/layers/FeatureLayer",

        "esri/Graphic",

        "esri/geometry/Point",

        "esri/geometry/Circle",

        "esri/geometry/Polyline"

    ], function(
        Map,
        MapView,
        FeatureLayer,
        Graphic,
        Point,
        Circle,
        Polyline
    ) {

        const serviceUrl =
            "https://services.arcgis.com/LG9Yn2oFqZi5PnO5/ArcGIS/rest/services/Karnataka/FeatureServer";

        const layers = {};


        // Create GIS layers

        layerInfo.forEach(item => {

            layers[item.id] = new FeatureLayer({

                url: serviceUrl + "/" + item.id,

                title: item.title,

                outFields: ["*"],

                visible: item.id === 71,

                popupTemplate: {

                    title: "{TEXTSTRING}",

                    content: "Category: {LAYER}"

                }

            });

        });


        // Create map

        const map = new Map({

            basemap: "streets-vector",

            layers: Object.values(layers)

        });


        // Create map view

        const view = new MapView({

            container: "viewDiv",

            map: map,

            center: [76.10, 13.00],

            zoom: 13,

            highlightOptions: {

                color: [0, 255, 255, 1],

                haloOpacity: 1,

                fillOpacity: 0.4

            }

        });


        // Wait for map initialization

        view.when().then(async function() {

            await layers[71].load();

            if (layers[71].fullExtent) {

                await view.goTo(

                    layers[71].fullExtent

                        .clone()

                        .expand(1.2)

                );

            }

            console.log("Hassan map is ready");

            resolve({

                view,

                layers,

                Graphic,

                Point,

                Circle,

                Polyline

            });

        }).catch(reject);

    }, reject);

});


mapReady.catch(error => {

    console.error("Map initialization failed:", error);

});


// Clear previous highlights

function clearHighlight() {

    highlightHandles.forEach(handle => {

        handle.remove();

    });

    highlightHandles = [];

}


// Clear graphics and popups

function clearVisuals(view) {

    clearHighlight();

    view.graphics.removeAll();

    view.popup.close();

}


// Clear layer filters

function clearLayerFilters(layers) {

    Object.values(layers).forEach(layer => {

        layer.definitionExpression = "1=1";

    });

}


// Display single layer with optional filter

window.showLayer = async function(
    layerId,
    filter = null
) {

    const { view, layers } = await mapReady;

    layerId = Number(layerId);

    if (!allowedLayerIds.includes(layerId)) {
        throw new Error("Invalid map layer");
    }

    if (
        filter !== null &&
        (
            layerId !== 71 ||
            typeof filter !== "string" ||
            !/^[a-zA-Z0-9 -]{1,100}$/.test(filter.trim())
        )
    ) {
        throw new Error("Invalid map filter");
    }


    const selectedLayer = layers[layerId];

    await selectedLayer.load();

    clearVisuals(view);

    clearLayerFilters(layers);

    lastSearch = null;


    // Hide all layers

    Object.values(layers).forEach(layer => {

        layer.visible = false;

    });


    // Apply filter

    if (filter !== null) {

        const safeFilter = filter.trim()

            .replace(/\bschools\b/gi, "school")

            .replace(/\bcolleges\b/gi, "college")

            .replace(/\bhospitals\b/gi, "hospital")

            .toUpperCase();

        selectedLayer.definitionExpression =

            `UPPER(TEXTSTRING) LIKE '%${safeFilter}%'`;

    }


    // Show requested layer

    selectedLayer.visible = true;


    // Zoom to layer

    if (selectedLayer.fullExtent) {

        await view.goTo(

            selectedLayer.fullExtent

                .clone()

                .expand(1.2)

        );

    }

    console.log("Displayed layer:", layerId);

    console.log("Applied filter:", filter);

};


// Stage 3: Display multiple layers

window.showMultipleLayers = async function(ids) {

    const { view, layers } = await mapReady;

    if (
        !Array.isArray(ids) ||
        !ids.length ||
        ids.some(id =>
            !allowedLayerIds.includes(id)
        )
    ) {
        throw new Error("Invalid map layers");
    }

    clearVisuals(view);

    clearLayerFilters(layers);

    lastSearch = null;

    Object.values(layers).forEach(layer => {

        layer.visible = false;

    });


    let combinedExtent = null;

    for (const id of [...new Set(ids)]) {

        const layer = layers[id];

        await layer.load();

        layer.visible = true;

        if (layer.fullExtent) {

            combinedExtent = combinedExtent

                ? combinedExtent.union(
                    layer.fullExtent
                )

                : layer.fullExtent.clone();

        }

    }


    if (combinedExtent) {

        await view.goTo(
            combinedExtent.expand(1.2)
        );

    }

};


// Retrieve previous search context

window.getSearchContext = function() {

    if (!lastSearch) return null;

    return {

        name: lastSearch.name,

        matches: lastSearch.matches.map(item => ({

            name: item.name,

            layerId: item.layerId

        }))

    };

};


// Search individual GIS layer

async function searchSingleLayer(
    layerId,
    searchName
) {

    const { view, layers } = await mapReady;

    const layer = layers[layerId];

    await layer.load();

    const nameField = layer.fields.find(field =>

        field.name.toUpperCase() === "TEXTSTRING"

    );

    if (!nameField) {

        throw new Error(
            `TEXTSTRING field missing in layer ${layerId}`
        );

    }


    const query = layer.createQuery();

    query.where =

        `UPPER(${nameField.name}) LIKE '%${searchName}%'`;

    query.outFields = ["*"];

    query.returnGeometry = true;

    query.outSpatialReference = view.spatialReference;

    query.orderByFields = [

        layer.objectIdField + " ASC"

    ];


    const result = await layer.queryFeatures(query);

    if (result.exceededTransferLimit) {
        throw new Error("Too many matching landmarks.");
    }


    return result.features

        .filter(feature => feature.geometry)

        .map(feature => ({

            layerId,

            layerTitle: layer.title,

            name: String(

                feature.attributes[nameField.name] ||

                "Unnamed feature"

            ),

            objectId:

                feature.attributes[layer.objectIdField],

            feature

        }));

}


// Highlight matching landmarks

async function highlightMatches(matches) {

    const { view, layers } = await mapReady;

    if (!matches.length) {
        throw new Error("No matching features.");
    }

    clearVisuals(view);

    clearLayerFilters(layers);


    const grouped = {};

    matches.forEach(item => {

        if (!grouped[item.layerId]) {

            grouped[item.layerId] = [];

        }

        grouped[item.layerId].push(item);

    });


    Object.values(layers).forEach(layer => {

        layer.visible = false;

    });


    for (const id of Object.keys(grouped)) {

        const layer = layers[id];

        layer.visible = true;

        const layerView = await view.whenLayerView(
            layer
        );

        const objectIds = grouped[id].map(item =>

            item.objectId

        );

        highlightHandles.push(

            layerView.highlight(objectIds)

        );

    }


    if (matches.length === 1) {

        const feature = matches[0].feature;

        await view.goTo({

            target: feature.geometry,

            zoom: 18

        });

        const location =

            feature.geometry.type === "point"

                ? feature.geometry

                : feature.geometry.extent?.center;

        view.popup.open({

            features: [feature],

            location

        });

    } else {

        await view.goTo({

            target: matches.map(item =>
                item.feature
            )

        });

    }


    return {

        status: "success",

        count: matches.length,

        matches: matches.map(item => ({

            name: item.name,

            layerId: item.layerId,

            layerTitle: item.layerTitle

        }))

    };

}


// Apply selection mode

async function applySelectionMode(
    matches,
    selectionMode
) {

    if (!matches.length) {

        return {

            status: "not_found",

            count: 0,

            matches: []

        };

    }


    if (selectionMode === "all") {

        return highlightMatches(matches);

    }


    if (selectionMode === "first") {

        return highlightMatches([matches[0]]);

    }


    if (selectionMode === "second") {

        if (matches.length < 2) {
            throw new Error("There is no second result.");
        }

        return highlightMatches([matches[1]]);

    }


    if (matches.length > 1) {

        return {

            status: "multiple",

            count: matches.length,

            matches: matches.map(item => ({

                name: item.name,

                layerId: item.layerId,

                layerTitle: item.layerTitle

            }))

        };

    }


    return highlightMatches(matches);

}


// Search and zoom to landmarks

window.zoomToLandmark = async function(

    name,

    selectionMode = "single",

    layerId = null

) {

    const { view, layers } = await mapReady;

    if (
        typeof name !== "string" ||
        !name.trim() ||
        name.length > 150 ||
        /[%_]/.test(name)
    ) {
        throw new Error("Invalid landmark name");
    }

    if (
        layerId !== null &&
        !allowedLayerIds.includes(layerId)
    ) {
        throw new Error("Invalid search layer");
    }


    clearVisuals(view);

    clearLayerFilters(layers);

    lastSearch = null;


    const searchName = name.trim()

        .replace(/\bschools\b/gi, "school")

        .replace(/\bcolleges\b/gi, "college")

        .replace(/\bhospitals\b/gi, "hospital")

        .toUpperCase()

        .replace(/'/g, "''");


    const searchLayers =

        layerId === null

            ? allowedLayerIds

            : [layerId];


    let matches = (

        await Promise.all(

            searchLayers.map(id =>

                searchSingleLayer(id, searchName)

            )

        )

    ).flat();


    // AVK fallback

    if (
        !matches.length &&
        searchName.includes("AVK")
    ) {

        matches = (

            await Promise.all(

                searchLayers.map(id =>

                    searchSingleLayer(id, "AVK")

                )

            )

        ).flat();

    }


    matches.sort((a, b) =>

        a.layerId - b.layerId ||

        a.objectId - b.objectId

    );


    if (matches.length) {

        lastSearch = {

            name,

            matches

        };

    }


    return applySelectionMode(

        matches,

        selectionMode

    );

};


// Select previous results

window.selectPreviousResults = async function(

    selectionMode = "all"

) {

    if (!lastSearch?.matches.length) {
        throw new Error("No previous search results.");
    }

    return applySelectionMode(

        lastSearch.matches,

        selectionMode

    );

};


// Stage 2 and 4: Display feature and spatial results

window.displaySpatialResults = async function(

    features,

    reference = null,

    radius = null,

    drawLine = false,

    targetLayerId = null

) {

    const {

        view,

        layers,

        Graphic,

        Point,

        Circle,

        Polyline

    } = await mapReady;


    clearVisuals(view);

    clearLayerFilters(layers);

    lastSearch = null;


    const allFeatures = reference

        ? [reference, ...features]

        : features;


    const ids = [...new Set(

        allFeatures.map(item => item.layerId)

    )];

    if (
        targetLayerId !== null &&
        allowedLayerIds.includes(targetLayerId) &&
        !ids.includes(targetLayerId)
    ) {

        ids.push(targetLayerId);

    }


    if (ids.some(id =>
        !allowedLayerIds.includes(id)
    )) {
        throw new Error("Invalid spatial result layer");
    }


    // Show relevant layers

    Object.values(layers).forEach(layer => {

        layer.visible = false;

    });


    for (const id of ids) {

        const layer = layers[id];

        await layer.load();

        layer.visible = true;

        const objectIds = allFeatures

            .filter(item => item.layerId === id)

            .map(item => item.objectId)

            .filter(Number.isInteger);

        if (objectIds.length) {

            const layerView =
                await view.whenLayerView(layer);

            highlightHandles.push(

                layerView.highlight(objectIds)

            );

        }

    }


    // Convert feature coordinates to point

    function createPoint(feature) {

        if (
            !Number.isFinite(feature.longitude) ||
            !Number.isFinite(feature.latitude)
        ) {
            return null;
        }

        return new Point({

            longitude: feature.longitude,

            latitude: feature.latitude,

            spatialReference: {
                wkid: 4326
            }

        });

    }


    const graphics = [];


    // Draw search radius

    if (
        reference &&
        Number.isFinite(radius) &&
        radius > 0
    ) {

        const center = createPoint(reference);

        if (center) {

            const circle = new Circle({

                center,

                radius,

                radiusUnit: "meters",

                geodesic: true

            });

            graphics.push(new Graphic({

                geometry: circle,

                symbol: {

                    type: "simple-fill",

                    color: [0, 120, 255, 0.15],

                    outline: {

                        color: [0, 120, 255, 1],

                        width: 2

                    }

                }

            }));

        }

    }


    // Draw reference landmark

    if (reference) {

        const point = createPoint(reference);

        if (point) {

            graphics.push(new Graphic({

                geometry: point,

                attributes: {

                    name: reference.name

                },

                symbol: {

                    type: "simple-marker",

                    color: "red",

                    size: 13,

                    outline: {

                        color: "white",

                        width: 2

                    }

                },

                popupTemplate: {

                    title: "{name}",

                    content: "Reference landmark"

                }

            }));

        }

    }


    // Draw matching features

    for (const feature of features) {

        const point = createPoint(feature);

        if (!point) continue;

        graphics.push(new Graphic({

            geometry: point,

            attributes: {

                name: feature.name,

                layer: feature.layerName,

                objectId: feature.objectId,

                distance: Number.isFinite(feature.distance)

                    ? Math.round(feature.distance) + " metres"

                    : "Not applicable"

            },

            symbol: {

                type: "simple-marker",

                color: "green",

                size: 11,

                outline: {

                    color: "white",

                    width: 2

                }

            },

            popupTemplate: {

                title: "{name}",

                content:

                    "Layer: {layer}<br>" +

                    "Object ID: {objectId}<br>" +

                    "Distance: {distance}"

            }

        }));

    }


    // Draw distance line

    if (drawLine && allFeatures.length === 2) {

        const first = createPoint(allFeatures[0]);

        const second = createPoint(allFeatures[1]);

        if (first && second) {

            const line = new Polyline({

                paths: [[

                    [first.longitude, first.latitude],

                    [second.longitude, second.latitude]

                ]],

                spatialReference: {
                    wkid: 4326
                }

            });

            graphics.push(new Graphic({

                geometry: line,

                symbol: {

                    type: "simple-line",

                    color: "red",

                    width: 3

                }

            }));

        }

    }


    // Add graphics

    view.graphics.addMany(graphics);


    // Zoom to results

    if (graphics.length === 1 &&
        graphics[0].geometry.type === "point"
    ) {

        await view.goTo({

            target: graphics[0].geometry,

            zoom: 18

        });

    } else if (graphics.length) {

        await view.goTo({

            target: graphics

        });

    } else if (ids.length) {

        let extent = null;

        for (const id of ids) {

            if (layers[id].fullExtent) {

                extent = extent

                    ? extent.union(layers[id].fullExtent)

                    : layers[id].fullExtent.clone();

            }

        }

        if (extent) {

            await view.goTo(extent.expand(1.2));

        }

    }

};


// Clear map selection

window.clearMapSelection = async function() {

    const { view } = await mapReady;

    clearVisuals(view);

    lastSearch = null;

    console.log("Map selection cleared");

};


// Reset map

window.resetMap = async function() {

    await window.showLayer(71);

    lastSearch = null;

    console.log("Hassan map reset");

};
