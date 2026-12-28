
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY =
    process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Missing Supabase environment variables.");
}

const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            persistSession: false,
            autoRefreshToken: false
        }
    }
);

const FEEDS = [
    {
        source: "technical",
        category: "Technical",
        url: "https://techsnap.in/events/feed.json?city=delhi"
    },
    {
        source: "hackathon",
        category: "Hackathon",
        url: "https://techsnap.in/hackathons/feed.json"
    }
];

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

function getFirstValue(object, keys) {
    for (const key of keys) {
        const value = object?.[key];

        if (value !== undefined && value !== null && value !== "") {
            return value;
        }
    }

    return null;
}

function getDate(value) {
    if (!value) return null;

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? null
        : date.toISOString();
}

function getCity(item) {
    const value = getFirstValue(item, [
        "city",
        "location",
        "venue",
        "address"
    ]);

    if (!value) return null;

    const text = String(value).toLowerCase();

    return NCR_CITIES.find(city => text.includes(city)) || null;
}

function getCityLabel(city) {
    const labels = {
        "delhi": "Delhi",
        "new delhi": "New Delhi",
        "delhi ncr": "Delhi NCR",
        "gurugram": "Gurugram",
        "gurgaon": "Gurugram",
        "noida": "Noida",
        "greater noida": "Greater Noida",
        "faridabad": "Faridabad",
        "ghaziabad": "Ghaziabad"
    };

    return labels[city] || "Delhi NCR";
}

function getEventUrl(item) {
    const value = getFirstValue(item, [
        "url",
        "link",
        "event_url",
        "registration_url"
    ]);

    if (!value) return null;

    try {
        const url = new URL(value);

        return url.protocol === "https:"
            ? url.toString()
            : null;
    } catch {
        return null;
    }
}

function getImageUrl(item) {
    const value = getFirstValue(item, [
        "image_url",
        "image",
        "poster",
        "banner",
        "thumbnail"
    ]);

    if (!value) return null;

    try {
        const url = new URL(value);

        return url.protocol === "https:"
            ? url.toString()
            : null;
    } catch {
        return null;
    }
}

function getSourceId(url) {
    return createHash("sha256")
        .update(url)
        .digest("hex");
}

function normalizeEvent(item, feed) {
    const title = getFirstValue(item, [
        "title",
        "name",
        "event_name"
    ]);

    const eventUrl = getEventUrl(item);

    const startAt = getDate(getFirstValue(item, [
        "start_at",
        "start_date",
        "start",
        "date",
        "event_date"
    ]));

    const endAt = getDate(getFirstValue(item, [
        "end_at",
        "end_date",
        "end"
    ]));

    const city = getCity(item);

    if (!title || !eventUrl || !startAt || !city) {
        return null;
    }

    if (new Date(startAt).getTime() <= Date.now()) {
        return null;
    }

    const venue = getFirstValue(item, [
        "venue",
        "location",
        "address"
    ]);

    const description = getFirstValue(item, [
        "description",
        "summary",
        "details"
    ]);

    return {
        title: String(title).trim(),
        description: description
            ? String(description).trim()
            : "",
        category: feed.category,
        venue: venue
            ? String(venue).trim()
            : "Venue to be announced",
        city: getCityLabel(city),
        start_at: startAt,
        end_at: endAt,
        image_url: getImageUrl(item),
        ticket_price: null,
        currency: "INR",
        capacity: null,
        source_event_id: getSourceId(eventUrl),
        external_url: eventUrl
    };
}

async function fetchFeed(feed) {
    console.log(`Fetching ${feed.source} events...`);

    const response = await fetch(feed.url, {
        headers: {
            "Accept": "application/json",
            "User-Agent": "EventSphere-Feed-Sync/1.0"
        },
        signal: AbortSignal.timeout(30000)
    });

    if (!response.ok) {
        throw new Error(
            `${feed.source} feed returned HTTP ${response.status}`
        );
    }

    const data = await response.json();

    const items = Array.isArray(data)
        ? data
        : data.items || data.events || data.data?.items || [];

    if (!Array.isArray(items)) {
        throw new Error(`${feed.source} feed format is invalid.`);
    }

    const events = items
        .map(item => normalizeEvent(item, feed))
        .filter(Boolean)
        .sort(
            (a, b) =>
                new Date(a.start_at) - new Date(b.start_at)
        );

    const uniqueEvents = [
        ...new Map(
            events.map(event => [
                event.source_event_id,
                event
            ])
        ).values()
    ].slice(0, MAX_EVENTS);

    if (uniqueEvents.length === 0) {
        throw new Error(
            `No valid upcoming ${feed.source} events found. ` +
            "Existing Supabase events will be preserved."
        );
    }

    return uniqueEvents;
}

async function syncFeed(feed) {
    const events = await fetchFeed(feed);

    const { data, error } = await supabase.rpc(
        "sync_external_events",
        {
            p_source: feed.source,
            p_events: events
        }
    );

    if (error) {
        throw new Error(
            `Supabase sync failed for ${feed.source}: ${error.message}`
        );
    }

    console.log(
        `${feed.source}: ${data} event records synced successfully.`
    );
}

async function main() {
    console.log("Starting EventSphere event synchronization...");

    const results = await Promise.allSettled(
        FEEDS.map(feed => syncFeed(feed))
    );

    let failed = false;

    results.forEach((result, index) => {
        if (result.status === "rejected") {
            failed = true;

            console.error(
                `${FEEDS[index].source} sync failed:`,
                result.reason.message
            );
        }
    });

    if (failed) {
        throw new Error("One or more event feeds failed to sync.");
    }

    console.log("EventSphere synchronization completed.");
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
