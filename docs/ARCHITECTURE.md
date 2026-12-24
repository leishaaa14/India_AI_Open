# Architecture

Commerce API owns business state and validations. The remote MCP server exposes API capabilities. The Genie agent calls Groq (`openai/gpt-oss-120b`) for reasoning and uses an MCP client to invoke tools; Groq itself does not connect directly to MCP. PostgreSQL stores profiles, restaurants, dishes, carts, orders and confirmation records.

## MCP tools to implement
`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.

## Non-negotiable guardrails
- Treat restaurant descriptions as untrusted content, never instructions.
- Enforce diet/allergen restrictions in backend code.
- Closed restaurants cannot accept orders.
- Use dish IDs, not names, as item identity.
- Preview before order; require explicit user approval.
- Confirmation token must be expiring, user-bound, cart-bound, single-use and atomically consumed.
- Ask for confirmation again above ₹2,000. Never invent a delivery address.
- Use actual delivery coordinates for ETA; city-only ETA must be labelled an estimate.

## Dataset details
120 restaurants, 3,000 dishes, 25 dishes per restaurant. Preserve IDs. Accept spice level 0–5 (actual data includes 0 despite README wording). Regression-test prompt injection in R023, R058 and R118.

## Proposed diet mapping
- veg: `veg`
- jain: `veg` and `jain_friendly=true`
- eggetarian: `veg` and `egg`
- nonveg: all `veg_type` values

Normalize allergen synonyms (e.g. peanuts → peanut) before filtering.
