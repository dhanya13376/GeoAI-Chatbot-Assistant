
const assert = require("node:assert/strict");

const { retrieveContext } = require("./rag_service");

const tests = [

    {
        question: "How many parks?",
        expected: [80]
    },
    {
        question: "Show schools",
        expected: [71]
    },
    {
        question: "Places to study",
        expected: [71]
    },
    {
        question: "Show green spaces",
        expected: [80]
    },
    {
        question: "Places of worship",
        expected: [84]
    },
    {
        question: "Show temples and roads",
        expected: [84, 85]
    },
    {
        question: "Highlight both of them",
        context: { layerId: 71 },
        expected: [71]
    },
    {
        question: "Golden Public",
        expected: [71, 80, 84, 85]
    }
];

for (const test of tests) {

    const result = retrieveContext(
        test.question,
        test.context
    );

    const ids = result.map(layer => layer.layerId);

    assert.deepEqual(ids, test.expected);

    console.log(test.question, "=>", ids);
}

console.log("All retrieval tests passed");
