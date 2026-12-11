"""Money is kept in kobo (whole numbers), never in decimals, so sums are
always exact. ₦85,000 is stored as 8_500_000."""


def kobo(naira: int | float | str) -> int:
    """Naira to kobo, refusing fractions of a kobo."""
    value = round(float(naira) * 100, 6)
    if value != int(value):
        raise ValueError("Amounts can't have fractions of a kobo.")
    return int(value)


def naira(amount_kobo: int) -> str:
    """8_500_000 -> '₦85,000'; 8_500_050 -> '₦85,000.50'"""
    sign = "-" if amount_kobo < 0 else ""
    whole, part = divmod(abs(amount_kobo), 100)
    return f"{sign}₦{whole:,}" + (f".{part:02d}" if part else "")
