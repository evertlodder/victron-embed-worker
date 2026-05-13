// victron-embed-worker
// Standalone embedding service for Victron Diagnostic

var CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400"
};

function jsonResponse(data, status) {
  var headers = Object.assign({ "content-type": "application/json" }, CORS_HEADERS);
  return new Response(JSON.stringify(data), { status: status, headers: headers });
}

async function handleEmbedding(request, env) {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    var data = await request.json();
    var text = data.text || data.input || "";
    
    if (!text || text.trim().length === 0) {
      return jsonResponse({ error: "text field required" }, 400);
    }

    if (!env.OPENAI_API_KEY) {
      return jsonResponse({ error: "OPENAI_API_KEY not configured" }, 500);
    }

    var response = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + env.OPENAI_API_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "text-embedding-3-small",
        input: text
      })
    });

    if (!response.ok) {
      var errorText = await response.text();
      return jsonResponse({
        error: "OpenAI API error: " + response.status,
        details: errorText.substring(0, 500)
      }, response.status);
    }

    var embeddingData = await response.json();
    var embedding = embeddingData.data && embeddingData.data[0] ? embeddingData.data[0].embedding : null;
    
    if (!embedding) {
      return jsonResponse({ error: "No embedding returned from OpenAI" }, 500);
    }

    return jsonResponse({
      embedding: embedding,
      embedding_length: embedding.length,
      model: "text-embedding-3-small"
    }, 200);

  } catch (error) {
    return jsonResponse({ error: error.message || "Internal error" }, 500);
  }
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    var url = new URL(request.url);

    if (url.pathname === "/" || url.pathname === "/health") {
      return jsonResponse({ status: "ok", service: "victron-embed-worker" }, 200);
    }

    if (url.pathname === "/api/embed") {
      return await handleEmbedding(request, env);
    }

    return jsonResponse({ error: "Not found" }, 404);
  }
};
