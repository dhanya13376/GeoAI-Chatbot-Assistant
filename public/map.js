
console.log("map.js loaded successfully");

let highlightHandles = [];
let lastSearch = null;


// =====================================
// GIS LAYER CONFIGURATION
// =====================================

const layerInfo = [
    {
        id: 71,
        title: "Civic Amenities",
        color: "#2563eb",
        shape: "circle"
    },
    {
        id: 80,
        title: "Parks and Recreation",
        color: "#16a34a",
        shape: "square"
    },
    {
        id: 84,
        title: "Religious Sites",
        color: "#9333ea",
        shape: "triangle"
    },
    {
        id: 85,
        title: "Roads and Streets",
        color: "#ea580c",
        shape: "diamond"
    }
];

const allowedLayerIds = [71, 80, 84, 85];


// =====================================
// CREATE LAYER SYMBOLS
// =====================================

function createLayerSymbol(info, geometryType) {

    if (geometryType === "polyline") {
        return {
            type: "simple-line",
            color: info.color,
            width: 3
        };
    }

    if (geometryType === "polygon") {
        return {
            type: "simple-fill",
            color: info.color,
            outline: {
                color: "white",
                width: 1
            }
        };
    }

    return {
        type: "simple-marker",
        style: info.shape,
        color: info.color,
        size: 10,
        outline: {
            color: "white",
            width: 1.5
        }
    };
}


// =====================================
// CREATE PERMANENT LEGEND
// =====================================

function createLegend(view, layers) {

    const legend = document.createElement("div");

    legend.id = "permanentMapLegend";
    legend.className = "permanent-map-legend";


    // Legend heading

    const heading = document.createElement("div");

    heading.className = "map-legend-heading";


    // Legend title

    const title = document.createElement("span");

    title.textContent = "Map Legend";


    // CROSS BUTTON

    const closeButton = document.createElement("button");

    closeButton.id = "legendCloseButton";
    closeButton.type = "button";
    closeButton.className = "legend-close-button";
    closeButton.textContent = "\u00D7";
    closeButton.title = "Close map legend";

    closeButton.setAttribute(
        "aria-label",
        "Close map legend"
    );

    heading.appendChild(title);
    heading.appendChild(closeButton);

    legend.appendChild(heading);


    // Legend body

    const body = document.createElement("div");

    body.className = "map-legend-body";


    // Always show all four layers

    layerInfo.forEach(info => {

        const row = document.createElement("div");

        row.className = "map-legend-row";

        const symbol = document.createElement("span");

        const geometryType =
            layers[info.id].geometryType;

        let shape = info.shape;

        if (geometryType === "polyline") {
            shape = "line";
        }

        if (geometryType === "polygon") {
            shape = "polygon";
        }

        symbol.className =
            "map-legend-symbol legend-" + shape;

        symbol.style.backgroundColor = info.color;

        const label = document.createElement("span");

        label.textContent = info.title;

        row.appendChild(symbol);
        row.appendChild(label);

        body.appendChild(row);

    });

    legend.appendChild(body);


    // Spatial analysis legend

    const spatialLegend = document.createElement("div");

    spatialLegend.className = "spatial-result-legend";
    spatialLegend.hidden = true;

    legend.appendChild(spatialLegend);


    // Sidebar legend button

    const sidebarButton = document.getElementById(
        "Legend_Div_Button"
    );


    // Show or hide legend

    function setVisibility(visible) {

        legend.hidden = !visible;

        if (sidebarButton) {

            sidebarButton.classList.toggle(
                "legend-active",
                visible
            );

            sidebarButton.setAttribute(
                "aria-pressed",
                String(visible)
            );

            sidebarButton.title = visible
                ? "Hide map legend"
                : "Show map legend";

        }

    }


    // Cross button closes legend

    closeButton.addEventListener("click", function(event) {

        event.preventDefault();
        event.stopPropagation();

        setVisibility(false);

        if (sidebarButton) {
            sidebarButton.focus();
        }

    });


    // Sidebar button toggles legend

    if (sidebarButton) {

        sidebarButton.addEventListener(
            "click",
            function(event) {

                event.preventDefault();

                setVisibility(legend.hidden);

            }
        );

    }


    // Expose legend controls

    window.toggleLegend = function() {

        setVisibility(legend.hidden);

    };

    window.setLegendVisibility = setVisibility;


    // Add legend to map

    view.ui.add(legend, "bottom-right");


    // Initially visible

    setVisibility(true);

    return spatialLegend;

}


// =====================================
// INITIALIZE ARCGIS MAP
// =====================================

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

        layerInfo.forEach(info => {

            layers[info.id] = new FeatureLayer({

                url: serviceUrl + "/" + info.id,

                title: info.title,

                outFields: ["*"],

                visible: info.id === 71,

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

            await Promise.all(

                layerInfo.map(async info => {

                    const layer = layers[info.id];

                    await layer.load();

                    layer.renderer = {

                        type: "simple",

                        symbol: createLayerSymbol(
                            info,
                            layer.geometryType
                        )

                    };

                })

            );


            // Create permanent legend

            const spatialLegend = createLegend(
                view,
                layers
            );


            // Zoom to default layer

            if (layers[71].fullExtent) {

                await view.goTo(

                    layers[71].fullExtent
                        .clone()
                        .expand(1.2)

                );

            }

            console.log("Map initialized successfully");

            console.log("Legend and close button ready");

            resolve({

                view,
                layers,
                Graphic,
                Point,
                Circle,
                Polyline,
                spatialLegend

            });

        }).catch(reject);

    }, reject);

});


mapReady.catch(error => {

    console.error("Map initialization failed:", error);

    const status = document.getElementById("map-status");

    if (status) {

        status.hidden = false;

        status.textContent =
            "Map could not initialize. Check your internet connection and ArcGIS service.";

    }

});


// =====================================
// CLEAR PREVIOUS HIGHLIGHTS
// =====================================

function clearHighlight() {

    highlightHandles.forEach(handle => {
        handle.remove();
    });

    highlightHandles = [];

}


// =====================================
// UPDATE SPATIAL LEGEND
// =====================================

async function updateSpatialLegend(options = {}) {

    const { spatialLegend } = await mapReady;

    spatialLegend.replaceChildren();

    const items = [];

    if (options.reference) {

        items.push({
            shape: "reference",
            label: "Reference landmark"
        });

    }

    if (options.matches) {

        items.push({
            shape: "match",
            label: "Matching feature"
        });

    }

    if (options.radius) {

        items.push({
            shape: "radius",
            label: `Search radius (${options.radius} m)`
        });

    }

    if (options.line) {

        items.push({
            shape: "distance",
            label: "Straight-line connection"
        });

    }

    if (options.highlight) {

        items.push({
            shape: "highlight",
            label: "Selected feature"
        });

    }

    if (!items.length) {

        spatialLegend.hidden = true;

        return;

    }

    const heading = document.createElement("div");

    heading.className = "spatial-legend-heading";
    heading.textContent = "Map Results";

    spatialLegend.appendChild(heading);

    items.forEach(item => {

        const row = document.createElement("div");

        row.className = "map-legend-row";

        const symbol = document.createElement("span");

        symbol.className =
            "map-legend-symbol legend-" + item.shape;

        const label = document.createElement("span");

        label.textContent = item.label;

        row.appendChild(symbol);
        row.appendChild(label);

        spatialLegend.appendChild(row);

    });

    spatialLegend.hidden = false;

}


// =====================================
// CLEAR MAP GRAPHICS
// =====================================

async function clearVisuals(view) {

    clearHighlight();

    view.graphics.removeAll();

    view.popup.close();

    await updateSpatialLegend();

}


// =====================================
// CLEAR LAYER FILTERS
// =====================================

function clearLayerFilters(layers) {

    Object.values(layers).forEach(layer => {

        layer.definitionExpression = "1=1";

    });

}


// =====================================
// DISPLAY SINGLE LAYER
// =====================================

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

    await clearVisuals(view);

    clearLayerFilters(layers);

    lastSearch = null;


    // Hide all layers

    Object.values(layers).forEach(layer => {

        layer.visible = false;

    });


    // Apply attribute filter

    if (filter !== null) {

        const safeFilter = filter.trim()

            .replace(/\bschools\b/gi, "school")
            .replace(/\bcolleges\b/gi, "college")
            .replace(/\bhospitals\b/gi, "hospital")
            .toUpperCase();

        selectedLayer.definitionExpression =
            `UPPER(TEXTSTRING) LIKE '%${safeFilter}%'`;

    }


    // Display selected layer

    selectedLayer.visible = true;

    if (selectedLayer.fullExtent) {

        await view.goTo(

            selectedLayer.fullExtent
                .clone()
                .expand(1.2)

        );

    }

    console.log("Displayed layer:", layerId);

};


// =====================================
// DISPLAY MULTIPLE LAYERS
// =====================================

window.showMultipleLayers = async function(ids) {

    const { view, layers } = await mapReady;

    if (
        !Array.isArray(ids) ||
        !ids.length ||
        ids.some(id => !allowedLayerIds.includes(id))
    ) {
        throw new Error("Invalid map layers");
    }

    await clearVisuals(view);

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

                ? combinedExtent.union(layer.fullExtent)

                : layer.fullExtent.clone();

        }

    }

    if (combinedExtent) {

        await view.goTo(
            combinedExtent.expand(1.2)
        );

    }

};


// =====================================
// PREVIOUS SEARCH CONTEXT
// =====================================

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


// =====================================
// SEARCH INDIVIDUAL GIS LAYER
// =====================================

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


// =====================================
// HIGHLIGHT MATCHING FEATURES
// =====================================

async function highlightMatches(matches) {

    const { view, layers } = await mapReady;

    if (!matches.length) {
        throw new Error("No matching features.");
    }

    await clearVisuals(view);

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

        const layerView =
            await view.whenLayerView(layer);

        const objectIds = grouped[id].map(item =>
            item.objectId
        );

        highlightHandles.push(
            layerView.highlight(objectIds)
        );

    }

    await updateSpatialLegend({
        highlight: true
    });


    // Zoom to single feature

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

            target: matches.map(item => item.feature)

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


// =====================================
// APPLY SELECTION MODE
// =====================================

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


// =====================================
// SEARCH AND ZOOM TO LANDMARK
// =====================================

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
        /[%_\u0000-\u001f]/.test(name)
    ) {
        throw new Error("Invalid landmark name");
    }

    if (
        layerId !== null &&
        !allowedLayerIds.includes(layerId)
    ) {
        throw new Error("Invalid search layer");
    }

    await clearVisuals(view);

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


// =====================================
// SELECT PREVIOUS SEARCH RESULTS
// =====================================

window.selectPreviousResults = async function(
    selectionMode = "all"
) {

    if (!lastSearch?.matches.length) {

        throw new Error(
            "No previous search results."
        );

    }

    return applySelectionMode(

        lastSearch.matches,

        selectionMode

    );

};


// =====================================
// DISPLAY SPATIAL RESULTS
// =====================================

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

    await clearVisuals(view);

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

    if (ids.some(id => !allowedLayerIds.includes(id))) {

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


    // Convert coordinates into a point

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

    const legendOptions = {

        reference: false,

        matches: false,

        radius: null,

        line: false,

        highlight: highlightHandles.length > 0

    };


    // Draw proximity circle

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

            legendOptions.radius = radius;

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

                    style: "circle",

                    color: "red",

                    size: 14,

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

            legendOptions.reference = true;

        }

    }


    // Draw matching features using layer symbols

    for (const feature of features) {

        const point = createPoint(feature);

        if (!point) continue;

        const info = layerInfo.find(item =>

            item.id === feature.layerId

        );

        if (!info) continue;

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

                style: info.shape,

                color: info.color,

                size: 15,

                outline: {

                    color: "#00ffff",

                    width: 3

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

        legendOptions.matches = true;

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

            legendOptions.line = true;

        }

    }


    // Add graphics to map

    view.graphics.addMany(graphics);


    // Update spatial legend

    await updateSpatialLegend(legendOptions);


    // Zoom to results

    if (
        graphics.length === 1 &&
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

            await view.goTo(
                extent.expand(1.2)
            );

        }

    }

};


// =====================================
// CLEAR MAP SELECTION
// =====================================

window.clearMapSelection = async function() {

    const { view } = await mapReady;

    await clearVisuals(view);

    lastSearch = null;

    console.log("Map selection cleared");

};


// =====================================
// RESET MAP
// =====================================

window.resetMap = async function() {

    await window.showLayer(71);

    lastSearch = null;

    console.log("Map reset successfully");

};
