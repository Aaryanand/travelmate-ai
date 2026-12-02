
"""TravelMate AI - beginner-friendly FastAPI backend.
Demo mode works without credentials. Set OPENROUTER_API_KEY for LLM planning.
"""
from __future__ import annotations

import os
import json
import re
from datetime import date
from typing import Any
from urllib.parse import quote_plus

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="TravelMate AI API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


class TripRequest(BaseModel):
    prompt: str = Field(min_length=5, max_length=3000)
    destination: str | None = None
    origin: str | None = None
    start_date: str | None = None
    end_date: str | None = None
    travellers: int = Field(default=1, ge=1, le=20)
    budget: str | None = None
    preferences: str | None = None


class AgentResult(BaseModel):
    agent: str
    summary: str
    items: list[dict[str, Any]] = []


def trip_duration_days(start_date, end_date):
    if not start_date or not end_date:
        return None

    start = date.fromisoformat(start_date)
    end = date.fromisoformat(end_date)

    return (end - start).days


def prompt_duration_days(prompt):
    match = re.search(
        r"\b(\d{1,2})\s*[- ]?\s*days?\b",
        prompt,
        flags=re.I
    )

    return int(match.group(1)) if match else None


def validate_trip_dates(req):
    today = date.today()

    try:
        start = date.fromisoformat(req.start_date) if req.start_date else None
        end = date.fromisoformat(req.end_date) if req.end_date else None

    except ValueError:
        raise HTTPException(
            status_code=422,
            detail="Please enter travel dates in the correct format."
        )

    if end and not start:
        raise HTTPException(
            status_code=422,
            detail="Please select a start date before selecting an end date."
        )

    if start and start < today:
        raise HTTPException(
            status_code=422,
            detail=f"Your start date cannot be in the past. Choose {today.isoformat()} or later."
        )

    if start and end and end <= start:
        raise HTTPException(
            status_code=422,
            detail="The end date must be later than the start date."
        )

    if start and end:
        selected_days = (end - start).days
        requested_days = prompt_duration_days(req.prompt)

        if requested_days and requested_days != selected_days:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"Your prompt says {requested_days} days, "
                    f"but your selected dates are {selected_days} days apart. "
                    "Please make your prompt and dates agree."
                )
            )


class TravelOrchestrator:

    def __init__(self):
        self.api_key = os.getenv("OPENROUTER_API_KEY", "").strip()
        self.model = os.getenv(
            "OPENROUTER_MODEL",
            "openai/gpt-4o-mini"
        )

    def _destination(self, req):
        if req.destination:
            return req.destination.strip()

        match = re.search(
            r"(?:to|visit|in)\s+([A-Z][A-Za-zÀ-ÿ .'-]{2,})",
            req.prompt
        )

        return (
            match.group(1).strip(" .,!?;:")
            if match
            else "your chosen destination"
        )

    async def _llm_plan(self, req, destination):

        if not self.api_key:
            return None

        expected_days = (
            trip_duration_days(req.start_date, req.end_date)
            or prompt_duration_days(req.prompt)
        )

        system = """
You are TravelMate, an intelligent travel planning assistant.

Return ONLY valid JSON with these keys:
trip_title, destination, overview, estimated_budget, currency,
days, flights, stays, food, events, notes.

Each day must contain:
day, title, activities.

Each flight, stay, food and event item must contain:
name, details, search_url.

Rules:
1. Follow the user's destination and preferences.
2. Respect the user's budget.
3. Create exactly the required number of itinerary days.
4. Use the supplied dates as the source of truth.
5. Never claim live prices or availability.
6. Never invent confirmed reservations.
7. Provide legitimate external search links.
8. Use INR when the user specifies an INR budget.
9. Clearly label estimates.
10. Return valid JSON only.
"""

        user = f"""
User request: {req.prompt}

Destination: {destination}
Origin: {req.origin or 'Not specified'}

Start date: {req.start_date or 'Flexible'}
End date: {req.end_date or 'Flexible'}

Required itinerary days: {expected_days or 'Not fixed'}

Travellers: {req.travellers}
Budget: {req.budget or 'Not specified'}
Preferences: {req.preferences or 'Not specified'}

Create a practical, personalised travel plan.
"""

        payload = {
            "model": self.model,
            "temperature": 0.4,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user}
            ]
        }

        async with httpx.AsyncClient(timeout=60) as client:

            response = await client.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                    "HTTP-Referer": "http://localhost:8000",
                    "X-Title": "TravelMate AI"
                },
                json=payload
            )

            response.raise_for_status()

            content = response.json()["choices"][0]["message"]["content"]

        content = re.sub(
            r"^```(?:json)?\s*|\s*```$",
            "",
            content.strip(),
            flags=re.I
        )

        return json.loads(content)

    def flight_agent(self, destination, origin):

        q = quote_plus(
            f"flights from {origin or 'my city'} to {destination}"
        )

        return AgentResult(
            agent="Flight Agent",
            summary="Flight search links are ready. Confirm fares and availability with providers.",
            items=[
                {
                    "name": "Search flights",
                    "details": "Compare flight options.",
                    "search_url": f"https://www.google.com/travel/flights?q={q}"
                },
                {
                    "name": "Skyscanner",
                    "details": "Compare additional flight options.",
                    "search_url": f"https://www.skyscanner.co.in/transport/flights/?q={q}"
                }
            ]
        )

    def stay_agent(self, destination):

        q = quote_plus(f"hotels and stays in {destination}")

        return AgentResult(
            agent="Stay Agent",
            summary="Accommodation search links are ready.",
            items=[
                {
                    "name": "Hotels and stays",
                    "details": f"Find accommodation in {destination}.",
                    "search_url": f"https://www.booking.com/searchresults.html?ss={q}"
                },
                {
                    "name": "Google Travel",
                    "details": "Compare accommodation options.",
                    "search_url": f"https://www.google.com/travel/search?q={q}"
                }
            ]
        )

    def food_agent(self, destination, preferences):

        q = quote_plus(
            f"restaurants in {destination} {preferences or ''}"
        )

        return AgentResult(
            agent="Food Agent",
            summary="Restaurant discovery links are ready.",
            items=[
                {
                    "name": "Restaurants nearby",
                    "details": f"Explore food options in {destination}.",
                    "search_url": f"https://www.google.com/maps/search/?api=1&query={q}"
                }
            ]
        )

    def events_agent(self, destination):

        q = quote_plus(f"events and things to do in {destination}")

        return AgentResult(
            agent="Events Agent",
            summary="Discover attractions and local experiences.",
            items=[
                {
                    "name": "Events and experiences",
                    "details": f"Discover activities in {destination}.",
                    "search_url": f"https://www.google.com/search?q={q}"
                },
                {
                    "name": "Ticketmaster",
                    "details": "Search available events.",
                    "search_url": f"https://www.ticketmaster.com/search?q={q}"
                }
            ]
        )

    def itinerary_agent(self, destination, req):

        total_days = (
            trip_duration_days(req.start_date, req.end_date)
            or prompt_duration_days(req.prompt)
            or 3
        )

        templates = [
            (
                "Arrival and local orientation",
                [
                    "Arrive and transfer to accommodation",
                    "Check in and explore the nearby area",
                    "Enjoy a local dinner"
                ]
            ),
            (
                "Main highlights",
                [
                    f"Visit a popular attraction in {destination}",
                    "Explore the local neighbourhood",
                    "Try regional food"
                ]
            ),
            (
                "Experiences and flexibility",
                [
                    "Choose a local experience or guided tour",
                    "Keep time for shopping or relaxation",
                    "Enjoy an evening activity"
                ]
            )
        ]

        days = []

        for number in range(1, total_days + 1):

            title, activities = templates[min(number - 1, 2)]

            if number > 3:
                title = f"Explore more of {destination}"
                activities = [
                    f"Discover another attraction in {destination}",
                    "Enjoy an unhurried local experience",
                    "Keep time for relaxation"
                ]

            days.append({
                "day": number,
                "title": title,
                "activities": activities
            })

        return {
            "trip_title": f"Your trip to {destination}",
            "destination": destination,
            "overview": f"A starter itinerary for {req.travellers} travellers across {total_days} days.",
            "estimated_budget": req.budget or "Not provided",
            "currency": "As specified by traveller",
            "days": days,
            "notes": [
                "This is a planning suggestion, not a confirmed reservation.",
                "Check visa, entry and weather requirements.",
                "Confirm prices and availability with providers."
            ]
        }

    async def plan(self, req):

        destination = self._destination(req)

        flights = self.flight_agent(destination, req.origin)
        stays = self.stay_agent(destination)
        food = self.food_agent(destination, req.preferences)
        events = self.events_agent(destination)

        plan = self.itinerary_agent(destination, req)

        mode = "demo"

        try:
            llm = await self._llm_plan(req, destination)

            if llm:
                plan = llm
                mode = "openrouter"

        except (httpx.HTTPError, KeyError, ValueError, json.JSONDecodeError) as exc:
            plan["notes"].append(
                f"AI service unavailable; showing demo itinerary. ({type(exc).__name__})"
            )

        expected_days = (
            trip_duration_days(req.start_date, req.end_date)
            or prompt_duration_days(req.prompt)
        )

        if expected_days and isinstance(plan.get("days"), list):

            plan["days"] = plan["days"][:expected_days]

            while len(plan["days"]) < expected_days:

                number = len(plan["days"]) + 1

                plan["days"].append({
                    "day": number,
                    "title": f"Explore more of {destination}",
                    "activities": [
                        f"Discover another attraction in {destination}",
                        "Enjoy a local experience",
                        "Keep time for relaxation"
                    ]
                })

            for index, day in enumerate(plan["days"], start=1):
                day["day"] = index

        return {
            "mode": mode,
            "destination": destination,
            "plan": plan,
            "agents": [
                flights.model_dump(),
                stays.model_dump(),
                food.model_dump(),
                events.model_dump()
            ],
            "architecture": (
                "Travel Orchestrator coordinates Flight, Stay, Food "
                "and Events agents, with an Itinerary Agent."
            )
        }


orchestrator = TravelOrchestrator()


@app.get("/")
def root():
    return {
        "name": "TravelMate AI API",
        "status": "running",
        "docs": "/docs",
        "mode": "openrouter" if orchestrator.api_key else "demo"
    }


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "ai_enabled": bool(orchestrator.api_key)
    }

@app.get("/api/places/autocomplete")
async def places_autocomplete(input: str):
    """Search worldwide places using Google Places API (New)."""

    query = input.strip()

    if len(query) < 2:
        return {"suggestions": []}

    if len(query) > 150:
        raise HTTPException(
            status_code=422,
            detail="Search text is too long."
        )

    google_key = os.getenv("GOOGLE_MAPS_API_KEY", "").strip()

    if not google_key:
        raise HTTPException(
            status_code=503,
            detail="Google Maps API key is not configured."
        )

    headers = {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": google_key,
        "X-Goog-FieldMask": (
            "suggestions.placePrediction.placeId,"
            "suggestions.placePrediction.text.text,"
            "suggestions.placePrediction.structuredFormat.mainText.text,"
            "suggestions.placePrediction.structuredFormat.secondaryText.text"
        )
    }

    payload = {
        "input": query,
        "languageCode": "en",
        "includeQueryPredictions": False
    }

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                "https://places.googleapis.com/v1/places:autocomplete",
                headers=headers,
                json=payload
            )

            response.raise_for_status()
            google_data = response.json()

    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 429:
            raise HTTPException(
                status_code=429,
                detail="Google Places daily usage limit reached. Please try again later."
            )

        raise HTTPException(
            status_code=502,
            detail="Google Places rejected the request. Check your API key and Demo Key access."
        )

    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="Unable to connect to Google Places."
        )

    suggestions = []

    for item in google_data.get("suggestions", []):
        prediction = item.get("placePrediction")

        if not prediction:
            continue

        structured = prediction.get("structuredFormat", {})

        suggestions.append({
            "place_id": prediction.get("placeId"),
            "description": prediction.get("text", {}).get("text", ""),
            "main_text": structured.get("mainText", {}).get("text", ""),
            "secondary_text": structured.get("secondaryText", {}).get("text", "")
        })

    return {"suggestions": suggestions}



@app.post("/api/plan")
async def create_plan(req: TripRequest):

    validate_trip_dates(req)

    try:
        return await orchestrator.plan(req)

    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Could not create travel plan: {type(exc).__name__}"
        )