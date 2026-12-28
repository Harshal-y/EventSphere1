
const TECH_FEED =
    "https://techsnap.in/events/feed.json?city=delhi";

const HACKATHON_FEED =
    "https://techsnap.in/hackathons/feed.json";

const MAX_EVENTS = 6;

const NCR_CITIES = [
    "delhi",
    "new delhi",
    "delhi ncr",
    "gurugram",
    "gurgaon",
    "noida",
    "greater noida",
    "faridabad",
    "ghaziabad"
];

let refreshTimer = null;

// Check whether event is in Delhi NCR
function isDelhiNCR(event) {
    const city = (event.city || "").toLowerCase().trim();
    const venue = (event.venue || "").toLowerCase().trim();

    return NCR_CITIES.some(location =>
        city.includes(location) || venue.includes(location)
    );
}

// Check whether event is upcoming
function isUpcoming(event) {
    if (!event.start_date) return false;

    const date = new Date(
        `${event.start_date}T${event.start_time_ist || "23:59"}:00+05:30`
    );

    return !Number.isNaN(date.getTime()) && date.getTime() >= Date.now();
}

// Format event date
function formatEventDate(event) {
    if (!event.start_date) return "Date not available";

    const date = new Date(`${event.start_date}T12:00:00`);

    return date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });
}

// Safely create event card
function createDiscoveryCard(event, category) {
    const card = document.createElement("article");
    card.className = "event-card discovery-event-card";

    const content = document.createElement("div");
    content.className = "event-content";

    const categoryLabel = document.createElement("span");
    categoryLabel.className = "event-category";
    categoryLabel.textContent = category;

    const title = document.createElement("h3");
    title.textContent = event.title || "Untitled Event";

    const location = document.createElement("p");
    location.textContent =
        `📍 ${event.venue || event.city || "Location not specified"}`;

    const date = document.createElement("p");
    date.textContent = `📅 ${formatEventDate(event)}`;

    const mode = document.createElement("p");
    mode.textContent =
        event.mode === "online" ? "🌐 Online" : "📍 In person";

    const organiser = document.createElement("p");
    organiser.textContent =
        `Organiser: ${event.organiser || "Not specified"}`;

    const link = document.createElement("a");
    link.className = "primary-button full-button";
    link.textContent = "View Event";

    const targetUrl = event.register_url ||
        event.apply_url ||
        event.url;

    try {
        const parsedUrl = new URL(targetUrl);

        if (parsedUrl.protocol === "https:") {
            link.href = parsedUrl.href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
        } else {
            return null;
        }
    } catch {
        return null;
    }

    content.appendChild(categoryLabel);
    content.appendChild(title);
    content.appendChild(location);
    content.appendChild(date);
    content.appendChild(mode);
    content.appendChild(organiser);
    content.appendChild(link);

    card.appendChild(content);

    return card;
}

// Display events
function displayEvents(containerId, events, category) {
    const container = document.getElementById(containerId);

    if (!container) return;

    container.replaceChildren();

    if (!events.length) {
        const message = document.createElement("p");
        message.className = "loading";
        message.textContent =
            "No upcoming events available right now.";

        container.appendChild(message);
        return;
    }

    events.forEach(event => {
        const card = createDiscoveryCard(event, category);

        if (card) container.appendChild(card);
    });
}

// Fetch JSON feed
async function fetchFeed(url) {
    const response = await fetch(url, {
        cache: "no-store"
    });

    if (!response.ok) {
        throw new Error(`Feed request failed: ${response.status}`);
    }

    return await response.json();
}

// Remove duplicate events
function removeDuplicates(events) {
    const seen = new Set();

    return events.filter(event => {
        const key = (event.url || event.title || "")
            .toLowerCase()
            .trim();

        if (!key || seen.has(key)) return false;

        seen.add(key);
        return true;
    });
}

// Load technical events
async function loadTechnicalEvents() {
    const feed = await fetchFeed(TECH_FEED);

    const events = removeDuplicates(feed.items || [])
        .filter(isUpcoming)
        .filter(isDelhiNCR)
        .slice(0, MAX_EVENTS);

    displayEvents(
        "technicalEventsGrid",
        events,
        "Technical Event"
    );

    const attribution = document.getElementById(
        "technicalAttribution"
    );

    if (attribution) {
        attribution.innerHTML = feed.attribution?.html || "";
    }
}

// Load hackathons
async function loadHackathons() {
    const feed = await fetchFeed(HACKATHON_FEED);

    const events = removeDuplicates(feed.items || [])
        .filter(isUpcoming)
        .filter(isDelhiNCR)
        .slice(0, MAX_EVENTS);

    displayEvents(
        "hackathonEventsGrid",
        events,
        "Hackathon"
    );

    const attribution = document.getElementById(
        "hackathonAttribution"
    );

    if (attribution) {
        attribution.innerHTML = feed.attribution?.html || "";
    }
}

// Refresh all automatic feeds
async function refreshDiscoveryEvents() {
    const lastUpdated = document.getElementById(
        "discoveryLastUpdated"
    );

    const results = await Promise.allSettled([
        loadTechnicalEvents(),
        loadHackathons()
    ]);

    results.forEach((result, index) => {
        if (result.status === "rejected") {
            console.error(
                index === 0
                    ? "Technical feed error:"
                    : "Hackathon feed error:",
                result.reason
            );
        }
    });

    if (lastUpdated) {
        lastUpdated.textContent =
            "Last checked: " +
            new Date().toLocaleString("en-IN");
    }
}

// Start automatic discovery
function startDiscoveryEvents() {
    refreshDiscoveryEvents();

    // Refresh every hour
    if (refreshTimer) {
        clearInterval(refreshTimer);
    }

    refreshTimer = setInterval(
        refreshDiscoveryEvents,
        60 * 60 * 1000
    );
}

startDiscoveryEvents();
