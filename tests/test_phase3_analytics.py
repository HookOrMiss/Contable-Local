import os
import tempfile
import unittest
from datetime import date, timedelta

from aiohttp.test_utils import AioHTTPTestCase, unittest_run_loop

import database.db as db_module
from server import create_app
from services.fire_simulation_service import FireSimulationService
from services.portfolio_analytics_service import PortfolioAnalyticsService


class TestPhase3Services(unittest.TestCase):
    def setUp(self):
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tmp_dir.name, "test_phase3.db")
        self.orig_db_path = db_module.DB_PATH
        db_module.DB_PATH = self.db_path
        db_module.init_db()

    def tearDown(self):
        db_module.DB_PATH = self.orig_db_path
        self.tmp_dir.cleanup()

    def test_fire_calculation_regular_lean_fat_and_already_reached(self):
        res_reg = FireSimulationService.calculate_fire({
            "current_net_worth": 50000,
            "current_age": 30,
            "monthly_expenses": 1200,
            "monthly_savings": 800,
            "expected_return": 7.0,
            "inflation_rate": 2.5,
            "swr": 4.0,
            "fire_mode": "regular",
        })
        self.assertTrue(res_reg["success"])
        self.assertAlmostEqual(res_reg["fire_number"], 360000.0, places=2)
        self.assertLess(res_reg["coast_fire_number"], res_reg["fire_number"])
        self.assertIsNotNone(res_reg["years_to_fire"])
        self.assertGreater(res_reg["years_to_fire"], 0)
        self.assertEqual(len(res_reg["sensitivity"]), 4)
        self.assertGreater(len(res_reg["trajectory"]), 2)

        res_lean = FireSimulationService.calculate_fire({
            "monthly_expenses": 1200,
            "swr": 4.0,
            "fire_mode": "lean",
        })
        self.assertAlmostEqual(res_lean["fire_number"], 288000.0, places=2)

        res_fat = FireSimulationService.calculate_fire({
            "monthly_expenses": 1200,
            "swr": 4.0,
            "fire_mode": "fat",
        })
        self.assertAlmostEqual(res_fat["fire_number"], 540000.0, places=2)

        # Ya alcanzado
        res_done = FireSimulationService.calculate_fire({
            "current_net_worth": 400000,
            "monthly_expenses": 1200,
            "swr": 4.0,
        })
        self.assertEqual(res_done["years_to_fire"], 0.0)
        self.assertEqual(res_done["progress_pct"], 100.0)
        self.assertTrue(res_done["coast_reached"])

    def test_portfolio_analytics_empty_and_with_positions_and_xirr(self):
        conn = db_module.get_connection()
        try:
            conn.execute("DELETE FROM investments")
            conn.execute("DELETE FROM transactions")
            conn.commit()
        finally:
            conn.close()

        empty = PortfolioAnalyticsService.compute_portfolio_analytics()
        self.assertTrue(empty["success"])
        self.assertFalse(empty["has_positions"])

        conn = db_module.get_connection()
        try:
            conn.execute(
                """
                INSERT INTO accounts (name, type, balance, currency)
                VALUES ('Broker', 'investment', 1000.0, 'EUR')
                """
            )
            acc_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]

            # Posiciones: VWCE (etf), SAN (stock con dividendo), BTC (crypto)
            conn.execute(
                """
                INSERT INTO investments (symbol, name, asset_type, quantity, avg_buy_price, current_price)
                VALUES
                    ('VWCE', 'Vanguard All-World', 'etf', 10, 100.0, 120.0),
                    ('SAN', 'Banco Santander', 'stock', 100, 4.0, 5.0),
                    ('BTC', 'Bitcoin', 'crypto', 0.01, 50000.0, 80000.0)
                """
            )
            # Flujo de inversión hace 1 año para XIRR
            one_year_ago = (date.today() - timedelta(days=365)).isoformat()
            conn.execute(
                """
                INSERT INTO transactions (account_id, type, amount, category, description, date)
                VALUES (?, 'expense', 1900.0, 'Inversión', 'Compra inicial cartera', ?)
                """,
                (acc_id, one_year_ago),
            )
            conn.commit()
        finally:
            conn.close()

        res = PortfolioAnalyticsService.compute_portfolio_analytics()
        self.assertTrue(res["success"])
        self.assertTrue(res["has_positions"])
        # Total value: 1200 + 500 + 800 = 2500; cost: 1000 + 400 + 500 = 1900
        self.assertAlmostEqual(res["total_value"], 2500.0, places=2)
        self.assertAlmostEqual(res["total_cost"], 1900.0, places=2)
        self.assertAlmostEqual(res["twr_pct"], 31.58, places=1)
        self.assertEqual(res["xirr_source"], "transactions")
        self.assertIsNotNone(res["xirr_pct"])
        self.assertGreater(res["xirr_pct"], 25.0)
        # SAN dividend: 500 * 4.2% = 21.0 EUR
        self.assertAlmostEqual(res["annual_dividend_eur"], 21.0, places=2)
        self.assertEqual(res["top_holding"]["symbol"], "VWCE")
        self.assertGreater(res["hhi_index"], 3000)
        self.assertIsNotNone(res["estimated_sharpe"])
        self.assertEqual(len(res["by_asset_type"]), 3)


class TestPhase3ApiRoutes(AioHTTPTestCase):
    async def get_application(self):
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tmp_dir.name, "test_phase3_api.db")
        self.orig_db_path = db_module.DB_PATH
        db_module.DB_PATH = self.db_path
        db_module.init_db()
        return create_app()

    async def tearDownAsync(self):
        await super().tearDownAsync()
        db_module.DB_PATH = self.orig_db_path
        self.tmp_dir.cleanup()

    @unittest_run_loop
    async def test_fire_and_portfolio_analytics_endpoints(self):
        resp = await self.client.request("GET", "/api/simulations/fire/defaults")
        self.assertEqual(resp.status, 200)
        defaults_data = await resp.json()
        self.assertTrue(defaults_data.get("success"))
        self.assertIn("fire_mode", defaults_data.get("defaults", {}))

        resp = await self.client.request(
            "POST",
            "/api/simulations/fire/calculate",
            json={"current_net_worth": 20000, "monthly_expenses": 1200, "monthly_savings": 600},
        )
        self.assertEqual(resp.status, 200)
        calc_data = await resp.json()
        self.assertTrue(calc_data.get("success"))
        self.assertAlmostEqual(calc_data["fire_number"], 360000.0, places=2)

        resp = await self.client.request("GET", "/api/investments/analytics")
        self.assertEqual(resp.status, 200)
        inv_data = await resp.json()
        self.assertTrue(inv_data.get("success"))
        self.assertIn("has_positions", inv_data)
        self.assertIn("twr_pct", inv_data)
        self.assertIn("hhi_index", inv_data)
