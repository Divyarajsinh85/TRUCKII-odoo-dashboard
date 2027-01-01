{
    "name": "Divu",
    "version": "20.0.2.0.0",
    "author": "Dj",
    "license": "LGPL-3",
    "depends": ["base", "web"],
    "data": [
        "security/divu_security.xml",
        "security/ir.access.csv",
        "views/divu_record_views.xml",
    ],
    "assets": {
        "web.assets_backend": [
            "divu/static/src/dashboard/dashboard.js",
            "divu/static/src/dashboard/dashboard.scss",
            "divu/static/src/dashboard/dashboard.xml",
        ],
    },
    "application": True,
}