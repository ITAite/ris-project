from uuid import UUID
from datetime import date, datetime
from pydantic import BaseModel, Field, field_validator
import re


def _normalize_phone(value: str | None) -> str | None:
    """Нормализует номер телефона: +7 XXX XXX XX XX, 8XXXXXXXXXX, 7XXXXXXXXXX → 7XXXXXXXXXX."""
    if not value:
        return value
    digits = re.sub(r"\D", "", value)
    if len(digits) == 10:
        digits = "7" + digits
    if not re.match(r"^7\d{10}$", digits):
        raise ValueError("Неверный формат телефона. Ожидается +7 XXX XXX XX XX")
    return value


class PatientBase(BaseModel):
    iin: str = Field(..., min_length=12, max_length=12)
    last_name: str = Field(..., max_length=100)
    first_name: str = Field(..., max_length=100)
    middle_name: str | None = Field(None, max_length=100)
    birth_date: date
    gender: str = Field(..., pattern="^[MF]$")
    phone: str | None = None
    email: str | None = None
    benefit_category: str = Field(default="NONE", pattern="^(GOMBP|OSMS|DISABLED|NONE)$")
    document_type: str | None = None
    document_number: str | None = None
    notes: str | None = None

    @field_validator("iin")
    @classmethod
    def validate_iin(cls, v: str) -> str:
        """
        Валидация ИИН: 12 цифр + корректная дата рождения (первые 6 цифр — DDMMYY).

        Структура ИИН РК:
        - позиции 1-2: день рождения (01-31)
        - позиции 3-4: месяц рождения (01-12)
        - позиции 5-6: последние 2 цифры года рождения
        - позиция 7: век (1-2 → 1800, 3-4 → 1900, 5-6 → 2000)
        - позиции 8-11: порядковый номер
        - позиция 12: контрольная цифра
        """
        if not re.match(r'^\d{12}$', v):
            raise ValueError("ИИН должен содержать ровно 12 цифр")
        # Проверяем корректность даты рождения, зашифрованной в ИИН
        try:
            day = int(v[0:2])
            month = int(v[2:4])
            year_prefix = int(v[4:6])
            century = int(v[6])
            if century in [1, 2]:
                year = 1800 + year_prefix
            elif century in [3, 4]:
                year = 1900 + year_prefix
            elif century in [5, 6]:
                year = 2000 + year_prefix
            else:
                raise ValueError(
                    f"Неверный ИИН: цифра века (7-я позиция) должна быть 1-6, получено '{century}'. "
                    f"ИИН должен кодировать дату рождения в формате DDMMYY."
                )
            # date() бросит ValueError для 30 февраля, 31 апреля, 88-го дня и т.п.
            date(year, month, day)
        except ValueError as e:
            msg = str(e)
            if "ИИН должен" in msg or "цифра века" in msg:
                raise
            # Если ошибка от date() — это значит день/месяц вне диапазона
            raise ValueError(
                f"Неверный ИИН: первые 6 цифр ({v[0:2]}.{v[2:4]}.{v[4:6]}) не являются корректной датой. "
                f"ИИН должен начинаться с даты рождения в формате DDMMYY (например, 150388 для 15.03.1988)."
            )
        return v

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str | None) -> str | None:
        return _normalize_phone(v)


class PatientCreate(PatientBase):
    pass


class PatientUpdate(BaseModel):
    last_name: str | None = None
    first_name: str | None = None
    middle_name: str | None = None
    phone: str | None = None
    email: str | None = None
    benefit_category: str | None = None
    notes: str | None = None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str | None) -> str | None:
        return _normalize_phone(v)


class PatientResponse(PatientBase):
    id: UUID
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class PatientSearchResult(BaseModel):
    id: UUID
    iin: str
    full_name: str
    birth_date: date
    phone: str | None
    last_study: str | None = None
    benefit_category: str
