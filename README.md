# Jared Young — Software Engineering Portfolio

A high-tech professional portfolio focused on secure systems, cybersecurity, automation, and applied AI. The site presents selected work as evidence-backed case studies and includes a subtle AI interview assistant that answers recruiter-style questions from a curated public fact set.

## Experience

- Senior-systems narrative built around ownership, security, automation, and operational clarity
- Curated flagship case studies with clear professional, internship, academic, and research context
- Searchable and filterable project gallery
- Interactive skills-to-evidence lenses
- Responsive project detail pages with source artifacts and technical evidence
- Functional Formspree contact flow
- Keyboard-accessible, reduced-motion-aware interactions

## Portfolio Interview Assistant

The bottom-right assistant is intentionally secondary to the portfolio. Suggested questions are answered locally without an API call. Custom questions use OpenAI's Responses API through the server-side `/api/interview` route.

The API key is never sent to the browser. Controls include:

- Portfolio-only retrieval from `data/portfolio-facts.json`
- Strict structured output with no tools enabled
- Off-topic and prompt-injection rejection before an API call
- Six custom questions per browser session
- Five-second cooldown and per-IP daily limits
- A file-backed monthly budget that defaults to `$5`
- Conservative cost reservation before each model call
- Fail-closed behavior if the usage ledger is corrupt or unavailable
- No raw prompts, IP addresses, or session identifiers in the usage ledger

## Run Locally

Requires Node.js 20 or newer.

```bash
cp .env.example .env.local
npm run dev
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173).

The visual site still loads without an OpenAI key. Deterministic suggested answers remain available, while custom AI questions return a safe unavailable state until `OPENAI_API_KEY` is configured.

## Environment

```dotenv
OPENAI_API_KEY=
ASSISTANT_MONTHLY_BUDGET_USD=5
ASSISTANT_ALLOWED_ORIGIN=http://127.0.0.1:4173
ASSISTANT_RATE_LIMIT_SECRET=replace-with-a-long-random-value
ASSISTANT_TRUST_PROXY=0
HOST=127.0.0.1
PORT=4173
```

For a public deployment, set the exact production origin and a long random rate-limit secret. The current ledger requires one persistent writable filesystem. Ephemeral or horizontally scaled hosting should replace it with transactional durable storage before enabling custom AI questions.

## Verify

```bash
npm test
```

The test suite covers the assistant's grounding and abuse controls, secret-file protection, local link and asset integrity, duplicate IDs, image alt text, and baseline page semantics.

## Structure

```text
.
├── api/                    # Deployment-compatible interview route
├── css/                    # Shared, home, gallery, and assistant styles
├── data/                   # Public portfolio facts and deterministic starters
├── images/                 # Portrait, project evidence, and generated circuit art
├── js/                     # Site, gallery, evidence lens, and assistant behavior
├── projects/               # Curated gallery and project detail pages
├── server/                 # Dependency-free Node development/API server
└── tests/                  # Assistant and site-integrity tests
```

## Author

Jared Young — Software Engineering, Cybersecurity & Applied AI

M.S. in Artificial Intelligence, Kent State University, December 2026
