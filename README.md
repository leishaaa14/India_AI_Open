# Twiggy Genie

Twiggy Genie is a conversational food-commerce prototype built for the India AI Open hackathon. Users can discover restaurants and dishes, manage a cart, preview an order and explicitly confirm a simulated purchase through an AI agent.

> **Hackathon prototype:** No real payments or food deliveries are performed. Some conversational tool calls may fail, especially after incomplete requests or when the agent exceeds its tool-operation limit.

## Links

- **Live application:** [\\[Add your Vercel production URL before submission\\]](https://india-ai-open-leishas-projects.vercel.app)
- **Repository:** https://github.com/leishaaa14/India_AI_Open
- **Architecture:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Technology stack

Component Technology

---

Frontend Next.js, React, TypeScript, Vercel
Agent Groq, `openai/gpt-oss-120b`
MCP server Python, FastMCP, Streamable HTTP, Render
Commerce API Python, FastAPI, SQLAlchemy, Render
Database PostgreSQL, Render

## Features and status

---

Feature Status

---

User registration and login Implemented and deployed

Separate user sessions and carts Implemented; manually verified locally

Restaurant search and menus Implemented

Dietary and budget-based discovery Supported through conversational tools; results depend on dataset and model

Add to cart and cart preview Implemented; some natural-language flows may fail

Explicit order confirmation Implemented

Additional confirmation above ₹2,000 Implemented

Order tracking and cancellation Implemented; conversational calls may fail when order ID is missing

MCP identity authentication Implemented

Live deployment Frontend, backend, MCP and database deployed

Automated end-to-end evaluation Not completed

---

The application uses the supplied hackathon dataset: 120 restaurants and 3,000 dishes. The hosted database import completed successfully.

## Judge test accounts

\[Add two dedicated demo accounts before submission. Do not publish personal passwords, API keys or database credentials.\]

Account Email Password

---

Demo user 1 Add email Add password
Demo user 2 Add email Add password

Alternatively, reviewers can register their own accounts.

## Local setup (Windows PowerShell)

Prerequisites: Python 3.11+, Node.js 20+, PostgreSQL and npm.

Clone the repository:

```powershell
git clone https://github.com/leishaaa14/India_AI_Open.git
Set-Location India_AI_Open
Copy-Item backend/.env.example backend/.env
Copy-Item mcp-server/.env.example mcp-server/.env
Copy-Item genie/.env.example genie/.env.local
```

Create a local PostgreSQL database named `twiggy_genie`, then configure the database URL and secrets in the copied files.

### Backend

```powershell
Set-Location backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python scripts/import_dataset.py
uvicorn app.main:app --reload --port 8000
```

API: http://127.0.0.1:8000\
Health: http://127.0.0.1:8000/health

### MCP server (separate terminal)

```powershell
Set-Location mcp-server
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python server.py
```

Endpoint: http://127.0.0.1:8001/mcp

### Frontend (separate terminal)

```powershell
Set-Location genie
npm install
npm run dev
```

Application: http://localhost:3000

## Environment configuration

Use the committed `.env.example` files as the source of truth.

---

File Variables

---

`backend/.env` `DATABASE_URL`, `SESSION_SECRET`, `INTERNAL_AUTH_SECRET`

`mcp-server/.env` `COMMERCE_API_URL`, `INTERNAL_AUTH_SECRET`, `MCP_HOST`, `MCP_PORT`

`genie/.env.local` `GROQ_API_KEY`, `GROQ_MODEL`, `COMMERCE_API_URL`, `MCP_SERVER_URL`, `SESSION_SECRET`, `INTERNAL_AUTH_SECRET`

---

Use the same `INTERNAL_AUTH_SECRET` across services. Keep the session secret consistent between backend and frontend. Never commit real secrets. For hosted deployment, set the MCP URL to the complete `/mcp` endpoint.

## Suggested demo flow

1.  Register or log in.
2.  Ask for vegetarian dishes under ₹300 in Bengaluru.
3.  Inspect the menu and select a dish.
4.  Review the cart and order preview.
5.  Confirm explicitly before placing the simulated order.
6.  Track or cancel using the returned order ID.

If a conversational request fails, start a new chat and break it into smaller requests. Provide the actual order ID when tracking or cancelling.

## AI usage log

Generative AI was used as a development assistant for:

- Architecture planning and component integration.
- Code generation and iterative debugging across backend, MCP and frontend.
- Authentication, identity propagation and order-confirmation design.
- Deployment troubleshooting and documentation drafting.

Groq's `openai/gpt-oss-120b` powers the application agent. Generated suggestions were reviewed, integrated and tested by the developer. This is a summary of AI-assisted development, not an exhaustive prompt transcript.

## Limitations

- Agent tool validation can fail when required arguments are absent.
- Previous failed calls can interfere with later conversational requests.
- Complex requests can reach the tool-operation limit.
- Free hosting can introduce cold-start delays.
- Dietary metadata is dataset-based; it is not a guarantee of allergen safety.
- Dataset publication and licensing permissions should be verified before any non-hackathon use.
