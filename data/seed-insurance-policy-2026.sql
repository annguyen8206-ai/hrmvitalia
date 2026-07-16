-- Seed/update insurance policy structure required by the HRM safety checklist.
-- Review legal values before payroll production. Current values are configurable.
SET NAMES utf8mb4;

UPDATE hrm_state
SET data = JSON_SET(
  data,
  '$.insurancePolicies',
  JSON_ARRAY(
    JSON_OBJECT(
      'code', 'BH_2026',
      'effectiveFrom', '2026-01',
      'effectiveTo', '',
      'regionalMinimumWage', JSON_OBJECT(
        'I', 5310000,
        'II', 4730000,
        'III', 4140000,
        'IV', 3700000
      ),
      'bhxhMaxBase', 46800000,
      'bhytMaxBase', 46800000,
      'bhtnMaxBaseByRegion', JSON_OBJECT(
        'I', 106200000,
        'II', 94600000,
        'III', 82800000,
        'IV', 74000000
      ),
      'employeeRates', JSON_OBJECT('bhxh', 0.08, 'bhyt', 0.015, 'bhtn', 0.01),
      'employerRates', JSON_OBJECT('bhxh', 0.175, 'bhyt', 0.03, 'bhtn', 0.01),
      'needMinMaxBaseByRegion', false
    )
  )
)
WHERE id = 'main';
