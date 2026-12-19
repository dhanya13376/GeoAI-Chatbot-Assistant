
const express = require("express");

const cors = require("cors");

const path = require("path");

require("dotenv").config();


const {

    getFeatureCount,

    getFilteredFeatures,

    buildWhereClause,

    getMultipleLayerCounts

} = require("./gis_services");


const {

    queryGIS,

    getLayerFeatures,

    findLandmark,

    findNearby,

    findNearest,

    distanceBetween

} = require("./spatial_service");


const {
    understandQuestion
} = require("./llm_service");


// Initialize Express

const app = express();

app.use(cors());

app.use(express.json({
    limit: "100kb"
}));

app.use(express.static(
    path.join(__dirname, "public")
));


// GIS configuration

const allowedLayers = [71, 80, 84, 85];

const layerNames = {

    71: "Civic Amenities",

    80: "Parks and Recreation",

    84: "Religious Sites",

    85: "Roads and Streets"

};

const allowedModes = [

    "single",

    "all",

    "first",

    "second"

];


// Validate layer

function validateLayer(layerId) {

    if (!allowedLayers.includes(layerId)) {

        throw new Error("Invalid GIS layer");

    }

}


// Validate multiple layers

function validateLayers(ids) {

    if (
        !Array.isArray(ids) ||
        !ids.length ||
        ids.some(id =>
            !allowedLayers.includes(id)
        )
    ) {

        throw new Error("Invalid GIS layers");

    }

    return [...new Set(ids)];

}


// Format feature information

function formatFeature(feature) {

    return [

        `Name: ${feature.name}`,

        `Layer: ${feature.layerName}`,

        `Layer ID: ${feature.layerId}`,

        `Object ID: ${feature.objectId}`,

        `Latitude: ${feature.latitude ?? "Not available"}`,

        `Longitude: ${feature.longitude ?? "Not available"}`

    ].join("\n");

}


// Home endpoint

app.get("/", (req, res) => {

    res.send("Hassan GeoAI Backend is running!");

});


// Features endpoint

app.get("/features", async (req, res) => {

    try {

        const data = await queryGIS(71, {

            where: "1=1",

            outFields: "OBJECTID,TEXTSTRING,LAYER",

            returnGeometry: "true",

            outSR: "4326",

            resultRecordCount: "5"

        });

        res.json(data);

    } catch (error) {

        console.error(error.message);

        res.status(502).json({

            error: "Unable to retrieve GIS data"

        });

    }

});


// Default count endpoint

app.get("/count", async (req, res) => {

    try {

        const result = await getFeatureCount(71);

        res.json(result);

    } catch (error) {

        res.status(502).json({

            error: "Unable to retrieve count"

        });

    }

});


// Dynamic count endpoint

app.get("/gis/:layerId/count", async (req, res) => {

    const layerId = Number(req.params.layerId);

    if (!allowedLayers.includes(layerId)) {

        return res.status(400).json({

            error: "Invalid layer ID"

        });

    }

    try {

        const result = await getFeatureCount(layerId);

        res.json(result);

    } catch (error) {

        res.status(502).json({

            error: "Unable to retrieve GIS count"

        });

    }

});


// Main chatbot endpoint

app.post("/chat", async (req, res) => {

    const message = req.body?.message;


    // Validate user input

    if (
        typeof message !== "string" ||
        !message.trim() ||
        message.length > 1000
    ) {

        return res.status(400).json({

            reply: "Please enter a valid question."

        });

    }


    // Conversation history

    const history = Array.isArray(req.body?.history)

        ? req.body.history

            .filter(item =>

                item &&

                ["user", "assistant"].includes(item.role) &&

                typeof item.content === "string"

            )

            .slice(-10)

            .map(item => ({

                role: item.role,

                content: item.content.slice(0, 2000)

            }))

        : [];


    // Previous search context

    const rawContext = req.body?.searchContext;

    let searchContext = null;


    if (
        rawContext &&
        typeof rawContext.name === "string" &&
        Array.isArray(rawContext.matches)
    ) {

        const matches = rawContext.matches

            .filter(item =>

                item &&

                typeof item.name === "string" &&

                allowedLayers.includes(item.layerId)

            )

            .slice(0, 200)

            .map(item => ({

                name: item.name.slice(0, 150),

                layerId: item.layerId

            }));


        const ids = [...new Set(

            matches.map(item => item.layerId)

        )];


        searchContext = {

            name: rawContext.name.slice(0, 150),

            layerId: ids.length === 1

                ? ids[0]

                : null,

            matches

        };

    }


    try {

        // Understand question using RAG and LLM

        const intent = await understandQuestion(

            message,

            history,

            searchContext

        );


        console.log("User question:", message);

        console.log("LLM Intent:", intent);


        if (
            !intent ||
            typeof intent !== "object" ||
            Array.isArray(intent)
        ) {

            throw new Error("Invalid LLM response");

        }


        const operation = intent.operation;

        const layerId = intent.layerId ?? null;

        const filter = intent.filter ?? null;


        const selectionMode =

            allowedModes.includes(intent.selectionMode)

                ? intent.selectionMode

                : "single";


        // =====================================
        // NATURAL CONVERSATIONAL HANDLING
        // =====================================

        if (operation === "conversation") {

            if (
                typeof intent.reply !== "string" ||
                !intent.reply.trim() ||
                intent.reply.length > 3000
            ) {

                return res.status(502).json({

                    reply: "Sorry, I couldn't generate a response. Please try again."

                });

            }


            // Return reply directly.
            // No ArcGIS query is required.

            return res.json({

                operation: "conversation",

                reply: intent.reply.trim()

            });

        }


        // =====================================
        // CLEAR MAP SELECTION
        // =====================================

        if (operation === "clear") {

            return res.json({

                operation,

                reply: "Clearing map selection..."

            });

        }


        // =====================================
        // RESET MAP
        // =====================================

        if (operation === "reset") {

            return res.json({

                operation,

                reply: "Resetting Hassan map..."

            });

        }


        // =====================================
        // SELECT PREVIOUS RESULTS
        // =====================================

        if (operation === "select") {

            if (!searchContext?.matches.length) {

                return res.status(400).json({

                    reply: "Please search for a landmark first."

                });

            }

            return res.json({

                operation,

                selectionMode,

                reply: "Selecting previous results..."

            });

        }


        // =====================================
        // STAGE 1: COUNT FEATURES
        // =====================================

        if (operation === "count") {

            validateLayer(layerId);

            buildWhereClause(filter);


            const result = await getFeatureCount(

                layerId,

                filter

            );


            return res.json({

                operation,

                layerId,

                filter,

                count: result.count,

                reply: filter === null

                    ? `There are ${result.count} features in the ${layerNames[layerId]} layer.`

                    : `There are ${result.count} features with names containing "${filter}" in ${layerNames[layerId]}.`

            });

        }


        // =====================================
        // STAGE 1: FILTER OR LIST FEATURES
        // =====================================

        if (
            operation === "filter" ||
            operation === "list"
        ) {

            validateLayer(layerId);


            if (filter === null) {

                throw new Error(
                    "Please specify a feature filter."
                );

            }


            buildWhereClause(filter);


            const matches = await getFilteredFeatures(

                layerId,

                filter

            );


            let reply =

                `Found ${matches.length} features with names containing "${filter}".`;


            if (
                operation === "list" &&
                matches.length
            ) {

                reply += "\n\n" +

                    matches.map((item, index) =>

                        `${index + 1}. ${item.name}`

                    ).join("\n");

            }


            return res.json({

                operation,

                layerId,

                filter,

                count: matches.length,

                matches,

                reply

            });

        }


        // =====================================
        // SHOW SINGLE GIS LAYER
        // =====================================

        if (operation === "show") {

            validateLayer(layerId);


            return res.json({

                operation,

                layerId,

                reply: `Displaying ${layerNames[layerId]}.`

            });

        }


        // =====================================
        // ZOOM AND HIGHLIGHT LANDMARKS
        // =====================================

        if (
            operation === "zoom" ||
            operation === "highlight"
        ) {

            if (layerId !== null) {

                validateLayer(layerId);

            }


            if (
                typeof intent.name !== "string" ||
                !intent.name.trim() ||
                intent.name.length > 150 ||
                /[%_\u0000-\u001f]/.test(intent.name)
            ) {

                throw new Error("Invalid landmark name");

            }


            return res.json({

                operation,

                layerId,

                name: intent.name.trim(),

                selectionMode,

                reply: `Searching for ${intent.name.trim()}...`

            });

        }


        // =====================================
        // STAGE 2: FEATURE INFORMATION
        // =====================================

        if (operation === "info") {

            if (layerId !== null) {

                validateLayer(layerId);

            }


            const features = await findLandmark(

                intent.name,

                layerId

            );


            if (!features.length) {

                return res.json({

                    operation,

                    features: [],

                    reply: "No matching landmark found."

                });

            }


            return res.json({

                operation,

                features,

                reply:

                    features.map(formatFeature)

                        .join("\n\n")

            });

        }


        // =====================================
        // STAGE 2: LIST ENTIRE GIS LAYER
        // =====================================

        if (operation === "list_layer") {

            validateLayer(layerId);


            const features = await getLayerFeatures(
                layerId
            );


            return res.json({

                operation,

                layerId,

                reply:

                    `Found ${features.length} features in ${layerNames[layerId]}.\n\n` +

                    features.map((feature, index) =>

                        `${index + 1}. ${feature.name}`

                    ).join("\n")

            });

        }


        // =====================================
        // STAGE 3: SHOW MULTIPLE LAYERS
        // =====================================

        if (operation === "show_layers") {

            const ids = validateLayers(
                intent.layerIds
            );


            return res.json({

                operation,

                layerIds: ids,

                reply: "Displaying: " +

                    ids.map(id => layerNames[id])

                        .join(", ")

            });

        }


        // =====================================
        // STAGE 3: COUNT MULTIPLE LAYERS
        // =====================================

        if (operation === "count_layers") {

            const ids = validateLayers(
                intent.layerIds
            );


            const results =
                await getMultipleLayerCounts(ids);


            const total = results.reduce(

                (sum, item) => sum + item.count,

                0

            );


            return res.json({

                operation,

                layerIds: ids,

                results,

                reply:

                    results.map(item =>

                        `${layerNames[item.layerId]}: ${item.count}`

                    ).join("\n") +

                    `\n\nTotal features: ${total}`

            });

        }


        // =====================================
        // STAGE 4: NEARBY FEATURES
        // =====================================

        if (
            operation === "nearby" ||
            operation === "nearby_count"
        ) {

            validateLayer(layerId);


            if (filter !== null) {

                buildWhereClause(filter);

            }


            const radius = intent.radius ?? 500;


            const result = await findNearby(

                intent.referenceName,

                layerId,

                radius,

                filter

            );


            let reply =

                `Found ${result.matches.length} matching features ` +

                `within ${radius} metres of ${result.reference.name}.`;


            if (
                operation === "nearby" &&
                result.matches.length
            ) {

                reply += "\n\n" +

                    result.matches.map((feature, index) =>

                        `${index + 1}. ${feature.name} - ${Math.round(feature.distance)} m`

                    ).join("\n");

            }


            return res.json({

                operation,

                layerId,

                reference: result.reference,

                radius,

                features: result.matches,

                reply

            });

        }


        // =====================================
        // STAGE 4: NEAREST FEATURE
        // =====================================

        if (operation === "nearest") {

            validateLayer(layerId);


            if (filter !== null) {

                buildWhereClause(filter);

            }


            const result = await findNearest(

                intent.referenceName,

                layerId,

                filter

            );


            if (!result.nearest) {

                return res.json({

                    operation,

                    features: [],

                    reply: "No matching features found."

                });

            }


            return res.json({

                operation,

                reference: result.reference,

                features: [result.nearest],

                reply:

                    `Nearest matching feature: ${result.nearest.name}` +

                    `\nReference: ${result.reference.name}` +

                    `\nDistance: ${Math.round(result.nearest.distance)} metres` +

                    "\nStraight-line distance."

            });

        }


        // =====================================
        // STAGE 4: DISTANCE BETWEEN LANDMARKS
        // =====================================

        if (operation === "distance") {

            const result = await distanceBetween(

                intent.referenceName,

                intent.secondName

            );


            return res.json({

                operation,

                features: [

                    result.first,

                    result.second

                ],

                reply:

                    `Distance between ${result.first.name} and ${result.second.name}:` +

                    `\n${Math.round(result.distance)} metres` +

                    `\n${(result.distance / 1000).toFixed(3)} km` +

                    "\nStraight-line distance."

            });

        }


        // =====================================
        // UNSUPPORTED OPERATION
        // =====================================

        return res.status(400).json({

            reply: "That GIS operation is not supported yet. I can help you search landmarks, count features, filter layers and perform basic spatial analysis."

        });


    } catch (error) {

        console.error("Chat error:", error.message);


        const userErrors = [

            "Landmark not found:",

            "Multiple landmarks found:",

            "Invalid landmark name",

            "Invalid GIS layer",

            "Invalid filter",

            "Invalid search radius",

            "Attribute filtering supports",

            "Invalid filtered query",

            "Please specify",

            "Too many GIS results"

        ];


        const isUserError = userErrors.some(prefix =>

            error.message.startsWith(prefix)

        );


        const isGeometryError =

            error.message.includes(

                "does not have valid point coordinates"

            );


        return res.status(

            isUserError || isGeometryError

                ? 400

                : 502

        ).json({

            reply:

                isUserError || isGeometryError

                    ? error.message

                    : "Unable to process your request right now. Please try again."

        });

    }

});


// Start server

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {

    console.log(`Server running on port ${PORT}`);

});
