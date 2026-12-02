
const API_BASE = 'https://travelmate-ai-kiz3.onrender.com';

const form = document.getElementById('trip-form');
const promptInput = document.getElementById('trip-prompt');
const button = document.getElementById('plan-button');
const loading = document.getElementById('loading');
const results = document.getElementById('results');

const startDateInput = document.getElementById('start-date');
const endDateInput = document.getElementById('end-date');

function escapeHTML(value = '') {
    return String(value).replace(/[&<>"']/g, ch => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[ch]));
}

function safeURL(value = '') {
    try {
        const url = new URL(value);

        return ['http:', 'https:'].includes(url.protocol)
            ? url.href
            : '#';

    } catch {
        return '#';
    }
}

function localISODate(date = new Date()) {

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}


// DATE RESTRICTIONS

function updateDateLimits() {

    const today = localISODate();

    // Prevent selecting past dates.
    startDateInput.min = today;

    // End date must be at least one day after start date.
    if (startDateInput.value) {

        const nextDay = new Date(
            `${startDateInput.value}T00:00:00`
        );

        nextDay.setDate(nextDay.getDate() + 1);

        endDateInput.min = localISODate(nextDay);

    } else {
        endDateInput.min = today;
    }

    // Clear invalid end date if start date changes.
    if (
        startDateInput.value &&
        endDateInput.value &&
        endDateInput.value <= startDateInput.value
    ) {
        endDateInput.value = '';
    }
}

startDateInput.addEventListener('change', updateDateLimits);

updateDateLimits();


// DISPLAY VALIDATION ERRORS

function showFormError(message) {

    results.innerHTML = `
        <div class="results-header">
            <div>
                <h3>Please check your travel details</h3>
                <p>${escapeHTML(message)}</p>
            </div>
        </div>
    `;

    results.classList.remove('hidden');

    results.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
    });
}


// VALIDATE DATES AND PROMPT

function validateTravelDates(prompt, startDate, endDate) {

    const today = localISODate();

    if (startDate && startDate < today) {
        return 'The start date is in the past. Please choose today or a future date.';
    }

    if (endDate && !startDate) {
        return 'Please select a start date before selecting an end date.';
    }

    if (startDate && endDate && endDate <= startDate) {
        return 'The end date must be later than the start date.';
    }

    if (startDate && endDate) {

        const start = new Date(`${startDate}T00:00:00`);
        const end = new Date(`${endDate}T00:00:00`);

        const selectedDays = Math.round(
            (end - start) / 86400000
        );

        const durationMatch = prompt.match(
            /\b(\d{1,2})\s*[- ]?\s*days?\b/i
        );

        if (
            durationMatch &&
            Number(durationMatch[1]) !== selectedDays
        ) {

            const nights = selectedDays;

            return `Your prompt says ${durationMatch[1]} days, but your selected dates are ${selectedDays} days apart (${nights} nights). Please make your prompt and dates agree.`;
        }
    }

    return null;
}


// AGENT RESULTS

function renderAgent(agent) {

    const items = (agent.items || []).map(item => `
        <a class="result-link"
           href="${escapeHTML(safeURL(item.search_url))}"
           target="_blank"
           rel="noopener">
            ${escapeHTML(item.name || 'Explore options')} ↗
        </a>
    `).join('');

    return `
        <div class="agent-card">
            <strong>${escapeHTML(agent.agent)}</strong>
            <p>${escapeHTML(agent.summary)}</p>
            ${items}
        </div>
    `;
}


// DISPLAY GENERATED TRAVEL PLAN

function renderPlan(data) {

    const plan = data.plan || {};

    const days = (plan.days || []).map(day => `
        <div class="day-card">
            <strong>
                Day ${escapeHTML(day.day)} ·
                ${escapeHTML(day.title)}
            </strong>

            <ul>
                ${(day.activities || []).map(activity => `
                    <li>${escapeHTML(activity)}</li>
                `).join('')}
            </ul>
        </div>
    `).join('');

    const categories = [
        ['Flights', plan.flights],
        ['Stays', plan.stays],
        ['Eating options', plan.food],
        ['Events & experiences', plan.events]
    ];

    const llmLinks = categories.map(([title, items]) => {

        return (items || []).length ? `
            <div class="result-block">
                <h4>${title}</h4>

                ${items.map(item => `
                    <div class="agent-card">
                        <strong>${escapeHTML(item.name)}</strong>

                        <p>${escapeHTML(item.details || '')}</p>

                        <a class="result-link"
                           href="${escapeHTML(safeURL(item.search_url))}"
                           target="_blank"
                           rel="noopener">
                            View options ↗
                        </a>
                    </div>
                `).join('')}
            </div>
        ` : '';

    }).join('');

    const recommendations = llmLinks ||
        (data.agents || []).map(renderAgent).join('');

    results.innerHTML = `
        <div class="results-header">
            <div>
                <h3>${escapeHTML(
                    plan.trip_title || `Your trip to ${data.destination}`
                )}</h3>

                <p>${escapeHTML(
                    plan.overview || 'Your travel plan is ready.'
                )}</p>

                <p>
                    <b>Estimated budget:</b>
                    ${escapeHTML(plan.estimated_budget || 'Not specified')}
                    ${escapeHTML(plan.currency || '')}
                </p>
            </div>

            <span class="mode-tag">
                ${data.mode === 'openrouter'
                    ? '✦ AI GENERATED PLAN'
                    : 'DEMO PLAN'}
            </span>
        </div>

        <div class="result-columns">

            <div>
                <div class="result-block">
                    <h4>Your day-wise itinerary</h4>

                    ${days || '<p>No itinerary available.</p>'}
                </div>

                <div class="result-block">
                    <h4>Travel notes</h4>

                    <ul class="note-list">
                        ${(plan.notes || []).map(note => `
                            <li>${escapeHTML(note)}</li>
                        `).join('')}
                    </ul>
                </div>
            </div>

            <div>
                <div class="result-block">
                    <h4>Explore and book independently</h4>

                    ${recommendations}
                </div>
            </div>

        </div>
    `;

    results.classList.remove('hidden');

    results.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
    });
}


// SUBMIT TRAVEL REQUEST

form.addEventListener('submit', async event => {

    event.preventDefault();

    const prompt = promptInput.value.trim();

    if (prompt.length < 5) {
        showFormError('Please describe your travel requirements.');
        return;
    }

    const startDate = startDateInput.value || null;
    const endDate = endDateInput.value || null;

    // Validate before calling the AI.
    const dateError = validateTravelDates(
        prompt,
        startDate,
        endDate
    );

    if (dateError) {
        showFormError(dateError);
        return;
    }

    button.disabled = true;
    button.innerHTML = 'Planning your trip…';

    loading.classList.remove('hidden');
    results.classList.add('hidden');

    const payload = {

        prompt,

        origin:
            document.getElementById('origin').value.trim() || null,

        destination:
            document.getElementById('destination').value.trim() || null,

        start_date: startDate,

        end_date: endDate,

        travellers: Number(
            document.getElementById('travellers').value || 1
        ),

        budget:
            document.getElementById('budget').value.trim() || null
    };

    try {

        const response = await fetch(
            `${API_BASE}/api/plan`,
            {
                method: 'POST',

                headers: {
                    'Content-Type': 'application/json'
                },

                body: JSON.stringify(payload)
            }
        );

        if (!response.ok) {

            const err = await response.json().catch(() => ({}));

            throw new Error(
                err.detail || `Server error (${response.status})`
            );
        }

        const data = await response.json();

        renderPlan(data);

    } catch (error) {

        results.innerHTML = `
            <div class="results-header">
                <div>
                    <h3>We couldn't reach your travel assistant</h3>

                    <p>
                        ${escapeHTML(error.message)}.
                        Please check that the backend is running
                        at ${API_BASE}.
                    </p>
                </div>
            </div>
        `;

        results.classList.remove('hidden');

    } finally {

        loading.classList.add('hidden');

        button.disabled = false;

        button.innerHTML =
            'Create my travel plan <span>→</span>';
    }
});
 
// ================================================
// GOOGLE PLACES - GLOBAL LOCATION AUTOCOMPLETE
// ================================================

function setupPlaceAutocomplete(inputId, listId) {

    const input = document.getElementById(inputId);
    const list = document.getElementById(listId);

    if (!input || !list) {
        console.error(`Autocomplete elements missing: ${inputId}`);
        return;
    }

    let debounceTimer = null;
    let activeController = null;

    function hideSuggestions() {
        list.classList.add('hidden');
        list.innerHTML = '';
        input.setAttribute('aria-expanded', 'false');
    }

    function showStatus(message) {
        list.innerHTML = '';

        const status = document.createElement('div');
        status.className = 'autocomplete-status';
        status.textContent = message;

        list.appendChild(status);
        list.classList.remove('hidden');
        input.setAttribute('aria-expanded', 'true');
    }

    function addGoogleAttribution() {
        const attribution = document.createElement('div');

        attribution.className = 'autocomplete-attribution';
        attribution.setAttribute('translate', 'no');
        attribution.textContent = 'Google Maps';

        list.appendChild(attribution);
    }

    function selectSuggestion(place) {

        input.value = place.description;

        // Retain the selected Google Place ID.
        input.dataset.placeId = place.place_id || '';

        input.dataset.selectedDescription = place.description;

        hideSuggestions();
    }

    function displaySuggestions(suggestions) {

        list.innerHTML = '';

        if (!suggestions.length) {
            showStatus('No matching locations found.');
            return;
        }

        suggestions.forEach(place => {

            const option = document.createElement('button');

            option.type = 'button';
            option.className = 'autocomplete-option';
            option.setAttribute('role', 'option');

            const icon = document.createElement('span');
            icon.className = 'autocomplete-option-icon';
            icon.textContent = '⌖';

            const textContainer = document.createElement('span');
            textContainer.className = 'autocomplete-option-text';

            const mainText = document.createElement('span');
            mainText.className = 'autocomplete-option-main';
            mainText.textContent =
                place.main_text || place.description;

            const secondaryText = document.createElement('span');
            secondaryText.className = 'autocomplete-option-secondary';
            secondaryText.textContent =
                place.secondary_text || '';

            textContainer.appendChild(mainText);
            textContainer.appendChild(secondaryText);

            option.appendChild(icon);
            option.appendChild(textContainer);

            // Prevent the input from losing focus before selection.
            option.addEventListener('pointerdown', event => {
                event.preventDefault();
                selectSuggestion(place);
            });

            list.appendChild(option);
        });

        addGoogleAttribution();

        list.classList.remove('hidden');
        input.setAttribute('aria-expanded', 'true');
    }

    async function searchPlaces(query) {

        if (activeController) {
            activeController.abort();
        }

        activeController = new AbortController();

        showStatus('Searching worldwide locations...');

        try {

            const response = await fetch(
                `${API_BASE}/api/places/autocomplete?input=${encodeURIComponent(query)}`,
                { signal: activeController.signal }
            );

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(
                    data.detail || 'Location search is unavailable.'
                );
            }

            displaySuggestions(data.suggestions || []);

        } catch (error) {

            if (error.name === 'AbortError') {
                return;
            }

            showStatus(
                error.message || 'Unable to search locations. Please try again.'
            );
        }
    }

    // Search as the user types.
    input.addEventListener('input', () => {

        // Manual editing invalidates the previous selection.
        delete input.dataset.placeId;
        delete input.dataset.selectedDescription;

        clearTimeout(debounceTimer);

        const query = input.value.trim();

        if (query.length < 2) {
            hideSuggestions();
            return;
        }

        debounceTimer = setTimeout(() => {
            searchPlaces(query);
        }, 350);
    });

    // Hide suggestions when the user clicks elsewhere.
    document.addEventListener('pointerdown', event => {

        if (!input.parentElement.contains(event.target)) {
            hideSuggestions();
        }
    });

    input.addEventListener('keydown', event => {

        if (event.key === 'Escape') {
            hideSuggestions();
        }

        if (event.key === 'ArrowDown') {
            const firstOption = list.querySelector('.autocomplete-option');

            if (firstOption) {
                event.preventDefault();
                firstOption.focus();
            }
        }
    });
}


// Activate autocomplete for both location fields.
setupPlaceAutocomplete(
    'origin',
    'origin-suggestions'
);

setupPlaceAutocomplete(
    'destination',
    'destination-suggestions'
);


// ================================================
// DESTINATION CONFLICT VALIDATION
// ================================================

function extractDestinationFromPrompt(prompt) {

    const patterns = [

        /\b(?:trip|travel|journey|holiday|vacation)\s+to\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ' -]{1,50}?)(?=\s+(?:for|with|from|starting|within|under|on|during|budget)\b|[,.;!?]|$)/i,

        /\b(?:visit|visiting|explore|exploring|go)\s+(?:to\s+)?([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ' -]{1,50}?)(?=\s+(?:for|with|from|starting|within|under|on|during|budget)\b|[,.;!?]|$)/i

    ];

    for (const pattern of patterns) {

        const match = prompt.match(pattern);

        if (match) {
            return match[1].trim();
        }
    }

    return null;
}

function normalizeDestination(value) {

    return value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9 ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function destinationsMatch(promptDestination, selectedDestination) {

    const promptName = normalizeDestination(promptDestination);
    const selectedName = normalizeDestination(selectedDestination);

    if (!promptName || !selectedName) {
        return true;
    }

    return (
        selectedName === promptName ||
        selectedName.startsWith(promptName + ' ')
    );
}


// Run this check before the existing travel-plan submission handler.
form.addEventListener('submit', event => {

    const prompt = promptInput.value.trim();

    const selectedDestination =
        document.getElementById('destination').value.trim();

    const promptDestination =
        extractDestinationFromPrompt(prompt);

    if (
        promptDestination &&
        selectedDestination &&
        !destinationsMatch(promptDestination, selectedDestination)
    ) {

        event.preventDefault();
        event.stopImmediatePropagation();

        showFormError(
            `Your prompt mentions "${promptDestination}", but the selected destination is "${selectedDestination}". Please make both destinations match before planning your trip.`
        );
    }

}, true);
