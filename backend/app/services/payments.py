"""UPI payment helpers — build the standard `upi://pay` deep link that any
Indian UPI app (GPay/PhonePe/Paytm) can open, and which encodes into a QR."""
from urllib.parse import quote


def build_upi_link(vpa: str, payee_name: str, amount: float, note: str = "") -> str | None:
    """Return a `upi://pay?...` link, or None if no VPA configured."""
    if not vpa:
        return None
    params = (
        f"pa={quote(vpa)}"
        f"&pn={quote(payee_name or 'Payee')}"
        f"&am={amount:.2f}"
        f"&cu=INR"
    )
    if note:
        params += f"&tn={quote(note)}"
    return f"upi://pay?{params}"
