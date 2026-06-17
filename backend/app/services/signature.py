"""
SignatureProvider — изолированный интерфейс подписи заключений (ТЗ §8.2).

В MVP реализация — SHA-256 от содержимого заключения + timestamp + ID врача.
Это «ЭЦП-ready»: интерфейс изолирован, и в будущем можно подключить
NCALayer / НУЦ РК, не трогая бизнес-логику.

Контракт:
- sign(payload: dict) -> SignatureResult — вычислить подпись
- verify(payload: dict, signature: SignatureResult) -> bool — проверить подпись

payload обязан содержать:
- conclusion_text: str | None
- description_text: str | None
- radiologist_id: UUID
- timestamp: datetime (UTC)

Реализация MVP (Sha256SignatureProvider):
- content = "|".join([conclusion_text, description_text, iso(timestamp), str(radiologist_id)])
- signature = sha256(content).hexdigest()

Задел под NCALayer:
- Класс NcalayerSignatureProvider (заглушка) с описанием, что нужно для полноценной
  интеграции: WebSocket-клиент к NCALayer, выбор сертификата из хранилища,
  подпись CMS / XMLDsig, валидация по цепочке доверия НУЦ РК.
"""
from __future__ import annotations

import hashlib
from abc import ABC, abstractmethod
from datetime import datetime
from uuid import UUID
from typing import Any


class SignatureResult(dict):
    """Структура результата подписи (dict-наследник для совместимости с JSON)."""
    pass


class SignatureProvider(ABC):
    """Абстрактный интерфейс подписи заключений."""

    @abstractmethod
    def sign(self, payload: dict[str, Any]) -> SignatureResult:
        """Вычислить подпись для payload. Возвращает структуру с полем content_hash и метаданными."""
        raise NotImplementedError

    @abstractmethod
    def verify(self, payload: dict[str, Any], signature: SignatureResult) -> bool:
        """Проверить, что подпись соответствует payload."""
        raise NotImplementedError


class Sha256SignatureProvider(SignatureProvider):
    """MVP-реализация: SHA-256 хэш содержимого заключения.

    Не является юридически значимой ЭЦП по законодательству РК, но обеспечивает:
    - целостность содержимого (любое изменение меняет хэш);
    - привязку к врачу и моменту подписи;
    - верифицируемость без внешних сервисов.
    """

    algorithm = "SHA-256"

    @staticmethod
    def _build_content(payload: dict[str, Any]) -> str:
        conclusion = payload.get("conclusion_text") or ""
        description = payload.get("description_text") or ""
        radiologist_id = str(payload.get("radiologist_id") or "")
        ts = payload.get("timestamp")
        if isinstance(ts, datetime):
            ts_iso = ts.isoformat()
        else:
            ts_iso = str(ts or "")
        return "|".join([conclusion, description, ts_iso, radiologist_id])

    def sign(self, payload: dict[str, Any]) -> SignatureResult:
        content = self._build_content(payload)
        return SignatureResult(
            algorithm=self.algorithm,
            content_hash=hashlib.sha256(content.encode("utf-8")).hexdigest(),
            signed_at=(payload.get("timestamp").isoformat() if isinstance(payload.get("timestamp"), datetime) else None),
            radiologist_id=str(payload.get("radiologist_id") or "") or None,
        )

    def verify(self, payload: dict[str, Any], signature: SignatureResult) -> bool:
        if not signature or signature.get("algorithm") != self.algorithm:
            return False
        expected = self.sign(payload).get("content_hash")
        return bool(expected) and expected == signature.get("content_hash")


class NcalayerSignatureProvider(SignatureProvider):
    """Заглушка под NCALayer / НУЦ РК.

    Не реализована в MVP. Для подключения потребуется:
    1. WebSocket-клиент к NCALayer (по умолчанию ws://127.0.0.1:13579).
    2. Методы: getActiveTokens / signXml / signCMS / verifyAlias.
    3. Хранение сертификата пользователя (alias) в профиле User.
    4. Передача содержимого заключения в формате CMS / XMLDSig.
    5. Проверка подписи по цепочке доверия НУЦ РК (CRL, OCSP).

    В UI — кнопка «Подписать ЭЦП» открывает NCALayer, запрашивает PIN,
    подписывает хэш заключения; результат (CMS-подпись в base64) сохраняется
    в Report.content_hash + новое поле cms_signature (задел через миграцию).
    """

    algorithm = "NCALayer-CMS"

    def sign(self, payload: dict[str, Any]) -> SignatureResult:
        raise NotImplementedError(
            "NCALayer подпись не реализована в MVP. Используйте Sha256SignatureProvider. "
            "См. ARCHITECTURE_DECISIONS.md §8.2 — задел под НУЦ РК."
        )

    def verify(self, payload: dict[str, Any], signature: SignatureResult) -> bool:
        raise NotImplementedError(
            "NCALayer верификация не реализована в MVP."
        )


# Singleton — по умолчанию SHA-256. Чтобы переключиться на NCALayer в продакшене,
# достаточно вернуть здесь NcalayerSignatureProvider() после реализации интеграции.
_default_provider: SignatureProvider = Sha256SignatureProvider()


def get_signature_provider() -> SignatureProvider:
    """Возвращает активный SignatureProvider (singleton)."""
    return _default_provider


def set_signature_provider(provider: SignatureProvider) -> None:
    """Переопределить провайдер (для тестов / конфигурации)."""
    global _default_provider
    _default_provider = provider
