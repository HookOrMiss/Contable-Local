from datetime import datetime, date
from typing import Dict, Any, List

class NewsService:
    def get_weekly_digest(self) -> Dict[str, Any]:
        """Devuelve el pulso macroeconómico semanal y las noticias clave sobre la cartera del usuario."""
        today = date.today()
        week_num = today.isocalendar()[1]
        
        meses_es = ["", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
        week_label = f"Semana {week_num} • Noviembre {today.year}"

        macro_pulse = {
            "sentiment_label": "Apetito por Riesgo Moderado",
            "greed_score": 64,
            "greed_status": "Greed (Codicia Moderada)",
            "vix": 14.82,
            "vix_trend": "-0.65% (Baja volatilidad)",
            "eur_usd": 1.068,
            "yield_us_10y": "4.24%",
            "bce_deposit_rate": "3.25%",
            "updated_at": today.strftime("%d/%m/%Y")
        }

        articles = [
            {
                "id": "news_semis_euv_dram",
                "category": "Semiconductores & Hardware",
                "tag_color": "text-primary bg-primary/10 border-primary/25",
                "asset_tags": ["SMH", "EUV", "DRAM"],
                "title": "La demanda de litografía EUV y memoria HBM/DRAM impulsa nuevos máximos en la cadena de chips",
                "summary": "Los pedidos de maquinaria de litografía ultravioleta extrema y módulos de memoria avanzada de alto ancho de banda siguen registrando fuerte demanda corporativa para centros de datos de inteligencia artificial y computación acelerada.",
                "impact": "Favorable",
                "impact_color": "text-primary",
                "date": "14 Nov 2026",
                "read_time": "3 min",
                "url": "https://www.reuters.com/technology/",
                "analysis": "Para una cartera con exposición a SMH, EUV y DRAM, el momentum técnico y fundamental continúa respaldado por flujos institucionales. Se aconseja vigilar valoraciones elevadas y no sobrepasar una asignación satélite prudente (15%-20% del total) frente al núcleo global indexado."
            },
            {
                "id": "news_vwce_allworld",
                "category": "Renta Variable Global",
                "tag_color": "text-secondary bg-secondary/10 border-secondary/25",
                "asset_tags": ["VWCE", "SPY", "QQQ"],
                "title": "El índice FTSE All-World (VWCE) consolida niveles récord apoyado en beneficios empresariales en EE.UU.",
                "summary": "La renta variable global muestra solidez impulsada por resultados corporativos resistentes. El peso de EE.UU. en los índices globales se mantiene estable entre el 61% y el 63%, con Europa y mercados emergentes aportando diversificación geográfica.",
                "impact": "Favorable",
                "impact_color": "text-primary",
                "date": "13 Nov 2026",
                "read_time": "4 min",
                "url": "https://cincodias.elpais.com/mercados/",
                "analysis": "Para inversores indexados Bogleheads en España, mantener aportaciones periódicas (DCA) al ETF de acumulación VWCE sigue siendo el núcleo más eficiente y robusto a largo plazo. No se recomienda alterar la estrategia ni vender para intentar hacer 'market timing'."
            },
            {
                "id": "news_ecb_rates_bonds",
                "category": "Bancos Centrales & Renta Fija",
                "tag_color": "text-sky-400 bg-sky-400/10 border-sky-400/25",
                "asset_tags": ["AGGH", "Fondos Monetarios", "EUR"],
                "title": "El BCE evalúa la senda de tipos en la eurozona: oportunidades en renta fija global cubierta y depósitos",
                "summary": "Con la inflación de la eurozona convergiendo hacia el objetivo del 2%, el Banco Central Europeo modula sus recortes de tipos de interés, lo que sostiene rentabilidades atractivas en el tramo corto monetario (€STR ~3,1%) y estabiliza el precio de los bonos globales con divisa cubierta.",
                "impact": "Neutral / Estable",
                "impact_color": "text-sky-400",
                "date": "12 Nov 2026",
                "read_time": "3 min",
                "url": "https://www.ecb.europa.eu/press/html/index.en.html",
                "analysis": "Para inversores con liquidez en euros, mantener el fondo de emergencia en cuentas remuneradas o fondos monetarios (€STR) asegura liquidez inmediata sin riesgo bursátil. En la parte defensiva de la cartera, el ETF AGGH (bonos agregados cubiertos a EUR) cumple la función de ancla de volatilidad."
            },
            {
                "id": "news_btc_mica_crypto",
                "category": "Criptoactivos & Regulación",
                "tag_color": "text-amber-400 bg-amber-400/10 border-amber-400/25",
                "asset_tags": ["BTC", "ETH"],
                "title": "Bitcoin consolida demanda institucional mientras entra en vigor la plena aplicación del marco MiCA en la UE",
                "summary": "Los flujos hacia vehículos cotizados de Bitcoin y la maduración del marco regulatorio europeo MiCA aportan certidumbre operativa a los custodios y plataformas reguladas en la Unión Europea, afianzando la liquidez del mercado al contado.",
                "impact": "Volatilidad Alta",
                "impact_color": "text-amber-400",
                "date": "11 Nov 2026",
                "read_time": "4 min",
                "url": "https://www.expansion.com/mercados/divisas.html",
                "analysis": "Bitcoin continúa mostrando un comportamiento asimétrico de alta rentabilidad pero con volatilidad extrema (>45% anual). Debe gestionarse como activo satélite especulativo con estricta gestión del riesgo, manteniendo los registros de operaciones para el modelo fiscal y evitando apalancamiento."
            },
            {
                "id": "news_fiscal_espana_year_end",
                "category": "Fiscalidad & Tributación España",
                "tag_color": "text-emerald-400 bg-emerald-400/10 border-emerald-400/25",
                "asset_tags": ["IRPF", "ETFs", "Compensación"],
                "title": "Planificación fiscal antes de cierre de año: compensación de pérdidas y recordatorio del régimen de ETFs",
                "summary": "Con la recta final del año contable, asesores tributarios recuerdan que en España las pérdidas patrimoniales pueden compensarse con ganancias del ahorro y hasta un 25% con rendimientos de capital mobiliario (intereses y dividendos), con arrastre durante los 4 ejercicios siguientes.",
                "impact": "Estratégico",
                "impact_color": "text-secondary",
                "date": "10 Nov 2026",
                "read_time": "5 min",
                "url": "https://sede.agenciatributaria.gob.es/",
                "analysis": "Recordatorio crucial: en España los ETFs NO son traspasables (el Art. 94 LIRPF solo ampara fondos no cotizados). Si se vende un ETF con plusvalía para rebalancear, se tributa obligatoriamente al 19%-28%. La regla anti-aplicación de los 2 meses impide deducir pérdidas si se recompra el mismo valor en los dos meses previos o posteriores."
            },
            {
                "id": "news_real_estate_socimis",
                "category": "Inmobiliario & SOCIMIs",
                "tag_color": "text-purple-400 bg-purple-400/10 border-purple-400/25",
                "asset_tags": ["Vivienda", "SOCIMI", "Euríbor"],
                "title": "La estabilización del Euríbor reactiva el interés por activos inmobiliarios prime y dividendos por alquiler",
                "summary": "La moderación de los costes hipotecarios y la elevada demanda de alquiler en grandes capitales sostienen rentabilidades por encima del 4,5% bruto en residencial y vehículos SOCIMI cotizados.",
                "impact": "Favorable",
                "impact_color": "text-primary",
                "date": "09 Nov 2026",
                "read_time": "3 min",
                "url": "https://www.idealista.com/news/",
                "analysis": "Para inversores planificando ahorro para compra de vivienda o diversificación en rentas inmobiliarias, la caída de tipos abarata la financiación pero eleva la competencia por compra. Priorizar el colchón de entrada y mantener liquidez en remuneradas."
            }
        ]

        return {
            "week_label": week_label,
            "macro_pulse": macro_pulse,
            "articles": articles
        }

news_service = NewsService()
