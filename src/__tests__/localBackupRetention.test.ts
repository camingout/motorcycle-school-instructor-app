import { dailyBackupsToDelete } from '../localBackupRetention';

const daily = (date: string, stamp = '230000000') => ({
  name: `MotoInstructor-daily-${date}-${stamp}.mibackup`,
});

describe('daily backup retention policy', () => {
  test('keeps the seven newest valid daily archives and selects only older daily files', () => {
    const files = [
      daily('2026-12-01'),
      daily('2026-12-08'),
      daily('2026-12-03'),
      daily('2026-12-07'),
      daily('2026-12-02'),
      daily('2026-12-06'),
      daily('2026-12-04'),
      daily('2026-12-05'),
      daily('2026-12-09'),
    ];
    expect(dailyBackupsToDelete(files).map((file) => file.name)).toEqual([
      daily('2026-12-02').name,
      daily('2026-12-01').name,
    ]);
  });

  test('does not select monthly, export, or malformed archive names', () => {
    const files = [
      daily('2026-12-01'),
      { name: 'MotoInstructor-monthly-2026-12.mibackup' },
      { name: 'MotoInstructor-export-2026-12-01-230000000.mibackup' },
      { name: 'MotoInstructor-daily-2026-12-02.mibackup' },
      { name: 'other-file.mibackup' },
    ];
    expect(dailyBackupsToDelete(files, 0).map((file) => file.name)).toEqual([
      daily('2026-12-01').name,
    ]);
  });

  test('supports a custom retention count without mutating the input', () => {
    const files = [daily('2026-12-01'), daily('2026-12-03'), daily('2026-12-02')];
    const original = [...files];
    expect(dailyBackupsToDelete(files, 2).map((file) => file.name)).toEqual([
      daily('2026-12-01').name,
    ]);
    expect(files).toEqual(original);
  });

  test('does not select anything when the archive count is within retention', () => {
    expect(dailyBackupsToDelete([daily('2026-12-01'), daily('2026-12-02')])).toEqual([]);
  });
});
