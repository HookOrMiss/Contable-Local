import os
import tempfile
import unittest
from unittest.mock import patch

from aiohttp.test_utils import AioHTTPTestCase, unittest_run_loop

import database.db as db_module
from server import create_app
from services.bank_import_service import (
    BankImportService,
    apply_user_categorization_rules,
)


class TestCategorizationRules(unittest.TestCase):
    def setUp(self):
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tmp_dir.name, "test_rules.db")
        self.orig_db_path = db_module.DB_PATH
        db_module.DB_PATH = self.db_path
        db_module.init_db()

    def tearDown(self):
        db_module.DB_PATH = self.orig_db_path
        self.tmp_dir.cleanup()

    def test_crud_and_priority_ordering(self):
        r_low = db_module.create_categorization_rule({
            "pattern": "amazon",
            "match_type": "contains",
            "tx_type": "expense",
            "category": "Compras",
            "clean_description": "Amazon",
            "mark_recurrent": False,
            "priority": 10,
            "is_active": True,
        })
        r_high = db_module.create_categorization_rule({
            "pattern": "amazon prime",
            "match_type": "contains",
            "tx_type": "expense",
            "category": "Suscripciones",
            "clean_description": "Amazon Prime",
            "mark_recurrent": True,
            "priority": 50,
            "is_active": True,
        })

        self.assertIsNotNone(r_low["id"])
        self.assertIsNotNone(r_high["id"])

        rules = db_module.get_categorization_rules(active_only=True)
        self.assertEqual(len(rules), 2)
        self.assertEqual(rules[0]["id"], r_high["id"])
        self.assertEqual(rules[1]["id"], r_low["id"])

        # Toggle inactive
        updated = db_module.update_categorization_rule(r_high["id"], {"is_active": False})
        self.assertTrue(updated)
        active_rules = db_module.get_categorization_rules(active_only=True)
        self.assertEqual(len(active_rules), 1)
        self.assertEqual(active_rules[0]["id"], r_low["id"])

        # Delete
        deleted = db_module.delete_categorization_rule(r_low["id"])
        self.assertTrue(deleted)
        all_rules = db_module.get_categorization_rules(active_only=False)
        self.assertEqual(len(all_rules), 1)
        self.assertEqual(all_rules[0]["id"], r_high["id"])

    def test_apply_user_categorization_rules_match_types_and_tx_type(self):
        db_module.create_categorization_rule({
            "pattern": "netflix",
            "match_type": "contains",
            "tx_type": "expense",
            "category": "Suscripciones",
            "clean_description": "Netflix",
            "mark_recurrent": True,
            "priority": 10,
        })
        db_module.create_categorization_rule({
            "pattern": "nomina",
            "match_type": "starts_with",
            "tx_type": "income",
            "category": "Nómina",
            "clean_description": "Nómina Mensual",
            "mark_recurrent": True,
            "priority": 20,
        })
        db_module.create_categorization_rule({
            "pattern": "bizum exacto",
            "match_type": "exact",
            "tx_type": "both",
            "category": "Transferencias",
            "clean_description": "Bizum",
            "mark_recurrent": False,
            "priority": 30,
        })

        # contains + expense match
        m1 = apply_user_categorization_rules("PAGO TARJETA NETFLIX.COM 1234", "expense")
        self.assertIsNotNone(m1)
        self.assertEqual(m1["category"], "Suscripciones")
        self.assertEqual(m1["clean_description"], "Netflix")
        self.assertTrue(m1["mark_recurrent"])

        # tx_type mismatch (netflix rule is expense only)
        m1_wrong_type = apply_user_categorization_rules("DEVOLUCION NETFLIX.COM", "income")
        self.assertIsNone(m1_wrong_type)

        # starts_with + income match
        m2 = apply_user_categorization_rules("NOMINA ACME CORP ABRIL", "income")
        self.assertIsNotNone(m2)
        self.assertEqual(m2["category"], "Nómina")
        self.assertEqual(m2["clean_description"], "Nómina Mensual")

        # starts_with should not match if in middle
        m2_miss = apply_user_categorization_rules("PAGO NOMINA ACME", "income")
        self.assertIsNone(m2_miss)

        # exact match (case-insensitive)
        m3 = apply_user_categorization_rules("  BIZUM EXACTO ", "expense")
        self.assertIsNotNone(m3)
        self.assertEqual(m3["category"], "Transferencias")

        m3_miss = apply_user_categorization_rules("BIZUM EXACTO EXTRA", "expense")
        self.assertIsNone(m3_miss)

    def test_ai_enrich_transactions_skips_ollama_when_rule_matches(self):
        db_module.create_categorization_rule({
            "pattern": "netflix",
            "match_type": "contains",
            "tx_type": "expense",
            "category": "Suscripciones",
            "clean_description": "Netflix",
            "mark_recurrent": True,
            "priority": 10,
        })

        items = [
            {
                "description": "NETFLIX.COM 1234",
                "type": "expense",
                "amount": 12.99,
            }
        ]

        with patch("urllib.request.urlopen", side_effect=AssertionError("Ollama HTTP should not be called")):
            result = BankImportService.ai_enrich_transactions(items)

        self.assertTrue(result["success"])
        enriched_items = result["items"]
        self.assertEqual(len(enriched_items), 1)
        self.assertEqual(enriched_items[0]["description"], "Netflix")
        self.assertEqual(enriched_items[0]["category"], "Suscripciones")
        self.assertTrue(enriched_items[0]["rule_matched"])
        self.assertFalse(enriched_items[0].get("ai_enriched", False))
        self.assertTrue(enriched_items[0]["is_recurring"])
        self.assertEqual(result["recurrent_count"], 1)


class TestRulesApiRoutes(AioHTTPTestCase):
    async def get_application(self):
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tmp_dir.name, "test_rules_api.db")
        self.orig_db_path = db_module.DB_PATH
        db_module.DB_PATH = self.db_path
        db_module.init_db()
        return create_app()

    async def tearDownAsync(self):
        await super().tearDownAsync()
        db_module.DB_PATH = self.orig_db_path
        self.tmp_dir.cleanup()

    @unittest_run_loop
    async def test_rules_rest_endpoints(self):
        # Empty list initially
        resp = await self.client.request("GET", "/api/rules")
        self.assertEqual(resp.status, 200)
        data = await resp.json()
        self.assertEqual(data.get("rules"), [])

        # Create rule
        payload = {
            "pattern": "spotify",
            "match_type": "contains",
            "tx_type": "expense",
            "category": "Suscripciones",
            "clean_description": "Spotify",
            "mark_recurrent": True,
            "priority": 15,
        }
        resp = await self.client.request("POST", "/api/rules", json=payload)
        self.assertEqual(resp.status, 200)
        created = await resp.json()
        self.assertTrue(created.get("success"))
        rule_id = created["rule"]["id"]

        # List shows created rule
        resp = await self.client.request("GET", "/api/rules")
        self.assertEqual(resp.status, 200)
        listed = await resp.json()
        self.assertEqual(len(listed["rules"]), 1)
        self.assertEqual(listed["rules"][0]["pattern"], "spotify")

        # Patch toggle active
        resp = await self.client.request("PATCH", f"/api/rules/{rule_id}", json={"is_active": False})
        self.assertEqual(resp.status, 200)
        patched = await resp.json()
        self.assertTrue(patched.get("success"))

        # Verify inactive in list
        resp = await self.client.request("GET", "/api/rules")
        listed_after = await resp.json()
        self.assertEqual(listed_after["rules"][0]["is_active"], 0)

        # Delete rule
        resp = await self.client.request("DELETE", f"/api/rules/{rule_id}")
        self.assertEqual(resp.status, 200)
        deleted = await resp.json()
        self.assertTrue(deleted.get("success"))

        # Empty again
        resp = await self.client.request("GET", "/api/rules")
        listed_final = await resp.json()
        self.assertEqual(listed_final["rules"], [])
