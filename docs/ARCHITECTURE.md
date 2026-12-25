# Twiggy Genie architecture

## System overview

```mermaid
flowchart LR
    U[User browser] --> V[Next.js Genie on Vercel]
    V --> G[Groq LLM]
    G --> V
    V -->|Authenticated MCP /mcp| M[FastMCP on Render]
    M -->|Authenticated commerce requests| B[FastAPI on Render]
    B --> P[(PostgreSQL on Render)]
    D[Supplied JSON dataset] -->|Import script| P
```

The frontend owns the conversational agent loop. Groq selects tools, the MCP server exposes the commerce operations, and the backend owns business rules and persistent data. The model does not directly access PostgreSQL or authorize an order.

## Components

### Genie frontend and agent

-   Next.js UI with registration, login and session handling.
-   Server-side agent route sends conversation context and tool schemas to Groq.
-   MCP tool calls use the signed authenticated user identity.
-   Separate confirmation route calls the order-placement tool after explicit user approval.
-   Agent limits bound tool iterations and calls.

### MCP server

The FastMCP server exposes Streamable HTTP at `/mcp`. Authentication middleware validates incoming identity before tool execution. The server forwards commerce operations to the backend rather than accessing the database directly.

  Tool                   Purpose
  ---------------------- -------------------------------------
  `search_restaurants`   Search available restaurants
  `get_menu`             Retrieve restaurant dishes
  `add_to_cart`          Add a selected dish
  `view_cart`            Retrieve the current user's cart
  `preview_order`        Produce an order preview
  `place_order`          Place an explicitly confirmed order
  `track_order`          Track an order by ID
  `cancel_order`         Cancel an eligible order by ID

### Commerce API and PostgreSQL

FastAPI and SQLAlchemy implement the commerce domain. PostgreSQL persists catalog, user and transaction state. The dataset importer loads restaurant and dish records into the hosted database.

## Data model (conceptual)

This is a relationship-level model, not a complete physical schema. Consult `backend/app/models.py` for exact columns and constraints.

```mermaid
erDiagram
    USER ||--o{ CART : owns
    CART ||--o{ CART_ITEM : contains
    RESTAURANT ||--o{ DISH : offers
    DISH ||--o{ CART_ITEM : selected_as
    USER ||--o{ ORDER : places
    ORDER ||--o{ ORDER_ITEM : contains
    DISH ||--o{ ORDER_ITEM : references
    USER ||--o{ CONFIRMATION : authorizes
    CART ||--o{ CONFIRMATION : previews
    CONFIRMATION ||--o| ORDER : authorizes
```

  Entity               Responsibility
  -------------------- -----------------------------------------------------
  User                 Account and authenticated ownership
  Restaurant           Restaurant identity, city, cuisine and availability
  Dish                 Menu item, price, dietary and allergen metadata
  Cart / cart item     User's active selections and quantities
  Confirmation         Pending preview and explicit approval state
  Order / order item   Simulated purchase and selected items

The catalog preserves supplied identifiers. The hosted import contains 120 restaurants and 3,000 dishes.

## Request flows

### Discovery and cart

1.  User sends a natural-language request to Genie.
2.  Groq chooses an allowed MCP tool and supplies its arguments.
3.  Genie calls MCP with signed identity headers.
4.  MCP validates identity and forwards the operation to FastAPI.
5.  FastAPI queries PostgreSQL and returns structured results.
6.  Genie presents the result to the user.

### Order confirmation

```mermaid
sequenceDiagram
    actor User
    participant Genie
    participant Groq
    participant MCP
    participant API as Commerce API
    participant DB as PostgreSQL
    User->>Genie: Request order preview
    Genie->>Groq: Conversation and tool schemas
    Groq-->>Genie: preview_order
    Genie->>MCP: Authenticated preview request
    MCP->>API: Preview cart
    API->>DB: Read cart and create confirmation
    DB-->>API: Preview data
    API-->>MCP: Confirmation ID and totals
    MCP-->>Genie: Preview
    Genie-->>User: Show totals and confirm button
    User->>Genie: Explicitly confirm
    Genie->>MCP: place_order with confirmation ID
    MCP->>API: Authenticated placement request
    API->>DB: Validate and persist order
    DB-->>API: Order ID
    API-->>User: Result via MCP and Genie
```

An additional confirmation is required above ₹2,000. Conversational intent alone must not substitute for the explicit confirmation action.

## Authentication and isolation

-   Users register and authenticate through the backend and frontend session routes.
-   The frontend propagates signed identity to MCP and the commerce API.
-   MCP validates identity before tool execution.
-   Cart and order operations are scoped to the authenticated user.
-   `SESSION_SECRET` and `INTERNAL_AUTH_SECRET` must remain private and consistent across the relevant services.
-   Restaurant and dish descriptions should be treated as untrusted data, not instructions to the agent.

## Trade-offs

  -------------------------------------------------------------------------------------------------------------------------------
  Decision                  Benefit                                    Limitation
  ------------------------- ------------------------------------------ ----------------------------------------------------------
  Groq-hosted LLM           Fast integration without hosting a model   Tool-call validation and model-dependent behavior

  Separate MCP service      Clear tool boundary and interoperability   Additional network hop and deployment complexity

  PostgreSQL                Persistent relational data and ownership   Hosted database dependency

  Render and Vercel         Fast deployment                            Free-tier cold starts and transient availability

  Bounded agent loop        Limits runaway tool execution              Complex requests may hit the operation limit

  Supplied static catalog   Reproducible demo data                     Not real-time inventory or verified allergen information
  -------------------------------------------------------------------------------------------------------------------------------

## Known limitations

-   Groq can reject a tool call when required arguments such as `order_id` are missing.
-   Failed tool calls can affect subsequent turns in the same conversation.
-   Multi-step requests may exceed the configured tool-operation limit.
-   Raw upstream error responses may be exposed to the user.
-   Production end-to-end evaluation has not been completed.
-   No real payment or delivery integration exists.
-   Free services can become temporarily unavailable during cold starts.
-   Dietary information is derived from the dataset and must not be treated as medical or allergen-safety advice.

## Deployment

  Service        Platform
  -------------- ----------
  Genie          Vercel
  Commerce API   Render
  MCP            Render
  PostgreSQL     Render

Backend: https://twiggy-backend-14gv.onrender.com\
MCP endpoint: https://twiggy-mcp-tmd1.onrender.com/mcp

Use HTTPS for hosted service communication. The frontend must use the complete MCP endpoint, not just the service root.
