# TravelMate AI — Academic Prototype

A beginner-friendly travel planning website with a responsive HTML/CSS/JavaScript frontend and a Python FastAPI backend. The backend demonstrates a simple multi-agent design and works in demo mode without API credentials. Add an OpenRouter key to enable LLM-generated itineraries.

## Project structure

```text
travelmate-ai/
├── backend/
│   ├── main.py
│   ├── requirements.txt
│   └── .env.example
├── frontend/ 
│   ├── index.html
│   ├── styles.css
│   └── app.js
└── README.md
```

## Requirements

- Python 3.10 or newer
- A modern web browser
- Internet connection for remote images/fonts and external travel links
- Optional: OpenRouter API key for live AI-generated itineraries

## Run the backend

Open a terminal in the `backend` folder:

### Windows

```powershell
py -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn main:app --reload
```

### macOS / Linux

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn main:app --reload
```

The API runs at `http://127.0.0.1:8000`. Interactive API documentation is at `http://127.0.0.1:8000/docs`.

## Enable OpenRouter (optional)

1. Create an account and API key at https://openrouter.ai/.
2. Open `backend/.env`.
3. Set `OPENROUTER_API_KEY=your_key_here`.
4. Optionally set `OPENROUTER_MODEL` to a model available to your account.
5. Restart the backend.

Never put the API key in frontend JavaScript or commit the `.env` file to Git.

## Run the frontend

Keep the backend running. In a second terminal, open the `frontend` folder and run:

```bash
python -m http.server 5500
```

Visit http://127.0.0.1:5500.

## How the multi-agent design works

`TravelOrchestrator.plan()` receives one trip request and coordinates specialist components:

- `flight_agent()` creates flight search links.
- `stay_agent()` creates accommodation search links.
- `food_agent()` creates restaurant/map search links.
- `events_agent()` creates event discovery links.
- `itinerary_agent()` creates a deterministic starter itinerary.
- `_llm_plan()` optionally asks the configured LLM to generate a richer itinerary.

For this learning prototype, agents are Python functions coordinated by one orchestrator. They are not separate autonomous services or separate models. This keeps the architecture easy to understand, test and extend. A production version could add actual supplier APIs, authentication, persistent storage, caching, observability and stronger validation.

## Current prototype limitations

- Search links send users to third-party providers; they do not confirm availability or book tickets.
- Demo itinerary activities are generic examples, not verified destination recommendations.
- The optional LLM can produce suggestions, but it does not have verified live flight/hotel inventory.
- No payment is collected by this prototype. This matches the external-booking-links scope.
- No user accounts or database are included in this first version.
- The destination field is most reliable when the user fills it in explicitly.
- External providers may restrict access, coverage, affiliate usage or commercial booking by region and account type. Check their current terms before integration.

## Suggested next development milestones

1. Add geocoding and destination autocomplete (for example, an appropriately attributed OpenStreetMap-based provider or Google Places).
2. Connect supplier APIs for live flight and hotel search; display source, timestamp, currency and terms.
3. Add an events provider and verified local attraction data.
4. Add a database for saved itineraries and user preferences.
5. Add tests, rate limiting, input validation, API-key protection and deployment configuration.

## Important safety and accuracy notes

Always label estimates. Do not represent search links as confirmed bookings. Confirm price, availability, taxes, cancellation terms, visa and entry requirements directly with official providers before a traveller makes a purchase.
