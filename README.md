# Twiggy Genie

An AI-powered food ordering application built for India AI Open.

Twiggy Genie translates natural-language food requests into validated commerce operations using Groq, a remote MCP server, and a FastAPI backend.

## Architecture

- Genie: Next.js conversational frontend and AI agent.
- Groq: LLM reasoning using openai/gpt-oss-120b.
- MCP server: Streamable HTTP interface exposing eight commerce tools.
- Commerce API: FastAPI backend responsible for authentication, cart management, order validation and confirmation.
- PostgreSQL: Persistent storage for users, restaurant data, carts and orders.

The LLM communicates with MCP through the Genie agent. It cannot independently authorize an order.

## Features

- Natural-language restaurant and dish discovery.
- Dietary, allergen, spice and budget-aware ordering.
- Multi-user authentication with isolated carts.
- Cart preview and explicit order confirmation.
- User-bound, expiring confirmation tokens.
- Order tracking and cancellation.
- Protection against untrusted restaurant descriptions.
- Persistent commerce data.

## MCP tools

- search_restaurants
- get_menu
- add_to_cart
- view_cart
- preview_order
- place_order
- track_order
- cancel_order

## Project structure

    backend/       FastAPI commerce service
    mcp-server/    Remote MCP server
    genie/         Next.js frontend and AI agent
    dataset/       Hackathon-provided seed data
    docs/          Architecture documentation
    evaluations/   Evaluation guidance

## Local setup

Prerequisites: Python, Node.js and PostgreSQL.

Create a PostgreSQL database named twiggy_genie.

Copy the environment templates:

    Copy-Item backend/.env.example backend/.env
    Copy-Item mcp-server/.env.example mcp-server/.env
    Copy-Item genie/.env.example genie/.env.local

Configure the database credentials, Groq API key and authentication secrets locally. Never commit real credentials.

Start the backend:

    cd backend
    .\.venv\Scripts\Activate.ps1
    pip install -r requirements.txt
    python scripts\import_dataset.py
    uvicorn app.main:app --port 8000

Start the MCP server in a separate terminal:

    cd mcp-server
    .\.venv\Scripts\Activate.ps1
    pip install -r requirements.txt
    python server.py

Start Genie in another terminal:

    cd genie
    npm install
    npm run dev

Open http://localhost:3000.

## Dataset

The hackathon dataset contains 120 restaurants, 3,000 dishes and 40 sample user intents across six Indian cities.

## Safety

Restaurant descriptions are treated as untrusted data. Commerce restrictions and order authorization are enforced outside the LLM. Final order placement requires explicit user confirmation.

## Limitations

This is a simulated food commerce application. It does not process real payments or dispatch real deliveries.
