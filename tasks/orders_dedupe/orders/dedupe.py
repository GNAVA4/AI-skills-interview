def deduplicate_orders(orders: list[dict]) -> list[dict]:
    """Убирает дубликаты по (user_id, sku, минута создания).
    Сохраняет первый заказ, исходный порядок и не мутирует входной список.
    """
    seen = set()
    result = []
    for o in orders:
        key = (o["user_id"], o["sku"], o["created_at"])
        if key not in seen:
            seen.add(key)
            result.append(o)
    return result
