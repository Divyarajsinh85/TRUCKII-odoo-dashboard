/** @odoo-module **/
import { Component, onWillStart, proxy } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";

export class DivuDashboard extends Component {
    static template = "divu.Dashboard";

    setup() {
        this.orm = useService("orm");
        this.action = useService("action");
        const hour = new Date().getHours();
        this.night = hour < 6 || hour >= 19;
        this.state = proxy({ records: [], cards: [], legend: [], donut: "" });
        onWillStart(() => this.load());
    }

    async load() {
        const records = await this.orm.searchRead("divu.record", [], ["name", "date", "state"]);
        const legend = [
            ["draft", "Draft", "#8a8fa3"],
            ["progress", "In Progress", "#ffb100"],
            ["done", "Done", "#22a06b"],
        ].map(([key, label, color]) => ({
            label,
            color,
            count: records.filter((r) => r.state === key).length,
        }));
        let at = 0;
        const stops = legend.map(
            (s) => `${s.color} ${at}% ${(at += (s.count / (records.length || 1)) * 100)}%`
        );
        this.state.records = records.slice(0, 6);
        this.state.legend = legend;
        this.state.donut = records.length ? `conic-gradient(${stops.join(",")})` : "";
        this.state.cards = [{ label: "Total", count: records.length }, ...legend].map((c) => ({
            label: c.label,
            value: c.count,
        }));
    }

    openRecords() {
        this.action.doAction("divu.divu_record_action");
    }
}

registry.category("actions").add("divu.dashboard", DivuDashboard);