import io
import json
import os
import tempfile
import unittest
from datetime import date
from unittest.mock import patch

import database.db as db_module
from services.ollama_service import (
    OllamaService,
    detect_persona_from_query,
    query_wants_ui_widgets,
    strip_think_tags,
    _ThinkTagStreamFilter,
)
from services.tool_service import tool_service


class TestAiPromptAndStreaming(unittest.TestCase):
    def test_build_system_prompt_compact_vs_full(self):
        svc = OllamaService()
        full_prompt = svc.build_system_prompt(persona="contable", compact=False, include_ui_widgets=True)
        compact_prompt = svc.build_system_prompt(persona="contable", compact=True)
        quick_default = svc.build_system_prompt(persona="quick_audit")

        self.assertIn("### COMPONENTES VISUALES INTERACTIVOS", full_prompt)
        self.assertIn("### HERRAMIENTAS Y FUNCIONES DISPONIBLES", full_prompt)

        self.assertNotIn("### COMPONENTES VISUALES INTERACTIVOS", compact_prompt)
        self.assertNotIn("### HERRAMIENTAS Y FUNCIONES DISPONIBLES", compact_prompt)

        self.assertNotIn("### COMPONENTES VISUALES INTERACTIVOS", quick_default)
        self.assertNotIn("### HERRAMIENTAS Y FUNCIONES DISPONIBLES", quick_default)
        self.assertLess(len(compact_prompt), len(full_prompt))

    def test_persona_routing_and_on_demand_ui_widgets(self):
        svc = OllamaService()
        self.assertEqual(detect_persona_from_query("Revisa mi stop loss y backtest del setup"), "trading")
        self.assertEqual(detect_persona_from_query("Cómo tributa la plusvalia de mis ETFs en IRPF"), "fiscal")
        self.assertEqual(detect_persona_from_query("Audita mi presupuesto y gastos de nomina"), "contable")

        self.assertFalse(query_wants_ui_widgets("¿Cuál es mi liquidez?"))
        self.assertTrue(query_wants_ui_widgets("Compara dos estrategias para repartir mi nómina"))

        simple_prompt = svc.build_system_prompt(persona="contable", user_query="¿Cuál es mi liquidez?")
        widget_prompt = svc.build_system_prompt(persona="contable", user_query="Compara estrategias de presupuesto")
        self.assertNotIn("### COMPONENTES VISUALES INTERACTIVOS", simple_prompt)
        self.assertIn("### COMPONENTES VISUALES INTERACTIVOS", widget_prompt)

        trading_prompt = svc.build_system_prompt(persona="trading")
        self.assertIn("Tutor Estricto de Estrategia", trading_prompt)

    def test_strip_think_tags_complete_and_streaming(self):
        raw = "<think>razonamiento interno\ncon varias líneas</think>\n\n## Análisis\nTodo correcto."
        self.assertEqual(strip_think_tags(raw), "## Análisis\nTodo correcto.")

        filt = _ThinkTagStreamFilter()
        chunks = [
            "<thi",
            "nk>pensando paso 1",
            " paso 2</thi",
            "nk>\n\nHola **usuario**",
            ".",
        ]
        out = "".join(filt.feed(c) for c in chunks) + filt.flush()
        self.assertEqual(out, "Hola **usuario**.")


class TestFinancialContextAndTools(unittest.TestCase):
    def setUp(self):
        self._tmp_dir = tempfile.TemporaryDirectory()
        self._orig_db_path = db_module.DB_PATH
        db_module.DB_PATH = os.path.join(self._tmp_dir.name, "test_ai_context.db")
        db_module.init_db()

    def tearDown(self):
        db_module.DB_PATH = self._orig_db_path
        self._tmp_dir.cleanup()

    def test_financial_context_includes_today_txs_and_cashflow(self):
        today_iso = date.today().isoformat()
        conn = db_module.get_connection()
        try:
            conn.execute(
                "INSERT INTO accounts (name, type, balance) VALUES (?, ?, ?)",
                ("Cuenta Prueba", "bank", 2500.0),
            )
            acc_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
            conn.execute(
                "INSERT INTO transactions (account_id, type, amount, category, description, date) VALUES (?, ?, ?, ?, ?, ?)",
                (acc_id, "expense", 42.5, "Alimentación", "Mercadona Compra", today_iso),
            )
            conn.execute(
                "INSERT INTO cashflow_events (title, amount, type, expected_date, recurring, category, account_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
                ("Alquiler Mensual", 750.0, "expense", today_iso, "monthly", "Vivienda", acc_id),
            )
            conn.commit()
        finally:
            conn.close()

        ctx = db_module.get_financial_context_for_ai()
        self.assertIn(today_iso, ctx)
        self.assertIn("Cuenta Prueba", ctx)
        self.assertIn("Mercadona Compra", ctx)
        self.assertIn("Alquiler Mensual", ctx)

    def test_tool_service_simulations(self):
        compound_res = tool_service.execute_tool(
            "simulate_compound_interest",
            {
                "initial_capital": 1000,
                "monthly_contribution": 200,
                "annual_return_pct": 7,
                "years": 5,
            },
        )
        self.assertTrue(compound_res.get("success"), compound_res)

        tax_res = tool_service.execute_tool(
            "calculate_tax_scenario",
            {
                "gross_profit": 10000,
                "prior_losses": 2000,
            },
        )
        self.assertTrue(tax_res.get("success"), tax_res)

    def test_strata_openai_client_defaults_and_auth(self):
        svc = OllamaService()
        self.assertEqual(svc.base_url, "http://127.0.0.1:18501/v1")
        self.assertEqual(svc.model, "qwen4-35b-a3b-compact")
        self.assertEqual(svc.api_key, "strata")

        class _FakeResp:
            def __init__(self, body_bytes):
                self._buf = io.BytesIO(body_bytes)
            def read(self):
                return self._buf.read()
            def __iter__(self):
                return iter(self._buf)
            def __enter__(self):
                return self
            def __exit__(self, *args):
                return False

        captured = {}
        def _fake_urlopen(req, timeout=None):
            captured["url"] = req.full_url
            captured["auth"] = req.headers.get("Authorization")
            captured["timeout"] = timeout
            if req.full_url.endswith("/models"):
                return _FakeResp(json.dumps({"data": [{"id": "qwen4-35b-a3b-compact"}]}).encode())
            body = json.loads(req.data.decode())
            if body.get("stream"):
                sse = (
                    b'data: {"choices":[{"delta":{"content":"<think>oculto"}}]}\n\n'
                    b'data: {"choices":[{"delta":{"content":"</think>Hola"}}]}\n\n'
                    b'data: {"choices":[{"delta":{"content":" Strata"}}]}\n\n'
                    b'data: [DONE]\n\n'
                )
                return _FakeResp(sse)
            return _FakeResp(json.dumps({
                "choices": [{"message": {"content": "<think>x</think>Respuesta OK"}}]
            }).encode())

        with patch("urllib.request.urlopen", side_effect=_fake_urlopen):
            status = svc.check_connection()
            self.assertTrue(status["online"])
            self.assertEqual(status["provider"], "strata")
            self.assertIn("qwen4-35b-a3b-compact", status["models"])
            self.assertEqual(captured["auth"], "Bearer strata")

            complete = svc.chat_complete("Hola")
            self.assertEqual(complete, "Respuesta OK")
            self.assertTrue(captured["url"].endswith("/v1/chat/completions"))
            self.assertGreaterEqual(captured["timeout"], 120)

            streamed = "".join(svc.chat_stream([{"role": "user", "content": "Hola"}]))
            self.assertEqual(streamed, "Hola Strata")


if __name__ == "__main__":
    unittest.main()
