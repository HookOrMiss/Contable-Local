import json
import os
import tempfile
import unittest
from unittest.mock import patch

import jwt
from aiohttp.test_utils import AioHTTPTestCase
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

import database.db as db_module
from server import create_app
from services.enable_banking_service import EnableBankingService


def _generate_test_rsa_pem() -> str:
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pem = key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )
    return pem.decode("utf-8")


class TestEnableBankingService(unittest.TestCase):
    def setUp(self):
        self._tmp_dir = tempfile.TemporaryDirectory()
        self._orig_db_path = db_module.DB_PATH
        db_module.DB_PATH = os.path.join(self._tmp_dir.name, "test_eb.db")
        db_module.init_db()
        self.svc = EnableBankingService()

    def tearDown(self):
        db_module.DB_PATH = self._orig_db_path
        self._tmp_dir.cleanup()

    def test_config_jwt_and_extract_code(self):
        pem = _generate_test_rsa_pem()
        cfg = self.svc.save_config(
            app_id="855f161c-d4b0-4198-9ca0-fbab5b9fcdd3",
            private_key_pem=pem,
            redirect_url="https://localhost:5892/api/banksync/callback",
            auto_sync=True,
        )
        self.assertTrue(cfg["configured"])
        self.assertTrue(cfg["has_private_key"])
        self.assertNotIn("private_key_pem", cfg)

        token = self.svc.build_jwt()
        header = jwt.get_unverified_header(token)
        claims = jwt.decode(token, options={"verify_signature": False})
        self.assertEqual(header["alg"], "RS256")
        self.assertEqual(header["kid"], "855f161c-d4b0-4198-9ca0-fbab5b9fcdd3")
        self.assertEqual(claims["iss"], "enablebanking.com")
        self.assertEqual(claims["aud"], "api.enablebanking.com")

        self.assertEqual(
            self.svc.extract_auth_code("https://localhost:5892/api/banksync/callback?code=my_code_123&state=s1"),
            "my_code_123",
        )
        self.assertEqual(self.svc.extract_auth_code("direct_code_456"), "direct_code_456")

    def test_sync_connection_updates_balance_and_deduplicates(self):
        conn = db_module.get_connection()
        try:
            conn.execute(
                "INSERT INTO accounts (name, type, balance) VALUES (?, ?, ?)",
                ("Cuenta Nómina", "checking", 100.0),
            )
            local_acc_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
            conn.execute(
                """
                INSERT INTO bank_connections (bank_name, country, session_id, accounts_json, account_map_json)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    "BBVA",
                    "ES",
                    "sess-001",
                    json.dumps([{"uid": "eb-acc-1", "iban": "ES1234", "name": "BBVA"}]),
                    json.dumps({"eb-acc-1": local_acc_id}),
                ),
            )
            conn_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
            conn.commit()
        finally:
            conn.close()

        def fake_api(method, path, payload=None):
            if path.endswith("/balances"):
                return {"balances": [{"balance_type": "CLBD", "balance_amount": {"amount": "1850.45"}}]}
            if "/transactions" in path:
                return {
                    "transactions": [
                        {
                            "entry_reference": "tx-ref-999",
                            "booking_date": "2026-11-28",
                            "credit_debit_indicator": "DBIT",
                            "transaction_amount": {"amount": "34.20"},
                            "creditor": {"name": "Mercadona"},
                            "remittance_information": ["Compra supermercado"],
                        }
                    ]
                }
            return {}

        with patch.object(self.svc, "_api_request", side_effect=fake_api):
            res1 = self.svc.sync_connection(conn_id)
            res2 = self.svc.sync_connection(conn_id)

        self.assertEqual(res1["inserted"], 1)
        self.assertEqual(res1["updated_balances"], 1)
        self.assertEqual(res2["inserted"], 0)
        self.assertEqual(res2["skipped_duplicates"], 1)

        conn = db_module.get_connection()
        try:
            bal = conn.execute("SELECT balance FROM accounts WHERE id = ?", (local_acc_id,)).fetchone()[0]
            self.assertAlmostEqual(bal, 1850.45)
        finally:
            conn.close()

    def test_preview_and_commit_detects_manual_xls_duplicates(self):
        conn = db_module.get_connection()
        try:
            conn.execute(
                "INSERT INTO accounts (name, type, balance) VALUES (?, ?, ?)",
                ("Cuenta Nómina", "checking", 500.0),
            )
            local_acc_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
            # Movimiento previo importado manualmente (.xls) sin external_tx_id
            conn.execute(
                "INSERT INTO transactions (account_id, type, amount, category, description, date) VALUES (?, ?, ?, ?, ?, ?)",
                (local_acc_id, "expense", 34.20, "Supermercados", "Mercadona", "2026-11-28"),
            )
            conn.execute(
                """
                INSERT INTO bank_connections (bank_name, country, session_id, accounts_json, account_map_json)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    "ING",
                    "ES",
                    "sess-002",
                    json.dumps([{"uid": "eb-acc-2", "iban": "ES9999", "name": "ING"}]),
                    json.dumps({"eb-acc-2": local_acc_id}),
                ),
            )
            conn_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
            conn.commit()
        finally:
            conn.close()

        def fake_api(method, path, payload=None):
            if path.endswith("/balances"):
                return {"balances": [{"balance_type": "CLBD", "balance_amount": {"amount": "487.50"}}]}
            if "/transactions" in path:
                return {
                    "transactions": [
                        {
                            "entry_reference": "ext-dup-1",
                            "booking_date": "2026-11-28",
                            "credit_debit_indicator": "DBIT",
                            "transaction_amount": {"amount": "34.20"},
                            "creditor": {"name": "MERCADONA SA"},
                        },
                        {
                            "entry_reference": "ext-new-2",
                            "booking_date": "2026-11-29",
                            "credit_debit_indicator": "DBIT",
                            "transaction_amount": {"amount": "12.50"},
                            "creditor": {"name": "Cafeteria Central"},
                        },
                    ]
                }
            return {}

        with patch.object(self.svc, "_api_request", side_effect=fake_api):
            prev = self.svc.preview_sync(conn_id)

        self.assertTrue(prev["has_changes"])
        self.assertEqual(prev["possible_duplicates"], 1)
        self.assertEqual(len(prev["items"]), 2)
        dup_item = next(x for x in prev["items"] if x["external_tx_id"] == "ext-dup-1")
        new_item = next(x for x in prev["items"] if x["external_tx_id"] == "ext-new-2")
        self.assertTrue(dup_item["is_possible_duplicate"])
        self.assertFalse(dup_item["selected"])
        self.assertFalse(new_item["is_possible_duplicate"])
        self.assertTrue(new_item["selected"])

        commit_res = self.svc.commit_sync(prev["items"], prev["account_updates"])
        self.assertEqual(commit_res["inserted"], 1)
        self.assertEqual(commit_res["updated_balances"], 1)


class TestBankSyncApiRoutes(AioHTTPTestCase):
    def setUp(self):
        self._tmp_dir = tempfile.TemporaryDirectory()
        self._orig_db_path = db_module.DB_PATH
        db_module.DB_PATH = os.path.join(self._tmp_dir.name, "test_eb_api.db")
        db_module.init_db()
        super().setUp()

    def tearDown(self):
        super().tearDown()
        db_module.DB_PATH = self._orig_db_path
        self._tmp_dir.cleanup()

    async def get_application(self):
        return create_app()

    async def test_get_config_and_connections(self):
        resp = await self.client.get("/api/banksync/config")
        self.assertEqual(resp.status, 200)
        data = await resp.json()
        self.assertFalse(data["configured"])

        resp2 = await self.client.get("/api/banksync/connections")
        self.assertEqual(resp2.status, 200)
        data2 = await resp2.json()
        self.assertEqual(data2["connections"], [])
