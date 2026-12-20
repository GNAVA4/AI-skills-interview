"""
Mini Django-ORM-compatible persistence and locking layer for `wallet_concurrency`.
READ-ONLY supporting module.

Provides:
  - `transaction.atomic()` context manager with real commit/rollback semantics
  - `Wallet.objects.select_for_update().get(user_id=...)` with real per-row locks
    and deadlock detection (raises `DeadlockError` on circular wait A->B vs B->A)
  - `Transaction`, `LedgerEntry`, `IdempotencyRecord` models
  - Thread-safe store resettable between test cases via `reset_db()`
"""

from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass, field
from decimal import Decimal
import threading
import time
from typing import Any
import uuid


class DatabaseError(Exception):
    """Base database/ORM error."""


class DeadlockError(DatabaseError):
    """Raised when two threads acquire row locks in opposite order."""


class IntegrityError(DatabaseError):
    """Raised on duplicate unique key or constraint violation."""


class DoesNotExist(DatabaseError):
    """Raised when `.get(...)` finds no matching row."""


class TransactionManagementError(DatabaseError):
    """Raised when select_for_update() is used outside transaction.atomic()."""


@dataclass
class Wallet:
    user_id: str
    balance: Decimal = field(default_factory=lambda: Decimal("0.00"))
    held_amount: Decimal = field(default_factory=lambda: Decimal("0.00"))
    version: int = 0

    @property
    def available_balance(self) -> Decimal:
        return self.balance - self.held_amount

    def save(self) -> None:
        _DB.save_wallet(self)


@dataclass
class Transaction:
    tx_id: str
    user_id: str
    tx_type: str
    amount: Decimal
    status: str = "pending"
    target_user_id: str | None = None
    idempotency_key: str | None = None
    reference_id: str | None = None
    error: str | None = None
    created_at: float = field(default_factory=time.time)

    def save(self) -> None:
        _DB.save_transaction(self)


@dataclass
class LedgerEntry:
    entry_id: str
    tx_id: str
    user_id: str
    delta: Decimal
    account: str = "available"  # "available" | "held" | "external"
    created_at: float = field(default_factory=time.time)


@dataclass
class IdempotencyRecord:
    key: str
    fingerprint: str
    response: dict[str, Any]
    created_at: float = field(default_factory=time.time)


class _InMemoryORM:
    """Thread-safe transactional store with per-wallet row locks and deadlock detection."""

    def __init__(self) -> None:
        self._meta_lock = threading.RLock()
        self._local = threading.local()
        self._wallets: dict[str, Wallet] = {}
        self._row_locks: dict[str, threading.RLock] = {}
        self._lock_owners: dict[str, int] = {}
        self._waiting_for: dict[int, str] = {}
        self._transactions: dict[str, Transaction] = {}
        self._ledger: list[LedgerEntry] = []
        self._idempotency: dict[str, IdempotencyRecord] = {}
        self._lock_acq_log: list[tuple[int, str]] = []

    def reset(self, initial_balances: dict[str, str | Decimal] | None = None) -> None:
        with self._meta_lock:
            self._wallets.clear()
            self._row_locks.clear()
            self._lock_owners.clear()
            self._waiting_for.clear()
            self._transactions.clear()
            self._ledger.clear()
            self._idempotency.clear()
            self._lock_acq_log.clear()
            for uid, bal in (initial_balances or {}).items():
                self._wallets[uid] = Wallet(user_id=uid, balance=Decimal(str(bal)), held_amount=Decimal("0.00"))
                self._row_locks[uid] = threading.RLock()

    def _in_tx(self) -> bool:
        return bool(getattr(self._local, "tx_depth", 0) > 0)

    def _get_row_lock(self, user_id: str) -> threading.RLock:
        with self._meta_lock:
            if user_id not in self._row_locks:
                self._row_locks[user_id] = threading.RLock()
            return self._row_locks[user_id]

    def _would_deadlock(self, tid: int, target_uid: str) -> bool:
        """Detect wait-for cycle: tid -> target_uid -> owner -> ... -> tid."""
        cur_uid: str | None = target_uid
        visited: set[int] = {tid}
        while cur_uid is not None:
            owner = self._lock_owners.get(cur_uid)
            if owner is None:
                return False
            if owner in visited:
                return True
            visited.add(owner)
            cur_uid = self._waiting_for.get(owner)
        return False

    def _acquire_row_lock(self, user_id: str, timeout: float = 1.5) -> None:
        tid = threading.get_ident()
        held_list: list[str] = getattr(self._local, "held_locks", [])
        if user_id in held_list:
            return
        rlock = self._get_row_lock(user_id)
        deadline = time.monotonic() + timeout
        while True:
            with self._meta_lock:
                owner = self._lock_owners.get(user_id)
                if owner is None or owner == tid:
                    rlock.acquire()
                    self._lock_owners[user_id] = tid
                    self._waiting_for.pop(tid, None)
                    held_list.append(user_id)
                    self._local.held_locks = held_list
                    self._lock_acq_log.append((tid, user_id))
                    return
                self._waiting_for[tid] = user_id
                if self._would_deadlock(tid, user_id):
                    self._waiting_for.pop(tid, None)
                    raise DeadlockError(
                        f"Deadlock detected: thread {tid} waiting on wallet '{user_id}' held by thread {owner}"
                    )
            if time.monotonic() >= deadline:
                with self._meta_lock:
                    self._waiting_for.pop(tid, None)
                raise DeadlockError(f"Lock timeout waiting for wallet '{user_id}'")
            time.sleep(0.002)

    @contextmanager
    def atomic(self):
        depth = getattr(self._local, "tx_depth", 0)
        self._local.tx_depth = depth + 1
        if depth == 0:
            self._local.held_locks = []
            self._local.staged_wallets = {}
            self._local.staged_txs = {}
            self._local.staged_ledger = []
            self._local.staged_idem = {}
        try:
            yield
            if depth == 0:
                with self._meta_lock:
                    for uid, w in self._local.staged_wallets.items():
                        self._wallets[uid] = Wallet(
                            user_id=w.user_id,
                            balance=w.balance,
                            held_amount=w.held_amount,
                            version=w.version + 1,
                        )
                    for tid_k, tx in self._local.staged_txs.items():
                        self._transactions[tid_k] = tx
                    self._ledger.extend(self._local.staged_ledger)
                    for k, rec in self._local.staged_idem.items():
                        self._idempotency[k] = rec
        finally:
            self._local.tx_depth = depth
            if depth == 0:
                tid = threading.get_ident()
                with self._meta_lock:
                    for uid in reversed(getattr(self._local, "held_locks", [])):
                        if self._lock_owners.get(uid) == tid:
                            self._lock_owners.pop(uid, None)
                            self._row_locks[uid].release()
                    self._waiting_for.pop(tid, None)
                self._local.held_locks = []
                self._local.staged_wallets = {}
                self._local.staged_txs = {}
                self._local.staged_ledger = []
                self._local.staged_idem = {}

    def get_wallet(self, user_id: str, for_update: bool = False) -> Wallet:
        if for_update:
            if not self._in_tx():
                raise TransactionManagementError("select_for_update() requires transaction.atomic()")
            self._acquire_row_lock(user_id)
        with self._meta_lock:
            if self._in_tx() and user_id in self._local.staged_wallets:
                w = self._local.staged_wallets[user_id]
                return Wallet(w.user_id, w.balance, w.held_amount, w.version)
            w = self._wallets.get(user_id)
            if w is None:
                raise DoesNotExist(f"Wallet(user_id={user_id!r}) does not exist")
            return Wallet(w.user_id, w.balance, w.held_amount, w.version)

    def get_or_create_wallet(self, user_id: str, for_update: bool = False) -> tuple[Wallet, bool]:
        if for_update:
            if not self._in_tx():
                raise TransactionManagementError("select_for_update() requires transaction.atomic()")
            self._acquire_row_lock(user_id)
        with self._meta_lock:
            if self._in_tx() and user_id in self._local.staged_wallets:
                w = self._local.staged_wallets[user_id]
                return Wallet(w.user_id, w.balance, w.held_amount, w.version), False
            w = self._wallets.get(user_id)
            if w is not None:
                return Wallet(w.user_id, w.balance, w.held_amount, w.version), False
            new_w = Wallet(user_id=user_id, balance=Decimal("0.00"), held_amount=Decimal("0.00"))
            if self._in_tx():
                self._local.staged_wallets[user_id] = new_w
            else:
                self._wallets[user_id] = new_w
            return Wallet(new_w.user_id, new_w.balance, new_w.held_amount, new_w.version), True

    def save_wallet(self, wallet: Wallet) -> None:
        copy = Wallet(wallet.user_id, wallet.balance, wallet.held_amount, wallet.version)
        if self._in_tx():
            self._local.staged_wallets[wallet.user_id] = copy
        else:
            with self._meta_lock:
                copy.version += 1
                self._wallets[wallet.user_id] = copy

    def save_transaction(self, tx: Transaction) -> None:
        if self._in_tx():
            self._local.staged_txs[tx.tx_id] = tx
        else:
            with self._meta_lock:
                self._transactions[tx.tx_id] = tx

    def get_transaction(self, tx_id: str) -> Transaction:
        with self._meta_lock:
            if self._in_tx() and tx_id in self._local.staged_txs:
                return self._local.staged_txs[tx_id]
            tx = self._transactions.get(tx_id)
            if tx is None:
                raise DoesNotExist(f"Transaction(tx_id={tx_id!r}) does not exist")
            return tx

    def add_ledger_entry(self, tx_id: str, user_id: str, delta: Decimal, account: str = "available") -> LedgerEntry:
        entry = LedgerEntry(
            entry_id=str(uuid.uuid4())[:12],
            tx_id=tx_id,
            user_id=user_id,
            delta=delta,
            account=account,
        )
        if self._in_tx():
            self._local.staged_ledger.append(entry)
        else:
            with self._meta_lock:
                self._ledger.append(entry)
        return entry

    def get_idempotency(self, key: str) -> IdempotencyRecord | None:
        with self._meta_lock:
            if self._in_tx() and key in self._local.staged_idem:
                return self._local.staged_idem[key]
            return self._idempotency.get(key)

    def save_idempotency(self, key: str, fingerprint: str, response: dict[str, Any]) -> IdempotencyRecord:
        rec = IdempotencyRecord(key=key, fingerprint=fingerprint, response=dict(response))
        if self._in_tx():
            self._local.staged_idem[key] = rec
        else:
            with self._meta_lock:
                self._idempotency[key] = rec
        return rec

    def all_transactions(self) -> list[Transaction]:
        with self._meta_lock:
            return list(self._transactions.values())

    def all_ledger_entries(self) -> list[LedgerEntry]:
        with self._meta_lock:
            return list(self._ledger)


_DB = _InMemoryORM()


class _WalletQuerySet:
    def __init__(self, for_update: bool = False) -> None:
        self._for_update = for_update

    def select_for_update(self) -> "_WalletQuerySet":
        return _WalletQuerySet(for_update=True)

    def get(self, user_id: str) -> Wallet:
        return _DB.get_wallet(user_id, for_update=self._for_update)

    def get_or_create(self, user_id: str) -> tuple[Wallet, bool]:
        return _DB.get_or_create_wallet(user_id, for_update=self._for_update)


class _TransactionManager:
    def create(self, **kwargs: Any) -> Transaction:
        tx_id = kwargs.pop("tx_id", None) or f"tx_{uuid.uuid4().hex[:12]}"
        tx = Transaction(tx_id=tx_id, **kwargs)
        _DB.save_transaction(tx)
        return tx

    def get(self, tx_id: str) -> Transaction:
        return _DB.get_transaction(tx_id)

    def all(self) -> list[Transaction]:
        return _DB.all_transactions()


class _LedgerManager:
    def create(self, tx_id: str, user_id: str, delta: Decimal, account: str = "available") -> LedgerEntry:
        return _DB.add_ledger_entry(tx_id=tx_id, user_id=user_id, delta=delta, account=account)

    def all(self) -> list[LedgerEntry]:
        return _DB.all_ledger_entries()


class _IdempotencyManager:
    def get_or_none(self, key: str) -> IdempotencyRecord | None:
        return _DB.get_idempotency(key)

    def save(self, key: str, fingerprint: str, response: dict[str, Any]) -> IdempotencyRecord:
        return _DB.save_idempotency(key=key, fingerprint=fingerprint, response=response)


Wallet.objects = _WalletQuerySet()
Transaction.objects = _TransactionManager()
LedgerEntry.objects = _LedgerManager()
IdempotencyRecord.objects = _IdempotencyManager()


class _TransactionAPI:
    def atomic(self):
        return _DB.atomic()


transaction = _TransactionAPI()


def reset_db(initial_balances: dict[str, str | Decimal] | None = None) -> None:
    _DB.reset(initial_balances)
