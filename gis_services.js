
const {
    queryGIS,
    nameCondition
} = require("./spatial_service");


// Generate SQL condition

function buildWhereClause(filter = null) {

    if (filter == null) {
        return "1=1";
    }

    if (
        typeof filter !== "string" ||
        !/^[a-zA-Z0-9 -]{1,100}$/.test(filter.trim())
    ) {
        throw new Error("Invalid filter");
    }

    return nameCondition(filter);

}


// Count all or filtered features

async function getFeatureCount(layerId, filter = null) {

    if (filter !== null && layerId !== 71) {

        throw new Error(
            "Attribute filtering supports Civic Amenities only."
        );

    }

    const data = await queryGIS(layerId, {

        where: buildWhereClause(filter),

        returnCountOnly: "true"

    });

    if (
        !Number.isInteger(data.count) ||
        data.count < 0
    ) {
        throw new Error("Invalid feature count");
    }

    return data;

}


// Retrieve filtered features

async function getFilteredFeatures(layerId, filter) {

    if (layerId !== 71 || filter == null) {
        throw new Error("Invalid filtered query");
    }

    const data = await queryGIS(layerId, {

        where: buildWhereClause(filter),

        outFields: "OBJECTID,TEXTSTRING",

        returnGeometry: "false",

        orderByFields: "OBJECTID ASC"

    });

    if (!Array.isArray(data.features)) {
        throw new Error("Invalid feature response");
    }

    return data.features.map(feature => ({

        objectId: feature.attributes.OBJECTID,

        name: feature.attributes.TEXTSTRING ||
            "Unnamed feature"

    }));

}


// Count multiple GIS layers

async function getMultipleLayerCounts(layerIds) {

    if (
        !Array.isArray(layerIds) ||
        !layerIds.length ||
        layerIds.some(id =>
            ![71, 80, 84, 85].includes(id)
        )
    ) {
        throw new Error("Invalid GIS layers");
    }

    const uniqueIds = [...new Set(layerIds)];

    return Promise.all(

        uniqueIds.map(async layerId => {

            const result = await getFeatureCount(
                layerId
            );

            return {
                layerId,
                count: result.count
            };

        })

    );

}


module.exports = {

    getFeatureCount,

    getFilteredFeatures,

    buildWhereClause,

    getMultipleLayerCounts

};
