import os
import tempfile
import unittest
from unittest.mock import patch

from aiohttp.test_utils import AioHTTPTestCase

import database.db as db_module
from server import create_app


class TestDatabaseAndApiSmoke(AioHTTPTestCase):
    def setUp(self):
        self._tmp_dir = tempfile.TemporaryDirectory()
        self._orig_db_path = db_module.DB_PATH
        db_module.DB_PATH = os.path.join(self._tmp_dir.name, "test_contable.db")
        db_module.init_db()
        super().setUp()

    def tearDown(self):
        super().tearDown()
        db_module.DB_PATH = self._orig_db_path
        self._tmp_dir.cleanup()

    async def get_application(self):
        return create_app()

    def test_init_db_creates_core_tables(self):
        conn = db_module.get_connection()
        try:
            rows = conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            ).fetchall()
            tables = {r["name"] for r in rows}
        finally:
            conn.close()

        for expected in ("accounts", "transactions", "investments", "goals", "chat_sessions", "chat_messages"):
            self.assertIn(expected, tables)

    async def test_static_headers_and_core_endpoints(self):
        # 1. Estáticos con Cache-Control no-cache + vendor offline
        for path in ("/", "/js/app.js", "/css/styles.css"):
            resp = await self.client.request("GET", path)
            self.assertEqual(resp.status, 200, f"Fallo en {path}")
            self.assertIn("no-cache", resp.headers.get("Cache-Control", ""))

        for vendor_path in (
            "/vendor/tailwindcss.js",
            "/vendor/chart.umd.min.js",
            "/vendor/marked.min.js",
            "/vendor/katex/katex.min.js",
            "/vendor/katex/katex.min.css",
        ):
            resp = await self.client.request("GET", vendor_path)
            self.assertEqual(resp.status, 200, f"Fallo en {vendor_path}")

        # 2. Endpoints API básicos con DB temporal aislada
        for api_path in ("/api/accounts", "/api/summary", "/api/goals", "/api/news/weekly"):
            resp = await self.client.request("GET", api_path)
            self.assertEqual(resp.status, 200, f"Fallo en {api_path}")
            data = await resp.json()
            self.assertIsNotNone(data)


if __name__ == "__main__":
    unittest.main()
