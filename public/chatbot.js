
const input = document.getElementById("user-input");

const sendButton = document.getElementById("send-button");

const chatMessages = document.getElementById("chat-messages");


// Conversation memory

const conversationHistory = [];


// Display message

function addMessage(message, className) {

    const p = document.createElement("p");

    p.textContent = message;

    p.className = className;

    p.style.whiteSpace = "pre-wrap";

    chatMessages.appendChild(p);

    chatMessages.scrollTop = chatMessages.scrollHeight;

}


// Save conversation

function saveConversation(question, answer) {

    conversationHistory.push({

        role: "user",

        content: question

    });

    conversationHistory.push({

        role: "assistant",

        content: answer

    });

    if (conversationHistory.length > 10) {

        conversationHistory.splice(

            0,

            conversationHistory.length - 10

        );

    }

}


// Format landmark search results

function formatSearchResult(result) {

    if (result.status === "not_found") {

        return "No matching landmarks were found. Please try another name.";

    }


    const list = result.matches.map(

        (item, index) =>

            `${index + 1}. ${item.name} (${item.layerTitle})`

    ).join("\n");


    if (result.status === "multiple") {

        return (

            `I found ${result.count} matching landmarks:\n\n` +

            list +

            "\n\nWould you like me to select the first one, the second one, or highlight all of them?"

        );

    }


    if (
        result.status === "success" &&
        result.count === 1
    ) {

        const item = result.matches[0];

        return (

            `Successfully located and highlighted ${item.name}.` +

            `\n\nGIS Layer: ${item.layerTitle}`

        );

    }


    if (result.status === "success") {

        return (

            `Successfully highlighted ${result.count} matching landmarks:\n\n` +

            list

        );

    }


    return "Unable to complete GIS search.";

}


// Execute map action without losing backend answer

async function updateMap(action, reply) {

    try {

        await action();

        return reply;

    } catch (error) {

        console.error("Map error:", error);

        return reply +

            "\n\nThe GIS result was retrieved, but the map could not be updated.";

    }

}


// Send question to backend

async function sendMessage() {

    const question = input.value.trim();

    if (!question || sendButton.disabled) return;


    addMessage(question, "user-message");

    input.value = "";

    sendButton.disabled = true;


    try {

        const searchContext =
            window.getSearchContext();


        // Send request

        const response = await fetch("/chat", {

            method: "POST",

            headers: {

                "Content-Type": "application/json"

            },

            body: JSON.stringify({

                message: question,

                history: conversationHistory,

                searchContext

            }),

            signal: AbortSignal.timeout(90000)

        });


        const data = await response.json();


        if (!response.ok) {

            throw new Error(

                data.reply ||

                data.error ||

                "Request failed"

            );

        }


        console.log("GIS Response:", data);

        let finalReply = data.reply;


        // Stage 1: Count features

        if (data.operation === "count") {

            finalReply = await updateMap(

                () => window.showLayer(

                    data.layerId,

                    data.filter ?? null

                ),

                finalReply

            );

        }


        // Stage 1: Filter features

        else if (data.operation === "filter") {

            finalReply = await updateMap(

                () => window.showLayer(

                    data.layerId,

                    data.filter

                ),

                finalReply

            );

        }


        // Stage 1: List features

        else if (data.operation === "list") {

            // Backend reply already contains the names.

        }


        // Display single layer

        else if (data.operation === "show") {

            await window.showLayer(data.layerId);

            finalReply =

                "Requested GIS layer displayed on the map.";

        }


        // Search and highlight landmarks

        else if (

            data.operation === "zoom" ||

            data.operation === "highlight"

        ) {

            addMessage(

                data.reply,

                "bot-message"

            );

            const result =
                await window.zoomToLandmark(

                    data.name,

                    data.selectionMode,

                    data.layerId ?? null

                );

            finalReply = formatSearchResult(result);

        }


        // Select previous results

        else if (data.operation === "select") {

            const result =
                await window.selectPreviousResults(

                    data.selectionMode

                );

            finalReply = formatSearchResult(result);

        }


        // Stage 2: Feature information

        else if (data.operation === "info") {

            if (data.features?.length) {

                finalReply = await updateMap(

                    () => window.displaySpatialResults(

                        data.features

                    ),

                    finalReply

                );

            }

        }


        // Stage 2: List entire layer

        else if (data.operation === "list_layer") {

            // Backend reply already contains the names.

        }


        // Stage 3: Show or count multiple layers

        else if (

            data.operation === "show_layers" ||

            data.operation === "count_layers"

        ) {

            finalReply = await updateMap(

                () => window.showMultipleLayers(

                    data.layerIds

                ),

                finalReply

            );

        }


        // Stage 4: Nearby features

        else if (

            data.operation === "nearby" ||

            data.operation === "nearby_count"

        ) {

            finalReply = await updateMap(

                () => window.displaySpatialResults(

                    data.features || [],

                    data.reference,

                    data.radius,

                    false,

                    data.layerId

                ),

                finalReply

            );

        }


        // Stage 4: Nearest feature

        else if (data.operation === "nearest") {

            if (
                data.reference &&
                data.features?.length
            ) {

                finalReply = await updateMap(

                    () => window.displaySpatialResults(

                        data.features,

                        data.reference,

                        null,

                        true

                    ),

                    finalReply

                );

            }

        }


        // Stage 4: Distance between landmarks

        else if (data.operation === "distance") {

            finalReply = await updateMap(

                () => window.displaySpatialResults(

                    data.features,

                    null,

                    null,

                    true

                ),

                finalReply

            );

        }


        // Clear selection

        else if (data.operation === "clear") {

            await window.clearMapSelection();

            finalReply = "Map selection cleared.";

        }


        // Reset map

        else if (data.operation === "reset") {

            await window.resetMap();

            finalReply = "Hassan map reset successfully.";

        }


        // Display final response

        addMessage(finalReply, "bot-message");


        // Remember conversation

        saveConversation(question, finalReply);


    } catch (error) {

        console.error(error);

        const errorMessage =

            error.name === "TimeoutError"

                ? "The request took too long. Please try again."

                : error.message ||

                    "Unable to complete GIS operation.";

        addMessage(

            errorMessage,

            "bot-message"

        );

        saveConversation(

            question,

            errorMessage

        );


    } finally {

        sendButton.disabled = false;

        input.focus();

    }

}


// Send button event

sendButton.addEventListener(

    "click",

    sendMessage

);


// Enter key event

input.addEventListener("keydown", function(event) {

    if (event.key === "Enter") {

        event.preventDefault();

        sendMessage();

    }

});
