import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPLOYEE_SUBMENU_ITEMS,
  getAdminTabTitle,
  HPP_SUBMENU_ITEMS,
  isEmployeeTab,
  isHppTab,
} from './adminNav';

test('HPP submenu defines HPP Bahan Baku and HPP Resep with group detection and titles', () => {
  assert.deepEqual(
    HPP_SUBMENU_ITEMS.map((i) => ({ id: i.id, label: i.label })),
    [
      { id: 'hpp-ingredients', label: 'HPP Bahan Baku' },
      { id: 'hpp-recipes', label: 'HPP Resep' },
    ]
  );

  assert.equal(isHppTab('hpp-ingredients'), true);
  assert.equal(isHppTab('hpp-recipes'), true);
  assert.equal(isHppTab('dashboard'), false);
  assert.equal(isHppTab('employees'), false);

  assert.equal(getAdminTabTitle('hpp-ingredients'), 'HPP Bahan Baku');
  assert.equal(getAdminTabTitle('hpp-recipes'), 'HPP Resep');
});

test('Employee submenu keeps existing group detection and titles intact', () => {
  assert.deepEqual(
    EMPLOYEE_SUBMENU_ITEMS.map((i) => i.id),
    ['employees', 'attendance', 'cleanliness']
  );
  assert.equal(isEmployeeTab('employees'), true);
  assert.equal(isEmployeeTab('attendance'), true);
  assert.equal(isEmployeeTab('cleanliness'), true);
  assert.equal(isEmployeeTab('hpp-recipes'), false);
  assert.equal(getAdminTabTitle('cleanliness'), 'Absensi Kebersihan');
});
