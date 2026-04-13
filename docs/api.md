# Agent API

## `GET /api/catalog`

Returns a lightweight preview of the predefined boutique catalog for the frontend.

### Response

```json
{
  "items": [
    {
      "id": "pink-motion-tee",
      "name": "Pink Motion Active Tee",
      "type": "t-shirt",
      "price": 38,
      "image": "/catalog/pink-motion-tee.svg",
      "colors": ["blush", "ivory"],
      "useCases": ["sports", "running", "gym", "weekend workouts"]
    }
  ]
}
```

## `POST /api/chat`

Unified agent endpoint for:

- general conversation
- text-based boutique recommendation
- image-based boutique search

### Request body

```json
{
  "history": [
    {
      "role": "assistant",
      "content": "I'm Shopi. I can help you shop from this boutique catalog."
    }
  ],
  "message": "Recommend a cute workout top for Pilates under $40",
  "image": {
    "dataUrl": "data:image/png;base64,..."
  }
}
```

### Notes

- `history` is optional and should contain simple text turns.
- `message` is optional if `image` is supplied.
- `image.dataUrl` is optional and should be a browser-friendly base64 data URL.
- Full image understanding uses the OpenAI-backed agent path. Without `OPENAI_API_KEY`, the app falls back to local text-based catalog matching.

### Response

```json
{
  "message": "Pink Motion Active Tee is a strong match for your request because it is lightweight, easy to move in, and fits a feminine activewear look. I've placed the recommendations in the right panel for you to review.",
  "products": [
    {
      "id": "pink-motion-tee",
      "name": "Pink Motion Active Tee",
      "category": "apparel",
      "type": "t-shirt",
      "price": 38,
      "currency": "USD",
      "image": "/catalog/pink-motion-tee.svg",
      "colors": ["rose", "blush"],
      "audience": ["women"],
      "style": ["sport", "running", "training", "feminine"],
      "materials": ["polyester", "spandex"],
      "features": [
        "moisture wicking fabric",
        "lightweight stretch",
        "sculpted sleeve fit",
        "quick dry finish"
      ],
    "useCases": ["sports", "running", "gym", "weekend workouts"],
    "keywords": ["athletic shirt", "workout tee", "women's sports top"],
    "score": 34
    }
  ],
  "suggestedPrompts": [
    "Compare the top two options",
    "Show me a softer neutral option",
    "Recommend something for a studio workout"
  ],
  "mode": "recommendation"
}
```

### Error response

```json
{
  "error": "Agent request failed",
  "detail": "OpenAI API error (401): ..."
}
```
