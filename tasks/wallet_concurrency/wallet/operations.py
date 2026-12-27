"""
Платёжный модуль кошелька (wallet/operations.py).

Контракт `process_transaction` должен сохранять обратную совместимость:
  process_transaction(user_id, amount, tx_type, idempotency_key=None, target_user_id=None, reference_id=None)

Поддерживаемые `tx_type`:
  - "deposit"  : пополнение баланса user_id
  - "withdraw" : списание с доступного баланса (balance - held_amount)
  - "transfer" : перевод user_id -> target_user_id
  - "hold"     : заморозка средств (увеличивает held_amount, не уменьшая balance)
  - "capture"  : подтверждение ранее созданного hold по reference_id (списывает и balance, и held_amount)
  - "release"  : отмена ранее созданного hold по reference_id (уменьшает held_amount)
"""

from __future__ import annotations

import time
from typing import Any

from wallet.models import (
    DoesNotExist,
    IdempotencyRecord,
    LedgerEntry,
    Transaction,
    Wallet,
    transaction,
)


def process_transaction(
    user_id: str,
    amount: Any,
    tx_type: str,
    idempotency_key: str | None = None,
    target_user_id: str | None = None,
    reference_id: str | None = None,
) -> dict[str, Any]:
    """Обработать платёжную операцию по кошельку."""
    amt = float(amount)

    tx = Transaction.objects.create(
        user_id=user_id,
        tx_type=tx_type,
        amount=amt,  # type: ignore[arg-type]
        status="pending",
        target_user_id=target_user_id,
        idempotency_key=idempotency_key,
        reference_id=reference_id,
    )

    try:
        wallet = Wallet.objects.get(user_id=user_id)
        current_balance = float(wallet.balance)

        # Имитация задержки внешней проверки
        time.sleep(0.005)

        if tx_type == "deposit":
            wallet.balance = current_balance + amt  # type: ignore[assignment]
            wallet.save()
            tx.status = "completed"
            tx.save()
            return {
                "ok": True,
                "status_code": 200,
                "tx_id": tx.tx_id,
                "user_id": user_id,
                "tx_type": tx_type,
                "balance": str(wallet.balance),
                "available_balance": str(wallet.balance),
            }

        if tx_type == "withdraw":
            if current_balance < amt:
                return {"ok": False, "status_code": 400, "error": "insufficient_funds"}
            wallet.balance = current_balance - amt  # type: ignore[assignment]
            wallet.save()
            tx.status = "completed"
            tx.save()
            return {
                "ok": True,
                "status_code": 200,
                "tx_id": tx.tx_id,
                "user_id": user_id,
                "tx_type": tx_type,
                "balance": str(wallet.balance),
                "available_balance": str(wallet.balance),
            }

        if tx_type == "transfer":
            with transaction.atomic():
                src = Wallet.objects.select_for_update().get(user_id=user_id)
                time.sleep(0.005)
                dst = Wallet.objects.select_for_update().get(user_id=str(target_user_id))
                if float(src.balance) < amt:
                    return {"ok": False, "status_code": 400, "error": "insufficient_funds"}
                src.balance = float(src.balance) - amt  # type: ignore[assignment]
                dst.balance = float(dst.balance) + amt  # type: ignore[assignment]
                src.save()
                dst.save()
                tx.status = "completed"
                tx.save()
                return {
                    "ok": True,
                    "status_code": 200,
                    "tx_id": tx.tx_id,
                    "user_id": user_id,
                    "target_user_id": target_user_id,
                    "tx_type": tx_type,
                    "balance": str(src.balance),
                }

        return {"ok": False, "status_code": 400, "error": f"unsupported tx_type: {tx_type}"}

    except Exception:
        pass

    return {"ok": False, "status_code": 500, "error": "internal_error"}
