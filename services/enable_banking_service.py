import json
import logging
import re
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import jwt

from database.db import get_all_settings, get_connection, set_setting
from services.bank_import_service import apply_user_categorization_rules, auto_detect_category

logger = logging.getLogger(__name__)

ENABLE_BANKING_API = "https://api.enablebanking.com"
DEFAULT_REDIRECT_URL = "https://localhost:5892/api/banksync/callback"


class EnableBankingError(Exception):
    """Error controlado en llamadas a la API PSD2 de Enable Banking."""


class EnableBankingService:
    """Servicio local para sincronización bancaria automática mediante Enable Banking (PSD2)."""

    def get_config(self, include_secret: bool = False) -> Dict[str, Any]:
        settings = get_all_settings()
        app_id = (settings.get("eb_app_id") or "").strip()
        pem = (settings.get("eb_private_key_pem") or "").strip()
        redirect_url = (settings.get("eb_redirect_url") or DEFAULT_REDIRECT_URL).strip()
        auto_sync = settings.get("eb_auto_sync", "0") == "1"

        cfg: Dict[str, Any] = {
            "app_id": app_id,
            "has_private_key": bool(pem),
            "redirect_url": redirect_url,
            "auto_sync": auto_sync,
            "configured": bool(app_id and pem),
        }
        if include_secret:
            cfg["private_key_pem"] = pem
        return cfg

    def save_config(
        self,
        app_id: Optional[str] = None,
        private_key_pem: Optional[str] = None,
        redirect_url: Optional[str] = None,
        auto_sync: Optional[bool] = None,
    ) -> Dict[str, Any]:
        if app_id is not None:
            set_setting("eb_app_id", app_id.strip())
        if private_key_pem is not None and private_key_pem.strip():
            pem_clean = private_key_pem.strip()
            if "PRIVATE KEY" not in pem_clean:
                raise EnableBankingError("El archivo .pem no contiene una clave privada RSA válida.")
            set_setting("eb_private_key_pem", pem_clean)
        if redirect_url is not None and redirect_url.strip():
            set_setting("eb_redirect_url", redirect_url.strip())
        if auto_sync is not None:
            set_setting("eb_auto_sync", "1" if auto_sync else "0")
        return self.get_config()

    _clock_offset_sec: int = 0

    def build_jwt(self, skew_sec: int = 90) -> str:
        cfg = self.get_config(include_secret=True)
        app_id = cfg["app_id"]
        private_key = cfg.get("private_key_pem", "")
        if not app_id or not private_key:
            raise EnableBankingError(
                "Configura primero tu Application ID y tu clave privada (.pem) en Ajustes."
            )
        local_ts = int(datetime.now(timezone.utc).timestamp())
        now_ts = local_ts + self._clock_offset_sec - skew_sec
        payload = {
            "iss": "enablebanking.com",
            "aud": "api.enablebanking.com",
            "iat": now_ts,
            "exp": now_ts + 3500,
        }
        return jwt.encode(payload, private_key, algorithm="RS256", headers={"kid": app_id})

    def _api_request(self, method: str, path: str, payload: Optional[Dict[str, Any]] = None, _retried_clock: bool = False) -> Dict[str, Any]:
        token = self.build_jwt()
        url = f"{ENABLE_BANKING_API}{path}"
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        req = urllib.request.Request(url, data=data, headers=headers, method=method.upper())
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                raw = resp.read().decode("utf-8")
                return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as e:
            body = ""
            try:
                body = e.read().decode("utf-8", errors="ignore")
            except Exception:
                pass
            if e.code == 401 and not _retried_clock and "future" in body.lower():
                date_hdr = e.headers.get("Date") if e.headers else None
                if date_hdr:
                    try:
                        from email.utils import parsedate_to_datetime
                        srv_ts = int(parsedate_to_datetime(date_hdr).timestamp())
                        self._clock_offset_sec = srv_ts - int(datetime.now(timezone.utc).timestamp())
                    except Exception:
                        self._clock_offset_sec -= 300
                else:
                    self._clock_offset_sec -= 300
                logger.warning(f"Ajustando desfase de reloj Enable Banking ({self._clock_offset_sec}s) y reintentando...")
                return self._api_request(method, path, payload, _retried_clock=True)
            raise EnableBankingError(f"Enable Banking HTTP {e.code}: {body or e.reason}") from e
        except Exception as e:
            raise EnableBankingError(f"Error de red con Enable Banking: {e}") from e

    def list_aspsps(self, country: str = "ES") -> List[Dict[str, Any]]:
        res = self._api_request("GET", f"/aspsps?country={urllib.parse.quote(country.upper())}")
        aspsps = res.get("aspsps", [])
        return [
            {
                "name": item.get("name", ""),
                "country": item.get("country", country.upper()),
                "logo": item.get("logo", ""),
                "bic": item.get("bic", ""),
            }
            for item in aspsps
            if item.get("name")
        ]

    def start_auth(self, bank_name: str, country: str = "ES", redirect_url: Optional[str] = None) -> Dict[str, Any]:
        cfg = self.get_config()
        redir = (redirect_url or cfg["redirect_url"] or DEFAULT_REDIRECT_URL).strip()
        state = str(uuid.uuid4())
        valid_until = (datetime.now(timezone.utc) + timedelta(days=90)).replace(microsecond=0).isoformat()
        payload = {
            "access": {
                "balances": True,
                "transactions": True,
                "valid_until": valid_until,
            },
            "aspsp": {"name": bank_name.strip(), "country": country.upper()},
            "state": state,
            "redirect_url": redir,
            "psu_type": "personal",
        }
        set_setting("eb_pending_bank_name", bank_name.strip())
        set_setting("eb_pending_country", country.upper())
        res = self._api_request("POST", "/auth", payload)
        return {
            "url": res.get("url", ""),
            "state": state,
            "authorization_id": res.get("authorization_id", ""),
        }

    @staticmethod
    def extract_auth_code(code_or_url: str) -> str:
        raw = (code_or_url or "").strip()
        if not raw:
            raise EnableBankingError("Debes introducir el código o la URL de redirección.")
        if "code=" in raw:
            parsed = urllib.parse.urlparse(raw)
            qs = urllib.parse.parse_qs(parsed.query)
            if "code" in qs and qs["code"]:
                return qs["code"][0].strip()
            m = re.search(r"[?&]code=([^&\s]+)", raw)
            if m:
                return urllib.parse.unquote(m.group(1)).strip()
        return raw

    def complete_session(self, code_or_url: str, bank_name: str = "", country: str = "ES") -> Dict[str, Any]:
        code = self.extract_auth_code(code_or_url)
        session_data = self._api_request("POST", "/sessions", {"code": code})
        session_id = session_data.get("session_id")
        if not session_id:
            raise EnableBankingError("Enable Banking no devolvió un session_id válido.")

        settings = get_all_settings()
        resolved_bank = (
            bank_name.strip()
            or (session_data.get("aspsp") or {}).get("name")
            or settings.get("eb_pending_bank_name")
            or "Banco Conectado"
        )
        resolved_country = (
            country.strip().upper()
            or (session_data.get("aspsp") or {}).get("country")
            or settings.get("eb_pending_country")
            or "ES"
        )
        valid_until = (session_data.get("access") or {}).get("valid_until", "")

        raw_accounts = session_data.get("accounts") or []
        accounts_list: List[Dict[str, Any]] = []
        for acc in raw_accounts:
            if isinstance(acc, str):
                accounts_list.append({"uid": acc, "iban": acc, "name": acc, "currency": "EUR"})
            elif isinstance(acc, dict):
                uid = acc.get("uid") or acc.get("id") or ""
                acc_id_obj = acc.get("account_id") or {}
                iban = acc_id_obj.get("iban") or acc.get("iban") or uid
                accounts_list.append({
                    "uid": uid,
                    "iban": iban,
                    "name": acc.get("name") or acc.get("product") or iban,
                    "currency": acc.get("currency") or "EUR",
                })

        conn = get_connection()
        try:
            cur = conn.cursor()
            cur.execute(
                """
                INSERT INTO bank_connections (bank_name, country, session_id, valid_until, accounts_json, account_map_json)
                VALUES (?, ?, ?, ?, ?, '{}')
                ON CONFLICT(session_id) DO UPDATE SET
                    bank_name = excluded.bank_name,
                    valid_until = excluded.valid_until,
                    accounts_json = excluded.accounts_json;
                """,
                (resolved_bank, resolved_country, session_id, valid_until, json.dumps(accounts_list)),
            )
            conn.commit()
            cur.execute("SELECT id FROM bank_connections WHERE session_id = ?;", (session_id,))
            row = cur.fetchone()
            conn_id = row["id"] if row else None
        finally:
            conn.close()

        return {
            "connection_id": conn_id,
            "bank_name": resolved_bank,
            "session_id": session_id,
            "valid_until": valid_until,
            "accounts": accounts_list,
        }

    def list_connections(self) -> List[Dict[str, Any]]:
        conn = get_connection()
        try:
            rows = conn.execute(
                "SELECT id, bank_name, country, session_id, valid_until, accounts_json, account_map_json, last_sync_at, created_at FROM bank_connections ORDER BY id DESC;"
            ).fetchall()
        finally:
            conn.close()

        out: List[Dict[str, Any]] = []
        for r in rows:
            out.append({
                "id": r["id"],
                "bank_name": r["bank_name"],
                "country": r["country"],
                "session_id": r["session_id"],
                "valid_until": r["valid_until"],
                "accounts": json.loads(r["accounts_json"] or "[]"),
                "account_map": json.loads(r["account_map_json"] or "{}"),
                "last_sync_at": r["last_sync_at"],
                "created_at": r["created_at"],
            })
        return out

    def update_account_map(self, conn_id: int, account_map: Dict[str, Any]) -> Dict[str, Any]:
        clean_map = {str(k): int(v) for k, v in (account_map or {}).items() if v}
        conn = get_connection()
        try:
            conn.execute(
                "UPDATE bank_connections SET account_map_json = ? WHERE id = ?;",
                (json.dumps(clean_map), conn_id),
            )
            conn.commit()
        finally:
            conn.close()
        return {"success": True, "account_map": clean_map}

    def delete_connection(self, conn_id: int) -> bool:
        conn = get_connection()
        try:
            conn.execute("DELETE FROM bank_connections WHERE id = ?;", (conn_id,))
            conn.commit()
        finally:
            conn.close()
        return True

    @staticmethod
    def _extract_balance_amount(balances_payload: Dict[str, Any]) -> Optional[float]:
        balances = balances_payload.get("balances") or []
        if not balances:
            return None
        preferred_types = ["CLBD", "XPCD", "ITAV", "CLAV", "PRCD"]
        selected = None
        for btype in preferred_types:
            for b in balances:
                if b.get("balance_type") == btype:
                    selected = b
                    break
            if selected:
                break
        if selected is None:
            selected = balances[0]
        amt_str = (selected.get("balance_amount") or {}).get("amount")
        if amt_str is None:
            return None
        return float(amt_str)

    @staticmethod
    def _parse_eb_transaction(tx: Dict[str, Any]) -> Dict[str, Any]:
        amt_obj = tx.get("transaction_amount") or {}
        raw_amt = float(amt_obj.get("amount", 0.0))
        indicator = (tx.get("credit_debit_indicator") or "").upper()
        if indicator == "CRDT":
            tx_type = "income"
            amount = abs(raw_amt)
        elif indicator == "DBIT":
            tx_type = "expense"
            amount = abs(raw_amt)
        else:
            tx_type = "income" if raw_amt >= 0 else "expense"
            amount = abs(raw_amt)

        tx_date = (
            tx.get("booking_date")
            or tx.get("value_date")
            or tx.get("transaction_date")
            or datetime.now(timezone.utc).date().isoformat()
        )[:10]

        remittance = tx.get("remittance_information") or []
        if isinstance(remittance, list):
            rem_text = " ".join(str(x).strip() for x in remittance if x).strip()
        else:
            rem_text = str(remittance).strip()

        counterparty = ""
        if tx_type == "expense":
            counterparty = (tx.get("creditor") or {}).get("name", "")
        else:
            counterparty = (tx.get("debtor") or {}).get("name", "")

        description = counterparty.strip() if counterparty and len(counterparty.strip()) >= 3 else rem_text
        if counterparty and rem_text and counterparty.lower() not in rem_text.lower():
            description = f"{counterparty.strip()} - {rem_text}"
        description = (description or "Movimiento bancario PSD2")[:120]

        ext_id = (
            tx.get("entry_reference")
            or tx.get("transaction_id")
            or tx.get("internal_transaction_id")
            or f"{tx_date}_{tx_type}_{amount:.2f}_{description[:40]}"
        )
        user_rule = apply_user_categorization_rules(description, tx_type)
        if user_rule:
            category = user_rule["category"]
            clean_desc = user_rule.get("clean_description") or description
            rule_matched = True
        else:
            category = auto_detect_category(description, tx_type)
            clean_desc = description
            rule_matched = False

        return {
            "external_tx_id": str(ext_id),
            "date": tx_date,
            "type": tx_type,
            "amount": round(amount, 2),
            "category": category,
            "description": clean_desc,
            "original_description": description,
            "rule_matched": rule_matched,
        }

    def sync_connection(self, conn_id: int) -> Dict[str, Any]:
        connections = [c for c in self.list_connections() if c["id"] == conn_id]
        if not connections:
            raise EnableBankingError("Conexión bancaria no encontrada.")
        bc = connections[0]
        account_map: Dict[str, int] = bc["account_map"]
        if not account_map:
            return {
                "connection_id": conn_id,
                "bank_name": bc["bank_name"],
                "inserted": 0,
                "skipped_duplicates": 0,
                "updated_balances": 0,
                "message": "Asigna primero al menos una cuenta bancaria a tu cuenta de Aura Vault.",
            }

        date_from = (datetime.now(timezone.utc) - timedelta(days=90)).date().isoformat()
        if bc.get("last_sync_at"):
            try:
                last_dt = datetime.fromisoformat(str(bc["last_sync_at"]).replace("Z", "+00:00"))
                date_from = (last_dt - timedelta(days=3)).date().isoformat()
            except Exception:
                pass

        inserted = 0
        skipped = 0
        updated_balances = 0

        conn = get_connection()
        try:
            cur = conn.cursor()
            for remote_uid, local_acc_id in account_map.items():
                # 1. Actualizar saldo real
                bal_data = self._api_request("GET", f"/accounts/{urllib.parse.quote(remote_uid)}/balances")
                real_balance = self._extract_balance_amount(bal_data)
                if real_balance is not None:
                    cur.execute(
                        "UPDATE accounts SET balance = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?;",
                        (round(real_balance, 2), int(local_acc_id)),
                    )
                    updated_balances += 1

                # 2. Descargar movimientos (con paginación continuation_key)
                continuation_key: Optional[str] = None
                while True:
                    qs = f"date_from={urllib.parse.quote(date_from)}"
                    if continuation_key:
                        qs += f"&continuation_key={urllib.parse.quote(continuation_key)}"
                    tx_resp = self._api_request(
                        "GET",
                        f"/accounts/{urllib.parse.quote(remote_uid)}/transactions?{qs}",
                    )
                    for raw_tx in tx_resp.get("transactions") or []:
                        parsed = self._parse_eb_transaction(raw_tx)
                        if parsed["amount"] <= 0:
                            continue
                        cur.execute(
                            """
                            INSERT OR IGNORE INTO transactions
                                (account_id, type, amount, category, description, date, external_tx_id)
                            VALUES (?, ?, ?, ?, ?, ?, ?);
                            """,
                            (
                                int(local_acc_id),
                                parsed["type"],
                                parsed["amount"],
                                parsed["category"],
                                parsed["description"],
                                parsed["date"],
                                parsed["external_tx_id"],
                            ),
                        )
                        if cur.rowcount > 0:
                            inserted += 1
                        else:
                            skipped += 1

                    continuation_key = tx_resp.get("continuation_key")
                    if not continuation_key:
                        break

            cur.execute(
                "UPDATE bank_connections SET last_sync_at = CURRENT_TIMESTAMP WHERE id = ?;",
                (conn_id,),
            )
            conn.commit()
        finally:
            conn.close()

        return {
            "connection_id": conn_id,
            "bank_name": bc["bank_name"],
            "inserted": inserted,
            "skipped_duplicates": skipped,
            "updated_balances": updated_balances,
        }

    def sync_all_connections(self) -> Dict[str, Any]:
        conns = self.list_connections()
        results = []
        total_inserted = 0
        total_skipped = 0
        total_balances = 0
        for c in conns:
            if not c.get("account_map"):
                continue
            res = self.sync_connection(c["id"])
            results.append(res)
            total_inserted += res.get("inserted", 0)
            total_skipped += res.get("skipped_duplicates", 0)
            total_balances += res.get("updated_balances", 0)
        return {
            "success": True,
            "connections_synced": len(results),
            "inserted": total_inserted,
            "skipped_duplicates": total_skipped,
            "updated_balances": total_balances,
            "details": results,
        }

    def preview_sync(self, connection_id: Optional[int] = None) -> Dict[str, Any]:
        """Descarga saldos y movimientos sin guardar todavía, filtrando duplicados exactos y posibles duplicados de .xls."""
        conns = self.list_connections()
        if connection_id is not None:
            conns = [c for c in conns if c["id"] == int(connection_id)]

        items: List[Dict[str, Any]] = []
        account_updates: List[Dict[str, Any]] = []
        skipped_exact = 0
        possible_duplicates = 0

        conn = get_connection()
        try:
            cur = conn.cursor()
            for bc in conns:
                account_map: Dict[str, int] = bc.get("account_map") or {}
                if not account_map:
                    continue

                date_from = (datetime.now(timezone.utc) - timedelta(days=90)).date().isoformat()
                if bc.get("last_sync_at"):
                    try:
                        last_dt = datetime.fromisoformat(str(bc["last_sync_at"]).replace("Z", "+00:00"))
                        date_from = (last_dt - timedelta(days=3)).date().isoformat()
                    except Exception:
                        pass

                for remote_uid, local_acc_id in account_map.items():
                    local_acc_id = int(local_acc_id)
                    acc_row = cur.execute(
                        "SELECT id, name, balance FROM accounts WHERE id = ?;",
                        (local_acc_id,),
                    ).fetchone()
                    if not acc_row:
                        continue

                    old_balance = float(acc_row["balance"])
                    acc_name = acc_row["name"]

                    bal_data = self._api_request("GET", f"/accounts/{urllib.parse.quote(remote_uid)}/balances")
                    new_balance = self._extract_balance_amount(bal_data)

                    # Cargar IDs externos y huellas manuales (.xls) existentes para deduplicación
                    existing_ext = {
                        r[0]
                        for r in cur.execute(
                            "SELECT external_tx_id FROM transactions WHERE account_id = ? AND external_tx_id IS NOT NULL;",
                            (local_acc_id,),
                        ).fetchall()
                    }
                    manual_rows = cur.execute(
                        "SELECT date, type, amount FROM transactions WHERE account_id = ? AND external_tx_id IS NULL;",
                        (local_acc_id,),
                    ).fetchall()
                    manual_signatures = [
                        (str(r["date"])[:10], str(r["type"]), float(r["amount"]))
                        for r in manual_rows
                    ]

                    new_count = 0
                    dup_count = 0
                    continuation_key: Optional[str] = None
                    while True:
                        qs = f"date_from={urllib.parse.quote(date_from)}"
                        if continuation_key:
                            qs += f"&continuation_key={urllib.parse.quote(continuation_key)}"
                        tx_resp = self._api_request(
                            "GET",
                            f"/accounts/{urllib.parse.quote(remote_uid)}/transactions?{qs}",
                        )
                        for raw_tx in tx_resp.get("transactions") or []:
                            parsed = self._parse_eb_transaction(raw_tx)
                            if parsed["amount"] <= 0:
                                continue

                            # Barrera 1: ya sincronizado anteriormente vía Enable Banking
                            if parsed["external_tx_id"] in existing_ext:
                                skipped_exact += 1
                                continue

                            # Barrera 2: posible coincidencia con movimiento importado manualmente / .xls
                            is_possible_dup = any(
                                m_date == parsed["date"]
                                and m_type == parsed["type"]
                                and abs(m_amt - parsed["amount"]) < 0.01
                                for (m_date, m_type, m_amt) in manual_signatures
                            )
                            if is_possible_dup:
                                possible_duplicates += 1
                                dup_count += 1
                            else:
                                new_count += 1

                            items.append({
                                "connection_id": bc["id"],
                                "bank_name": bc["bank_name"],
                                "remote_uid": remote_uid,
                                "account_id": local_acc_id,
                                "account_name": acc_name,
                                "external_tx_id": parsed["external_tx_id"],
                                "date": parsed["date"],
                                "type": parsed["type"],
                                "amount": parsed["amount"],
                                "category": parsed["category"],
                                "description": parsed["description"],
                                "original_description": parsed.get("original_description", parsed["description"]),
                                "rule_matched": parsed.get("rule_matched", False),
                                "is_possible_duplicate": is_possible_dup,
                                "selected": not is_possible_dup,
                            })

                        continuation_key = tx_resp.get("continuation_key")
                        if not continuation_key:
                            break

                    account_updates.append({
                        "connection_id": bc["id"],
                        "bank_name": bc["bank_name"],
                        "remote_uid": remote_uid,
                        "account_id": local_acc_id,
                        "account_name": acc_name,
                        "old_balance": round(old_balance, 2),
                        "new_balance": round(new_balance, 2) if new_balance is not None else None,
                        "apply_balance": True,
                        "new_count": new_count,
                        "dup_count": dup_count,
                    })
        finally:
            conn.close()

        has_balance_change = any(
            u["new_balance"] is not None and abs(u["new_balance"] - u["old_balance"]) >= 0.01
            for u in account_updates
        )
        return {
            "success": True,
            "items": items,
            "account_updates": account_updates,
            "skipped_exact": skipped_exact,
            "possible_duplicates": possible_duplicates,
            "has_changes": bool(items or has_balance_change),
        }

    def commit_sync(
        self,
        items: List[Dict[str, Any]],
        account_updates: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        """Guarda los movimientos revisados y actualiza los saldos de cada cuenta."""
        inserted = 0
        skipped = 0
        updated_balances = 0
        touched_conns = set()

        conn = get_connection()
        try:
            cur = conn.cursor()
            for it in items or []:
                if it.get("selected") is False:
                    continue
                acc_id = int(it["account_id"])
                amount = round(float(it["amount"]), 2)
                if amount <= 0:
                    continue
                tx_type = it.get("type") if it.get("type") in ("income", "expense") else "expense"
                category = (it.get("category") or "General").strip() or "General"
                description = (it.get("description") or "Movimiento bancario").strip()[:120]
                tx_date = (it.get("date") or datetime.now(timezone.utc).date().isoformat())[:10]
                ext_id = it.get("external_tx_id")

                cur.execute(
                    """
                    INSERT OR IGNORE INTO transactions
                        (account_id, type, amount, category, description, date, external_tx_id)
                    VALUES (?, ?, ?, ?, ?, ?, ?);
                    """,
                    (acc_id, tx_type, amount, category, description, tx_date, ext_id),
                )
                if cur.rowcount > 0:
                    inserted += 1
                else:
                    skipped += 1
                if it.get("connection_id"):
                    touched_conns.add(int(it["connection_id"]))

            for upd in account_updates or []:
                if upd.get("connection_id"):
                    touched_conns.add(int(upd["connection_id"]))
                if upd.get("apply_balance", True) and upd.get("new_balance") is not None:
                    cur.execute(
                        "UPDATE accounts SET balance = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?;",
                        (round(float(upd["new_balance"]), 2), int(upd["account_id"])),
                    )
                    updated_balances += 1

            for cid in touched_conns:
                cur.execute(
                    "UPDATE bank_connections SET last_sync_at = CURRENT_TIMESTAMP WHERE id = ?;",
                    (cid,),
                )
            conn.commit()
        finally:
            conn.close()

        return {
            "success": True,
            "inserted": inserted,
            "skipped_duplicates": skipped,
            "updated_balances": updated_balances,
        }


enable_banking_service = EnableBankingService()
