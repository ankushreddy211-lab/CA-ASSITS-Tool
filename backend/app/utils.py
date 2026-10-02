import pandas as pd
from datetime import datetime


def normalize_voucher_date(val):
    if val is None or str(val).strip().lower() in ["nan", "n/a", "", "none"]:
        return None
    try:
        dt = pd.to_datetime(val, errors="coerce", format="mixed", dayfirst=True)
        if pd.isna(dt):
            return None
        current_year = datetime.now().year
        if dt.year < 2000 or dt.year > current_year + 1:
            return None
        return dt.strftime("%Y-%m-%d")
    except Exception:
        return None