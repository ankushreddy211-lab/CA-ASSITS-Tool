def normalize_voucher_date(val):
    try:
        dt = pd.to_datetime(val, errors="coerce")

        if pd.isna(dt):
            return "1900-01-01"

        # Block future dates (your bug)
        if dt.year > 2025:
            return "1900-01-01"

        return dt.strftime("%Y-%m-%d")

    except:
        return "1900-01-01"