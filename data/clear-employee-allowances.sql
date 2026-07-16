-- Clear stale employee allowance fields from all employee profiles.
-- Use this if old sample/imported employee records still contain allowances that HR did not enter.
-- This does not delete employees, contracts, attendance, leave, overtime, payroll records, or admin accounts.
--
-- After running this, run data/reset-payroll-records-only.sql and calculate payroll again.

UPDATE hrm_state
SET data = JSON_SET(
  data,
  '$.employees',
  (
    SELECT JSON_ARRAYAGG(
      JSON_SET(
        employee,
        '$.allowanceTransport', 0,
        '$.allowanceMeal', 0,
        '$.allowancePhone', 0,
        '$.allowanceUniform', 0,
        '$.allowanceHazard', 0,
        '$.allowanceResponsibility', 0,
        '$.allowanceOther', 0,
        '$.allowanceTaxable', 0,
        '$.allowanceNonTaxable', 0
      )
    )
    FROM JSON_TABLE(
      data,
      '$.employees[*]' COLUMNS (employee JSON PATH '$')
    ) AS employee_rows
  )
)
WHERE id = 'main';
