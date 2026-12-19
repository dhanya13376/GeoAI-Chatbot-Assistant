
const layers = require("./knowledge_base/layers.json");

// Normalize text for consistent matching
function normalize(text) {

    return String(text || "")
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

// Match complete words and phrases
function containsKeyword(query, keyword) {

    const pattern = normalize(keyword)
        .split(" ")
        .map(word => word + "(?:s|es)?")
        .join("\\s+");

    return new RegExp(
        "\\b" + pattern + "\\b"
    ).test(query);
}

// Retrieve relevant GIS knowledge
function retrieveContext(question, searchContext = null) {

    const query = normalize(question);

    // Calculate relevance score for each layer
    const rankedLayers = layers.map(layer => {

        let score = 0;

        for (const keyword of layer.keywords) {

            if (containsKeyword(query, keyword)) {

                score += keyword.includes(" ") ? 3 : 1;
            }
        }

        return { layer, score };
    });

    // Keep matching layers and rank them
    const matches = rankedLayers
        .filter(item => item.score > 0)
        .sort((a, b) => b.score - a.score);

    if (matches.length > 0) {

        return matches.map(item => item.layer);
    }

    // Use previous layer for clear follow-up questions
    const isFollowUp =
        /\b(them|those|these|both|first|second|same|it)\b/
            .test(query);

    if (isFollowUp && searchContext?.layerId) {

        const previousLayer = layers.find(
            layer =>
                layer.layerId === Number(searchContext.layerId)
        );

        if (previousLayer) {
            return [previousLayer];
        }
    }

    // Fallback when no relevant layer is identified
    return layers;
}

module.exports = { retrieveContext };
