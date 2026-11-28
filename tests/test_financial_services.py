import unittest

from services.tax_simulation_service import (
    TaxSimulationService,
    calculate_bracket_tax,
    ESTATAL_BRACKETS,
)
from services.bank_import_service import (
    parse_currency_amount,
    parse_date_flexible,
    auto_detect_category,
)
from services.recurrent_service import classify_variable_expense


class TestTaxSimulationService(unittest.TestCase):
    def test_calculate_bracket_tax_progressive(self):
        # 12.450 * 0.095 = 1182.75
        tax_first = calculate_bracket_tax(12450.0, ESTATAL_BRACKETS)
        self.assertAlmostEqual(tax_first, 1182.75, places=2)

        # 0 base -> 0 tax
        self.assertEqual(calculate_bracket_tax(0.0, ESTATAL_BRACKETS), 0.0)

    def test_irpf_madrid_vs_cataluna_and_pension(self):
        base_params = {
            "gross_salary": 35000.0,
            "community": "madrid",
            "age": 30,
            "annual_rent": 9600.0,
            "pension_contrib": 0.0,
            "children": 0,
        }
        res_mad = TaxSimulationService.calculate_irpf(base_params)
        self.assertGreater(res_mad["net_annual_salary"], 0)
        self.assertLess(res_mad["net_annual_salary"], 35000.0)
        self.assertGreater(res_mad["total_tax_payable"], 0)

        # Aportación a plan de pensiones debe reducir el IRPF total
        res_pension = TaxSimulationService.calculate_irpf({**base_params, "pension_contrib": 1500.0})
        self.assertLess(res_pension["total_tax_payable"], res_mad["total_tax_payable"])

        # En Cataluña con salario 35k (>20k), no aplica deducción de alquiler
        res_cat = TaxSimulationService.calculate_irpf({**base_params, "community": "cataluna"})
        self.assertEqual(res_cat["rent_deduction"]["amount"], 0.0)


class TestBankImportService(unittest.TestCase):
    def test_parse_currency_amount_formats(self):
        self.assertAlmostEqual(parse_currency_amount("1.250,50 €"), 1250.50, places=2)
        self.assertAlmostEqual(parse_currency_amount("1,250.50"), 1250.50, places=2)
        self.assertAlmostEqual(parse_currency_amount("(150,00)"), -150.00, places=2)
        self.assertAlmostEqual(parse_currency_amount("150,00-"), -150.00, places=2)
        self.assertAlmostEqual(parse_currency_amount("-24,99 EUR"), -24.99, places=2)
        self.assertIsNone(parse_currency_amount(""))
        self.assertIsNone(parse_currency_amount(None))

    def test_parse_date_flexible(self):
        self.assertEqual(parse_date_flexible("14/11/2026"), "2026-11-14")
        self.assertEqual(parse_date_flexible("2026-11-14"), "2026-11-14")

    def test_auto_detect_category(self):
        self.assertEqual(auto_detect_category("Pago en MERCADONA MADRID", "expense"), "Alimentación")
        self.assertEqual(auto_detect_category("Recibo ENDESA ENERGIA", "expense"), "Suministros")
        self.assertEqual(auto_detect_category("Abono de NOMINA mensual", "income"), "Nómina")
        self.assertEqual(auto_detect_category("Bizum amigo", "income"), "Ingresos Varios")


class TestRecurrentService(unittest.TestCase):
    def test_classify_variable_expense(self):
        self.assertEqual(classify_variable_expense("Compra DIA RETAIL ESPANA", "Alimentación"), "alimentacion")
        self.assertEqual(classify_variable_expense("Factura IBERDROLA CLIENTES", "Suministros"), "luz")
        self.assertEqual(classify_variable_expense("Recibo CANAL DE ISABEL II", "Suministros"), "agua")
        self.assertEqual(classify_variable_expense("NATURGY GAS", "Suministros"), "gas")


if __name__ == "__main__":
    unittest.main()
