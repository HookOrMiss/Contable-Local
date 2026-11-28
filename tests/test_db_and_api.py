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

    async def test_vault_password_auth_flow(self):
        # PIN por defecto: 1409
        bad = await self.client.request("POST", "/api/auth/verify", json={"password": "0000"})
        self.assertEqual(bad.status, 401)

        ok = await self.client.request("POST", "/api/auth/verify", json={"password": "1409"})
        self.assertEqual(ok.status, 200)
        self.assertTrue((await ok.json())["success"])

        # Cambiar contraseña a 2580
        chg = await self.client.request("POST", "/api/auth/change-password", json={
            "current_password": "1409",
            "new_password": "2580"
        })
        self.assertEqual(chg.status, 200)

        # Verificar que 1409 ya no entra y 2580 sí
        old_retry = await self.client.request("POST", "/api/auth/verify", json={"password": "1409"})
        self.assertEqual(old_retry.status, 401)
        new_ok = await self.client.request("POST", "/api/auth/verify", json={"password": "2580"})
        self.assertEqual(new_ok.status, 200)


if __name__ == "__main__":
    unittest.main()
