/** @odoo-module **/
import { Component, onMounted, onWillStart, onWillUnmount, proxy } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";

// Sunrise and sunset are calculated for this place (Bhavnagar). Change it for another city.
const PLACE = { lat: 21.76, lon: 72.15 };
// For testing: set an IST hour such as 12 or 22. Keep null for real time.
const TEST_HOUR = null;
// For testing: "winter", "summer" or "monsoon". Keep null for the real date.
const TEST_SEASON = null;

// Gujarat calendar: Nov-Feb winter, 15 Jun-30 Sep monsoon, the rest summer
function seasonOf(ist) {
    const m = ist.getUTCMonth() + 1;
    if (m >= 11 || m <= 2) {
        return "winter";
    }
    if ((m === 6 && ist.getUTCDate() >= 15) || (m >= 7 && m <= 9)) {
        return "monsoon";
    }
    return "summer";
}

const SEASONS = [
    { key: "winter", name: "Winter", icon: "❄", text: "Snowfall and frosted glass" },
    { key: "summer", name: "Summer", icon: "☀", text: "Warm sun and golden glass" },
    { key: "monsoon", name: "Monsoon", icon: "☂", text: "Rain and water drops" },
];

const particles = (count, style) => Array.from({ length: count }, (_, i) => style(i));
const WEATHER = {
    winter: particles(70, (i) => `left: ${(i * 37) % 100}%; width: ${3 + (i % 4)}px; height: ${3 + (i % 4)}px; animation-duration: ${5 + (i % 6)}s; animation-delay: -${(i * 0.43) % 11}s`),
    monsoon: particles(90, (i) => `left: ${(i * 29) % 110}%; animation-duration: ${0.6 + (i % 5) * 0.1}s; animation-delay: -${(i * 0.17) % 2}s`),
    summer: particles(24, (i) => `left: ${(i * 43) % 100}%; animation-duration: ${6 + (i % 5)}s; animation-delay: -${(i * 0.7) % 10}s`),
};

const STATES = {
    draft: { label: "Draft", color: "#9b5fc0" },
    progress: { label: "In Progress", color: "#f0a500" },
    done: { label: "Done", color: "#0ea5c6" },
};

// top, size, seconds to cross, head start
const CLOUDS = [[4, 1.2, 55, 5], [30, 0.8, 80, 30], [10, 0.9, 65, 22], [44, 1, 90, 60], [0, 0.7, 70, 45], [26, 1.3, 100, 85], [14, 1.1, 75, 62], [50, 0.7, 60, 15], [2, 1, 85, 75], [36, 0.9, 72, 50]]
    .map(([top, s, t, d]) => `top: ${top}px; --s: ${s}; animation-duration: ${t}s; animation-delay: -${d}s`);

const STARS = Array.from({ length: 35 }, (_, i) => `top: ${(i * 47) % 190}px; left: ${(i * 61) % 100}%; animation-delay: -${(i % 8) * 0.3}s`);

// One house style per delivery
const HOUSES = [
    { wall: "#f3d9a4", top: "#c0503e", trim: "#8d5a44", body: "M15 55H105V110H15Z", roof: "M6 57L60 15L114 57Z", extra: "M84 22H96V50H84Z", wins: [[27, 68, 24, 22]], door: [68, 72] },
    { wall: "#e8edf2", top: "#334155", trim: "#94a3b8", body: "M10 40H110V110H10Z", roof: "M4 30H116V42H4Z", extra: "M24 16H52V30H24Z", wins: [[20, 50, 36, 18], [66, 50, 34, 18], [20, 80, 36, 20]], door: [72, 78] },
    { wall: "#7fb6d9", top: "#1d4e89", trim: "#1d4e89", body: "M28 30H92V110H28Z", roof: "M20 32L60 2L100 32Z", extra: "M28 58H92V63H28Z", wins: [[36, 38, 16, 15], [68, 38, 16, 15], [33, 70, 13, 15], [74, 70, 13, 15]], door: [50, 80] },
    { wall: "#c9e4b4", top: "#4d7c3a", trim: "#4d7c3a", body: "M10 110V78Q10 28 60 28Q110 28 110 78V110Z", roof: "M50 18H70V30H50Z", extra: "M10 100H110V110H10Z", wins: [[24, 68, 18, 18], [78, 68, 18, 18]], door: [50, 74] },
    { wall: "#f6b6a8", top: "#e5484d", trim: "#7a2e2e", body: "M12 45H108V110H12Z", roof: "M8 45H112V58Q99 72 86 58Q73 72 60 58Q47 72 34 58Q21 72 8 58Z", extra: "M28 28H92V45H28Z", wins: [[20, 74, 38, 24]], door: [72, 74] },
];
// body, wing, beak, top %, width, seconds, head start, flies right to left
const BIRDS = [["#ffffff", "#cbd5e1", "#f59e0b", 16, 46, 16, 3, false], ["#2f9e44", "#1b7a33", "#e5484d", 34, 36, 12, 7, false], ["#1f2937", "#475569", "#f59e0b", 8, 40, 21, 11, true], ["#3b82f6", "#1d4ed8", "#fbbf24", 26, 28, 10, 4, true], ["#ef4444", "#b91c1c", "#fbbf24", 44, 30, 14, 9, false]]
    .map(([color, wing, beak, top, width, time, delay, back]) => ({ color, wing, beak, back, style: `top: ${top}%; width: ${width}px; animation-duration: ${time}s; animation-delay: -${delay}s` }));

const hhmm = (h) => {
    const m = Math.round(h * 60);
    const hour = Math.floor(m / 60);
    return `${hour % 12 || 12}:${String(m % 60).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
};

// Approximate sunrise and sunset in IST hours for a day of the year
function sunTimes(day) {
    const rad = Math.PI / 180;
    const lat = PLACE.lat * rad;
    const decl = -23.44 * rad * Math.cos((2 * Math.PI * (day + 10)) / 365);
    const cosH = (Math.sin(-0.833 * rad) - Math.sin(lat) * Math.sin(decl)) / (Math.cos(lat) * Math.cos(decl));
    const half = Math.acos(cosH) / rad / 15;
    const b = (2 * Math.PI * (day - 81)) / 365;
    const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
    const noon = 12 + (82.5 - PLACE.lon) / 15 - eot / 60;
    return [noon - half, noon + half];
}

// Donut segments with gaps and labelled leader lines
function donutSegments(legend, total) {
    let angle = -90;
    const point = (r, a) => {
        const t = (a * Math.PI) / 180;
        return [150 + r * Math.cos(t), 110 + r * Math.sin(t)];
    };
    return legend.filter((s) => s.count).map((s) => {
        const sweep = (s.count / total) * 360;
        const gap = Math.min(6, sweep / 3);
        const mid = angle + sweep / 2;
        const from = point(64, angle + gap / 2);
        const to = point(64, angle + sweep - gap / 2);
        const start = point(79, mid);
        const elbow = point(94, mid);
        const right = Math.cos((mid * Math.PI) / 180) >= 0;
        const x = right ? 292 : 8;
        angle += sweep;
        return {
            ...s,
            arc: `M ${from} A 64 64 0 ${sweep - gap > 180 ? 1 : 0} 1 ${to}`,
            leader: `M ${start} L ${elbow} H ${x}`,
            x,
            y: elbow[1] - 5,
            anchor: right ? "end" : "start",
            percent: `${Math.round((s.count / total) * 100)}%`,
        };
    });
}

export class DivuDashboard extends Component {
    static template = "divu.Dashboard";

    setup() {
        this.orm = useService("orm");
        this.action = useService("action");
        this.state = proxy({ records: [], cards: [], legend: [], segments: [], months: [], time: "", sample: false, house: 0, season: "", manual: false, mode: "", held: false, popup: null });
        this.seasons = SEASONS;
        this.manualSeason = "";
        this.manualMode = "";
        this.birds = BIRDS;
        this.clouds = CLOUDS;
        this.stars = STARS;
        this.tick();
        onWillStart(() => this.load());
        onMounted(() => (this.timer = setInterval(() => this.tick(), 1000)));
        onWillUnmount(() => {
            clearInterval(this.timer);
            clearTimeout(this.holdTimer);
            clearTimeout(this.popTimer);
        });
    }

    get house() {
        return HOUSES[this.state.house];
    }

    get weather() {
        return WEATHER[this.state.season];
    }

    // Season switcher: tap a name, swipe sideways, or press and hold
    onDown(ev) {
        this.startX = ev.clientX;
        this.swiped = false;
        this.holdTimer = setTimeout(() => (this.state.held = true), 300);
    }

    onUp(ev) {
        clearTimeout(this.holdTimer);
        this.state.held = false;
        if (this.startX === null || this.startX === undefined) {
            return;
        }
        const dx = ev.clientX - this.startX;
        this.startX = null;
        if (Math.abs(dx) > 30) {
            this.swiped = true;
            const i = SEASONS.findIndex((s) => s.key === this.state.season);
            this.pick(SEASONS[(i + (dx < 0 ? 1 : -1) + SEASONS.length) % SEASONS.length].key);
        }
    }

    onPick(ev, key) {
        // ev.detail is 0 for keyboard clicks
        if (!ev.detail || !this.swiped) {
            this.pick(key);
        }
    }

    // An empty key goes back to the real date
    pick(key) {
        this.manualSeason = key;
        this.state.manual = Boolean(key);
        this.tick();
        this.state.popup = SEASONS.find((s) => s.key === this.state.season);
        clearTimeout(this.popTimer);
        this.popTimer = setTimeout(() => (this.state.popup = null), 1600);
    }

    // Day and Night toggle: tap, or swipe sideways to flip
    modeDown(ev) {
        this.modeX = ev.clientX;
        this.modeSwiped = false;
    }

    modeUp(ev) {
        if (Math.abs(ev.clientX - this.modeX) > 30) {
            this.modeSwiped = true;
            this.pickMode(this.state.night ? "day" : "night");
        }
    }

    onMode(ev, mode) {
        if (!ev.detail || !this.modeSwiped) {
            this.pickMode(mode);
        }
    }

    // An empty mode follows real sunrise and sunset
    pickMode(mode) {
        this.manualMode = mode;
        this.state.mode = mode;
        this.tick();
        const night = this.state.night;
        this.state.popup = { key: night ? "night" : "day", icon: night ? "☾" : "☀", name: night ? "Night" : "Day", text: mode ? "Chosen by you" : "Following sunrise and sunset" };
        clearTimeout(this.popTimer);
        this.popTimer = setTimeout(() => (this.state.popup = null), 1600);
    }

    nextHouse() {
        this.state.house = (this.state.house + 1) % HOUSES.length;
    }

    tick() {
        // IST is UTC+5:30, so read the shifted date with UTC getters
        const ist = new Date(Date.now() + 5.5 * 3600000);
        const day = Math.floor((ist - Date.UTC(ist.getUTCFullYear(), 0, 0)) / 86400000);
        const hour = TEST_HOUR ?? ist.getUTCHours() + ist.getUTCMinutes() / 60 + ist.getUTCSeconds() / 3600;
        const [rise, set] = sunTimes(day);
        const realNight = hour < rise || hour >= set;
        const night = this.manualMode ? this.manualMode === "night" : realNight;
        // 0 = left horizon, 1 = right horizon
        // A forced mode has no real position, so park the sun or moon in the sky
        const p = night !== realNight ? 0.25 : night ? ((hour - set + 24) % 24) / (24 - set + rise) : (hour - rise) / (set - rise);
        Object.assign(this.state, {
            season: this.manualSeason || (TEST_SEASON ?? seasonOf(ist)),
            night,
            orb: `left: ${p * 100}%; top: ${(1 - 4 * p * (1 - p)) * 100}%`,
            time: `${String(ist.getUTCHours() % 12 || 12).padStart(2, "0")}${ist.toISOString().slice(13, 19)}`,
            ampm: ist.getUTCHours() < 12 ? "AM" : "PM",
            hands: [
                { length: 13, width: 3.5, angle: (ist.getUTCHours() % 12) * 30 + ist.getUTCMinutes() / 2 },
                { length: 19, width: 2, angle: ist.getUTCMinutes() * 6 },
                { length: 22, width: 1, angle: ist.getUTCSeconds() * 6 },
            ],
            date: ist.toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "long", day: "numeric", month: "short", year: "numeric" }),
            leftLabel: night ? `Moonrise ${hhmm(set)}` : `Sunrise ${hhmm(rise)}`,
            rightLabel: night ? `Moonset ${hhmm(rise)}` : `Sunset ${hhmm(set)}`,
        });
    }

    async load() {
        const money = await this.orm.call("divu.record", "fields_get", [["revenue", "cost"]]);
        const hasMoney = Boolean(money.revenue && money.cost);
        const fields = ["name", "date", "state", ...(hasMoney ? ["revenue", "cost"] : [])];
        const records = await this.orm.searchRead("divu.record", [], fields, { order: "date desc, id desc" });
        const legend = Object.entries(STATES).map(([key, s]) => ({
            ...s,
            key,
            count: records.filter((r) => r.state === key).length,
        }));
        this.state.records = records.slice(0, 6).map((r) => ({
            ...r,
            status: STATES[r.state] || { label: r.state, color: "#8a8fa3" },
        }));
        this.state.legend = legend;
        this.state.segments = donutSegments(legend, records.length);

        // Change in the last 30 days compared with the 30 days before
        const trend = (list) => {
            const count = (from, to) => list.filter((r) => {
                const age = (Date.now() - Date.parse(r.date)) / 86400000;
                return age >= from && age < to;
            }).length;
            const now = count(-1, 30);
            const before = count(30, 60);
            if (!before) {
                return { trend: "no earlier data", dir: "flat" };
            }
            const pct = ((now - before) / before) * 100;
            return { trend: `${pct < 0 ? "↘" : "↗"} ${Math.abs(pct).toFixed(1)}%`, dir: pct < 0 ? "down" : "up" };
        };
        this.state.cards = [
            { label: "Total", count: records.length, ...trend(records) },
            ...legend.map((s) => ({ label: s.label, count: s.count, ...trend(records.filter((r) => r.state === s.key)) })),
        ];
        this.loadMonths(records, hasMoney);
    }

    // Revenue and cost for the last 12 months
    loadMonths(records, hasMoney) {
        const sample = [[45, 29], [43, 29], [43, 34], [46, 30], [45, 30], [46, 34], [49, 33], [51, 36], [49, 38], [49, 36], [50, 35], [55, 38]];
        const today = new Date();
        const months = sample.map(([revenue, cost], i) => {
            const date = new Date(Date.UTC(today.getFullYear(), today.getMonth() - 11 + i, 1));
            const rows = records.filter((r) => (r.date || "").startsWith(date.toISOString().slice(0, 7)));
            const sum = (field) => rows.reduce((total, r) => total + r[field], 0);
            return {
                label: date.toLocaleString("en-IN", { month: "short", timeZone: "UTC" }),
                revenue: hasMoney ? sum("revenue") : revenue * 100000,
                cost: hasMoney ? sum("cost") : cost * 100000,
            };
        });
        const max = Math.max(1, ...months.flatMap((m) => [m.revenue, m.cost]));
        const money = (v) => "₹" + v.toLocaleString("en-IN");
        this.state.sample = !hasMoney;
        this.state.months = months.map((m) => ({
            label: m.label,
            rev: (m.revenue / max) * 100,
            cost: (m.cost / max) * 100,
            tip: `${m.label}: revenue ${money(m.revenue)}, cost ${money(m.cost)}`,
        }));
    }

    openRecords() {
        this.action.doAction("divu.divu_record_action");
    }
}

registry.category("actions").add("divu.dashboard", DivuDashboard);