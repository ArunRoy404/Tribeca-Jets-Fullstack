-- Feedback B6: the two starter templates the new flows open with — Ask an
-- Operator (OPERATOR_REQUEST) and Email Invoice (PAYMENT, "Invoice"). The seed
-- writes them on a development database; this writes them everywhere else.
-- A separate migration because Postgres refuses a new enum value inside the
-- transaction that added it. Inserted only while no live template has the
-- name, so a desk that already wrote its own keeps it. The signature is the
-- company's own name from Settings, never a literal.
INSERT INTO "email_templates" ("id", "name", "category", "subject", "body", "active", "createdAt", "updatedAt")
SELECT gen_random_uuid(), 'Operator Quote Request', 'OPERATOR_REQUEST', 'Quote request — {route}',
  E'Hello {operator_name},\n\nCould you quote the following trip, reference {request_id}?\n\n- Route: {route}\n- Departure: {departure_date}\n- Passengers: {passenger_count}\n- Aircraft: {aircraft}\n- Luggage: {luggage_count} bags, {luggage_weight_lb} lb total\n\nPlease send your price, the aircraft and tail, and your terms.\n\nBest regards,\n{broker_name}\n' || s."companyName",
  true, now(), now()
FROM "company_settings" s
WHERE s."id" = 1
  AND NOT EXISTS (SELECT 1 FROM "email_templates" t WHERE t."name" = 'Operator Quote Request' AND t."deletedAt" IS NULL);

INSERT INTO "email_templates" ("id", "name", "category", "subject", "body", "active", "createdAt", "updatedAt")
SELECT gen_random_uuid(), 'Invoice', 'PAYMENT', 'Invoice {invoice_id}',
  E'Dear {client_first_name},\n\nPlease find invoice {invoice_id} attached.\n\n- Total: {invoice_total}\n- Amount due: {amount_due}\n- Due: {due_date}\n\nPlease reply with any questions.\n\nBest regards,\n{broker_name}\n' || s."companyName",
  true, now(), now()
FROM "company_settings" s
WHERE s."id" = 1
  AND NOT EXISTS (SELECT 1 FROM "email_templates" t WHERE t."name" = 'Invoice' AND t."deletedAt" IS NULL);
