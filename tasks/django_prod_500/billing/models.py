"""Django ORM model snippet for billing_invoice (read-only reference)."""

# from django.db import models
#
# class Invoice(models.Model):
#     tenant_id = models.CharField(max_length=64, db_index=True)
#     amount_cents = models.BigIntegerField()
#     status = models.CharField(max_length=32, db_index=True)
#     is_archived = models.BooleanField(default=False)
#     # Добавлено в последнем релизе (миграция 0014), но в проде миграция не применилась!
#     status_reason = models.CharField(max_length=120)
#     created_at = models.CharField(max_length=32)
#
#     class Meta:
#         db_table = "billing_invoice"
