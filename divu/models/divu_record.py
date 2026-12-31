from odoo import fields, models


class DivuRecord(models.Model):
    _name = "divu.record"
    _description = "Divu Record"
    _order = "date desc, id desc"

    name = fields.Char(string="Title", required=True)
    user_id = fields.Many2one(
        "res.users", string="Responsible", default=lambda self: self.env.user
    )
    date = fields.Date(default=fields.Date.context_today)
    description = fields.Text()
    state = fields.Selection(
        [("draft", "Draft"), ("progress", "In Progress"), ("done", "Done")],
        default="draft",
        required=True,
    )

    def action_start(self):
        self.write({"state": "progress"})

    def action_done(self):
        self.write({"state": "done"})

    def action_reset(self):
        self.write({"state": "draft"})