function employeeAllowanceTotal(employee = {}) {
  return [
    'allowanceMeal',
    'allowancePhone',
    'allowanceUniform',
    'allowanceHazard',
    'allowanceResponsibility',
    'allowanceOther',
  ].reduce((sum, key) => sum + Number(employee[key] || 0), 0);
}

function payrollAllowanceParts(employee = {}, record = {}) {
  const itemizedAllowance = employeeAllowanceTotal(employee);
  const recordAllowance = Number(record.allowance || 0);
  const taxableInput = Number(record.allowanceTaxable ?? employee.allowanceTaxable ?? 0);
  const nonTaxableInput = Number(record.allowanceNonTaxable ?? employee.allowanceNonTaxable ?? 0);
  const hasClassification = taxableInput > 0 || nonTaxableInput > 0;
  const taxable = hasClassification ? taxableInput : (recordAllowance > 0 ? recordAllowance : itemizedAllowance);
  const nonTaxable = hasClassification ? nonTaxableInput : 0;
  return {
    taxable,
    nonTaxable,
    total: taxable + nonTaxable,
    unclassified: itemizedAllowance > 0 && !hasClassification,
  };
}

const cfg = { allowanceMeal: '1100000' };
console.log('No record:', payrollAllowanceParts(cfg));
console.log('Empty record:', payrollAllowanceParts(cfg, {}));
console.log('0 allowance:', payrollAllowanceParts(cfg, { allowance: 0 }));
console.log('string 0 allowance:', payrollAllowanceParts(cfg, { allowance: '0' }));
