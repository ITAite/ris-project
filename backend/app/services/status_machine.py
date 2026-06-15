"""
Машина состояний для Order (F2.3).
Явная таблица допустимых переходов из ТЗ раздел 7.

Основной поток:
  NEW → SCHEDULED → ARRIVED → IN_PROGRESS → ACQUIRED → TO_REPORT → REPORTING → SIGNED → ISSUED

Боковые переходы:
  Любой статус до IN_PROGRESS → CANCELLED (с указанием причины)
  ACQUIRED → IN_PROGRESS (при RETAKE)

Недопустимый переход → HTTP 422 с понятным русским сообщением.
"""

# Допустимые переходы: {из_статуса: {допустимые_целевые_статусы}}
VALID_TRANSITIONS = {
    "NEW": {"SCHEDULED", "CANCELLED"},
    "SCHEDULED": {"ARRIVED", "CANCELLED"},
    "ARRIVED": {"IN_PROGRESS", "CANCELLED"},
    "IN_PROGRESS": {"ACQUIRED", "CANCELLED"},
    "ACQUIRED": {"TO_REPORT", "IN_PROGRESS"},  # IN_PROGRESS при RETAKE
    "TO_REPORT": {"REPORTING"},
    "REPORTING": {"SIGNED"},
    "SIGNED": {"ISSUED"},
    "ISSUED": {"REPORTING"},  # правка выданного заключения создаёт новую версию
    "CANCELLED": set(),  # Конечный статус
}

# Человекочитаемые названия статусов на русском
STATUS_LABELS = {
    "NEW": "Новое",
    "SCHEDULED": "Запланировано",
    "ARRIVED": "Пациент прибыл",
    "IN_PROGRESS": "В процессе",
    "ACQUIRED": "Снимки получены",
    "TO_REPORT": "К описанию",
    "REPORTING": "Описание",
    "SIGNED": "Подписано",
    "ISSUED": "Выдано",
    "CANCELLED": "Отменено",
}

# Статусы, допускающие переход в CANCELLED
CANCEL_ALLOWED_FROM = {"NEW", "SCHEDULED", "ARRIVED", "IN_PROGRESS"}


class InvalidStatusTransition(Exception):
    """Исключение при недопустимом переходе статуса."""

    def __init__(self, current_status: str, target_status: str):
        self.current_status = current_status
        self.target_status = target_status
        allowed = VALID_TRANSITIONS.get(current_status, set())
        allowed_labels = [STATUS_LABELS.get(s, s) for s in allowed]
        current_label = STATUS_LABELS.get(current_status, current_status)
        target_label = STATUS_LABELS.get(target_status, target_status)
        message = (
            f"Недопустимый переход статуса: '{current_label}' → '{target_label}'. "
            f"Допустимые переходы из '{current_label}': {', '.join(allowed_labels) if allowed_labels else 'нет (конечный статус)'}"
        )
        super().__init__(message)


def validate_status_transition(current_status: str, target_status: str) -> None:
    """
    Проверить допустимость перехода статуса.
    Бросает InvalidStatusTransition если переход недопустим.
    """
    if current_status == target_status:
        return  # Тот же статус — ок (idempotent)

    allowed = VALID_TRANSITIONS.get(current_status, set())
    if target_status not in allowed:
        raise InvalidStatusTransition(current_status, target_status)


def is_terminal_status(status: str) -> bool:
    """Проверить, является ли статус конечным (из него нет переходов)."""
    return status in ("ISSUED", "CANCELLED")


def get_allowed_transitions(status: str) -> set[str]:
    """Получить допустимые целевые статусы из текущего."""
    return VALID_TRANSITIONS.get(status, set())
