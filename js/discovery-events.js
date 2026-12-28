
const TECH_FEED =
    "https://techsnap.in/events/feed.json?city=delhi";

const HACKATHON_FEED =
    "https://techsnap.in/hackathons/feed.json";

const MAX_EVENTS = 6;
const REFRESH_INTERVAL = 3 * 60 * 60 * 1000;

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
let refreshInProgress = false;
let lastRefreshAttempt = 0;

let technicalFeedEvents = [];
let hackathonFeedEvents = [];

const FALLBACK_DESIGNS = {
    technical: {
        icon: "💻",
        label: "TECH & INNOVATION"
    },
    hackathon: {
        icon: "🚀",
        label: "BUILD & COMPETE"
    }
};

// Check whether event is in Delhi NCR
function isDelhiNCR(event) {
    const city = (event.city || "").toLowerCase().trim();
    const venue = (event.venue || "").toLowerCase().trim();

    return NCR_CITIES.some(location =>
        city.includes(location) || venue.includes(location)
    );
}

// Parse event date and time
function getEventDate(event) {
    if (!event.start_date) return null;

    const time = event.start_time_ist || "23:59";

    const normalizedTime = /^\d{2}:\d{2}$/.test(time)
        ? `${time}:00`
        : time;

    const date = new Date(
        `${event.start_date}T${normalizedTime}+05:30`
    );

    return Number.isNaN(date.getTime()) ? null : date;
}

// Check whether event is upcoming
function isUpcoming(event) {
    const date = getEventDate(event);

    return date !== null && date.getTime() >= Date.now();
}

// Format event date
function formatEventDate(event) {
    const date = getEventDate(event);

    if (!date) return "Date not available";

    return date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata"
    });
}

// Validate event URL
function getValidEventUrl(event) {
    const targetUrl =
        event.register_url ||
        event.apply_url ||
        event.url;

    try {
        const parsedUrl = new URL(targetUrl);

        if (parsedUrl.protocol === "https:") {
            return parsedUrl.href;
        }
    } catch {
        // Invalid URL
    }

    return null;
}

// Get event image from available feed fields
function getEventImage(event) {
    const imageObject = event.image && typeof event.image === "object"
        ? event.image
        : null;

    const firstImage = Array.isArray(event.images)
        ? event.images[0]
        : null;

    const possibleImages = [
        event.image_url,
        event.image,
        imageObject?.url,
        event.poster_url,
        event.poster_image,
        event.banner_url,
        event.banner,
        event.thumbnail_url,
        event.cover_image,
        event.cover,
        event.event_image,
        event.imageUrl,
        event.poster,
        event.thumbnail,
        firstImage?.url,
        firstImage
    ];

    for (const image of possibleImages) {
        if (typeof image !== "string" || !image.trim()) {
            continue;
        }

        try {
            const parsedUrl = new URL(image);

            if (parsedUrl.protocol === "https:") {
                return parsedUrl.href;
            }
        } catch {
            // Try next image field
        }
    }

    return null;
}

// Create fallback image
function createImageFallback(event, category) {
    const fallback = FALLBACK_DESIGNS[category] ||
        FALLBACK_DESIGNS.technical;

    const title = String(event?.title || "Upcoming Event").trim();
    const titleKey = [...title].reduce(
        (total, character) => total + character.charCodeAt(0),
        0
    );

    const placeholder = document.createElement("div");
    placeholder.className = `event-placeholder event-placeholder-${category} event-art-${titleKey % 4}`;

    const glow = document.createElement("span");
    glow.className = "event-art-glow";
    glow.setAttribute("aria-hidden", "true");

    const icon = document.createElement("span");
    icon.className = "event-placeholder-icon";
    icon.textContent = fallback.icon;
    icon.setAttribute("aria-hidden", "true");

    const label = document.createElement("span");
    label.className = "event-placeholder-label";
    label.textContent = fallback.label;

    const eventTitle = document.createElement("strong");
    eventTitle.className = "event-placeholder-title";
    eventTitle.textContent = title.length > 48 ? `${title.slice(0, 45)}…` : title;

    placeholder.append(glow, icon, label, eventTitle);
    return placeholder;
}

// Create event image
function createEventImage(event, category) {
    const wrapper = document.createElement("div");
    wrapper.className = "event-image-wrap";

    const imageUrl = getEventImage(event);

    if (!imageUrl) {
        wrapper.appendChild(createImageFallback(event, category));
        return wrapper;
    }

    const image = document.createElement("img");

    image.className = "event-image";
    image.src = imageUrl;
    image.alt = event.title || "Event poster";
    image.loading = "lazy";
    image.decoding = "async";

    image.addEventListener("error", () => {
        wrapper.replaceChildren(
            createImageFallback(event, category)
        );
    }, { once: true });

    wrapper.appendChild(image);

    return wrapper;
}

// Safely create event card
function createDiscoveryCard(event, category) {
    const targetUrl = getValidEventUrl(event);

    if (!targetUrl) return null;

    const card = document.createElement("article");
    card.className = `event-card discovery-event-card discovery-${category}-card`;

    const imageWrapper = createEventImage(event, category);

    const content = document.createElement("div");
    content.className = "event-content";

    const categoryLabel = document.createElement("span");
    categoryLabel.className = "event-category";

    categoryLabel.textContent =
        category === "hackathon"
            ? "Hackathon"
            : "Technical Event";

    const title = document.createElement("h3");
    title.textContent = event.title || "Untitled Event";

    const location = document.createElement("p");
    location.textContent =
        `📍 ${event.venue || event.city || "Location not specified"}`;

    const date = document.createElement("p");
    date.textContent = `📅 ${formatEventDate(event)}`;

    const mode = document.createElement("p");
    mode.textContent =
        event.mode === "online"
            ? "🌐 Online"
            : "📍 In person";

    const organiser = document.createElement("p");
    organiser.textContent =
        `Organiser: ${event.organiser || "Not specified"}`;

    const link = document.createElement("a");
    link.className = "primary-button full-button";
    link.textContent = "View Event";
    link.href = targetUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";

    content.appendChild(categoryLabel);
    content.appendChild(title);
    content.appendChild(location);
    content.appendChild(date);
    content.appendChild(mode);
    content.appendChild(organiser);
    content.appendChild(link);

    card.appendChild(imageWrapper);
    card.appendChild(content);

    return card;
}

// Display events in the separate automatic discovery sections
function displayEvents(containerId, events, category) {
    const container = document.getElementById(containerId);

    if (!container) return 0;

    const fragment = document.createDocumentFragment();

    let displayedCount = 0;

    events.forEach(event => {
        const card = createDiscoveryCard(event, category);

        if (card) {
            fragment.appendChild(card);
            displayedCount++;
        }
    });

    container.replaceChildren();

    if (displayedCount === 0) {
        const message = document.createElement("p");

        message.className = "loading";
        message.textContent =
            "No upcoming events available right now.";

        container.appendChild(message);

        return 0;
    }

    container.appendChild(fragment);

    return displayedCount;
}

// Fetch JSON feed
async function fetchFeed(url) {
    const response = await fetch(url, {
        cache: "no-store"
    });

    if (!response.ok) {
        throw new Error(`Feed request failed: ${response.status}`);
    }

    const feed = await response.json();

    if (!feed || !Array.isArray(feed.items)) {
        throw new Error("Invalid feed format");
    }

    return feed;
}

// Remove duplicate events
function removeDuplicates(events) {
    const seen = new Set();

    return events.filter(event => {
        const key = (
            event.url ||
            `${event.title || ""}-${event.start_date || ""}`
        ).toLowerCase().trim();

        if (!key || seen.has(key)) return false;

        seen.add(key);

        return true;
    });
}

// Display attribution safely
function displayAttribution(elementId, attribution) {
    const container = document.getElementById(elementId);

    if (!container || !attribution) return;

    container.replaceChildren();

    if (attribution.text) {
        const text = document.createElement("span");
        text.textContent = attribution.text;
        container.appendChild(text);
    }

    if (attribution.url) {
        try {
            const url = new URL(attribution.url);

            if (url.protocol === "https:") {
                const link = document.createElement("a");

                link.href = url.href;
                link.textContent = " Source";
                link.target = "_blank";
                link.rel = "noopener noreferrer";

                container.appendChild(link);
            }
        } catch {
            console.warn("Invalid attribution URL");
        }
    }
}

// Generate stable IDs for external events
function createFeedEventId(source, event) {
    const value = [
        event.url || event.register_url || event.apply_url || "",
        event.title || "",
        event.start_date || ""
    ].join("|");

    let hash = 0;

    for (let i = 0; i < value.length; i++) {
        hash = ((hash << 5) - hash) + value.charCodeAt(i);
        hash |= 0;
    }

    return `${source}-${Math.abs(hash)}`;
}

// Convert feed events into the main EventSphere format
function convertFeedEvents(events, source, category) {
    return events.map(event => {
        const date = getEventDate(event);
        const externalUrl = getValidEventUrl(event);

        if (!externalUrl) return null;

        return {
            id: createFeedEventId(source, event),
            title: event.title || "Untitled Event",
            description: event.description || event.summary || "Explore this upcoming event.",
            category,
            venue: event.venue || event.city || "Location not specified",
            city: event.city || "",
            eventDate: date ? date.toISOString() : null,
            imageUrl: getEventImage(event),
            price: 0,
            currency: "INR",
            source,
            externalUrl
        };
    }).filter(Boolean);
}

// Publish events to the main Discover Events section
function publishDiscoveryEvents() {
    const events = [
        ...technicalFeedEvents,
        ...hackathonFeedEvents
    ];

    window.eventSphereDiscoveryEvents = events;

    window.dispatchEvent(
        new CustomEvent("eventSphereDiscoveryUpdated", {
            detail: { events }
        })
    );
}

// Load technical events
async function loadTechnicalEvents() {
    const feed = await fetchFeed(TECH_FEED);

    const events = removeDuplicates(feed.items)
        .filter(isUpcoming)
        .filter(isDelhiNCR)
        .slice(0, MAX_EVENTS);

    technicalFeedEvents = convertFeedEvents(
        events,
        "technical",
        "Technical Event"
    );

    publishDiscoveryEvents();

    const count = displayEvents(
        "technicalEventsGrid",
        events,
        "technical"
    );

    displayAttribution(
        "technicalAttribution",
        feed.attribution
    );

    return count;
}

// Load hackathons
async function loadHackathons() {
    const feed = await fetchFeed(HACKATHON_FEED);

    const events = removeDuplicates(feed.items)
        .filter(isUpcoming)
        .filter(isDelhiNCR)
        .slice(0, MAX_EVENTS);

    hackathonFeedEvents = convertFeedEvents(
        events,
        "hackathon",
        "Hackathon"
    );

    publishDiscoveryEvents();

    const count = displayEvents(
        "hackathonEventsGrid",
        events,
        "hackathon"
    );

    displayAttribution(
        "hackathonAttribution",
        feed.attribution
    );

    return count;
}

// Refresh all automatic feeds
async function refreshDiscoveryEvents() {
    if (refreshInProgress) {
        console.log("Discovery refresh already running.");
        return;
    }

    refreshInProgress = true;
    lastRefreshAttempt = Date.now();

    const lastUpdated = document.getElementById(
        "discoveryLastUpdated"
    );

    try {
        const results = await Promise.allSettled([
            loadTechnicalEvents(),
            loadHackathons()
        ]);

        let successfulFeeds = 0;

        results.forEach((result, index) => {
            if (result.status === "fulfilled") {
                successfulFeeds++;
            } else {
                console.error(
                    index === 0
                        ? "Technical feed error:"
                        : "Hackathon feed error:",
                    result.reason
                );
            }
        });

        if (lastUpdated && successfulFeeds > 0) {
            lastUpdated.textContent =
                "Last checked: " +
                new Date().toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata"
                });
        }

        if (successfulFeeds === 0) {
            console.warn(
                "All discovery feeds failed. Existing events preserved."
            );
        }

    } catch (error) {
        console.error("Discovery refresh error:", error);

    } finally {
        refreshInProgress = false;
    }
}

// Start automatic discovery
function startDiscoveryEvents() {
    refreshDiscoveryEvents();

    if (refreshTimer) {
        clearInterval(refreshTimer);
    }

    refreshTimer = setInterval(
        refreshDiscoveryEvents,
        REFRESH_INTERVAL
    );
}

// Refresh when user returns to website
document.addEventListener("visibilitychange", () => {
    if (
        document.visibilityState === "visible" &&
        Date.now() - lastRefreshAttempt >= REFRESH_INTERVAL
    ) {
        refreshDiscoveryEvents();
    }
});

// Start discovery system
startDiscoveryEvents();
